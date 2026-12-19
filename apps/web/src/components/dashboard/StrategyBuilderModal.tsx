"use client";

import React, { useState } from "react";
import {
  Check,
  ChevronDown,
  Minus,
  Plus,
  Share2,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { LiveTestnetOverview } from "@truss/stellar";
import { ProtocolLogo, type ProtocolKey } from "@/components/brand/ProtocolIcons";
import { InfoTip } from "@/components/ui/InfoTip";
import {
  assessStrategyRisk,
  assessVenueRisk,
  buildShareableStrategyUrl,
  computeOptimalAllocation,
  type LiveVenueMetric,
  type OptimizerProfile,
  type VenueKey,
} from "@/lib/strategy-optimizer";
import { STRATEGY_PRESETS, formatCompactUsd, formatRatePct } from "./types";

interface StrategyBuilderModalProps {
  open: boolean;
  marketData: LiveTestnetOverview | null;
  walletAddress: string | null;
  busy: boolean;
  vaultName: string;
  vaultSymbol: string;
  inputs: Record<VenueKey, string>;
  weights: Record<VenueKey, number>;
  totalAllocationPct: number;
  projectedApy: number | null;
  projectedApr: number | null;
  venueMetrics: Record<VenueKey, LiveVenueMetric>;
  showUnpickedVenues: boolean;
  onToggleUnpickedVenues: () => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onChangeName: (v: string) => void;
  onChangeSymbol: (v: string) => void;
  onChangeInput: (key: VenueKey, value: string) => void;
  onApplyWeights: (name: string, symbol: string, weights: Record<VenueKey, number>) => void;
  onToggleVenue: (key: VenueKey) => void;
}

export function StrategyBuilderModal({
  open,
  marketData,
  walletAddress,
  busy,
  vaultName,
  vaultSymbol,
  inputs,
  weights,
  totalAllocationPct,
  projectedApy,
  projectedApr,
  venueMetrics,
  showUnpickedVenues,
  onToggleUnpickedVenues,
  onClose,
  onSubmit,
  onChangeName,
  onChangeSymbol,
  onChangeInput,
  onApplyWeights,
  onToggleVenue,
}: StrategyBuilderModalProps) {
  const [copiedShare, setCopiedShare] = useState(false);

  if (!open) return null;

  const strategyRisk = assessStrategyRisk(weights, venueMetrics);

  const liveReserveByKey = (tokenKey: string) =>
    marketData?.blendReserves.find((r) => r.tokenKey === tokenKey);

  const allVenueRows: Array<{
    key: VenueKey;
    label: string;
    protocolKey: ProtocolKey;
    tvl: string;
    picked: boolean;
    tip: string;
  }> = [
    {
      key: "blendUsdc",
      label: "Blend · USDC",
      protocolKey: "blend",
      tvl: formatCompactUsd(liveReserveByKey("BLEND_USDC")?.tvlUsd),
      picked: inputs.blendUsdc !== "0",
      tip: `Borrower interest on Blend V2 USDC pool (${formatRatePct(venueMetrics.blendUsdc.aprPct)} base APR). ${assessVenueRisk(venueMetrics.blendUsdc).reason}`,
    },
    {
      key: "blendXlm",
      label: "Blend · XLM",
      protocolKey: "blend",
      tvl: formatCompactUsd(liveReserveByKey("XLM")?.tvlUsd),
      picked: inputs.blendXlm !== "0",
      tip: `Borrower interest on Blend V2 XLM pool (${formatRatePct(venueMetrics.blendXlm.aprPct)} base APR). ${assessVenueRisk(venueMetrics.blendXlm).reason}`,
    },
    {
      key: "blendWeth",
      label: "Blend · wETH",
      protocolKey: "blend",
      tvl: formatCompactUsd(liveReserveByKey("BLEND_WETH")?.tvlUsd),
      picked: inputs.blendWeth !== "0",
      tip: `Borrower interest on Blend V2 wETH pool (${formatRatePct(venueMetrics.blendWeth.aprPct)} base APR). Auto-routed via Soroswap. ${assessVenueRisk(venueMetrics.blendWeth).reason}`,
    },
    {
      key: "blendWbtc",
      label: "Blend · wBTC",
      protocolKey: "blend",
      tvl: formatCompactUsd(liveReserveByKey("BLEND_WBTC")?.tvlUsd),
      picked: inputs.blendWbtc !== "0",
      tip: `Borrower interest on Blend V2 wBTC pool (${formatRatePct(venueMetrics.blendWbtc.aprPct)} base APR). Auto-routed via Soroswap. ${assessVenueRisk(venueMetrics.blendWbtc).reason}`,
    },
    {
      key: "defindexXlm",
      label: "DeFindex · XLM",
      protocolKey: "defindex",
      tvl: "Auto",
      picked: inputs.defindexXlm !== "0",
      tip: `Auto-compounded Blend XLM via DeFindex (${formatRatePct(venueMetrics.defindexXlm.aprPct)} base APR). ${assessVenueRisk(venueMetrics.defindexXlm).reason}`,
    },
    {
      key: "defindexUsdc",
      label: "DeFindex · USDC",
      protocolKey: "defindex",
      tvl: "Auto",
      picked: inputs.defindexUsdc !== "0",
      tip: `Auto-compounded Blend USDC via DeFindex (${formatRatePct(venueMetrics.defindexUsdc.aprPct)} base APR). ${assessVenueRisk(venueMetrics.defindexUsdc).reason}`,
    },
  ];

  const pickedRows = allVenueRows.filter((r) => r.picked);
  const unpickedRows = allVenueRows.filter((r) => !r.picked);

  function handleAutoOptimize(profile: OptimizerProfile) {
    const opt = computeOptimalAllocation(profile, venueMetrics);
    onApplyWeights(opt.name, opt.symbol, opt.weights);
  }

  async function handleCopyShareLink() {
    if (typeof window === "undefined") return;
    const url = buildShareableStrategyUrl({
      origin: window.location.origin,
      name: vaultName,
      symbol: vaultSymbol,
      weights,
    });
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Strategy Builder"
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#090A0D]/45 backdrop-blur-[3px] p-4 sm:p-6 overflow-y-auto"
    >
      <form
        onSubmit={onSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[520px] max-h-[90vh] overflow-y-auto rounded-[24px] bg-white border border-black/[0.08] shadow-[0_32px_70px_-20px_rgba(9,10,13,0.45)] p-6 sm:p-7 space-y-5 my-auto"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#090A0D]" />
            <h3 className="text-[17px] font-bold text-[#090A0D]">Strategy Builder</h3>
            <InfoTip
              align="left"
              text="Auto-optimize by risk tolerance or pick Stellar yield venues manually, set weights to 100%, and deploy your isolated strategy vault."
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyShareLink}
              disabled={totalAllocationPct !== 100}
              title="Copy shareable strategy link"
              className="h-8 px-2.5 rounded-[10px] border border-black/[0.08] inline-flex items-center gap-1.5 text-[12px] font-medium text-[#525560] hover:text-[#090A0D] hover:border-black/25 transition-colors disabled:opacity-40"
            >
              {copiedShare ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                  <span className="text-[#16A34A]">Copied</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Strategy Builder"
              className="h-8 w-8 rounded-[10px] border border-black/[0.08] flex items-center justify-center text-[#525560] hover:text-[#090A0D] hover:border-black/25 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Projected Blended APY + Risk Rating Summary Strip */}
        <div className="rounded-xl bg-[#090A0D] text-white px-4 py-3 flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#9CA1B0]">
              <span>Projected APY</span>
              <InfoTip
                surface="dark"
                align="left"
                text={`Live weighted APY from Stellar pools${projectedApr !== null ? ` (${formatRatePct(projectedApr)} base APR)` : ""}. Updates as you optimize or adjust weights.`}
              />
            </div>
            {strategyRisk && (
              <div className="flex items-center gap-1.5 text-[11.5px] font-mono">
                <span className="text-[#9CA1B0]">Risk:</span>
                <span
                  className={
                    strategyRisk.tier === "Low"
                      ? "text-[#4ADE80] font-semibold"
                      : strategyRisk.tier === "Moderate"
                        ? "text-[#FBBF24] font-semibold"
                        : "text-[#F87171] font-semibold"
                  }
                >
                  {strategyRisk.tier} ({strategyRisk.score}/10)
                </span>
                <InfoTip surface="dark" align="left" text={strategyRisk.reason} />
              </div>
            )}
          </div>
          <div className="text-right font-mono shrink-0">
            {!marketData ? (
              <div className="h-6 w-20 rounded bg-white/15 animate-pulse ml-auto" />
            ) : (
              <div className="text-[22px] font-extrabold leading-tight">
                {formatRatePct(projectedApy)}
              </div>
            )}
          </div>
        </div>

        {/* Live Rate-Driven Smart Optimizer Bar */}
        <div className="rounded-xl bg-[#F8F9FB] border border-black/[0.06] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <div className="inline-flex items-center gap-1.5 text-[#525560] font-medium">
            <span>Auto-Optimize</span>
            <InfoTip
              align="left"
              text="Computes optimal allocations across all 6 venues using live Blend and DeFindex rates weighted by pool utilization and volatility risk."
            />
          </div>
          <div className="flex items-center gap-4">
            {(
              [
                { id: "conservative", label: "Conservative" },
                { id: "balanced", label: "Balanced" },
                { id: "max_yield", label: "Max Yield" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleAutoOptimize(opt.id)}
                className="truss-underline py-0.5 font-semibold text-[#090A0D]"
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Quick Strategy Presets */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-black/[0.06] pb-3.5 text-[12px]">
          {STRATEGY_PRESETS.map((preset) => (
            <div key={preset.symbol} className="inline-flex items-center gap-1">
              <button
                type="button"
                data-active={vaultSymbol === preset.symbol ? "true" : "false"}
                onClick={() =>
                  onApplyWeights(preset.name, preset.symbol, {
                    blendUsdc: preset.blendUsdc,
                    blendXlm: preset.blendXlm,
                    blendWeth: preset.blendWeth,
                    blendWbtc: preset.blendWbtc,
                    defindexXlm: preset.defindexXlm,
                    defindexUsdc: preset.defindexUsdc,
                  })
                }
                className={`truss-underline py-0.5 font-semibold ${
                  vaultSymbol === preset.symbol
                    ? "text-[#090A0D]"
                    : "text-[#525560] hover:text-[#090A0D]"
                }`}
              >
                {preset.name}
              </button>
              <InfoTip align="center" text={preset.summary} />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5 text-[12px] font-medium text-[#525560]">
            <div>Strategy Name</div>
            <input
              type="text"
              value={vaultName}
              onChange={(e) => onChangeName(e.target.value)}
              className="w-full rounded-[10px] border border-black/[0.12] bg-[#FAFAFC] px-3.5 py-2 text-[13px] text-[#090A0D] focus:border-[#090A0D] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="space-y-1.5 text-[12px] font-medium text-[#525560]">
            <div>Symbol</div>
            <input
              type="text"
              maxLength={8}
              value={vaultSymbol}
              onChange={(e) => onChangeSymbol(e.target.value)}
              className="w-full rounded-[10px] border border-black/[0.12] bg-[#FAFAFC] px-3.5 py-2 text-[13px] font-mono text-[#090A0D] focus:border-[#090A0D] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Visual Monochrome Allocation Bar */}
        <div className="space-y-2">
          <div className="h-2 w-full rounded-md bg-[#E8EBF2] overflow-hidden flex">
            {(
              [
                { pct: weights.blendUsdc, cls: "bg-[#090A0D]" },
                { pct: weights.blendXlm, cls: "bg-[#2C2F38]" },
                { pct: weights.blendWeth, cls: "bg-[#525560]" },
                { pct: weights.blendWbtc, cls: "bg-[#767A87]" },
                { pct: weights.defindexXlm, cls: "bg-[#9CA1B0]" },
                { pct: weights.defindexUsdc, cls: "bg-[#C2C6D2]" },
              ] as const
            ).map((seg, i) => (
              <div
                key={i}
                style={{ width: `${Math.max(0, Math.min(100, seg.pct))}%` }}
                className={`${seg.cls} transition-all`}
              />
            ))}
          </div>
          <div className="flex items-center justify-between text-[11.5px] font-mono">
            <span className="text-[#767A87]">Allocation</span>
            <span
              className={
                totalAllocationPct === 100
                  ? "font-bold text-[#090A0D]"
                  : "font-bold text-[#DC2626]"
              }
            >
              {totalAllocationPct}% / 100%
            </span>
          </div>
        </div>

        {/* Active Picked Venues + Collapsed Unpicked Drawer */}
        <div className="space-y-2.5">
          <div className="space-y-2">
            {pickedRows.map((row) => {
              const metric = venueMetrics[row.key];
              const risk = assessVenueRisk(metric);
              return (
                <div
                  key={row.key}
                  className="truss-venue-promote rounded-xl border border-black/[0.12] bg-[#F8F9FB] px-3 py-2.5 flex items-center justify-between gap-2.5 transition-all duration-300"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => onToggleVenue(row.key)}
                      disabled={pickedRows.length <= 1}
                      title={`Remove ${row.label}`}
                      className="h-7 w-7 shrink-0 rounded-[8px] flex items-center justify-center border bg-[#090A0D] border-[#090A0D] text-white hover:bg-[#1E2028] transition-colors disabled:opacity-35"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <ProtocolLogo protocol={row.protocolKey} size={26} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="text-[12.5px] font-semibold text-[#090A0D] truncate">
                          {row.label}
                        </span>
                        <InfoTip align="left" text={row.tip} />
                      </div>
                      <div className="text-[11px] font-mono text-[#646875]">
                        {formatRatePct(metric.apyPct)} · {row.tvl} ·{" "}
                        <span
                          className={
                            risk.tier === "Low"
                              ? "text-[#15803D]"
                              : risk.tier === "Moderate"
                                ? "text-[#B45309]"
                                : "text-[#DC2626]"
                          }
                        >
                          {risk.tier === "Moderate" ? "Mod" : risk.tier}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeInput(
                          row.key,
                          String(Math.max(0, 100 - (totalAllocationPct - weights[row.key])))
                        )
                      }
                      className="text-[10.5px] font-mono font-bold uppercase text-[#646875] hover:text-[#090A0D]"
                      title="Fill remaining percentage to reach 100%"
                    >
                      Max
                    </button>
                    <div className="relative flex items-center">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={1}
                        value={inputs[row.key]}
                        onChange={(e) => onChangeInput(row.key, e.target.value)}
                        className="w-[70px] rounded-[10px] border border-black/[0.12] bg-white pl-2.5 pr-6 py-1.5 text-right text-[13px] font-mono font-bold text-[#090A0D] focus:border-[#090A0D] focus:outline-none"
                      />
                      <span className="pointer-events-none absolute right-2 text-[12px] font-mono text-[#767A87]">
                        %
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {unpickedRows.length > 0 && (
            <div className="rounded-xl border border-black/[0.08] bg-[#FAFAFC] overflow-hidden transition-all duration-300">
              <button
                type="button"
                onClick={onToggleUnpickedVenues}
                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-[12px] font-semibold text-[#525560] hover:text-[#090A0D] transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-6 w-6 rounded-[7px] border border-black/[0.12] bg-white flex items-center justify-center text-[#090A0D] shrink-0">
                    <Plus className="w-3.5 h-3.5" />
                  </span>
                  <span>Add more venues</span>
                  <span className="font-mono text-[11px] text-[#767A87]">
                    ({unpickedRows.length})
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center -space-x-1.5">
                    {unpickedRows.slice(0, 4).map((u) => (
                      <div
                        key={u.key}
                        className="rounded-[6px] ring-1 ring-white overflow-hidden"
                      >
                        <ProtocolLogo protocol={u.protocolKey} size={18} />
                      </div>
                    ))}
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-[#767A87] transition-transform duration-300 ${
                      showUnpickedVenues ? "rotate-180 text-[#090A0D]" : ""
                    }`}
                  />
                </div>
              </button>

              <div
                className={`grid transition-all duration-300 ease-out ${
                  showUnpickedVenues
                    ? "grid-rows-[1fr] opacity-100"
                    : "grid-rows-[0fr] opacity-0"
                }`}
              >
                <div className="overflow-hidden">
                  <div className="px-2.5 pb-2.5 pt-1 space-y-1.5 border-t border-black/[0.06]">
                    {unpickedRows.map((row) => {
                      const metric = venueMetrics[row.key];
                      const risk = assessVenueRisk(metric);
                      return (
                        <div
                          key={row.key}
                          className="truss-venue-demote rounded-[10px] border border-black/[0.06] bg-white px-2.5 py-2 flex items-center justify-between gap-2.5 hover:border-black/[0.16] transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => onToggleVenue(row.key)}
                              title={`Add ${row.label}`}
                              className="h-7 w-7 shrink-0 rounded-[8px] flex items-center justify-center border border-black/[0.14] bg-white text-[#090A0D] hover:bg-[#090A0D] hover:text-white transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            <ProtocolLogo protocol={row.protocolKey} size={24} />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1">
                                <span className="text-[12.5px] font-semibold text-[#090A0D] truncate">
                                  {row.label}
                                </span>
                                <InfoTip align="left" text={row.tip} />
                              </div>
                              <div className="text-[11px] font-mono text-[#646875]">
                                {formatRatePct(metric.apyPct)} · {row.tvl} ·{" "}
                                <span
                                  className={
                                    risk.tier === "Low"
                                      ? "text-[#15803D]"
                                      : risk.tier === "Moderate"
                                        ? "text-[#B45309]"
                                        : "text-[#DC2626]"
                                  }
                                >
                                  {risk.tier === "Moderate" ? "Mod" : risk.tier}
                                </span>
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onToggleVenue(row.key)}
                            className="truss-underline text-[11.5px] font-semibold text-[#090A0D] shrink-0"
                          >
                            Add
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={!walletAddress || busy || totalAllocationPct !== 100}
          className="truss-btn-primary w-full inline-flex items-center justify-center gap-2 bg-[#090A0D] px-5 py-3 text-[13.5px] font-semibold text-white hover:bg-[#1E2028] disabled:opacity-45"
        >
          <Plus className="w-4 h-4" />
          <span>
            {!walletAddress
              ? "Connect Wallet First"
              : totalAllocationPct !== 100
                ? `Adjust Weights to 100% (${totalAllocationPct}%)`
                : "Create Strategy Vault"}
          </span>
        </button>
      </form>
    </div>
  );
}
