import crypto from "node:crypto";
import Fastify from "fastify";
import cors from "@fastify/cors";
import {
  DEFAULT_TESTNET_EXPLORER_BASE_URL,
  DEFAULT_TESTNET_RPC_URL,
  DEPLOYED_TRUSS_TESTNET_CONTRACTS,
  STELLAR_TESTNET_NETWORK,
  STELLAR_TESTNET_PASSPHRASE,
  VERIFIED_TESTNET_PROTOCOLS,
  VERIFIED_TESTNET_TOKENS,
  assertTestnetConfig,
  assertTestnetRpc,
  buildLiveRebalancePlan,
  buildSimulatedTestnetTx,
  fetchLiveTestnetOverview,
  fetchWalletPortfolio,
  quoteLiveSoroswapSwap,
  submitSignedTestnetTx,
  type TrussTxAction,
} from "@truss/stellar";
import { contractIdSchema, stellarAddressSchema, strategyConfigSchema } from "@truss/schemas";
import { SorobanTestnetEventIndexer } from "./indexer.js";
import { fetchProtocolRiskMonitorStatus } from "./monitor.js";
import { LiveSnapshotWorker } from "./snapshot-worker.js";
import { TrussStorage } from "./storage.js";

const config = assertTestnetConfig({
  network: process.env.STELLAR_NETWORK ?? STELLAR_TESTNET_NETWORK,
  passphrase: process.env.STELLAR_NETWORK_PASSPHRASE ?? STELLAR_TESTNET_PASSPHRASE,
  rpcUrl: process.env.SOROBAN_RPC_URL ?? DEFAULT_TESTNET_RPC_URL,
  explorerBaseUrl:
    process.env.NEXT_PUBLIC_STELLAR_EXPLORER_BASE_URL ?? DEFAULT_TESTNET_EXPLORER_BASE_URL,
});

const storage = new TrussStorage();
const indexer = new SorobanTestnetEventIndexer(config.rpcUrl, storage, config.explorerBaseUrl);
const snapshotWorker = new LiveSnapshotWorker(config.rpcUrl, storage);

const app = Fastify({ logger: true });

await app.register(cors, {
  origin: true,
});

app.get("/health", async () => {
  const [net, checkpoint, storageStats] = await Promise.all([
    assertTestnetRpc(config.rpcUrl),
    indexer.getCheckpoint(),
    storage.getStats(),
  ]);
  return {
    status: "ok",
    network: config.network,
    passphrase: net.passphrase,
    protocolVersion: net.protocolVersion,
    rpcUrl: config.rpcUrl,
    zeroMocks: true,
    storage: storageStats,
    indexer: checkpoint,
    snapshots: snapshotWorker.getStatus(),
  };
});

app.get("/api/v1/testnet/registry", async () => {
  return {
    network: config.network,
    passphrase: config.passphrase,
    explorerBaseUrl: config.explorerBaseUrl,
    tokens: VERIFIED_TESTNET_TOKENS,
    protocols: VERIFIED_TESTNET_PROTOCOLS,
    deployedTrussContracts: DEPLOYED_TRUSS_TESTNET_CONTRACTS,
  };
});

app.get("/api/v1/testnet/live-overview", async (_request, reply) => {
  try {
    return await fetchLiveTestnetOverview(config.rpcUrl);
  } catch (err) {
    app.log.error(err);
    return reply.code(502).send({
      error: "LIVE_TESTNET_RPC_ERROR",
      message: err instanceof Error ? err.message : "Failed to read live Stellar Testnet state",
    });
  }
});

app.get<{ Params: { address: string } }>(
  "/api/v1/wallets/:address/portfolio",
  async (request, reply) => {
    const parsed = stellarAddressSchema.safeParse(request.params.address);
    if (!parsed.success) {
      return reply.code(400).send({ error: "INVALID_ADDRESS", issues: parsed.error.issues });
    }
    try {
      const portfolio = await fetchWalletPortfolio(parsed.data, config.rpcUrl);
      for (const v of portfolio.vaults) {
        snapshotWorker.trackVault(v.vault.vaultContractId);
      }
      return portfolio;
    } catch (err) {
      app.log.error(err);
      return reply.code(502).send({
        error: "PORTFOLIO_READ_FAILED",
        message: err instanceof Error ? err.message : "Failed to read live wallet portfolio",
      });
    }
  }
);

app.get<{ Params: { vaultId: string }; Querystring: { driftThresholdBps?: string } }>(
  "/api/v1/vaults/:vaultId/rebalance-plan",
  async (request, reply) => {
    const parsed = contractIdSchema.safeParse(request.params.vaultId);
    if (!parsed.success) {
      return reply.code(400).send({ error: "INVALID_VAULT_ID", issues: parsed.error.issues });
    }
    const threshold = request.query.driftThresholdBps
      ? Number(request.query.driftThresholdBps)
      : 100;
    try {
      return await buildLiveRebalancePlan(parsed.data, config.rpcUrl, threshold);
    } catch (err) {
      app.log.error(err);
      return reply.code(502).send({
        error: "REBALANCE_PLAN_FAILED",
        message: err instanceof Error ? err.message : "Failed to build rebalance plan",
      });
    }
  }
);

