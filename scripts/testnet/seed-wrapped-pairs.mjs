#!/usr/bin/env node
/**
 * TRUSS Stellar Testnet Wrapped-Asset Pool Bootstrap.
 *
 * Official Soroswap Testnet did not yet have live pairs for Blend TestnetV2's
 * wETH (CAZAQB...) or wBTC (CAP5AM...). To enable end-to-end single-asset
 * vault routing across all Blend TestnetV2 reserves (XLM, USDC, wETH, wBTC),
 * this script seeds four permissionless Soroswap Testnet pools priced strictly
 * at live Reflector SEP-40 oracle rates:
 *   - XLM / BLEND_WETH
 *   - XLM / BLEND_WBTC
 *   - BLEND_USDC / BLEND_WETH
 *   - BLEND_USDC / BLEND_WBTC
 */
import fs from "node:fs";
import path from "node:path";
import {
  Address,
  Contract,
  Keypair,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { Server, assembleTransaction } from "@stellar/stellar-sdk/rpc";
import {
  DEFAULT_TESTNET_RPC_URL,
  STELLAR_TESTNET_NETWORK,
  STELLAR_TESTNET_PASSPHRASE,
  VERIFIED_TESTNET_PROTOCOLS,
  VERIFIED_TESTNET_TOKENS,
  assertTestnetConfig,
  assertTestnetRpc,
  buildTestnetExplorerContractUrl,
  buildTestnetExplorerTxUrl,
  fetchLiveReflectorPrices,
} from "../../packages/stellar/dist/src/index.js";

const ROOT = process.cwd();
const KEY_FILE = path.join(
  process.env.HOME || "/tmp",
  ".config/stellar/identity/truss-testnet-deployer.json"
);

const config = assertTestnetConfig({
  network: process.env.STELLAR_NETWORK ?? STELLAR_TESTNET_NETWORK,
  passphrase: process.env.STELLAR_NETWORK_PASSPHRASE ?? STELLAR_TESTNET_PASSPHRASE,
  rpcUrl: process.env.SOROBAN_RPC_URL ?? DEFAULT_TESTNET_RPC_URL,
});

const server = new Server(config.rpcUrl);

async function withRetry(fn, label, attempts = 4) {
  let lastErr;
  for (let i = 1; i <= attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (/ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ECONNRESET|502|503|504/i.test(msg) && i < attempts) {
        console.log(`  Transient error on ${label} (attempt ${i}/${attempts}), retrying...`);
        await new Promise((r) => setTimeout(r, 2500 * i));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function loadDeployer() {
  const saved = JSON.parse(fs.readFileSync(KEY_FILE, "utf8"));
  return Keypair.fromSecret(saved.secret);
}

async function submitOp(signer, op, label) {
  return withRetry(async () => {
    const account = await server.getAccount(signer.publicKey());
    const tx = new TransactionBuilder(account, {
      fee: "500000",
      networkPassphrase: config.passphrase,
    })
      .addOperation(op)
      .setTimeout(90)
      .build();

    const sim = await server.simulateTransaction(tx);
    if ("error" in sim && sim.error) {
      throw new Error(`Simulation failed for ${label}: ${sim.error}`);
    }

    const prepared = assembleTransaction(tx, sim).build();
    prepared.sign(signer);

    const sent = await server.sendTransaction(prepared);
    if (sent.status === "ERROR") {
      throw new Error(`sendTransaction ERROR for ${label}: ${JSON.stringify(sent.errorResult)}`);
    }

    const txHash = sent.hash;
    for (let i = 0; i < 40; i++) {
      const status = await server.getTransaction(txHash);
      if (status.status === "SUCCESS") {
        const ret = status.returnValue ? scValToNative(status.returnValue) : null;
        console.log(`  OK ${label} | tx=${txHash}`);
        return { txHash, returnValue: ret, ledger: status.ledger };
      }
      if (status.status === "FAILED") {
        throw new Error(`Transaction FAILED for ${label} (tx=${txHash})`);
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
    throw new Error(`Timed out waiting for tx ${txHash} (${label})`);
  }, label);
}

async function readSim(signer, contractId, method, args = []) {
  return withRetry(async () => {
    const account = await server.getAccount(signer.publicKey());
    const tx = new TransactionBuilder(account, {
      fee: "100",
      networkPassphrase: config.passphrase,
    })
      .addOperation(new Contract(contractId).call(method, ...args))
      .setTimeout(30)
      .build();
    const sim = await server.simulateTransaction(tx);
    if ("error" in sim && sim.error) {
      throw new Error(`Read sim error on ${contractId}.${method}: ${sim.error}`);
    }
    return sim.result?.retval ? scValToNative(sim.result.retval) : null;
  }, `${contractId}.${method}`);
}

async function main() {
  const net = await withRetry(() => assertTestnetRpc(config.rpcUrl), "assertTestnetRpc");
  console.log(`Connected to verified Stellar Testnet (protocol ${net.protocolVersion})`);

  const deployer = loadDeployer();
  const adminAddr = deployer.publicKey();

  const xlmId = VERIFIED_TESTNET_TOKENS.XLM.contractId;
  const blendUsdcId = VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId;
  const blendWethId = VERIFIED_TESTNET_TOKENS.BLEND_WETH.contractId;
  const blendWbtcId = VERIFIED_TESTNET_TOKENS.BLEND_WBTC.contractId;
  const soroswapRouterId = VERIFIED_TESTNET_PROTOCOLS.soroswap.router;
  const soroswapFactoryId = VERIFIED_TESTNET_PROTOCOLS.soroswap.factory;

  const routerContract = new Contract(soroswapRouterId);

  console.log("\n=== 1. Reading Live Reflector Prices ===");
  const prices = await withRetry(
    () => fetchLiveReflectorPrices(config.rpcUrl, ["XLM", "USDC", "ETH", "BTC"]),
    "reflector"
  );
  const priceMap = Object.fromEntries(prices.map((p) => [p.symbol, Number(p.priceUsd)]));
  const xlmUsd = priceMap.XLM;
  const usdcUsd = priceMap.USDC;
  const ethUsd = priceMap.ETH;
  const btcUsd = priceMap.BTC;
  if (!xlmUsd || !usdcUsd || !ethUsd || !btcUsd) {
    throw new Error(`Missing Reflector prices: ${JSON.stringify(priceMap)}`);
  }
  console.log(
    `  XLM=$${xlmUsd.toFixed(6)} | USDC=$${usdcUsd.toFixed(6)} | ETH=$${ethUsd.toFixed(2)} | BTC=$${btcUsd.toFixed(2)}`
  );

  const deadline = BigInt(Math.floor(Date.now() / 1000) + 1200);

  // Target seeding amounts priced at live Reflector spot ratios:
  // 1) XLM / wETH: 0.25 wETH + matching XLM
  const wethForXlm = 2_500_000n; // 0.25 wETH
  const xlmForWeth = BigInt(Math.round(((0.25 * ethUsd) / xlmUsd) * 1e7));

  // 2) XLM / wBTC: 0.008 wBTC + matching XLM
  const wbtcForXlm = 80_000n; // 0.008 wBTC
  const xlmForWbtc = BigInt(Math.round(((0.008 * btcUsd) / xlmUsd) * 1e7));

  // 3) BLEND_USDC / wETH: 0.25 wETH + matching BLEND_USDC
  const wethForUsdc = 2_500_000n; // 0.25 wETH
  const usdcForWeth = BigInt(Math.round(((0.25 * ethUsd) / usdcUsd) * 1e7));

  // 4) BLEND_USDC / wBTC: 0.014 wBTC + matching BLEND_USDC
  const wbtcForUsdc = 140_000n; // 0.014 wBTC
  const usdcForWbtc = BigInt(Math.round(((0.014 * btcUsd) / usdcUsd) * 1e7));

  async function seedPair(label, tokenA, tokenB, amountA, amountB) {
    console.log(`\n=== Seeding ${label} ===`);
    const res = await submitOp(
      deployer,
      routerContract.call(
        "add_liquidity",
        new Address(tokenA).toScVal(),
        new Address(tokenB).toScVal(),
        nativeToScVal(amountA, { type: "i128" }),
        nativeToScVal(amountB, { type: "i128" }),
        nativeToScVal(1n, { type: "i128" }),
        nativeToScVal(1n, { type: "i128" }),
        new Address(adminAddr).toScVal(),
        nativeToScVal(deadline, { type: "u64" })
      ),
      `soroswap.add_liquidity(${label})`
    );
    const pairId = String(
      await readSim(deployer, soroswapFactoryId, "get_pair", [
        new Address(tokenA).toScVal(),
        new Address(tokenB).toScVal(),
      ])
    );
    console.log(`  Live ${label} Pair Contract: ${pairId}`);
    return { pairId, txHash: res.txHash, amountA: amountA.toString(), amountB: amountB.toString() };
  }

  const xlmWeth = await seedPair(
    `XLM / BLEND_WETH (${(Number(xlmForWeth) / 1e7).toFixed(2)} XLM / 0.25 wETH)`,
    xlmId,
    blendWethId,
    xlmForWeth,
    wethForXlm
  );
  const xlmWbtc = await seedPair(
    `XLM / BLEND_WBTC (${(Number(xlmForWbtc) / 1e7).toFixed(2)} XLM / 0.008 wBTC)`,
    xlmId,
    blendWbtcId,
    xlmForWbtc,
    wbtcForXlm
  );
  const usdcWeth = await seedPair(
    `BLEND_USDC / BLEND_WETH (${(Number(usdcForWeth) / 1e7).toFixed(2)} USDC / 0.25 wETH)`,
    blendUsdcId,
    blendWethId,
    usdcForWeth,
    wethForUsdc
  );
  const usdcWbtc = await seedPair(
    `BLEND_USDC / BLEND_WBTC (${(Number(usdcForWbtc) / 1e7).toFixed(2)} USDC / 0.014 wBTC)`,
    blendUsdcId,
    blendWbtcId,
    usdcForWbtc,
    wbtcForUsdc
  );

  console.log("\n=== Verifying Live Soroswap Swaps (10 XLM -> wETH, 10 XLM -> wBTC) ===");
  const swapWeth = await submitOp(
    deployer,
    routerContract.call(
      "swap_exact_tokens_for_tokens",
      nativeToScVal(10_0000000n, { type: "i128" }),
      nativeToScVal(1n, { type: "i128" }),
      xdr.ScVal.scvVec([new Address(xlmId).toScVal(), new Address(blendWethId).toScVal()]),
      new Address(adminAddr).toScVal(),
      nativeToScVal(deadline, { type: "u64" })
    ),
    "soroswap.swap(10 XLM -> BLEND_WETH)"
  );
  const swapWbtc = await submitOp(
    deployer,
    routerContract.call(
      "swap_exact_tokens_for_tokens",
      nativeToScVal(10_0000000n, { type: "i128" }),
      nativeToScVal(1n, { type: "i128" }),
      xdr.ScVal.scvVec([new Address(xlmId).toScVal(), new Address(blendWbtcId).toScVal()]),
      new Address(adminAddr).toScVal(),
      nativeToScVal(deadline, { type: "u64" })
    ),
    "soroswap.swap(10 XLM -> BLEND_WBTC)"
  );

  const wethOut = BigInt(swapWeth.returnValue[swapWeth.returnValue.length - 1]);
  const wbtcOut = BigInt(swapWbtc.returnValue[swapWbtc.returnValue.length - 1]);
  console.log(
    `  Verified: 10 XLM -> ${(Number(wethOut) / 1e7).toFixed(7)} wETH | 10 XLM -> ${(Number(wbtcOut) / 1e7).toFixed(7)} wBTC`
  );

  // Update docs/deployments/testnet.json
  const manifestPath = path.join(ROOT, "docs/deployments/testnet.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  manifest.updatedAt = new Date().toISOString();
  manifest.contracts.soroswap_xlm_blend_weth_pair = xlmWeth.pairId;
  manifest.contracts.soroswap_xlm_blend_wbtc_pair = xlmWbtc.pairId;
  manifest.contracts.soroswap_usdc_blend_weth_pair = usdcWeth.pairId;
  manifest.contracts.soroswap_usdc_blend_wbtc_pair = usdcWbtc.pairId;

  manifest.explorerLinks.soroswap_xlm_blend_weth_pair = buildTestnetExplorerContractUrl(xlmWeth.pairId);
  manifest.explorerLinks.soroswap_xlm_blend_wbtc_pair = buildTestnetExplorerContractUrl(xlmWbtc.pairId);
  manifest.explorerLinks.soroswap_usdc_blend_weth_pair = buildTestnetExplorerContractUrl(usdcWeth.pairId);
  manifest.explorerLinks.soroswap_usdc_blend_wbtc_pair = buildTestnetExplorerContractUrl(usdcWbtc.pairId);
  manifest.explorerLinks.seedXlmWethTx = buildTestnetExplorerTxUrl(xlmWeth.txHash);
  manifest.explorerLinks.seedXlmWbtcTx = buildTestnetExplorerTxUrl(xlmWbtc.txHash);
  manifest.explorerLinks.seedUsdcWethTx = buildTestnetExplorerTxUrl(usdcWeth.txHash);
  manifest.explorerLinks.seedUsdcWbtcTx = buildTestnetExplorerTxUrl(usdcWbtc.txHash);

  manifest.wrappedPairBootstrap = {
    seededAt: new Date().toISOString(),
    note: "Deployer-seeded Soroswap Testnet pairs for Blend TestnetV2 wETH and wBTC priced at live Reflector oracle rates so multi-venue vaults can route into all Blend reserves on Testnet.",
    pairs: {
      xlmBlendWeth: xlmWeth,
      xlmBlendWbtc: xlmWbtc,
      usdcBlendWeth: usdcWeth,
      usdcBlendWbtc: usdcWbtc,
    },
    verificationSwaps: {
      swap10XlmToWethTx: swapWeth.txHash,
      wethOut: wethOut.toString(),
      swap10XlmToWbtcTx: swapWbtc.txHash,
      wbtcOut: wbtcOut.toString(),
    },
  };

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  console.log("\nWrapped-asset Soroswap Testnet pairs saved to docs/deployments/testnet.json");
}

main().catch((err) => {
  console.error("Wrapped pair seeding failed:", err);
  process.exit(1);
});
