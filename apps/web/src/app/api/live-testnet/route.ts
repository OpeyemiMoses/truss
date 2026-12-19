import { NextResponse } from "next/server";
import {
  DEFAULT_TESTNET_RPC_URL,
  STELLAR_TESTNET_NETWORK,
  STELLAR_TESTNET_PASSPHRASE,
  assertTestnetConfig,
  fetchLiveTestnetOverview,
} from "@truss/stellar";
import { buildOnChainOracleConsensus } from "@/lib/oracle-consensus";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function withRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let i = 1; i <= attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (i < attempts) {
        await new Promise((r) => setTimeout(r, 450 * i));
      }
    }
  }
  throw lastErr;
}

export async function GET() {
  try {
    const cfg = assertTestnetConfig({
      network: process.env.NEXT_PUBLIC_STELLAR_NETWORK ?? STELLAR_TESTNET_NETWORK,
      passphrase:
        process.env.NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE ?? STELLAR_TESTNET_PASSPHRASE,
      rpcUrl: process.env.NEXT_PUBLIC_STELLAR_RPC_URL ?? DEFAULT_TESTNET_RPC_URL,
    });

    const overview = await withRetry(() => fetchLiveTestnetOverview(cfg.rpcUrl), 3);
    const oracleConsensus = await buildOnChainOracleConsensus(overview, cfg.rpcUrl);

    return NextResponse.json({
      ...overview,
      oracleConsensus,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "LIVE_TESTNET_FETCH_FAILED",
        message: err instanceof Error ? err.message : "Failed to fetch live Stellar Testnet data",
      },
      { status: 502 }
    );
  }
}
