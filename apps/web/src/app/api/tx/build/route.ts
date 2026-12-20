import { NextResponse } from "next/server";
import {
  DEFAULT_TESTNET_RPC_URL,
  STELLAR_TESTNET_NETWORK,
  STELLAR_TESTNET_PASSPHRASE,
  assertTestnetConfig,
  buildSimulatedTestnetTx,
  type TrussTxAction,
} from "@truss/stellar";
import { formatFriendlyError } from "@/lib/format-error";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  let actionType: string | undefined;
  try {
    const cfg = assertTestnetConfig({
      network: process.env.NEXT_PUBLIC_STELLAR_NETWORK ?? STELLAR_TESTNET_NETWORK,
      passphrase:
        process.env.NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE ?? STELLAR_TESTNET_PASSPHRASE,
      rpcUrl: process.env.NEXT_PUBLIC_STELLAR_RPC_URL ?? DEFAULT_TESTNET_RPC_URL,
    });

    const action = (await request.json()) as TrussTxAction;
    actionType = action?.type;
    const built = await buildSimulatedTestnetTx(action, cfg.rpcUrl);
    return NextResponse.json(built);
  } catch (err) {
    return NextResponse.json(
      {
        error: "TX_BUILD_FAILED",
        message: formatFriendlyError(err, actionType),
      },
      { status: 400 }
    );
  }
}
