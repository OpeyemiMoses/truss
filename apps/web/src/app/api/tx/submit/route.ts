import { NextResponse } from "next/server";
import {
  DEFAULT_TESTNET_RPC_URL,
  STELLAR_TESTNET_NETWORK,
  STELLAR_TESTNET_PASSPHRASE,
  assertTestnetConfig,
  submitSignedTestnetTx,
} from "@truss/stellar";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const cfg = assertTestnetConfig({
      network: process.env.NEXT_PUBLIC_STELLAR_NETWORK ?? STELLAR_TESTNET_NETWORK,
      passphrase:
        process.env.NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE ?? STELLAR_TESTNET_PASSPHRASE,
      rpcUrl: process.env.NEXT_PUBLIC_STELLAR_RPC_URL ?? DEFAULT_TESTNET_RPC_URL,
    });

    const body = (await request.json()) as { signedXdr?: string };
    if (!body.signedXdr) {
      return NextResponse.json(
        { error: "MISSING_SIGNED_XDR", message: "signedXdr is required." },
        { status: 400 }
      );
    }

    const submitted = await submitSignedTestnetTx(body.signedXdr, cfg.rpcUrl);
    return NextResponse.json(submitted);
  } catch (err) {
    return NextResponse.json(
      {
        error: "TX_SUBMIT_FAILED",
        message: err instanceof Error ? err.message : "Transaction submission failed.",
      },
      { status: 400 }
    );
  }
}
