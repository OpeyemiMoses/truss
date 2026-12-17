#!/usr/bin/env node
/**
 * TRUSS Phase 2 Live Stellar Testnet Deployment & End-to-End Verification Script.
 * Fail-closed: strictly locked to Stellar Testnet. Zero mocks.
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
  DEFAULT_TESTNET_FRIENDBOT_URL,
  DEFAULT_TESTNET_RPC_URL,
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
const KEY_DIR = path.join(process.env.HOME || "/tmp", ".config/stellar/identity");
const KEY_FILE = path.join(KEY_DIR, "truss-testnet-deployer.json");

const config = assertTestnetConfig({
  network: process.env.STELLAR_NETWORK ?? STELLAR_TESTNET_NETWORK,
  passphrase: process.env.STELLAR_NETWORK_PASSPHRASE ?? STELLAR_TESTNET_PASSPHRASE,
  rpcUrl: process.env.SOROBAN_RPC_URL ?? DEFAULT_TESTNET_RPC_URL,
});

const server = new Server(config.rpcUrl);

function loadOrCreateDeployer() {
  fs.mkdirSync(KEY_DIR, { recursive: true, mode: 0o700 });
  if (fs.existsSync(KEY_FILE)) {
    const saved = JSON.parse(fs.readFileSync(KEY_FILE, "utf8"));
    return Keypair.fromSecret(saved.secret);
  }
  const kp = Keypair.random();
  fs.writeFileSync(
    KEY_FILE,
    JSON.stringify({ publicKey: kp.publicKey(), secret: kp.secret() }, null, 2),
    { mode: 0o600 }
  );
  return kp;
}

async function ensureFriendbotFunded(publicKey) {
  try {
    await server.getAccount(publicKey);
    console.log(`Account already funded on Stellar Testnet: ${publicKey}`);
    return;
  } catch {
    console.log(`Funding new Stellar Testnet account via Friendbot: ${publicKey}`);
    const res = await fetch(
      `${DEFAULT_TESTNET_FRIENDBOT_URL}/?addr=${encodeURIComponent(publicKey)}`
    );
    if (!res.ok) {
      const body = await res.text();
      if (!body.includes("createAccountAlreadyExist")) {
        throw new Error(`Friendbot funding failed (${res.status}): ${body}`);
      }
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
}

async function submitOp(deployer, op, label) {
  const account = await server.getAccount(deployer.publicKey());
  const tx = new TransactionBuilder(account, {
    fee: "100000",
    networkPassphrase: config.passphrase,
  })
    .addOperation(op)
    .setTimeout(60)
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
}

async function main() {
  const net = await assertTestnetRpc(config.rpcUrl);
  console.log(
    `Connected to verified Stellar Testnet (protocol ${net.protocolVersion}): ${config.rpcUrl}`
  );

  const deployer = loadOrCreateDeployer();
  const adminAddr = deployer.publicKey();
  await ensureFriendbotFunded(adminAddr);

  console.log("\n=== 1. Uploading Phase 2 Soroban WASMs to Stellar Testnet ===");
  const coreWasm = await uploadWasm(deployer, "truss_core.wasm");
  const factoryWasm = await uploadWasm(deployer, "truss_factory.wasm");
  const vaultWasm = await uploadWasm(deployer, "truss_strategy_vault.wasm");
  const blendAdapterWasm = await uploadWasm(deployer, "blend_adapter.wasm");
  const defindexAdapterWasm = await uploadWasm(deployer, "defindex_adapter.wasm");

  console.log("\n=== 2. Deploying Contracts on Stellar Testnet ===");
  const coreDep = await deployContract(deployer, coreWasm.wasmHash, "truss_core");
  const factoryDep = await deployContract(deployer, factoryWasm.wasmHash, "truss_factory");
  const blendAdapterDep = await deployContract(
    deployer,
    blendAdapterWasm.wasmHash,
    "blend_adapter"
  );
  const defindexAdapterDep = await deployContract(
    deployer,
    defindexAdapterWasm.wasmHash,
    "defindex_adapter"
  );

  const coreContract = new Contract(coreDep.contractId);
  const factoryContract = new Contract(factoryDep.contractId);

  console.log("\n=== 3. Initializing truss_core with live Reflector SEP-40 Oracle ===");
  await submitOp(
    deployer,
    coreContract.call(
      "initialize",
      new Address(adminAddr).toScVal(),
      new Address(adminAddr).toScVal(),
      new Address(VERIFIED_TESTNET_PROTOCOLS.reflector.cexDexUsd).toScVal(),
      nativeToScVal(900n, { type: "u64" })
    ),
    "truss_core.initialize"
  );

  console.log("\n=== 4. Registering Verified Testnet Token SACs & Adapters in truss_core ===");
  for (const key of ["XLM", "BLEND_USDC", "CIRCLE_USDC", "BLEND_WETH", "BLEND_WBTC"]) {
    const tok = VERIFIED_TESTNET_TOKENS[key];
    await submitOp(
      deployer,
      coreContract.call(
        "set_asset",
        nativeToScVal(
          {
            asset: new Address(tok.contractId),
            decimals: tok.decimals,
            enabled: true,
            reflector_symbol: tok.reflectorSymbol,
          },
          {
            type: {
              asset: ["symbol", "address"],
              decimals: ["symbol", "u32"],
              enabled: ["symbol", "bool"],
              reflector_symbol: ["symbol", "symbol"],
            },
          }
        )
      ),
      `truss_core.set_asset(${key})`
    );
  }

  for (const [protoId, adapterId] of [
    ["blend_v2", blendAdapterDep.contractId],
    ["defindex", defindexAdapterDep.contractId],
  ]) {
    await submitOp(
      deployer,
      coreContract.call(
        "set_adapter",
        nativeToScVal(
          {
            adapter: new Address(adapterId),
            collateral_eligible: true,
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
    coreContract.call(
      "set_risk_class",
      nativeToScVal(1, { type: "u32" }),
      nativeToScVal(
        {
          borrow_rate_bps: 400,
          debt_ceiling: 10_000_000_0000000n,
          haircut_bps: 500,
          liquidation_bonus_bps: 500,
          liquidation_threshold_bps: 7500,
          max_ltv_bps: 6500,
        },
        {
          type: {
            borrow_rate_bps: ["symbol", "u32"],
            debt_ceiling: ["symbol", "i128"],
            haircut_bps: ["symbol", "u32"],
            liquidation_bonus_bps: ["symbol", "u32"],
            liquidation_threshold_bps: ["symbol", "u32"],
            max_ltv_bps: ["symbol", "u32"],
          },
        }
      )
    ),
    "truss_core.set_risk_class(1)"
  );

  console.log("\n=== 5. Initializing truss_factory ===");
  await submitOp(
    deployer,
    factoryContract.call(
      "initialize",
      new Address(adminAddr).toScVal(),
      new Address(coreDep.contractId).toScVal(),
      new Address(adminAddr).toScVal(),
      xdr.ScVal.scvBytes(vaultWasm.wasmHash)
    ),
    "truss_factory.initialize"
  );

  console.log("\n=== 6. Live E2E Test: Deploy Personal Strategy Vault, Deposit & Redeem Real XLM ===");
  const strategySalt = crypto.randomBytes(32);
  const allocScVal = xdr.ScVal.scvVec([
    xdr.ScVal.scvMap([
      new xdr.ScMapEntry({
        key: xdr.ScVal.scvSymbol("adapter"),
        val: new Address(blendAdapterDep.contractId).toScVal(),
      }),
      new xdr.ScMapEntry({
        key: xdr.ScVal.scvSymbol("asset"),
        val: new Address(VERIFIED_TESTNET_TOKENS.XLM.contractId).toScVal(),
      }),
      new xdr.ScMapEntry({
        key: xdr.ScVal.scvSymbol("target_bps"),
        val: xdr.ScVal.scvU32(6000),
      }),
      new xdr.ScMapEntry({
        key: xdr.ScVal.scvSymbol("venue"),
        val: new Address(VERIFIED_TESTNET_PROTOCOLS.blend.testnetV2Pool).toScVal(),
      }),
    ]),
    xdr.ScVal.scvMap([
      new xdr.ScMapEntry({
        key: xdr.ScVal.scvSymbol("adapter"),
        val: new Address(defindexAdapterDep.contractId).toScVal(),
      }),
      new xdr.ScMapEntry({
        key: xdr.ScVal.scvSymbol("asset"),
        val: new Address(VERIFIED_TESTNET_TOKENS.XLM.contractId).toScVal(),
      }),
      new xdr.ScMapEntry({
        key: xdr.ScVal.scvSymbol("target_bps"),
        val: xdr.ScVal.scvU32(4000),
      }),
      new xdr.ScMapEntry({
        key: xdr.ScVal.scvSymbol("venue"),
        val: new Address(VERIFIED_TESTNET_PROTOCOLS.defindex.xlmVault).toScVal(),
      }),
    ]),
  ]);

  const createRes = await submitOp(
    deployer,
    factoryContract.call(
      "create_strategy_vault",
      new Address(adminAddr).toScVal(),
      xdr.ScVal.scvBytes(strategySalt),
      xdr.ScVal.scvString("TRUSS Live Testnet XLM Strategy"),
      xdr.ScVal.scvString("tXLM"),
      new Address(VERIFIED_TESTNET_TOKENS.XLM.contractId).toScVal(),
      allocScVal,
      xdr.ScVal.scvU32(1)
    ),
    "truss_factory.create_strategy_vault"
  );

  const demoVaultId = String(createRes.returnValue.vault);
  console.log(`  Created Isolated Strategy Vault: ${demoVaultId}`);

  const isValid = await readSim(deployer, factoryDep.contractId, "is_valid_vault", [
    new Address(demoVaultId).toScVal(),
  ]);
  const isEligible = await readSim(deployer, demoVaultId, "is_collateral_eligible");
  console.log(`  On-chain provenance is_valid_vault=${isValid}, is_collateral_eligible=${isEligible}`);

  const vaultContract = new Contract(demoVaultId);
  const depositAmount = 100_0000000n; // 100 real Testnet XLM
  const depositRes = await submitOp(
    deployer,
    vaultContract.call(
      "deposit",
      new Address(VERIFIED_TESTNET_TOKENS.XLM.contractId).toScVal(),
      nativeToScVal(depositAmount, { type: "i128" }),
      nativeToScVal(1n, { type: "i128" })
    ),
    "vault.deposit(100 XLM)"
  );
  const mintedShares = BigInt(depositRes.returnValue);

  const liveNavUsd = BigInt(await readSim(deployer, demoVaultId, "nav_usd"));
  const liveSharePriceUsd = BigInt(await readSim(deployer, demoVaultId, "share_price_usd"));
  console.log(
    `  Live On-Chain Reflector Valuation: NAV=$${(Number(liveNavUsd) / 1e14).toFixed(6)}, SharePrice=$${(Number(liveSharePriceUsd) / 1e14).toFixed(6)}, MintedShares=${(Number(mintedShares) / 1e7).toFixed(7)}`
  );

  const redeemShares = mintedShares / 2n;
  const redeemRes = await submitOp(
    deployer,
    vaultContract.call(
      "redeem",
      new Address(adminAddr).toScVal(),
      nativeToScVal(redeemShares, { type: "i128" }),
      new Address(VERIFIED_TESTNET_TOKENS.XLM.contractId).toScVal(),
      nativeToScVal(1n, { type: "i128" })
    ),
    "vault.redeem(50% shares)"
  );
  const redeemedXlm = BigInt(redeemRes.returnValue);
  const postRedeemNavUsd = BigInt(await readSim(deployer, demoVaultId, "nav_usd"));
  console.log(
    `  Redeemed ${(Number(redeemedXlm) / 1e7).toFixed(7)} real Testnet XLM | Post-Redeem NAV=$${(Number(postRedeemNavUsd) / 1e14).toFixed(6)}`
  );

  const manifest = {
    network: "TESTNET",
    passphrase: config.passphrase,
    rpcUrl: config.rpcUrl,
    deployedAt: new Date().toISOString(),
    deployerAddress: adminAddr,
    contracts: {
      truss_core: coreDep.contractId,
      truss_factory: factoryDep.contractId,
      blend_adapter: blendAdapterDep.contractId,
      defindex_adapter: defindexAdapterDep.contractId,
      truss_strategy_vault_wasm_hash: vaultWasm.wasmHashHex,
      demo_strategy_vault: demoVaultId,
    },
    explorerLinks: {
      truss_core: buildTestnetExplorerContractUrl(coreDep.contractId),
      truss_factory: buildTestnetExplorerContractUrl(factoryDep.contractId),
      demo_strategy_vault: buildTestnetExplorerContractUrl(demoVaultId),
      createVaultTx: buildTestnetExplorerTxUrl(createRes.txHash),
      depositTx: buildTestnetExplorerTxUrl(depositRes.txHash),
      redeemTx: buildTestnetExplorerTxUrl(redeemRes.txHash),
    },
    liveVerification: {
      isValidVaultProvenance: isValid,
      isCollateralEligible: isEligible,
      depositedXlmStroops: depositAmount.toString(),
      mintedShares: mintedShares.toString(),
      liveNavUsd1e14: liveNavUsd.toString(),
      liveSharePriceUsd1e14: liveSharePriceUsd.toString(),
      redeemedShares: redeemShares.toString(),
      redeemedXlmStroops: redeemedXlm.toString(),
      postRedeemNavUsd1e14: postRedeemNavUsd.toString(),
    },
  };

  fs.mkdirSync(path.join(ROOT, "docs/deployments"), { recursive: true });
  fs.writeFileSync(
    path.join(ROOT, "docs/deployments/testnet.json"),
    JSON.stringify(manifest, null, 2) + "\n"
  );
  console.log("\nSaved live deployment manifest to docs/deployments/testnet.json");
}

main().catch((err) => {
  console.error("Phase 2 Testnet deployment failed:", err);
  process.exit(1);
});