app.get<{
  Querystring: {
    tokenIn?: string;
    tokenOut?: string;
    amountIn?: string;
    slippageBps?: string;
  };
}>("/api/v1/swap/quote", async (request, reply) => {
  const { tokenIn, tokenOut, amountIn, slippageBps } = request.query;
  if (!tokenIn || !tokenOut || !amountIn) {
    return reply.code(400).send({
      error: "MISSING_QUERY_PARAMS",
      message: "Required query params: tokenIn, tokenOut, amountIn (base units)",
    });
  }
  try {
    return await quoteLiveSoroswapSwap({
      tokenIn,
      tokenOut,
      amountIn,
      slippageBps: slippageBps ? Number(slippageBps) : 100,
      rpcUrl: config.rpcUrl,
    });
  } catch (err) {
    app.log.error(err);
    return reply.code(400).send({
      error: "SWAP_QUOTE_FAILED",
      message: err instanceof Error ? err.message : "Failed to quote live Soroswap swap",
    });
  }
});

app.get<{ Querystring: { limit?: string; refresh?: string } }>(
  "/api/v1/events",
  async (request, reply) => {
    const limit = request.query.limit ? Number(request.query.limit) : 50;
    try {
      const cp = await indexer.getCheckpoint();
      if (request.query.refresh === "true" || cp.lastIndexedLedger === 0) {
        await indexer.pollOnce();
      }
      return {
        checkpoint: await indexer.getCheckpoint(),
        events: await indexer.getEvents(limit),
      };
    } catch (err) {
      app.log.error(err);
      return reply.code(502).send({
        error: "EVENT_INDEXER_FAILED",
        message: err instanceof Error ? err.message : "Failed to index Stellar Testnet events",
      });
    }
  }
);

app.get("/api/v1/monitor/status", async (_request, reply) => {
  try {
    return await fetchProtocolRiskMonitorStatus(config.rpcUrl);
  } catch (err) {
    app.log.error(err);
    return reply.code(502).send({
      error: "MONITOR_FAILED",
      message: err instanceof Error ? err.message : "Failed to fetch risk monitor status",
    });
  }
});

app.post("/api/v1/snapshots/capture", async (_request, reply) => {
  try {
    const res = await snapshotWorker.captureOnce();
    return { ok: true, ...res };
  } catch (err) {
    app.log.error(err);
    return reply.code(502).send({
      error: "SNAPSHOT_CAPTURE_FAILED",
      message: err instanceof Error ? err.message : "Failed to capture live Testnet snapshots",
    });
  }
});

app.get<{ Params: { vaultId: string }; Querystring: { limit?: string } }>(
  "/api/v1/analytics/nav-history/:vaultId",
  async (request, reply) => {
    const parsed = contractIdSchema.safeParse(request.params.vaultId);
    if (!parsed.success) {
      return reply.code(400).send({ error: "INVALID_VAULT_ID", issues: parsed.error.issues });
    }
    const limit = request.query.limit ? Number(request.query.limit) : 100;
    const snapshots = await storage.listNavSnapshots(parsed.data, limit);
    return {
      vaultContractId: parsed.data,
      count: snapshots.length,
      snapshots,
    };
  }
);

app.get<{ Params: { symbol: string }; Querystring: { limit?: string } }>(
  "/api/v1/analytics/oracle-history/:symbol",
  async (request) => {
    const limit = request.query.limit ? Number(request.query.limit) : 100;
    const snapshots = await storage.listOracleSnapshots(request.params.symbol, limit);
    return {
      symbol: request.params.symbol.toUpperCase(),
      count: snapshots.length,
      snapshots,
    };
  }
);

app.get<{ Querystring: { owner?: string; limit?: string } }>(
  "/api/v1/transactions",
  async (request) => {
    const limit = request.query.limit ? Number(request.query.limit) : 50;
    const records = await storage.listTxRecords(request.query.owner, limit);
    return {
      count: records.length,
      transactions: records,
    };
  }
);

app.post("/api/v1/strategies/validate", async (request, reply) => {
  const parsed = strategyConfigSchema.safeParse(request.body);
  if (!parsed.success) {
    return reply.code(400).send({
      valid: false,
      issues: parsed.error.issues,
    });
  }
  return {
    valid: true,
    config: parsed.data,
  };
});

