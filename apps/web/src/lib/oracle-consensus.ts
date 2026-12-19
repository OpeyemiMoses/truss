import { Account, Contract, Keypair, TransactionBuilder, scValToNative, xdr } from "@stellar/stellar-sdk";
import { Server } from "@stellar/stellar-sdk/rpc";
import {
  DEFAULT_TESTNET_RPC_URL,
  STELLAR_TESTNET_PASSPHRASE,
  VERIFIED_TESTNET_PROTOCOLS,
  VERIFIED_TESTNET_TOKENS,
  type LiveTestnetOverview,
} from "@truss/stellar";

export type OracleSymbol = "XLM" | "USDC" | "BTC" | "ETH";

export interface OraclePairConsensus {
  symbol: OracleSymbol;
  spotUsd: number | null;
  twap30mUsd: number | null;
  roundsSampled: number;
  twapSpreadPct: number | null;
  twapSpreadBps: number | null;
  dexSpotUsd: number | null;
  dexSpreadPct: number | null;
  status: "aligned" | "volatile" | "unavailable";
}

export interface OnChainOracleConsensus {
  settlementOracle: "Reflector SEP-40 (On-Chain)";
  secondaryCheck: "Reflector 30m TWAP + Soroswap AMM";
  maxTwapDeviationPct: number;
  status: "healthy" | "warning" | "stale";
  maxObservedTwapSpreadPct: number | null;
  maxObservedTwapSpreadBps: number | null;
  trssPegUsd: number | null;
  trssPegSpreadBps: number | null;
  checkedAt: string;
  pairs: Record<OracleSymbol, OraclePairConsensus>;
}

const MAX_TWAP_DEVIATION_PCT = 2.5;
const SYMBOLS: OracleSymbol[] = ["XLM", "USDC", "BTC", "ETH"];

async function fetchReflectorTwap30m(
  server: Server,
  symbol: OracleSymbol
): Promise<{ twapUsd: number | null; rounds: number }> {
  try {
    const ref = new Contract(VERIFIED_TESTNET_PROTOCOLS.reflector.cexDexUsd);
    const dummy = new Account(Keypair.random().publicKey(), "0");
    const assetScVal = xdr.ScVal.scvVec([
      xdr.ScVal.scvSymbol("Other"),
      xdr.ScVal.scvSymbol(symbol),
    ]);
    const tx = new TransactionBuilder(dummy, {
      fee: "100",
      networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
    })
      .addOperation(ref.call("prices", assetScVal, xdr.ScVal.scvU32(6)))
      .setTimeout(30)
      .build();

    const sim = await server.simulateTransaction(tx);
    if (!("result" in sim) || !sim.result) {
      return { twapUsd: null, rounds: 0 };
    }
    const raw = scValToNative(sim.result.retval) as Array<{ price: bigint | string | number }>;
    if (!Array.isArray(raw) || raw.length === 0) {
      return { twapUsd: null, rounds: 0 };
    }
    const nums = raw
      .map((item) => Number(item.price) / 1e14)
      .filter((n) => Number.isFinite(n) && n > 0);
    if (nums.length === 0) return { twapUsd: null, rounds: 0 };
    const avg = nums.reduce((acc, v) => acc + v, 0) / nums.length;
    return { twapUsd: avg, rounds: nums.length };
  } catch {
    return { twapUsd: null, rounds: 0 };
  }
}

