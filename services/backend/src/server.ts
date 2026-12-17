import Fastify from "fastify";
import cors from "@fastify/cors";
import {
  DEFAULT_TESTNET_EXPLORER_BASE_URL,
  DEFAULT_TESTNET_RPC_URL,
  STELLAR_TESTNET_NETWORK,
  STELLAR_TESTNET_PASSPHRASE,
  VERIFIED_TESTNET_PROTOCOLS,
  VERIFIED_TESTNET_TOKENS,
  assertTestnetConfig,
  assertTestnetRpc,
  fetchLiveTestnetOverview,
} from "@truss/stellar";
import { strategyConfigSchema } from "@truss/schemas";

const config = assertTestnetConfig({
  network: process.env.STELLAR_NETWORK ?? STELLAR_TESTNET_NETWORK,
  passphrase: process.env.STELLAR_NETWORK_PASSPHRASE ?? STELLAR_TESTNET_PASSPHRASE,
  rpcUrl: process.env.SOROBAN_RPC_URL ?? DEFAULT_TESTNET_RPC_URL,
  explorerBaseUrl:
    process.env.NEXT_PUBLIC_STELLAR_EXPLORER_BASE_URL ?? DEFAULT_TESTNET_EXPLORER_BASE_URL,
});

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
  };
});

app.get("/api/v1/testnet/registry", async () => {
  return {
    network: config.network,
    passphrase: config.passphrase,
    explorerBaseUrl: config.explorerBaseUrl,
    tokens: VERIFIED_TESTNET_TOKENS,
    protocols: VERIFIED_TESTNET_PROTOCOLS,
  };
});

app.get("/api/v1/testnet/live-overview", async (_request, reply) => {
  try {
    const overview = await fetchLiveTestnetOverview(config.rpcUrl);
    return overview;
  } catch (err) {
    app.log.error(err);
    return reply.code(502).send({
      error: "LIVE_TESTNET_RPC_ERROR",
      message: err instanceof Error ? err.message : "Failed to read live Stellar Testnet state",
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

const port = Number(process.env.PORT ?? 4000);
const host = process.env.HOST ?? "0.0.0.0";

async function start() {
  // Fail closed at startup if the configured RPC is not Stellar Testnet.
  const net = await assertTestnetRpc(config.rpcUrl);
  app.log.info(
    { network: config.network, protocolVersion: net.protocolVersion },
    "Verified Stellar Testnet RPC on startup"
  );
  await app.listen({ port, host });
}

start().catch((err) => {
  app.log.error(err, "TRUSS backend refused to start (fail-closed network guard)");
  process.exit(1);
});
