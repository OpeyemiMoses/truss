#!/usr/bin/env node
/**
 * TRUSS Phase 3 Live Stellar Testnet Deployment & Multi-Protocol E2E Proof.
 * Executes real transactions against live Blend TestnetV2, DeFindex Testnet,
 * Soroswap Testnet Router, and Reflector SEP-40 Oracle. Zero mocks.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  Address,
  Contract,
  Keypair,
  Operation,
  TransactionBuilder,
  hash,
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
} from "../../packages/stellar/dist/src/index.js";

const ROOT = process.cwd();
const WASM_DIR = path.join(ROOT, "contracts/target/wasm32v1-none/release");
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
  if (!fs.existsSync(KEY_FILE)) {
    throw new Error(`Missing Testnet deployer key at ${KEY_FILE}. Run deploy-phase2.mjs first.`);
  }
  const saved = JSON.parse(fs.readFileSync(KEY_FILE, "utf8"));
  return Keypair.fromSecret(saved.secret);
}

async function submitOp(deployer, op, label) {
  return withRetry(async () => {
    const account = await server.getAccount(deployer.publicKey());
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
    prepared.sign(deployer);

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

async function uploadWasm(deployer, wasmName) {
  const wasmBytes = fs.readFileSync(path.join(WASM_DIR, wasmName));
  const wasmHash = hash(wasmBytes);
  const res = await submitOp(
    deployer,
    Operation.uploadContractWasm({ wasm: wasmBytes }),
    `upload ${wasmName}`
  );
  return { wasmHash, wasmHashHex: wasmHash.toString("hex"), txHash: res.txHash };
}

async function deployContract(deployer, wasmHash, label) {
  const salt = crypto.randomBytes(32);
  const res = await submitOp(
    deployer,
    Operation.createCustomContract({
      address: Address.fromString(deployer.publicKey()),
      wasmHash,
      salt,
    }),
    `deploy ${label}`
  );
  const contractId = Address.fromScVal(res.rawReturnValue).toString();
  console.log(`  Deployed ${label}: ${contractId}`);
  return { contractId, txHash: res.txHash };
}

async function readSim(deployer, contractId, method, args = []) {
  return withRetry(async () => {
    const account = await server.getAccount(deployer.publicKey());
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
  const ownerAddr = deployer.publicKey();
  const coreId = DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussCore;
  const factoryId = DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussFactory;
  const coreContract = new Contract(coreId);
  const factoryContract = new Contract(factoryId);

  console.log("\n=== 1. Uploading & Deploying Phase 3 Adapters + Upgraded Strategy Vault WASM ===");
  const blendWasm = await uploadWasm(deployer, "blend_adapter.wasm");
  const defindexWasm = await uploadWasm(deployer, "defindex_adapter.wasm");
  const soroswapWasm = await uploadWasm(deployer, "soroswap_adapter.wasm");
  const vaultWasm = await uploadWasm(deployer, "truss_strategy_vault.wasm");

  const blendAdapter = await deployContract(deployer, blendWasm.wasmHash, "blend_adapter (v3)");
  const defindexAdapter = await deployContract(
    deployer,
    defindexWasm.wasmHash,
    "defindex_adapter (v3)"
  );
  const soroswapAdapter = await deployContract(
    deployer,
    soroswapWasm.wasmHash,
    "soroswap_adapter (v3)"
  );

  console.log("\n=== 2. Registering Live Phase 3 Adapters in truss_core & Updating Factory WASM ===");
  for (const [protoId, adapterId, collateralElig] of [
    ["blend_v2", blendAdapter.contractId, true],
    ["defindex", defindexAdapter.contractId, true],
    ["soroswap", soroswapAdapter.contractId, false],
  ]) {
    await submitOp(
      deployer,
      coreContract.call(
        "set_adapter",
        nativeToScVal(
          {
            adapter: new Address(adapterId),
            collateral_eligible: collateralElig,
            enabled: true,
            instant_withdrawal: true,
            protocol_id: protoId,
          },
          {
            type: {
              adapter: ["symbol", "address"],
              collateral_eligible: ["symbol", "bool"],
              enabled: ["symbol", "bool"],
              instant_withdrawal: ["symbol", "bool"],
              protocol_id: ["symbol", "symbol"],
            },
          }
        )
      ),
      `truss_core.set_adapter(${protoId})`
    );
  }

  await submitOp(
    deployer,
    factoryContract.call("set_vault_wasm_hash", xdr.ScVal.scvBytes(vaultWasm.wasmHash)),
    "truss_factory.set_vault_wasm_hash(v3)"
  );

  console.log("\n=== 3. Creating Multi-Protocol Strategy Vault (50% Blend USDC, 30% Blend XLM, 20% DeFindex XLM) ===");
  const xlmId = VERIFIED_TESTNET_TOKENS.XLM.contractId;
  const blendUsdcId = VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId;
  const blendPoolId = VERIFIED_TESTNET_PROTOCOLS.blend.testnetV2Pool;
  const defindexXlmVaultId = VERIFIED_TESTNET_PROTOCOLS.defindex.xlmVault;
  const soroswapRouterId = VERIFIED_TESTNET_PROTOCOLS.soroswap.router;

  const allocsScVal = xdr.ScVal.scvVec([
    makeAllocScVal(blendAdapter.contractId, blendPoolId, blendUsdcId, 5000),
    makeAllocScVal(blendAdapter.contractId, blendPoolId, xlmId, 3000),
    makeAllocScVal(defindexAdapter.contractId, defindexXlmVaultId, xlmId, 2000),
  ]);

  const createRes = await submitOp(
    deployer,
    factoryContract.call(
      "create_strategy_vault",
      new Address(ownerAddr).toScVal(),
      xdr.ScVal.scvBytes(crypto.randomBytes(32)),
      xdr.ScVal.scvString("TRUSS Multi-Venue Blend + DeFindex"),
      xdr.ScVal.scvString("tMULTI"),
      new Address(xlmId).toScVal(),
      allocsScVal,
      xdr.ScVal.scvU32(1)
    ),
    "truss_factory.create_strategy_vault(tMULTI)"
  );

  const multiVaultId = String(createRes.returnValue.vault);
  const vaultContract = new Contract(multiVaultId);
  console.log(`  Created Multi-Protocol Vault: ${multiVaultId}`);

  console.log("\n=== 4. Depositing 100 Real Testnet XLM ===");
  const depositRes = await submitOp(
    deployer,
    vaultContract.call(
      "deposit",
      new Address(xlmId).toScVal(),
      nativeToScVal(100_0000000n, { type: "i128" }),
      nativeToScVal(1n, { type: "i128" })
    ),
    "vault.deposit(100 XLM)"
  );
  const mintedShares = BigInt(depositRes.returnValue);
  console.log(`  Minted Shares: ${(Number(mintedShares) / 1e7).toFixed(7)} tMULTI`);

  console.log("\n=== 5. Swapping 50 XLM -> Real Blend USDC on Live Soroswap Testnet ===");
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 600);
  const swapRes = await submitOp(
    deployer,
    vaultContract.call(
      "swap_idle",
      new Address(soroswapAdapter.contractId).toScVal(),
      new Address(soroswapRouterId).toScVal(),
      xdr.ScVal.scvVec([new Address(xlmId).toScVal(), new Address(blendUsdcId).toScVal()]),
      nativeToScVal(50_0000000n, { type: "i128" }),
      nativeToScVal(1n, { type: "i128" }),
      nativeToScVal(deadline, { type: "u64" })
    ),
    "vault.swap_idle(50 XLM -> BLEND_USDC via Soroswap)"
  );
  const swappedUsdc = BigInt(swapRes.returnValue);
  console.log(`  Soroswap Live Output: ${(Number(swappedUsdc) / 1e7).toFixed(7)} BLEND_USDC`);

  console.log("\n=== 6. Allocating Idle BLEND_USDC -> Live Blend TestnetV2 ===");
  const allocUsdcRes = await submitOp(
    deployer,
    vaultContract.call(
      "allocate_idle",
      new Address(blendUsdcId).toScVal(),
      xdr.ScVal.scvU32(9500)
    ),
    "vault.allocate_idle(BLEND_USDC -> Blend TestnetV2)"
  );

  console.log("\n=== 7. Atomically Allocating 50 XLM -> 60% Blend TestnetV2 + 40% DeFindex Testnet ===");
  const allocXlmRes = await submitOp(
    deployer,
    vaultContract.call(
      "allocate_idle",
      new Address(xlmId).toScVal(),
      xdr.ScVal.scvU32(9500)
    ),
    "vault.allocate_idle(XLM -> Blend + DeFindex)"
  );

  console.log("\n=== 8. Reading Live Multi-Venue On-Chain Positions & Reflector NAV ===");
  const breakdown = await readSim(deployer, multiVaultId, "position_breakdown");
  const navAfterAlloc = BigInt(await readSim(deployer, multiVaultId, "nav_usd"));
  const sharePriceAfterAlloc = BigInt(await readSim(deployer, multiVaultId, "share_price_usd"));
  console.log(
    "  Position Breakdown:",
    JSON.stringify(breakdown, (_, v) => (typeof v === "bigint" ? v.toString() : v), 2)
  );
  console.log(
    `  Live Multi-Venue NAV=$${(Number(navAfterAlloc) / 1e14).toFixed(6)}, SharePrice=$${(Number(sharePriceAfterAlloc) / 1e14).toFixed(6)}`
  );

  console.log("\n=== 9. Proving Atomic Unwind on Redeem (0 Idle XLM -> Unwinds Live Blend/DeFindex) ===");
  const redeemShares = mintedShares / 4n; // ~25% of portfolio (~$3 worth of XLM)
  const redeemRes = await submitOp(
    deployer,
    vaultContract.call(
      "redeem",
      new Address(ownerAddr).toScVal(),
      nativeToScVal(redeemShares, { type: "i128" }),
      new Address(xlmId).toScVal(),
      nativeToScVal(1n, { type: "i128" })
    ),
    "vault.redeem(25% shares -> auto-unwind XLM from Blend/DeFindex)"
  );
  const redeemedXlm = BigInt(redeemRes.returnValue);
  const postRedeemBreakdown = await readSim(deployer, multiVaultId, "position_breakdown");
  const postRedeemNav = BigInt(await readSim(deployer, multiVaultId, "nav_usd"));
  console.log(
    `  Auto-Unwound & Redeemed ${(Number(redeemedXlm) / 1e7).toFixed(7)} real Testnet XLM | Post-Redeem NAV=$${(Number(postRedeemNav) / 1e14).toFixed(6)}`
  );

  // Merge into docs/deployments/testnet.json
  const manifestPath = path.join(ROOT, "docs/deployments/testnet.json");
  const existing = fs.existsSync(manifestPath)
    ? JSON.parse(fs.readFileSync(manifestPath, "utf8"))
    : { network: "TESTNET", passphrase: config.passphrase, rpcUrl: config.rpcUrl, contracts: {}, explorerLinks: {} };

  existing.updatedAt = new Date().toISOString();
  existing.contracts.blend_adapter = blendAdapter.contractId;
  existing.contracts.defindex_adapter = defindexAdapter.contractId;
  existing.contracts.soroswap_adapter = soroswapAdapter.contractId;
  existing.contracts.truss_strategy_vault_wasm_hash = vaultWasm.wasmHashHex;
  existing.contracts.multi_venue_strategy_vault = multiVaultId;

  existing.explorerLinks.blend_adapter = buildTestnetExplorerContractUrl(blendAdapter.contractId);
  existing.explorerLinks.defindex_adapter = buildTestnetExplorerContractUrl(defindexAdapter.contractId);
  existing.explorerLinks.soroswap_adapter = buildTestnetExplorerContractUrl(soroswapAdapter.contractId);
  existing.explorerLinks.multi_venue_strategy_vault = buildTestnetExplorerContractUrl(multiVaultId);
  existing.explorerLinks.phase3SwapTx = buildTestnetExplorerTxUrl(swapRes.txHash);
  existing.explorerLinks.phase3AllocUsdcTx = buildTestnetExplorerTxUrl(allocUsdcRes.txHash);
  existing.explorerLinks.phase3AllocXlmTx = buildTestnetExplorerTxUrl(allocXlmRes.txHash);
  existing.explorerLinks.phase3AutoUnwindRedeemTx = buildTestnetExplorerTxUrl(redeemRes.txHash);

  existing.phase3LiveVerification = {
    multiVaultId,
    depositedXlmStroops: "1000000000",
    mintedShares: mintedShares.toString(),
    swappedXlmInStroops: "500000000",
    soroswapReceivedBlendUsdcStroops: swappedUsdc.toString(),
    navAfterMultiVenueAllocUsd1e14: navAfterAlloc.toString(),
    sharePriceAfterAllocUsd1e14: sharePriceAfterAlloc.toString(),
    positionsAfterAlloc: breakdown.map((p) => ({
      adapter: String(p.adapter),
      venue: String(p.venue),
      asset: String(p.asset),
      target_bps: Number(p.target_bps),
      deployed_amount: BigInt(p.deployed_amount).toString(),
    })),
    autoUnwindRedeemedShares: redeemShares.toString(),
    autoUnwindRedeemedXlmStroops: redeemedXlm.toString(),
    postRedeemNavUsd1e14: postRedeemNav.toString(),
    positionsAfterRedeem: postRedeemBreakdown.map((p) => ({
      adapter: String(p.adapter),
      venue: String(p.venue),
      asset: String(p.asset),
      target_bps: Number(p.target_bps),
      deployed_amount: BigInt(p.deployed_amount).toString(),
    })),
  };

  fs.writeFileSync(manifestPath, JSON.stringify(existing, null, 2) + "\n");
  console.log("\nPhase 3 live multi-protocol verification saved to docs/deployments/testnet.json");
}

main().catch((err) => {
  console.error("Phase 3 live Testnet execution failed:", err);
  process.exit(1);
});
