#!/usr/bin/env node
/**
 * TRUSS Phase 5 Live Stellar Testnet Liquidity Bootstrap & Secondary Market Proof.
 * Mints overcollateralized Testnet TRSS backed by live Blend TestnetV2 XLM collateral,
 * deploys and seeds real TRSS/BLEND_USDC and TRSS/XLM pools on Soroswap Testnet,
 * funds the on-chain BLEND_USDC stability reserve, and executes live TRSS DEX swaps.
 * Zero mocks.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  Address,
  Asset,
  Contract,
  Keypair,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { Server, assembleTransaction } from "@stellar/stellar-sdk/rpc";
import {
  DEFAULT_TESTNET_RPC_URL,
  DEPLOYED_TRUSS_TESTNET_CONTRACTS,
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
        console.log(`  Transient network error on ${label} (attempt ${i}/${attempts}), retrying...`);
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

async function submitClassicOp(signer, op, label) {
  return withRetry(async () => {
    const account = await server.getAccount(signer.publicKey());
    const tx = new TransactionBuilder(account, {
      fee: "100000",
      networkPassphrase: config.passphrase,
    })
      .addOperation(op)
      .setTimeout(90)
      .build();
    tx.sign(signer);
    const sent = await server.sendTransaction(tx);
    if (sent.status === "ERROR") {
      throw new Error(`sendTransaction ERROR for ${label}: ${JSON.stringify(sent.errorResult)}`);
    }
    const txHash = sent.hash;
    for (let i = 0; i < 40; i++) {
      const status = await server.getTransaction(txHash);
      if (status.status === "SUCCESS") {
        console.log(`  OK ${label} | tx=${txHash}`);
        return { txHash, ledger: status.ledger };
      }
      if (status.status === "FAILED") {
        throw new Error(`Classic transaction FAILED for ${label} (tx=${txHash})`);
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
    throw new Error(`Timed out waiting for classic tx ${txHash} (${label})`);
  }, label);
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
        return { txHash, returnValue: ret, rawReturnValue: status.returnValue, ledger: status.ledger };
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

function makeAllocScVal(adapter, venue, asset, targetBps) {
  return xdr.ScVal.scvMap([
    new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("adapter"), val: new Address(adapter).toScVal() }),
    new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("asset"), val: new Address(asset).toScVal() }),
    new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("target_bps"), val: xdr.ScVal.scvU32(targetBps) }),
    new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("venue"), val: new Address(venue).toScVal() }),
  ]);
}

async function main() {
  const net = await withRetry(() => assertTestnetRpc(config.rpcUrl), "assertTestnetRpc");
  console.log(`Connected to verified Stellar Testnet (protocol ${net.protocolVersion})`);

  const deployer = loadDeployer();
  const adminAddr = deployer.publicKey();

  const factoryId = DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussFactory;
  const blendAdapterId = DEPLOYED_TRUSS_TESTNET_CONTRACTS.blendAdapter;
  const trssTokenId = DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssToken;
  const trssCdpId = DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssCdp;
  const xlmId = VERIFIED_TESTNET_TOKENS.XLM.contractId;
  const blendUsdcId = VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId;
  const blendPoolId = VERIFIED_TESTNET_PROTOCOLS.blend.testnetV2Pool;
  const soroswapRouterId = VERIFIED_TESTNET_PROTOCOLS.soroswap.router;
  const soroswapFactoryId = VERIFIED_TESTNET_PROTOCOLS.soroswap.factory;

  const factoryContract = new Contract(factoryId);
  const cdpContract = new Contract(trssCdpId);
  const routerContract = new Contract(soroswapRouterId);

  console.log("\n=== 1. Reading Live Reflector XLM/USD Price for $1.00 Peg Pool Seeding ===");
  const prices = await withRetry(() => fetchLiveReflectorPrices(config.rpcUrl, ["XLM", "USDC"]), "reflector");
  const xlmPrice = prices.find((p) => p.symbol === "XLM");
  if (!xlmPrice) throw new Error("Missing live Reflector XLM price");
  const xlmPriceUsd = Number(xlmPrice.priceUsd);
  console.log(`  Live Reflector XLM/USD = $${xlmPriceUsd.toFixed(6)}`);

  console.log("\n=== 2. Ensuring Deployer Holds >= 56 Overcollateralized TRSS & BLEND_USDC Trustline ===");
  const trssContract = new Contract(trssTokenId);
  const existingTrssBal = BigInt(
    await readSim(deployer, trssTokenId, "balance", [new Address(adminAddr).toScVal()])
  );
  let lpVaultId = "already-minted-tLP";
  if (existingTrssBal < 56_0000000n) {
    const lpVaultAlloc = xdr.ScVal.scvVec([
      makeAllocScVal(blendAdapterId, blendPoolId, xlmId, 10000),
    ]);
    const createLpVaultRes = await submitOp(
      deployer,
      factoryContract.call(
        "create_strategy_vault",
        new Address(adminAddr).toScVal(),
        xdr.ScVal.scvBytes(crypto.randomBytes(32)),
        xdr.ScVal.scvString("TRUSS Liquidity Backing Vault"),
        xdr.ScVal.scvString("tLP"),
        new Address(xlmId).toScVal(),
        lpVaultAlloc,
        xdr.ScVal.scvU32(1)
      ),
      "truss_factory.create_strategy_vault(tLP)"
    );
    lpVaultId = String(createLpVaultRes.returnValue.vault);
    const lpVault = new Contract(lpVaultId);

    const depRes = await submitOp(
      deployer,
      lpVault.call(
        "deposit",
        new Address(xlmId).toScVal(),
        nativeToScVal(1000_0000000n, { type: "i128" }),
        nativeToScVal(1n, { type: "i128" })
      ),
      "tLP.deposit(1000 real Testnet XLM)"
    );
    const lpShares = BigInt(depRes.returnValue);
    await submitOp(
      deployer,
      lpVault.call("allocate_idle", new Address(xlmId).toScVal(), xdr.ScVal.scvU32(9500)),
      "tLP.allocate_idle(1000 XLM -> Blend TestnetV2)"
    );

    await submitOp(
      deployer,
      cdpContract.call(
        "lock_and_borrow",
        new Address(adminAddr).toScVal(),
        new Address(lpVaultId).toScVal(),
        nativeToScVal(lpShares, { type: "i128" }),
        nativeToScVal(60_0000000n, { type: "i128" })
      ),
      "trss_cdp.lock_and_borrow(60 TRSS)"
    );
  } else {
    console.log(`  Deployer already holds ${(Number(existingTrssBal) / 1e7).toFixed(4)} overcollateralized TRSS.`);
    const ownerVaults = await readSim(deployer, factoryId, "get_owner_vaults", [
      new Address(adminAddr).toScVal(),
    ]);
    if (Array.isArray(ownerVaults) && ownerVaults.length > 0) {
      lpVaultId = String(ownerVaults[ownerVaults.length - 1]);
    }
  }

  // Classic Stellar G-accounts need a trustline before holding classic SAC tokens like BLEND_USDC.
  const blendUsdcAsset = new Asset(
    "USDC",
    VERIFIED_TESTNET_TOKENS.BLEND_USDC.issuer
  );
  await submitClassicOp(
    deployer,
    Operation.changeTrust({ asset: blendUsdcAsset }),
    "changeTrust(BLEND_USDC)"
  );

  console.log("\n=== 3. Swapping 300 Real Testnet XLM -> Real BLEND_USDC on Soroswap ===");
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 900);
  const swapUsdcRes = await submitOp(
    deployer,
    routerContract.call(
      "swap_exact_tokens_for_tokens",
      nativeToScVal(300_0000000n, { type: "i128" }),
      nativeToScVal(1n, { type: "i128" }),
      xdr.ScVal.scvVec([new Address(xlmId).toScVal(), new Address(blendUsdcId).toScVal()]),
      new Address(adminAddr).toScVal(),
      nativeToScVal(deadline, { type: "u64" })
    ),
    "soroswap.swap(300 XLM -> BLEND_USDC)"
  );
  const usdcReceived = BigInt(swapUsdcRes.returnValue[swapUsdcRes.returnValue.length - 1]);
  console.log(`  Received ${(Number(usdcReceived) / 1e7).toFixed(4)} real BLEND_USDC`);

  console.log("\n=== 4. Deploying & Seeding Live TRSS / BLEND_USDC Pool (1:1 Peg) on Soroswap Testnet ===");
  const addUsdcLpRes = await submitOp(
    deployer,
    routerContract.call(
      "add_liquidity",
      new Address(trssTokenId).toScVal(),
      new Address(blendUsdcId).toScVal(),
      nativeToScVal(25_0000000n, { type: "i128" }),
      nativeToScVal(25_0000000n, { type: "i128" }),
      nativeToScVal(1n, { type: "i128" }),
      nativeToScVal(1n, { type: "i128" }),
      new Address(adminAddr).toScVal(),
      nativeToScVal(deadline, { type: "u64" })
    ),
    "soroswap.add_liquidity(25 TRSS / 25 BLEND_USDC)"
  );
  const trssUsdcPairId = String(
    await readSim(deployer, soroswapFactoryId, "get_pair", [
      new Address(trssTokenId).toScVal(),
      new Address(blendUsdcId).toScVal(),
    ])
  );
  console.log(`  Live TRSS / BLEND_USDC Pair Contract: ${trssUsdcPairId}`);

  console.log("\n=== 5. Deploying & Seeding Live TRSS / XLM Pool ($1.00 Peg) on Soroswap Testnet ===");
  // 30 TRSS paired with exact XLM worth $30 at live Reflector XLM/USD
  const xlmFor30Trss = BigInt(Math.round((30 / xlmPriceUsd) * 1e7));
  const addXlmLpRes = await submitOp(
    deployer,
    routerContract.call(
      "add_liquidity",
      new Address(trssTokenId).toScVal(),
      new Address(xlmId).toScVal(),
      nativeToScVal(30_0000000n, { type: "i128" }),
      nativeToScVal(xlmFor30Trss, { type: "i128" }),
      nativeToScVal(1n, { type: "i128" }),
      nativeToScVal(1n, { type: "i128" }),
      new Address(adminAddr).toScVal(),
      nativeToScVal(deadline, { type: "u64" })
    ),
    `soroswap.add_liquidity(30 TRSS / ${(Number(xlmFor30Trss) / 1e7).toFixed(2)} XLM)`
  );
  const trssXlmPairId = String(
    await readSim(deployer, soroswapFactoryId, "get_pair", [
      new Address(trssTokenId).toScVal(),
      new Address(xlmId).toScVal(),
    ])
  );
  console.log(`  Live TRSS / XLM Pair Contract: ${trssXlmPairId}`);

  console.log("\n=== 6. Funding On-Chain Stability Reserve with Real BLEND_USDC ===");
  const reserveFundUsdcRes = await submitOp(
    deployer,
    cdpContract.call(
      "fund_reserve",
      new Address(adminAddr).toScVal(),
      new Address(blendUsdcId).toScVal(),
      nativeToScVal(20_0000000n, { type: "i128" })
    ),
    "trss_cdp.fund_reserve(20 real BLEND_USDC)"
  );

  console.log("\n=== 7. Executing Live Secondary-Market TRSS Trades on Soroswap Testnet ===");
  const sellTrssRes = await submitOp(
    deployer,
    routerContract.call(
      "swap_exact_tokens_for_tokens",
      nativeToScVal(1_0000000n, { type: "i128" }),
      nativeToScVal(1n, { type: "i128" }),
      xdr.ScVal.scvVec([new Address(trssTokenId).toScVal(), new Address(blendUsdcId).toScVal()]),
      new Address(adminAddr).toScVal(),
      nativeToScVal(deadline, { type: "u64" })
    ),
    "soroswap.swap(1 TRSS -> BLEND_USDC)"
  );
  const usdcOutFor1Trss = BigInt(sellTrssRes.returnValue[sellTrssRes.returnValue.length - 1]);

  const buyTrssRes = await submitOp(
    deployer,
    routerContract.call(
      "swap_exact_tokens_for_tokens",
      nativeToScVal(10_0000000n, { type: "i128" }),
      nativeToScVal(1n, { type: "i128" }),
      xdr.ScVal.scvVec([new Address(xlmId).toScVal(), new Address(trssTokenId).toScVal()]),
      new Address(adminAddr).toScVal(),
      nativeToScVal(deadline, { type: "u64" })
    ),
    "soroswap.swap(10 XLM -> TRSS)"
  );
  const trssOutFor10Xlm = BigInt(buyTrssRes.returnValue[buyTrssRes.returnValue.length - 1]);

  console.log(
    `  Live DEX Trades Verified: 1.00 TRSS -> ${(Number(usdcOutFor1Trss) / 1e7).toFixed(6)} BLEND_USDC | 10.00 XLM -> ${(Number(trssOutFor10Xlm) / 1e7).toFixed(6)} TRSS`
  );

  // Save into docs/deployments/testnet.json
  const manifestPath = path.join(ROOT, "docs/deployments/testnet.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  manifest.updatedAt = new Date().toISOString();
  manifest.contracts.liquidity_backing_vault = lpVaultId;
  manifest.contracts.soroswap_trss_blend_usdc_pair = trssUsdcPairId;
  manifest.contracts.soroswap_trss_xlm_pair = trssXlmPairId;

  manifest.explorerLinks.soroswap_trss_blend_usdc_pair =
    buildTestnetExplorerContractUrl(trssUsdcPairId);
  manifest.explorerLinks.soroswap_trss_xlm_pair = buildTestnetExplorerContractUrl(trssXlmPairId);
  manifest.explorerLinks.phase5AddUsdcLpTx = buildTestnetExplorerTxUrl(addUsdcLpRes.txHash);
  manifest.explorerLinks.phase5AddXlmLpTx = buildTestnetExplorerTxUrl(addXlmLpRes.txHash);
  manifest.explorerLinks.phase5FundUsdcReserveTx = buildTestnetExplorerTxUrl(
    reserveFundUsdcRes.txHash
  );
  manifest.explorerLinks.phase5SellTrssTx = buildTestnetExplorerTxUrl(sellTrssRes.txHash);
  manifest.explorerLinks.phase5BuyTrssTx = buildTestnetExplorerTxUrl(buyTrssRes.txHash);

  manifest.phase5LiveLiquidity = {
    backingVaultId: lpVaultId,
    trssBlendUsdcPair: trssUsdcPairId,
    trssXlmPair: trssXlmPairId,
    seededTrssUsdc: "250000000",
    seededBlendUsdc: "250000000",
    seededTrssXlm: "300000000",
    seededXlm: xlmFor30Trss.toString(),
    fundedStabilityReserveBlendUsdc: "200000000",
    liveSell1TrssReceivedUsdc: usdcOutFor1Trss.toString(),
    liveBuy10XlmReceivedTrss: trssOutFor10Xlm.toString(),
  };

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  console.log("\nPhase 5 live TRSS secondary liquidity saved to docs/deployments/testnet.json");
}

main().catch((err) => {
  console.error("Phase 5 liquidity bootstrap failed:", err);
  process.exit(1);
});
