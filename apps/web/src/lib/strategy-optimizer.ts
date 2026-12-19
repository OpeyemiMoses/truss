export type VenueKey =
  | "blendUsdc"
  | "blendXlm"
  | "blendWeth"
  | "blendWbtc"
  | "defindexXlm"
  | "defindexUsdc";

export type RiskTier = "Low" | "Moderate" | "Elevated";
export type OptimizerProfile = "conservative" | "balanced" | "max_yield";

export interface LiveVenueMetric {
  key: VenueKey;
  apyPct: number | null;
  aprPct: number | null;
  utilizationPct: number | null;
  isStableAsset: boolean;
  isLayeredVault: boolean;
}

export interface VenueRiskAssessment {
  score: number; // 1.0 to 10.0
  tier: RiskTier;
  reason: string;
}

export const ALL_VENUE_KEYS: VenueKey[] = [
  "blendUsdc",
  "blendXlm",
  "blendWeth",
  "blendWbtc",
  "defindexXlm",
  "defindexUsdc",
];

/**
 * Deterministic on-chain risk score derived from live Stellar pool utilization,
 * asset volatility class, and smart-contract layering depth.
 */
export function assessVenueRisk(metric: LiveVenueMetric): VenueRiskAssessment {
  const util = metric.utilizationPct ?? 75;
  let score = 0;
  const factors: string[] = [];

  // 1. Liquidity / utilization squeeze risk (live Blend pool utilization)
  if (util >= 95) {
    score += 4.5;
    factors.push(`${util.toFixed(1)}% utilization (high liquidity squeeze risk)`);
  } else if (util >= 88) {
    score += 3.0;
    factors.push(`${util.toFixed(1)}% utilization (tight withdrawal liquidity)`);
  } else if (util >= 75) {
    score += 1.8;
    factors.push(`${util.toFixed(1)}% utilization (healthy buffer)`);
  } else {
    score += 1.0;
    factors.push(`${util.toFixed(1)}% utilization (deep instant liquidity)`);
  }

  // 2. Asset volatility risk
  if (metric.isStableAsset) {
    score += 1.0;
    factors.push("stablecoin reserve");
  } else {
    score += 2.2;
    factors.push("volatile market asset");
  }

  // 3. Smart-contract layering risk
  if (metric.isLayeredVault) {
    score += 1.1;
    factors.push("auto-compounding vault layer");
  } else {
    score += 0.6;
    factors.push("direct Blend v2 reserve");
  }

  const clamped = Number(Math.min(10, Math.max(1, score)).toFixed(1));
  const tier: RiskTier = clamped <= 4.2 ? "Low" : clamped <= 6.6 ? "Moderate" : "Elevated";
  return {
    score: clamped,
    tier,
    reason: `Risk ${clamped}/10 (${tier}): ${factors.join(" · ")}.`,
  };
}

export function assessStrategyRisk(
  weights: Record<VenueKey, number>,
  metricsByKey: Record<VenueKey, LiveVenueMetric>
): VenueRiskAssessment | null {
  let weightedScore = 0;
  let totalW = 0;
  let highUtilShare = 0;

  for (const key of ALL_VENUE_KEYS) {
    const w = weights[key] || 0;
    if (w <= 0) continue;
    const m = metricsByKey[key];
    const r = assessVenueRisk(m);
    weightedScore += r.score * w;
    totalW += w;
    if ((m.utilizationPct ?? 0) >= 92) {
      highUtilShare += w;
    }
  }

  if (totalW <= 0) return null;
  const avg = Number((weightedScore / totalW).toFixed(1));
  const tier: RiskTier = avg <= 4.2 ? "Low" : avg <= 6.6 ? "Moderate" : "Elevated";
  const utilNote =
    highUtilShare >= 50
      ? ` ${Math.round((highUtilShare / totalW) * 100)}% in >92% utilized pools.`
      : " Balanced across liquid Stellar reserves.";
  return {
    score: avg,
    tier,
    reason: `Weighted strategy risk ${avg}/10 (${tier}).${utilNote}`,
  };
}

/**
 * Computes a live rate-aware allocation across the 6 Stellar yield venues
 * for a given risk tolerance profile, always summing strictly to 100%.
 */
