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

const config = assertTestnetConfig({
  network: process.env.STELLAR_NETWORK ?? STELLAR_TESTNET_NETWORK,
  passphrase: process.env.STELLAR_NETWORK_PASSPHRASE ?? STELLAR_TESTNET_PASSPHRASE,
  rpcUrl: process.env.SOROBAN_RPC_URL ?? DEFAULT_TESTNET_RPC_URL,
  explorerBaseUrl:
    process.env.NEXT_PUBLIC_STELLAR_EXPLORER_BASE_URL ?? DEFAULT_TESTNET_EXPLORER_BASE_URL,
});

const indexer = new SorobanTestnetEventIndexer(config.rpcUrl, config.explorerBaseUrl);

const app = Fastify({ logger: true });

await app.register(cors, {
  origin: true,
});

app.get("/health", async () => {
  const net = await assertTestnetRpc(config.rpcUrl);
  return {
    status: "ok",
    network: config.network,
    passphrase: net.passphrase,
    protocolVersion: net.protocolVersion,
    rpcUrl: config.rpcUrl,
    zeroMocks: true,
    indexer: indexer.getCheckpoint(),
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
      return await fetchWalletPortfolio(parsed.data, config.rpcUrl);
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
      if (request.query.refresh === "true" || indexer.getCheckpoint().lastIndexedLedger === 0) {
        await indexer.pollOnce();
      }
      return {
        checkpoint: indexer.getCheckpoint(),
        events: indexer.getEvents(limit),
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
    const built = await buildSimulatedTestnetTx(action, config.rpcUrl);
    return built;
  } catch (err) {
    app.log.error(err);
    return reply.code(400).send({
      error: "TX_BUILD_SIMULATION_FAILED",
      message: err instanceof Error ? err.message : "Failed to build and simulate Testnet tx",
    });
  }
});

app.post<{ Body: { signedXdr?: string } }>("/api/v1/tx/submit", async (request, reply) => {
  const signedXdr = request.body?.signedXdr;
  if (!signedXdr) {
    return reply.code(400).send({
      error: "MISSING_SIGNED_XDR",
      message: "Body must include signedXdr",
    });
  }
  try {
    const result = await submitSignedTestnetTx(signedXdr, config.rpcUrl, config.explorerBaseUrl);
    // Refresh indexer after confirmed submission
    void indexer.pollOnce().catch(() => {});
    return result;
  } catch (err) {
    app.log.error(err);
    return reply.code(400).send({
      error: "TX_SUBMIT_FAILED",
      message: err instanceof Error ? err.message : "Failed to submit signed Testnet tx",
    });
  }
});

const port = Number(process.env.PORT ?? 4000);
const host = process.env.HOST ?? "0.0.0.0";

async function start() {
  // Fail closed at startup if configured RPC is not Stellar Testnet.
  const net = await assertTestnetRpc(config.rpcUrl);
  app.log.info(
    { network: config.network, protocolVersion: net.protocolVersion },
    "Verified Stellar Testnet RPC on startup"
  );

  // Initial live event poll + periodic 30s background poll
  await indexer.pollOnce().catch((err) => app.log.warn(err, "Initial event poll warning"));
  const interval = setInterval(() => {
    void indexer.pollOnce().catch((err) => app.log.warn(err, "Background event poll warning"));
  }, 30_000);
  interval.unref();

  await app.listen({ port, host });
}

start().catch((err) => {
  app.log.error(err, "TRUSS backend refused to start (fail-closed network guard)");
  process.exit(1);
});