export async function buildOnChainOracleConsensus(
  overview: LiveTestnetOverview,
  rpcUrl: string = DEFAULT_TESTNET_RPC_URL
): Promise<OnChainOracleConsensus> {
  const checkedAt = new Date().toISOString();
  const server = new Server(rpcUrl);
  const bySymbol = new Map(overview.oracles.map((o) => [o.symbol, o]));

  const twapResults = await Promise.all(
    SYMBOLS.map(async (sym) => [sym, await fetchReflectorTwap30m(server, sym)] as const)
  );
  const twapMap = new Map(twapResults);

  // Extract Soroswap AMM implied XLM/USD spot from XLM/BLEND_USDC pair if available
  const xlmUsdcPair = (overview.soroswapPairs ?? []).find(
    (p) => p.pairContractId === VERIFIED_TESTNET_PROTOCOLS.soroswap.pairs.xlmBlendUsdc
  );
  let dexXlmUsd: number | null = null;
  const usdcSpot = Number(bySymbol.get("USDC")?.priceUsd ?? 1);
  if (xlmUsdcPair) {
    const r0 = Number(xlmUsdcPair.reserve0);
    const r1 = Number(xlmUsdcPair.reserve1);
    if (r0 > 0 && r1 > 0) {
      if (xlmUsdcPair.token0 === VERIFIED_TESTNET_TOKENS.XLM.contractId) {
        dexXlmUsd = (r1 / r0) * usdcSpot;
      } else {
        dexXlmUsd = (r0 / r1) * usdcSpot;
      }
    }
  }

  const pairs = {} as Record<OracleSymbol, OraclePairConsensus>;
  const coreSpreads: number[] = [];

  for (const sym of SYMBOLS) {
    const quote = bySymbol.get(sym);
    const spotUsd = quote ? Number(quote.priceUsd) : null;
    const twap = twapMap.get(sym);
    const twap30mUsd = twap?.twapUsd ?? null;
    const roundsSampled = twap?.rounds ?? 0;

    let twapSpreadPct: number | null = null;
    let twapSpreadBps: number | null = null;
    if (spotUsd !== null && spotUsd > 0 && twap30mUsd !== null && twap30mUsd > 0) {
      twapSpreadPct = Number(((Math.abs(spotUsd - twap30mUsd) / twap30mUsd) * 100).toFixed(3));
      twapSpreadBps = Math.round(twapSpreadPct * 100);
      coreSpreads.push(twapSpreadPct);
    }

    const dexSpotUsd = sym === "XLM" ? dexXlmUsd : null;
    const dexSpreadPct =
      dexSpotUsd !== null && spotUsd !== null && spotUsd > 0
        ? Number(((Math.abs(dexSpotUsd - spotUsd) / spotUsd) * 100).toFixed(2))
        : null;

    const status: OraclePairConsensus["status"] =
      twapSpreadPct === null
        ? "unavailable"
        : twapSpreadPct <= MAX_TWAP_DEVIATION_PCT
          ? "aligned"
          : "volatile";

    pairs[sym] = {
      symbol: sym,
      spotUsd,
      twap30mUsd: twap30mUsd !== null ? Number(twap30mUsd.toFixed(6)) : null,
      roundsSampled,
      twapSpreadPct,
      twapSpreadBps,
      dexSpotUsd: dexSpotUsd !== null ? Number(dexSpotUsd.toFixed(6)) : null,
      dexSpreadPct,
      status,
    };
  }

  const maxAge =
    overview.oracles.length > 0
      ? Math.max(...overview.oracles.map((o) => o.ageSeconds))
      : null;
  const maxObservedTwapSpreadPct = coreSpreads.length > 0 ? Math.max(...coreSpreads) : null;
  const maxObservedTwapSpreadBps =
    maxObservedTwapSpreadPct !== null ? Math.round(maxObservedTwapSpreadPct * 100) : null;

  const trssUsdcPeg = (overview.trssProtocol?.pegMarkets ?? []).find((m) =>
    m.quoteSymbol.includes("USDC")
  );
  const trssPegUsd = trssUsdcPeg ? Number(trssUsdcPeg.spotPriceUsd) : null;
  const trssPegSpreadBps =
    trssPegUsd !== null && Number.isFinite(trssPegUsd)
      ? Math.round(Math.abs(trssPegUsd - 1) * 10_000)
      : null;

  const status: OnChainOracleConsensus["status"] =
    maxAge !== null && maxAge > 900
      ? "stale"
      : maxObservedTwapSpreadPct !== null && maxObservedTwapSpreadPct > MAX_TWAP_DEVIATION_PCT
        ? "warning"
        : "healthy";

  return {
    settlementOracle: "Reflector SEP-40 (On-Chain)",
    secondaryCheck: "Reflector 30m TWAP + Soroswap AMM",
    maxTwapDeviationPct: MAX_TWAP_DEVIATION_PCT,
    status,
    maxObservedTwapSpreadPct,
    maxObservedTwapSpreadBps,
    trssPegUsd,
    trssPegSpreadBps,
    checkedAt,
    pairs,
  };
}