export function computeOptimalAllocation(
  profile: OptimizerProfile,
  metricsByKey: Record<VenueKey, LiveVenueMetric>
): {
  name: string;
  symbol: string;
  weights: Record<VenueKey, number>;
} {
  const zero: Record<VenueKey, number> = {
    blendUsdc: 0,
    blendXlm: 0,
    blendWeth: 0,
    blendWbtc: 0,
    defindexXlm: 0,
    defindexUsdc: 0,
  };

  const scored = ALL_VENUE_KEYS.map((key) => {
    const m = metricsByKey[key];
    const risk = assessVenueRisk(m);
    const apy = Math.max(0.1, m.apyPct ?? 1);
    // Log-compressed APY avoids extreme Testnet utilization spikes drowning out stable reserves
    const effectiveYield = Math.log10(1 + apy) * 100;
    return {
      key,
      apy,
      riskScore: risk.score,
      isStable: m.isStableAsset,
      riskAdjusted: effectiveYield / Math.pow(risk.score, 1.45),
    };
  });

  if (profile === "conservative") {
    // Prioritize low-risk stablecoin venues first, plus a small liquid XLM slice
    const stables = scored
      .filter((s) => s.isStable)
      .sort((a, b) => b.apy - a.apy);
    const bestVolatile = scored
      .filter((s) => !s.isStable)
      .sort((a, b) => b.riskAdjusted - a.riskAdjusted)[0];

    const weights = { ...zero };
    if (stables[0]) weights[stables[0].key] = 55;
    if (stables[1]) weights[stables[1].key] = 30;
    if (bestVolatile) weights[bestVolatile.key] = 15;
    else if (stables[0]) weights[stables[0].key] += 15;

    return {
      name: "Conservative Stable Yield",
      symbol: "tSAFE",
      weights,
    };
  }

  if (profile === "balanced") {
    // Pick top stable venue + top 2 risk-adjusted growth venues (40 / 35 / 25)
    const bestStable = scored
      .filter((s) => s.isStable)
      .sort((a, b) => b.apy - a.apy)[0];
    const topGrowth = scored
      .filter((s) => !s.isStable)
      .sort((a, b) => b.riskAdjusted - a.riskAdjusted)
      .slice(0, 2);

    const weights = { ...zero };
    if (bestStable) weights[bestStable.key] = 40;
    if (topGrowth[0]) weights[topGrowth[0].key] = 35;
    if (topGrowth[1]) weights[topGrowth[1].key] = 25;
    return {
      name: "Rate-Balanced Router",
      symbol: "tOPT",
      weights,
    };
  }

  // max_yield: pick top 3 highest live APY venues with diversified 45 / 35 / 20 split
  const byApy = [...scored].sort((a, b) => b.apy - a.apy);
  const weights = { ...zero };
  if (byApy[0]) weights[byApy[0].key] = 45;
  if (byApy[1]) weights[byApy[1].key] = 35;
  if (byApy[2]) weights[byApy[2].key] = 20;

  return {
    name: "Max Live APY Router",
    symbol: "tMAX",
    weights,
  };
}

/**
 * Encodes a strategy blueprint into a shareable /app URL.
 */
export function buildShareableStrategyUrl(params: {
  origin: string;
  name: string;
  symbol: string;
  weights: Record<VenueKey, number>;
}): string {
  const activePairs = ALL_VENUE_KEYS.filter((k) => (params.weights[k] || 0) > 0)
    .map((k) => `${k}:${Math.round(params.weights[k])}`)
    .join(",");
  const qs = new URLSearchParams();
  qs.set("strategy", params.symbol.trim().slice(0, 8) || "tSTRAT");
  qs.set("name", params.name.trim().slice(0, 42) || "Shared Strategy");
  qs.set("w", activePairs);
  return `${params.origin}/app?${qs.toString()}`;
}

/**
 * Parses a shared /app?strategy=...&name=...&w=... query string if valid.
 */
export function parseSharedStrategyParams(search: string): {
  name: string;
  symbol: string;
  weights: Record<VenueKey, number>;
} | null {
  const qs = new URLSearchParams(search);
  const wParam = qs.get("w");
  if (!wParam) return null;

  const weights: Record<VenueKey, number> = {
    blendUsdc: 0,
    blendXlm: 0,
    blendWeth: 0,
    blendWbtc: 0,
    defindexXlm: 0,
    defindexUsdc: 0,
  };

  let sum = 0;
  for (const part of wParam.split(",")) {
    const [k, rawVal] = part.split(":");
    if (!ALL_VENUE_KEYS.includes(k as VenueKey)) continue;
    const val = Math.max(0, Math.min(100, Math.round(Number(rawVal) || 0)));
    weights[k as VenueKey] = val;
    sum += val;
  }

  if (sum <= 0 || sum > 100) return null;
  return {
    name: (qs.get("name") || "Shared Strategy").slice(0, 42),
    symbol: (qs.get("strategy") || "tSTRAT").slice(0, 8),
    weights,
  };
}
