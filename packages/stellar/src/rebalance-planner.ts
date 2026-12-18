import { Address, Contract, Keypair, TransactionBuilder, scValToNative } from "@stellar/stellar-sdk";
import { Server } from "@stellar/stellar-sdk/rpc";
import {
  DEFAULT_TESTNET_RPC_URL,
  STELLAR_TESTNET_PASSPHRASE,
  VERIFIED_TESTNET_TOKENS,
} from "./constants.js";
import { assertTestnetRpc } from "./guard.js";
import { fetchLiveDeployedVaultSnapshot, fetchLiveReflectorPrices } from "./live-reader.js";

export interface RebalanceLeg {
  allocIndex: number;
  adapter: string;
  venue: string;
  asset: string;
  assetLabel: string;
  protocolLabel: string;
  targetBps: number;
  actualBps: number;
  driftBps: number;
  currentDeployedAmount: string;
  currentValueUsd1e14: string;
  targetValueUsd1e14: string;
  deltaValueUsd1e14: string;
  action: "DEPOSIT" | "WITHDRAW" | "HOLD";
  estimatedAssetDelta: string;
}

export interface RebalancePlan {
  vaultContractId: string;
  totalNavUsd1e14: string;
  totalNavUsdFormatted: string;
  lockedShares: string;
  canRebalance: boolean;
  blockedReason: string | null;
  maxDriftBps: number;
  legs: RebalanceLeg[];
  generatedAt: string;
}

function makeDummyAccount() {
  const pub = Keypair.random().publicKey();
  return {
    accountId: () => pub,
    sequenceNumber: () => "0",
    incrementSequenceNumber: () => {},
  };
}

async function simRead<T>(server: Server, contractId: string, method: string): Promise<T> {
  const tx = new TransactionBuilder(makeDummyAccount(), {
    fee: "100",
    networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
  })
    .addOperation(new Contract(contractId).call(method))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if ("error" in sim && sim.error) {
    throw new Error(`Rebalance read error on ${contractId}.${method}: ${sim.error}`);
  }
  if (!("result" in sim) || !sim.result?.retval) {
    throw new Error(`Empty return from ${contractId}.${method}`);
  }
  return scValToNative(sim.result.retval) as T;
}

/**
 * Computes a deterministic live rebalance execution plan for any deployed TRUSS strategy vault
 * directly from live Stellar Testnet positions and live Reflector SEP-40 prices.
 */
export async function buildLiveRebalancePlan(
  vaultContractId: string,
  rpcUrl: string = DEFAULT_TESTNET_RPC_URL,
  driftThresholdBps: number = 100
): Promise<RebalancePlan> {
  await assertTestnetRpc(rpcUrl);
  const server = new Server(rpcUrl);

  const [snapshot, lockedSharesRaw, oracles] = await Promise.all([
    fetchLiveDeployedVaultSnapshot(rpcUrl, vaultContractId),
    simRead<bigint>(server, vaultContractId, "locked_shares"),
    fetchLiveReflectorPrices(rpcUrl, ["XLM", "USDC", "BTC", "ETH"]),
  ]);

  const lockedShares = BigInt(lockedSharesRaw);
  const totalNav = BigInt(snapshot.navUsd1e14);

  const tokenByContract = new Map(
    Object.values(VERIFIED_TESTNET_TOKENS).map((t) => [t.contractId, t])
  );
  const oracleBySymbol = new Map(oracles.map((o) => [o.symbol, BigInt(o.priceRaw)]));

  let maxDriftBps = 0;
  const legs: RebalanceLeg[] = snapshot.positions.map((pos, idx) => {
    const tok = tokenByContract.get(pos.asset);
    const decimals = tok?.decimals ?? 7;
    const scale = 10n ** BigInt(decimals);
    const price1e14 = oracleBySymbol.get(tok?.reflectorSymbol ?? "") ?? 0n;

    const deployed = BigInt(pos.deployedAmount);
    const currentUsd = price1e14 > 0n ? (deployed * price1e14) / scale : 0n;
    const targetUsd = (totalNav * BigInt(pos.targetBps)) / 10_000n;
    const deltaUsd = targetUsd - currentUsd;

    const actualBps = totalNav > 0n ? Number((currentUsd * 10_000n) / totalNav) : 0;
    const driftBps = actualBps - pos.targetBps;
    if (Math.abs(driftBps) > maxDriftBps) {
      maxDriftBps = Math.abs(driftBps);
    }

    let action: "DEPOSIT" | "WITHDRAW" | "HOLD" = "HOLD";
    if (Math.abs(driftBps) >= driftThresholdBps) {
      action = deltaUsd > 0n ? "DEPOSIT" : "WITHDRAW";
    }

    const absDeltaUsd = deltaUsd < 0n ? -deltaUsd : deltaUsd;
    const estAssetDelta = price1e14 > 0n ? (absDeltaUsd * scale) / price1e14 : 0n;

    return {
      allocIndex: idx,
      adapter: pos.adapter,
      venue: pos.venue,
      asset: pos.asset,
      assetLabel: pos.assetLabel,
      protocolLabel: pos.protocolLabel,
      targetBps: pos.targetBps,
      actualBps,
      driftBps,
      currentDeployedAmount: deployed.toString(),
      currentValueUsd1e14: currentUsd.toString(),
      targetValueUsd1e14: targetUsd.toString(),
      deltaValueUsd1e14: deltaUsd.toString(),
      action,
      estimatedAssetDelta: estAssetDelta.toString(),
    };
  });

  const canRebalance = lockedShares === 0n;
  const blockedReason = canRebalance
    ? null
    : "Strategy shares are currently locked as TRSS collateral. Repay debt and release collateral before rebalancing assets.";

  return {
    vaultContractId,
    totalNavUsd1e14: totalNav.toString(),
    totalNavUsdFormatted: snapshot.navUsdFormatted,
    lockedShares: lockedShares.toString(),
    canRebalance,
    blockedReason,
    maxDriftBps,
    legs,
    generatedAt: new Date().toISOString(),
  };
}
