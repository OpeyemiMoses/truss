#!/usr/bin/env node
/**
 * TRUSS Live Stellar Testnet Backend E2E Test Suite.
 * Boots services/backend against real Stellar Testnet RPC, verifies all read/index/monitor/quote/
 * rebalance endpoints, and proves the full /api/v1/tx/build -> sign -> /api/v1/tx/submit pipeline
 * with a real on-chain Testnet deposit into our deployed tMULTI strategy vault.
 * Zero mocks.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { Keypair, Transaction } from "@stellar/stellar-sdk";
import {
  DEPLOYED_TRUSS_TESTNET_CONTRACTS,
  STELLAR_TESTNET_PASSPHRASE,
  VERIFIED_TESTNET_TOKENS,
} from "../../packages/stellar/dist/src/index.js";

const PORT = 4099;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const KEY_FILE = path.join(
  process.env.HOME || "/tmp",
  ".config/stellar/identity/truss-testnet-deployer.json"
);

async function waitForHealth(timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/health`);
      if (res.ok) return await res.json();
    } catch {
      // retry until server is listening
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("Timed out waiting for backend /health");
}

async function getJson(urlPath) {
  const res = await fetch(`${BASE_URL}${urlPath}`);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(`GET ${urlPath} failed (${res.status}): ${JSON.stringify(data)}`);
  }
  return data;
}

async function postJson(urlPath, body) {
  const res = await fetch(`${BASE_URL}${urlPath}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(`POST ${urlPath} failed (${res.status}): ${JSON.stringify(data)}`);
  }
  return data;
}

async function main() {
  const saved = JSON.parse(fs.readFileSync(KEY_FILE, "utf8"));
  const deployer = Keypair.fromSecret(saved.secret);
  const ownerAddr = deployer.publicKey();

  const serverProc = spawn("node", ["services/backend/dist/server.js"], {
    env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1" },
    stdio: ["ignore", "pipe", "pipe"],
  });

  serverProc.stderr.on("data", (d) => process.stderr.write(`[backend] ${d}`));

  try {
    console.log("1. Waiting for TRUSS backend startup (fail-closed Testnet RPC check)...");
    const health = await waitForHealth();
    assert.equal(health.status, "ok");
    assert.equal(health.network, "TESTNET");
    assert.equal(health.zeroMocks, true);
    console.log(`   OK /health -> protocol=${health.protocolVersion}, indexedEvents=${health.indexer.totalEvents}`);

    console.log("2. Testing /api/v1/wallets/:address/portfolio (live on-chain discovery)...");
    const portfolio = await getJson(`/api/v1/wallets/${ownerAddr}/portfolio`);
    assert.ok(portfolio.strategyCount >= 4, `Expected >=4 live vaults, got ${portfolio.strategyCount}`);
    assert.ok(BigInt(portfolio.totalPortfolioNavUsd1e14) > 0n, "Expected live positive portfolio NAV");
    console.log(
      `   OK /portfolio -> vaults=${portfolio.strategyCount}, totalNAV=$${portfolio.totalPortfolioNavUsdFormatted}, totalDebt=${(Number(portfolio.totalTrssDebt) / 1e7).toFixed(4)} TRSS`
    );

    console.log("3. Testing /api/v1/swap/quote (live Soroswap optimal multi-hop routing)...");
    const qXlmUsdc = await getJson(
      `/api/v1/swap/quote?tokenIn=${VERIFIED_TESTNET_TOKENS.XLM.contractId}&tokenOut=${VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId}&amountIn=100000000&slippageBps=100`
    );
    assert.ok(BigInt(qXlmUsdc.expectedAmountOut) > 0n);
    console.log(
      `   OK quote 10 XLM -> ${(Number(qXlmUsdc.expectedAmountOut) / 1e7).toFixed(4)} BLEND_USDC via [${qXlmUsdc.routeLabels.join(" -> ")}]`
    );

    const qCircleToBlend = await getJson(
      `/api/v1/swap/quote?tokenIn=${VERIFIED_TESTNET_TOKENS.CIRCLE_USDC.contractId}&tokenOut=${VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId}&amountIn=100000000&slippageBps=100`
    );
    assert.ok(BigInt(qCircleToBlend.expectedAmountOut) > 0n);
    console.log(
      `   OK quote 10 CIRCLE_USDC -> ${(Number(qCircleToBlend.expectedAmountOut) / 1e7).toFixed(4)} BLEND_USDC via [${qCircleToBlend.routeLabels.join(" -> ")}]`
    );

    const qTrssToUsdc = await getJson(
      `/api/v1/swap/quote?tokenIn=${DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssToken}&tokenOut=${VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId}&amountIn=10000000&slippageBps=100`
    );
    assert.ok(BigInt(qTrssToUsdc.expectedAmountOut) > 0n);
    console.log(
      `   OK quote 1 TRSS -> ${(Number(qTrssToUsdc.expectedAmountOut) / 1e7).toFixed(4)} BLEND_USDC via [${qTrssToUsdc.routeLabels.join(" -> ")}]`
    );

    console.log("4. Testing /api/v1/vaults/:vaultId/rebalance-plan (live drift analysis)...");
    const plan = await getJson(
      `/api/v1/vaults/${DEPLOYED_TRUSS_TESTNET_CONTRACTS.demoStrategyVault}/rebalance-plan`
    );
    assert.equal(plan.canRebalance, true);
    assert.equal(plan.legs.length, 3);
    console.log(
      `   OK /rebalance-plan -> NAV=$${plan.totalNavUsdFormatted}, maxDrift=${plan.maxDriftBps} bps, legs=${plan.legs.map((l) => `${l.protocolLabel}:${l.action}`).join(", ")}`
    );

    console.log("5. Testing /api/v1/events (live Soroban RPC event indexer)...");
    const evResp = await getJson("/api/v1/events?refresh=true&limit=20");
    assert.ok(evResp.events.length > 0, "Expected live indexed Stellar Testnet contract events");
    console.log(
      `   OK /events -> indexed=${evResp.checkpoint.totalEvents} events through ledger ${evResp.checkpoint.lastIndexedLedger}`
    );

    console.log("6. Testing /api/v1/monitor/status (oracle freshness, TRSS peg, admin role)...");
    const mon = await getJson("/api/v1/monitor/status");
    assert.equal(mon.coreState.adminAddress, ownerAddr);
    assert.equal(mon.coreState.globalPaused, false);
    assert.ok(mon.oracleHealth.every((o) => o.status !== "STALE"), "All Reflector feeds must be fresh");
    assert.equal(mon.pegHealth.length, 2);
    console.log(
      `   OK /monitor/status -> admin verified, oracles=${mon.oracleHealth.map((o) => `${o.symbol}:${o.status}`).join(",")}, peg=${mon.pegHealth.map((p) => `${p.label}=$${p.spotPriceUsd}(${p.deviationBps}bps)`).join(" | ")}`
    );

    console.log("7. Testing full /api/v1/tx/build -> sign -> /api/v1/tx/submit live on Stellar Testnet...");
    const built = await postJson("/api/v1/tx/build", {
      type: "vault_deposit",
      sourceAddress: ownerAddr,
      vaultId: DEPLOYED_TRUSS_TESTNET_CONTRACTS.demoStrategyVault,
      asset: VERIFIED_TESTNET_TOKENS.XLM.contractId,
      amount: "100000000", // 10 real Testnet XLM
      minSharesOut: "1",
    });
    assert.equal(built.network, "TESTNET");
    assert.ok(built.unsignedXdr.length > 50);
    assert.ok(built.txRecordId, "Expected durable txRecordId from /tx/build");
    console.log(
      `   OK /tx/build -> txRecordId=${built.txRecordId}, estimatedFee=${built.estimatedFeeStroops} stroops, simSharesOut=${built.simulatedReturnValue}`
    );

    // Sign unsigned XDR locally (same exact step Freighter performs in browser) and submit via /tx/submit
    const tx = new Transaction(built.unsignedXdr, STELLAR_TESTNET_PASSPHRASE);
    tx.sign(deployer);
    const submitted = await postJson("/api/v1/tx/submit", {
      signedXdr: tx.toXDR(),
      txRecordId: built.txRecordId,
    });
    assert.equal(submitted.status, "SUCCESS");
    console.log(
      `   OK /tx/submit -> CONFIRMED ledger=${submitted.ledger}, tx=${submitted.txHash}, explorer=${submitted.explorerUrl}`
    );

    console.log("8. Testing durable transaction state machine & live historical NAV/Oracle snapshots...");
    const txHistory = await getJson(`/api/v1/transactions?owner=${ownerAddr}&limit=10`);
    const foundRecord = txHistory.transactions.find((r) => r.id === built.txRecordId);
    assert.ok(foundRecord, "Expected built txRecordId in /api/v1/transactions");
    assert.equal(foundRecord.state, "CONFIRMED");
    assert.equal(foundRecord.txHash, submitted.txHash);
    console.log(`   OK /transactions -> verified durable state=CONFIRMED for ${foundRecord.id}`);

    const cap = await postJson("/api/v1/snapshots/capture", {});
    assert.ok(cap.vaultsCaptured >= 2);
    assert.ok(cap.oraclesCaptured >= 4);

    const navHist = await getJson(
      `/api/v1/analytics/nav-history/${DEPLOYED_TRUSS_TESTNET_CONTRACTS.demoStrategyVault}`
    );
    assert.ok(navHist.count >= 1, "Expected >=1 live captured NAV snapshot");
    const oracleHist = await getJson("/api/v1/analytics/oracle-history/XLM");
    assert.ok(oracleHist.count >= 1, "Expected >=1 live captured Reflector XLM snapshot");
    console.log(
      `   OK /analytics -> navSnapshots=${navHist.count} (latest=$${navHist.snapshots[navHist.snapshots.length - 1].navUsdFormatted}), xlmOracleSnapshots=${oracleHist.count}`
    );

    console.log("\nALL LIVE BACKEND + ENGINE E2E CHECKS PASSED ON STELLAR TESTNET!");
  } finally {
    serverProc.kill("SIGTERM");
  }
}

main().catch((err) => {
  console.error("Backend live E2E failed:", err);
  process.exit(1);
});
