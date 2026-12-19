import { NextResponse } from "next/server";
import {
  DEFAULT_TESTNET_RPC_URL,
  STELLAR_TESTNET_NETWORK,
  STELLAR_TESTNET_PASSPHRASE,
  assertTestnetConfig,
  quoteLiveSoroswapSwap,
} from "@truss/stellar";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const tokenIn = searchParams.get("tokenIn") ?? "";
  const tokenOut = searchParams.get("tokenOut") ?? "";
  const amountIn = searchParams.get("amountIn") ?? "";

  if (!tokenIn || !tokenOut || !amountIn) {
    return NextResponse.json(
      { error: "MISSING_PARAMS", message: "tokenIn, tokenOut, and amountIn are required." },
      { status: 400 }
    );
  }

  try {
    const cfg = assertTestnetConfig({
      network: process.env.NEXT_PUBLIC_STELLAR_NETWORK ?? STELLAR_TESTNET_NETWORK,
      passphrase:
        process.env.NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE ?? STELLAR_TESTNET_PASSPHRASE,
      rpcUrl: process.env.NEXT_PUBLIC_STELLAR_RPC_URL ?? DEFAULT_TESTNET_RPC_URL,
    });

    const quote = await quoteLiveSoroswapSwap({
      tokenIn,
      tokenOut,
      amountIn,
      slippageBps: 100,
      rpcUrl: cfg.rpcUrl,
    });
    return NextResponse.json({
      ...quote,
      hopCount: Math.max(1, quote.path.length - 1),
      pathLabels: quote.routeLabels,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "QUOTE_FAILED",
        message: err instanceof Error ? err.message : "Unable to calculate swap quote.",
      },
      { status: 400 }
    );
  }
}
