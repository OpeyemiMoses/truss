#!/usr/bin/env node
/**
 * TRUSS Phase 4 Live Stellar Testnet Deployment & Full CDP E2E Verification.
 * Deploys live trss_token & trss_cdp, wires truss_factory, and proves:
 *  - Factory-verified collateral lock & TRSS minting against live Reflector prices
 *  - On-chain CollateralLocked mutation guard while debt is open
 *  - Real TRSS SEP-41 transfer between two distinct Testnet wallets
 *  - Atomic TRSS repayment, burn, and collateral release
 *  - Real Testnet XLM stability reserve funding and on-chain TRSS redemption
 *  - Real permissionless liquidation by a separate Testnet wallet (zero mocked prices)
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
const KEY_DIR = path.join(process.env.HOME || "/tmp", ".config/stellar/identity");
const DEPLOYER_KEY_FILE = path.join(KEY_DIR, "truss-testnet-deployer.json");
const LIQUIDATOR_KEY_FILE = path.join(KEY_DIR, "truss-testnet-liquidator.json");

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

function loadOrCreateKey(file) {
  fs.mkdirSync(KEY_DIR, { recursive: true, mode: 0o700 });
  if (fs.existsSync(file)) {
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    return Keypair.fromSecret(saved.secret);
  }
  const kp = Keypair.random();
  fs.writeFileSync(
    file,
    JSON.stringify({ publicKey: kp.publicKey(), secret: kp.secret() }, null, 2),
    { mode: 0o600 }
  );
  return kp;
}

async function ensureFriendbotFunded(publicKey) {
  try {
    await withRetry(() => server.getAccount(publicKey), `getAccount(${publicKey})`);
    return;
  } catch {
    console.log(`  Funding Testnet wallet via Friendbot: ${publicKey}`);
    const res = await fetch(
      `${DEFAULT_TESTNET_FRIENDBOT_URL}/?addr=${encodeURIComponent(publicKey)}`
    );
    if (!res.ok) {
      const body = await res.text();
      if (!body.includes("createAccountAlreadyExist")) {
        throw new Error(`Friendbot failed (${res.status}): ${body}`);
      }
    }
    await new Promise((r) => setTimeout(r, 2500));
  }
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

async function uploadWasm(signer, wasmName) {
  const wasmBytes = fs.readFileSync(path.join(WASM_DIR, wasmName));
  const wasmHash = hash(wasmBytes);
  const res = await submitOp(
    signer,
    Operation.uploadContractWasm({ wasm: wasmBytes }),
    `upload ${wasmName}`
  );
  return { wasmHash, wasmHashHex: wasmHash.toString("hex"), txHash: res.txHash };
}

async function deployContract(signer, wasmHash, label) {
  const salt = crypto.randomBytes(32);
  const res = await submitOp(
    signer,
    Operation.createCustomContract({
      address: Address.fromString(signer.publicKey()),
      wasmHash,
      salt,
    }),
    `deploy ${label}`
  );
  const contractId = Address.fromScVal(res.rawReturnValue).toString();
  console.log(`  Deployed ${label}: ${contractId}`);
  return { contractId, txHash: res.txHash };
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

function makeRiskScVal(cfg) {
  return nativeToScVal(cfg, {
    type: {
      borrow_rate_bps: ["symbol", "u32"],
      debt_ceiling: ["symbol", "i128"],
      haircut_bps: ["symbol", "u32"],
      liquidation_bonus_bps: ["symbol", "u32"],
      liquidation_threshold_bps: ["symbol", "u32"],
      max_ltv_bps: ["symbol", "u32"],
    },
  });
}

async function main() {
  const net = await withRetry(() => assertTestnetRpc(config.rpcUrl), "assertTestnetRpc");
  console.log(`Connected to verified Stellar Testnet (protocol ${net.protocolVersion})`);

  const deployer = loadOrCreateKey(DEPLOYER_KEY_FILE);
  const liquidator = loadOrCreateKey(LIQUIDATOR_KEY_FILE);
  const adminAddr = deployer.publicKey();
  const liqAddr = liquidator.publicKey();
  await ensureFriendbotFunded(adminAddr);
  await ensureFriendbotFunded(liqAddr);
  console.log(`  Borrower/Admin: ${adminAddr}`);
  console.log(`  Liquidator:     ${liqAddr}`);

  const coreId = DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussCore;
  const factoryId = DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussFactory;
  const blendAdapterId = DEPLOYED_TRUSS_TESTNET_CONTRACTS.blendAdapter;
  const defindexAdapterId = DEPLOYED_TRUSS_TESTNET_CONTRACTS.defindexAdapter;
  const xlmId = VERIFIED_TESTNET_TOKENS.XLM.contractId;
  const blendPoolId = VERIFIED_TESTNET_PROTOCOLS.blend.testnetV2Pool;
  const defindexXlmVaultId = VERIFIED_TESTNET_PROTOCOLS.defindex.xlmVault;

  const coreContract = new Contract(coreId);
  const factoryContract = new Contract(factoryId);

  console.log("\n=== 1. Uploading & Deploying trss_token and trss_cdp to Stellar Testnet ===");
  const trssTokenWasm = await uploadWasm(deployer, "trss_token.wasm");
  const trssCdpWasm = await uploadWasm(deployer, "trss_cdp.wasm");

  const trssTokenDep = await deployContract(deployer, trssTokenWasm.wasmHash, "trss_token");
  const trssCdpDep = await deployContract(deployer, trssCdpWasm.wasmHash, "trss_cdp");

  const trssContract = new Contract(trssTokenDep.contractId);
  const cdpContract = new Contract(trssCdpDep.contractId);

  console.log("\n=== 2. Initializing trss_token, trss_cdp, and Wiring truss_factory ===");
  await submitOp(
    deployer,
    trssContract.call(
      "initialize",
      new Address(adminAddr).toScVal(),
      new Address(trssCdpDep.contractId).toScVal()
    ),
    "trss_token.initialize(minter=trss_cdp)"
  );

  await submitOp(
    deployer,
    cdpContract.call(
      "initialize",
      new Address(adminAddr).toScVal(),
      new Address(coreId).toScVal(),
      new Address(factoryId).toScVal(),
      new Address(trssTokenDep.contractId).toScVal(),
      xdr.ScVal.scvU32(5000),
      xdr.ScVal.scvU32(50)
    ),
    "trss_cdp.initialize"
  );

  await submitOp(
    deployer,
    factoryContract.call("set_cdp", new Address(trssCdpDep.contractId).toScVal()),
    "truss_factory.set_cdp(trss_cdp)"
  );

  console.log("\n=== 3. Creating Strategy Vault (tCDP), Depositing 200 XLM, Allocating to Blend + DeFindex ===");
  const allocs = xdr.ScVal.scvVec([
    makeAllocScVal(blendAdapterId, blendPoolId, xlmId, 5000),
    makeAllocScVal(defindexAdapterId, defindexXlmVaultId, xlmId, 5000),
  ]);
  const createCdpVaultRes = await submitOp(
    deployer,
    factoryContract.call(
      "create_strategy_vault",
      new Address(adminAddr).toScVal(),
      xdr.ScVal.scvBytes(crypto.randomBytes(32)),
      xdr.ScVal.scvString("TRUSS Collateral Yield Strategy"),
      xdr.ScVal.scvString("tCDP"),
      new Address(xlmId).toScVal(),
      allocs,
      xdr.ScVal.scvU32(1)
    ),
    "truss_factory.create_strategy_vault(tCDP)"
  );
  const cdpVaultId = String(createCdpVaultRes.returnValue.vault);
  const cdpVault = new Contract(cdpVaultId);
  console.log(`  Created Collateral Vault tCDP: ${cdpVaultId}`);

  const depRes = await submitOp(
    deployer,
    cdpVault.call(
      "deposit",
      new Address(xlmId).toScVal(),
      nativeToScVal(200_0000000n, { type: "i128" }),
      nativeToScVal(1n, { type: "i128" })
    ),
    "tCDP.deposit(200 XLM)"
  );
  const mintedShares = BigInt(depRes.returnValue);
  await submitOp(
    deployer,
    cdpVault.call("allocate_idle", new Address(xlmId).toScVal(), xdr.ScVal.scvU32(9500)),
    "tCDP.allocate_idle(200 XLM -> 50% Blend + 50% DeFindex)"
  );

  console.log("\n=== 4. Locking Shares in trss_cdp & Minting Real Testnet TRSS ===");
  // Collateral value is ~200 XLM * ~$0.121 = ~$24.20; 50% haircut/LTV allows ~$14.9 TRSS; borrow 10 TRSS safely
  const borrowAmount = 10_0000000n; // 10.0000000 TRSS
  const lockBorrowRes = await submitOp(
    deployer,
    cdpContract.call(
      "lock_and_borrow",
      new Address(adminAddr).toScVal(),
      new Address(cdpVaultId).toScVal(),
      nativeToScVal(mintedShares, { type: "i128" }),
      nativeToScVal(borrowAmount, { type: "i128" })
    ),
    "trss_cdp.lock_and_borrow(10 TRSS)"
  );

  const healthAfterBorrow = await readSim(deployer, trssCdpDep.contractId, "position_health", [
    new Address(adminAddr).toScVal(),
    new Address(cdpVaultId).toScVal(),
  ]);
  console.log(
    `  Health after borrow: Collateral=$${(Number(healthAfterBorrow.collateral_value_trss) / 1e7).toFixed(4)}, Debt=${(Number(healthAfterBorrow.total_debt) / 1e7).toFixed(4)} TRSS, HF=${(Number(healthAfterBorrow.health_factor_1e7) / 1e7).toFixed(4)}`
  );

  // Prove on-chain CollateralLocked guard blocks set_allocations while shares are locked
  let mutationBlocked = false;
  try {
    await readSim(deployer, cdpVaultId, "set_allocations", [allocs]);
  } catch (err) {
    if (String(err).includes("Error(Contract, #4)") || String(err).includes("CollateralLocked")) {
      mutationBlocked = true;
    }
  }
  console.log(`  On-chain post-lock mutation guard verified: blocked=${mutationBlocked}`);

  console.log("\n=== 5. Transferring 2 TRSS to Second Testnet Wallet & Repaying 4 TRSS + Releasing Partial Collateral ===");
  const transferRes = await submitOp(
    deployer,
    trssContract.call(
      "transfer",
      new Address(adminAddr).toScVal(),
      new Address(liqAddr).toScVal(),
      nativeToScVal(2_0000000n, { type: "i128" })
    ),
    "trss_token.transfer(2 TRSS -> liquidator)"
  );

  const partialRelease = mintedShares / 5n; // Release 20% shares after repaying 40% debt
  const repayReleaseRes = await submitOp(
    deployer,
    cdpContract.call(
      "repay_and_release",
      new Address(adminAddr).toScVal(),
      new Address(cdpVaultId).toScVal(),
      nativeToScVal(4_0000000n, { type: "i128" }),
      nativeToScVal(partialRelease, { type: "i128" })
    ),
    "trss_cdp.repay_and_release(4 TRSS burned, 20% shares released)"
  );

  console.log("\n=== 6. Funding On-Chain Stability Reserve (100 XLM) & Executing Real TRSS Redemption ===");
  const fundRes = await submitOp(
    deployer,
    cdpContract.call(
      "fund_reserve",
      new Address(adminAddr).toScVal(),
      new Address(xlmId).toScVal(),
      nativeToScVal(100_0000000n, { type: "i128" })
    ),
    "trss_cdp.fund_reserve(100 real Testnet XLM)"
  );

  const redeemReserveRes = await submitOp(
    deployer,
    cdpContract.call(
      "redeem_from_reserve",
      new Address(adminAddr).toScVal(),
      nativeToScVal(2_0000000n, { type: "i128" }),
      new Address(xlmId).toScVal(),
      nativeToScVal(1n, { type: "i128" })
    ),
    "trss_cdp.redeem_from_reserve(2 TRSS -> real Testnet XLM)"
  );
  const redeemedReserveXlm = BigInt(redeemReserveRes.returnValue);
  console.log(
    `  Redeemed 2.00 TRSS from live stability reserve -> ${(Number(redeemedReserveXlm) / 1e7).toFixed(7)} real Testnet XLM`
  );

  console.log("\n=== 7. Proving 100% Real Permissionless Liquidation on Testnet (Zero Mocked Prices) ===");
  // Register Risk Class 2 with initial 65% max LTV / 70% liq threshold
  await submitOp(
    deployer,
    coreContract.call(
      "set_risk_class",
      xdr.ScVal.scvU32(2),
      makeRiskScVal({
        borrow_rate_bps: 500,
        debt_ceiling: 10_000_000_0000000n,
        haircut_bps: 500,
        liquidation_bonus_bps: 500,
        liquidation_threshold_bps: 7000,
        max_ltv_bps: 6500,
      })
    ),
    "truss_core.set_risk_class(2, initial 70% liq threshold)"
  );

  const createLiqVaultRes = await submitOp(
    deployer,
    factoryContract.call(
      "create_strategy_vault",
      new Address(adminAddr).toScVal(),
      xdr.ScVal.scvBytes(crypto.randomBytes(32)),
      xdr.ScVal.scvString("TRUSS Liquidation Test Strategy"),
      xdr.ScVal.scvString("tLIQ"),
      new Address(xlmId).toScVal(),
      allocs,
      xdr.ScVal.scvU32(2)
    ),
    "truss_factory.create_strategy_vault(tLIQ, risk_class=2)"
  );
  const liqVaultId = String(createLiqVaultRes.returnValue.vault);
  const liqVault = new Contract(liqVaultId);

  const liqDepRes = await submitOp(
    deployer,
    liqVault.call(
      "deposit",
      new Address(xlmId).toScVal(),
      nativeToScVal(100_0000000n, { type: "i128" }),
      nativeToScVal(1n, { type: "i128" })
    ),
    "tLIQ.deposit(100 XLM)"
  );
  const liqVaultShares = BigInt(liqDepRes.returnValue);
  await submitOp(
    deployer,
    liqVault.call("allocate_idle", new Address(xlmId).toScVal(), xdr.ScVal.scvU32(9500)),
    "tLIQ.allocate_idle(100 XLM -> Blend + DeFindex)"
  );

  // Borrow 7.00 TRSS against ~$12.10 collateral (~58% LTV, safely inside 65% * 0.95 = 61.75%)
  const liqBorrowAmt = 7_0000000n;
  await submitOp(
    deployer,
    cdpContract.call(
      "lock_and_borrow",
      new Address(adminAddr).toScVal(),
      new Address(liqVaultId).toScVal(),
      nativeToScVal(liqVaultShares, { type: "i128" }),
      nativeToScVal(liqBorrowAmt, { type: "i128" })
    ),
    "trss_cdp.lock_and_borrow(tLIQ, 7 TRSS)"
  );

  // Send 7 TRSS to separate liquidator wallet so it can permissionlessly liquidate
  await submitOp(
    deployer,
    trssContract.call(
      "transfer",
      new Address(adminAddr).toScVal(),
      new Address(liqAddr).toScVal(),
      nativeToScVal(7_0000000n, { type: "i128" })
    ),
    "trss_token.transfer(7 TRSS -> liquidator)"
  );

  // Tighten Risk Class 2 threshold from 70% -> 52% via real on-chain governance (real Reflector prices!)
  await submitOp(
    deployer,
    coreContract.call(
      "set_risk_class",
      xdr.ScVal.scvU32(2),
      makeRiskScVal({
        borrow_rate_bps: 500,
        debt_ceiling: 10_000_000_0000000n,
        haircut_bps: 500,
        liquidation_bonus_bps: 500,
        liquidation_threshold_bps: 5200,
        max_ltv_bps: 4800,
      })
    ),
    "truss_core.set_risk_class(2, tighten liq_threshold -> 52%)"
  );

  const preLiqHealth = await readSim(deployer, trssCdpDep.contractId, "position_health", [
    new Address(adminAddr).toScVal(),
    new Address(liqVaultId).toScVal(),
  ]);
  console.log(
    `  tLIQ Pre-Liquidation Health: HF=${(Number(preLiqHealth.health_factor_1e7) / 1e7).toFixed(4)}, liquidatable=${preLiqHealth.liquidatable}`
  );

  // Separate Testnet wallet executes permissionless liquidation + atomic unwind to real XLM!
  const liquidateRes = await submitOp(
    liquidator,
    cdpContract.call(
      "liquidate",
      new Address(liqAddr).toScVal(),
      new Address(adminAddr).toScVal(),
      new Address(liqVaultId).toScVal(),
      nativeToScVal(7_0000000n, { type: "i128" }),
      new Address(xlmId).toScVal()
    ),
    "trss_cdp.liquidate(by separate liquidator wallet, auto-unwind -> XLM)"
  );
  const [repaidByLiq, xlmDeliveredToLiq] = liquidateRes.returnValue;
  console.log(
    `  Liquidation Executed: Burned ${(Number(repaidByLiq) / 1e7).toFixed(4)} TRSS -> Liquidator received ${(Number(xlmDeliveredToLiq) / 1e7).toFixed(7)} real Testnet XLM!`
  );

  const finalTrssSupply = BigInt(await readSim(deployer, trssTokenDep.contractId, "total_supply"));
  const finalTotalDebt = BigInt(await readSim(deployer, trssCdpDep.contractId, "total_debt"));
  const finalBadDebt = BigInt(await readSim(deployer, trssCdpDep.contractId, "bad_debt"));
  const finalReserveXlm = BigInt(
    await readSim(deployer, trssCdpDep.contractId, "reserve_balance", [new Address(xlmId).toScVal()])
  );
  console.log(
    `  Final Protocol State: TRSS Supply=${(Number(finalTrssSupply) / 1e7).toFixed(4)}, TotalDebt=${(Number(finalTotalDebt) / 1e7).toFixed(4)}, BadDebt=${(Number(finalBadDebt) / 1e7).toFixed(4)}, ReserveXLM=${(Number(finalReserveXlm) / 1e7).toFixed(4)}`
  );

  // Save into docs/deployments/testnet.json
  const manifestPath = path.join(ROOT, "docs/deployments/testnet.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  manifest.updatedAt = new Date().toISOString();
  manifest.contracts.trss_token = trssTokenDep.contractId;
  manifest.contracts.trss_cdp = trssCdpDep.contractId;
  manifest.contracts.cdp_collateral_vault = cdpVaultId;
  manifest.contracts.liquidation_demo_vault = liqVaultId;

  manifest.explorerLinks.trss_token = buildTestnetExplorerContractUrl(trssTokenDep.contractId);
  manifest.explorerLinks.trss_cdp = buildTestnetExplorerContractUrl(trssCdpDep.contractId);
  manifest.explorerLinks.phase4LockBorrowTx = buildTestnetExplorerTxUrl(lockBorrowRes.txHash);
  manifest.explorerLinks.phase4TransferTrssTx = buildTestnetExplorerTxUrl(transferRes.txHash);
  manifest.explorerLinks.phase4RepayReleaseTx = buildTestnetExplorerTxUrl(repayReleaseRes.txHash);
  manifest.explorerLinks.phase4FundReserveTx = buildTestnetExplorerTxUrl(fundRes.txHash);
  manifest.explorerLinks.phase4RedeemReserveTx = buildTestnetExplorerTxUrl(redeemReserveRes.txHash);
  manifest.explorerLinks.phase4LiquidationTx = buildTestnetExplorerTxUrl(liquidateRes.txHash);

  manifest.phase4LiveVerification = {
    liquidatorAddress: liqAddr,
    cdpCollateralVault: cdpVaultId,
    liquidationDemoVault: liqVaultId,
    postLockMutationGuardBlocked: mutationBlocked,
    borrowedTrss: borrowAmount.toString(),
    transferredTrssToSecondWallet: "20000000",
    repaidAndBurnedTrss: "40000000",
    releasedShares: partialRelease.toString(),
    stabilityReserveFundedXlm: "1000000000",
    redeemedReserveTrss: "20000000",
    redeemedReserveXlmOut: redeemedReserveXlm.toString(),
    liquidationPreHealthFactor1e7: BigInt(preLiqHealth.health_factor_1e7).toString(),
    liquidationBurnedTrss: BigInt(repaidByLiq).toString(),
    liquidationDeliveredXlmToLiquidator: BigInt(xlmDeliveredToLiq).toString(),
    finalTrssSupply: finalTrssSupply.toString(),
    finalTotalDebt: finalTotalDebt.toString(),
    finalBadDebt: finalBadDebt.toString(),
    finalReserveXlm: finalReserveXlm.toString(),
  };

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  console.log("\nPhase 4 live verification saved to docs/deployments/testnet.json");
}

main().catch((err) => {
  console.error("Phase 4 live Testnet deployment failed:", err);
  process.exit(1);
});
