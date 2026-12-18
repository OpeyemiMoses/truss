import { Contract, Keypair, TransactionBuilder, scValToNative } from "@stellar/stellar-sdk";
import { Server } from "@stellar/stellar-sdk/rpc";
import {
  DEPLOYED_TRUSS_TESTNET_CONTRACTS,
  STELLAR_TESTNET_PASSPHRASE,
  fetchLiveReflectorPrices,
  fetchLiveTrssProtocolSnapshot,
} from "@truss/stellar";

export interface ProtocolRiskMonitorStatus {
  network: "TESTNET";
  checkedAt: string;
  coreState: {
    coreContractId: string;
    adminAddress: string;
    globalPaused: boolean;
    borrowPaused: boolean;
    maxOracleStalenessSecs: number;
  };
  oracleHealth: Array<{
    symbol: string;
    priceUsd: string;
    ageSeconds: number;
    maxStalenessSecs: number;
    status: "FRESH" | "WARNING" | "STALE";
  }>;
  pegHealth: Array<{
    label: string;
    pairContractId: string;
    spotPriceUsd: string;
    deviationBps: number;
    status: "ON_PEG" | "DRIFT_WARNING" | "DEPEG_ALERT";
  }>;
  protocolTotals: {
    trssTotalSupply: string;
    totalDebt: string;
    badDebt: string;
    reserveXlmBalance: string;
    reserveBlendUsdcBalance: string;
  };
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
    throw new Error(`Monitor sim error on ${contractId}.${method}: ${sim.error}`);
  }
  if (!("result" in sim) || !sim.result?.retval) {
    throw new Error(`Empty return from ${contractId}.${method}`);
  }
  return scValToNative(sim.result.retval) as T;
}

export async function fetchProtocolRiskMonitorStatus(
  rpcUrl: string
): Promise<ProtocolRiskMonitorStatus> {
  const server = new Server(rpcUrl);
  const coreId = DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussCore;

  const [adminAddress, globalPaused, borrowPaused, maxStalenessSecs, oracles] = await Promise.all([
    simRead<string>(server, coreId, "admin"),
    simRead<boolean>(server, coreId, "is_global_paused"),
    simRead<boolean>(server, coreId, "is_borrow_paused"),
    simRead<bigint>(server, coreId, "max_staleness_secs"),
    fetchLiveReflectorPrices(rpcUrl, ["XLM", "USDC", "BTC", "ETH"]),
  ]);

  const maxStale = Number(maxStalenessSecs);
  const trssSnap = await fetchLiveTrssProtocolSnapshot(rpcUrl, oracles);

  const oracleHealth = oracles.map((o) => {
    let status: "FRESH" | "WARNING" | "STALE" = "FRESH";
    if (o.ageSeconds > maxStale) status = "STALE";
    else if (o.ageSeconds > maxStale * 0.7) status = "WARNING";
    return {
      symbol: o.symbol,
      priceUsd: o.priceUsd,
      ageSeconds: o.ageSeconds,
      maxStalenessSecs: maxStale,
      status,
    };
  });

  const pegHealth = trssSnap.pegMarkets.map((m) => {
    const absDev = Math.abs(m.deviationBps);
    let status: "ON_PEG" | "DRIFT_WARNING" | "DEPEG_ALERT" = "ON_PEG";
    if (absDev > 1000) status = "DEPEG_ALERT";
    else if (absDev > 300) status = "DRIFT_WARNING";
    return {
      label: m.label,
      pairContractId: m.pairContractId,
      spotPriceUsd: m.spotPriceUsd,
      deviationBps: m.deviationBps,
      status,
    };
  });

  return {
    network: "TESTNET",
    checkedAt: new Date().toISOString(),
    coreState: {
      coreContractId: coreId,
      adminAddress: String(adminAddress),
      globalPaused: Boolean(globalPaused),
      borrowPaused: Boolean(borrowPaused),
      maxOracleStalenessSecs: maxStale,
    },
    oracleHealth,
    pegHealth,
    protocolTotals: {
      trssTotalSupply: trssSnap.trssTotalSupply,
      totalDebt: trssSnap.totalDebt,
      badDebt: trssSnap.badDebt,
      reserveXlmBalance: trssSnap.reserveXlmBalance,
      reserveBlendUsdcBalance: trssSnap.reserveBlendUsdcBalance,
    },
  };
}
