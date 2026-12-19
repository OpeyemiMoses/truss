import { NextResponse } from "next/server";
import { Address, Contract, Keypair, StrKey, TransactionBuilder, scValToNative } from "@stellar/stellar-sdk";
import { Server } from "@stellar/stellar-sdk/rpc";
import {
  DEFAULT_TESTNET_RPC_URL,
  DEPLOYED_TRUSS_TESTNET_CONTRACTS,
  STELLAR_TESTNET_NETWORK,
  STELLAR_TESTNET_PASSPHRASE,
  assertTestnetConfig,
} from "@truss/stellar";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function dummySource() {
  const pub = Keypair.random().publicKey();
  return {
    accountId: () => pub,
    sequenceNumber: () => "0",
    incrementSequenceNumber: () => {},
  };
}

async function simRead<T>(
  server: Server,
  contractId: string,
  method: string,
  args: ReturnType<Address["toScVal"]>[] = []
): Promise<T> {
  const tx = new TransactionBuilder(dummySource(), {
    fee: "100",
    networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
  })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if ("error" in sim && sim.error) {
    throw new Error(sim.error);
  }
  if (!("result" in sim) || !sim.result?.retval) {
    throw new Error("Empty simulation result");
  }
  return scValToNative(sim.result.retval) as T;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const owner = (searchParams.get("owner") ?? "").trim();
  const vault = (searchParams.get("vault") ?? "").trim();

  if (!StrKey.isValidEd25519PublicKey(owner)) {
    return NextResponse.json(
      { error: "INVALID_OWNER", message: "Enter a valid Stellar account address (G...)." },
      { status: 400 }
    );
  }
  if (!StrKey.isValidContract(vault)) {
    return NextResponse.json(
      { error: "INVALID_VAULT", message: "Enter a valid Soroban vault contract ID (C...)." },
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

    const server = new Server(cfg.rpcUrl);
    const ownerArg = new Address(owner).toScVal();
    const vaultArg = new Address(vault).toScVal();

    const [isValidVault, vaultName, vaultSymbol, rawHealth] = await Promise.all([
      simRead<boolean>(server, DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussFactory, "is_valid_vault", [
        vaultArg,
      ]).catch(() => false),
      simRead<string>(server, vault, "name").catch(() => "Strategy Vault"),
      simRead<string>(server, vault, "symbol").catch(() => "VAULT"),
      simRead<{
        locked_shares: bigint;
        collateral_value_trss: bigint;
        borrow_capacity_trss: bigint;
        principal_debt: bigint;
        accrued_interest: bigint;
        total_debt: bigint;
        health_factor_1e7: bigint;
        liquidatable: boolean;
      }>(server, DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssCdp, "position_health", [
        ownerArg,
        vaultArg,
      ]),
    ]);

    const lockedShares = BigInt(rawHealth.locked_shares);
    const totalDebt = BigInt(rawHealth.total_debt);
    const collateralTrss = BigInt(rawHealth.collateral_value_trss);
    const capacityTrss = BigInt(rawHealth.borrow_capacity_trss);
    const hfNum = Number(rawHealth.health_factor_1e7) / 1e7;

    return NextResponse.json({
      owner,
      vault,
      vaultName: String(vaultName),
      vaultSymbol: String(vaultSymbol),
      isValidVault: Boolean(isValidVault),
      lockedShares: (Number(lockedShares) / 1e7).toFixed(4),
      lockedSharesRaw: lockedShares.toString(),
      collateralValueUsd: (Number(collateralTrss) / 1e7).toFixed(2),
      borrowCapacityTrss: (Number(capacityTrss) / 1e7).toFixed(2),
      principalDebt: (Number(rawHealth.principal_debt) / 1e7).toFixed(2),
      accruedInterest: (Number(rawHealth.accrued_interest) / 1e7).toFixed(4),
      totalDebt: (Number(totalDebt) / 1e7).toFixed(2),
      totalDebtRaw: totalDebt.toString(),
      healthFactor: totalDebt > 0n ? hfNum.toFixed(2) : null,
      liquidatable: Boolean(rawHealth.liquidatable),
      checkedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "CDP_INSPECT_FAILED",
        message:
          err instanceof Error
            ? err.message
            : "Could not inspect this vault position on Stellar Testnet.",
      },
      { status: 400 }
    );
  }
}
