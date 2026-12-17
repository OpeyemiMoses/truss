import { NextResponse } from "next/server";
import {
  DEFAULT_TESTNET_RPC_URL,
  STELLAR_TESTNET_NETWORK,
  STELLAR_TESTNET_PASSPHRASE,
  assertTestnetConfig,
  fetchLiveTestnetOverview,
} from "@truss/stellar";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const cfg = assertTestnetConfig({
      network: process.env.NEXT_PUBLIC_STELLAR_NETWORK ?? STELLAR_TESTNET_NETWORK,
      passphrase:
        process.env.NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE ?? STELLAR_TESTNET_PASSPHRASE,
      rpcUrl: process.env.NEXT_PUBLIC_STELLAR_RPC_URL ?? DEFAULT_TESTNET_RPC_URL,
    });

    const overview = await fetchLiveTestnetOverview(cfg.rpcUrl);
    return NextResponse.json(overview);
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