app.post<{ Body: TrussTxAction }>("/api/v1/tx/build", async (request, reply) => {
  try {
    const action = request.body;
    if (!action || !action.type || !action.sourceAddress) {
      return reply.code(400).send({
        error: "INVALID_TX_ACTION",
        message: "Body must include valid TRUSS action type and sourceAddress",
      });
    }

    const txRecordId = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const vaultId = "vaultId" in action ? action.vaultId : null;

    await storage.upsertTxRecord({
      id: txRecordId,
      actionType: action.type,
      ownerAddress: action.sourceAddress,
      vaultContractId: vaultId,
      state: "CREATED",
      estimatedFeeStroops: null,
      txHash: null,
      explorerUrl: null,
      ledgerSequence: null,
      errorMessage: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    try {
      const built = await buildSimulatedTestnetTx(action, config.rpcUrl);
      await storage.upsertTxRecord({
        id: txRecordId,
        actionType: action.type,
        ownerAddress: action.sourceAddress,
        vaultContractId: vaultId,
        state: "AWAITING_SIGNATURE",
        estimatedFeeStroops: built.estimatedFeeStroops,
        txHash: null,
        explorerUrl: null,
        ledgerSequence: null,
        errorMessage: null,
        createdAt: nowIso,
        updatedAt: new Date().toISOString(),
      });
      return { txRecordId, ...built };
    } catch (simErr) {
      await storage.upsertTxRecord({
        id: txRecordId,
        actionType: action.type,
        ownerAddress: action.sourceAddress,
        vaultContractId: vaultId,
        state: "FAILED",
        estimatedFeeStroops: null,
        txHash: null,
        explorerUrl: null,
        ledgerSequence: null,
        errorMessage: simErr instanceof Error ? simErr.message : "Simulation failed",
        createdAt: nowIso,
        updatedAt: new Date().toISOString(),
      });
      throw simErr;
    }
  } catch (err) {
    app.log.error(err);
    return reply.code(400).send({
      error: "TX_BUILD_SIMULATION_FAILED",
      message: err instanceof Error ? err.message : "Failed to build and simulate Testnet tx",
    });
  }
});

app.post<{ Body: { signedXdr?: string; txRecordId?: string } }>(
  "/api/v1/tx/submit",
  async (request, reply) => {
    const signedXdr = request.body?.signedXdr;
    const txRecordId = request.body?.txRecordId;
    if (!signedXdr) {
      return reply.code(400).send({
        error: "MISSING_SIGNED_XDR",
        message: "Body must include signedXdr",
      });
    }

    const existing = txRecordId ? await storage.getTxRecord(txRecordId) : null;
    if (existing) {
      await storage.upsertTxRecord({
        ...existing,
        state: "SUBMITTED",
        updatedAt: new Date().toISOString(),
      });
    }

    try {
      const result = await submitSignedTestnetTx(signedXdr, config.rpcUrl, config.explorerBaseUrl);
      if (existing) {
        await storage.upsertTxRecord({
          ...existing,
          state: result.status === "SUCCESS" ? "CONFIRMED" : "FAILED",
          txHash: result.txHash,
          explorerUrl: result.explorerUrl,
          ledgerSequence: result.ledger,
          errorMessage: result.status === "FAILED" ? "On-chain transaction failed" : null,
          updatedAt: new Date().toISOString(),
        });
      }
      // Refresh indexer & snapshots after confirmed submission
      void indexer.pollOnce().catch(() => {});
      void snapshotWorker.captureOnce().catch(() => {});
      return { txRecordId: txRecordId ?? null, ...result };
    } catch (err) {
      if (existing) {
        await storage.upsertTxRecord({
          ...existing,
          state: "FAILED",
          errorMessage: err instanceof Error ? err.message : "Submission failed",
          updatedAt: new Date().toISOString(),
        });
      }
      app.log.error(err);
      return reply.code(400).send({
        error: "TX_SUBMIT_FAILED",
        message: err instanceof Error ? err.message : "Failed to submit signed Testnet tx",
      });
    }
  }
);

const port = Number(process.env.PORT ?? 4000);
const host = process.env.HOST ?? "0.0.0.0";

async function start() {
  // Fail closed at startup if configured RPC is not Stellar Testnet.
  const net = await assertTestnetRpc(config.rpcUrl);
  await storage.init(process.env.DATABASE_URL);
  app.log.info(
    {
      network: config.network,
      protocolVersion: net.protocolVersion,
      storageMode: storage.getMode(),
    },
    "Verified Stellar Testnet RPC and initialized durable storage"
  );

  // Initial live event poll & live NAV/Oracle snapshot capture
  await indexer.pollOnce().catch((err) => app.log.warn(err, "Initial event poll warning"));
  await snapshotWorker
    .captureOnce()
    .catch((err) => app.log.warn(err, "Initial snapshot capture warning"));

  const eventTimer = setInterval(() => {
    void indexer.pollOnce().catch((err) => app.log.warn(err, "Background event poll warning"));
  }, 30_000);
  eventTimer.unref();

  const snapTimer = setInterval(() => {
    void snapshotWorker
      .captureOnce()
      .catch((err) => app.log.warn(err, "Background snapshot capture warning"));
  }, 60_000);
  snapTimer.unref();

  await app.listen({ port, host });
}

start().catch((err) => {
  app.log.error(err, "TRUSS backend refused to start (fail-closed network guard)");
  process.exit(1);
});
