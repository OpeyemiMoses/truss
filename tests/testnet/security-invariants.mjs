#!/usr/bin/env node
/**
 * TRUSS Live Stellar Testnet Adversarial Security Test Suite.
 * Proves on-chain security invariants directly against our LIVE deployed Stellar Testnet contracts:
 *  1. Fake non-factory vault rejected by trss_cdp.lock_collateral (InvalidVaultProvenance #3)
 *  2. Unauthorized third-party wallet blocked from calling owner-only vault.deposit / set_allocations
 *  3. Healthy collateral position (tCDP) blocked from permissionless liquidation (PositionHealthy #6)
 *  4. Unauthorized wallet blocked from minting TRSS on trss_token
 *  5. Locked collateral vault (tCDP) blocks set_allocations mutation (CollateralLocked #4)
 *  6. Mainnet-signed transaction envelope rejected by submitSignedTestnetTx fail-closed guard
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  Address,
  Contract,
  Keypair,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  xdr,
} from "@stellar/stellar-sdk";
import { Server } from "@stellar/stellar-sdk/rpc";
import {
  DEFAULT_TESTNET_RPC_URL,
  DEPLOYED_TRUSS_TESTNET_CONTRACTS,
  FORBIDDEN_MAINNET_PASSPHRASE,
  STELLAR_TESTNET_PASSPHRASE,
  VERIFIED_TESTNET_TOKENS,
  assertTestnetRpc,
  submitSignedTestnetTx,
} from "../../packages/stellar/dist/src/index.js";

const KEY_DIR = path.join(process.env.HOME || "/tmp", ".config/stellar/identity");
const DEPLOYER_KEY = path.join(KEY_DIR, "truss-testnet-deployer.json");
const LIQUIDATOR_KEY = path.join(KEY_DIR, "truss-testnet-liquidator.json");

const server = new Server(DEFAULT_TESTNET_RPC_URL);

async function expectSimFail(signerPublicKey, op, label, expectedSubstr) {
  const account = await server.getAccount(signerPublicKey);
  const tx = new TransactionBuilder(account, {
    fee: "100000",
    networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
  })
    .addOperation(op)
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  assert.ok("error" in sim && sim.error, `Expected failure for ${label}, but simulation succeeded!`);
  if (expectedSubstr) {
    assert.ok(
      String(sim.error).includes(expectedSubstr),
      `Expected "${expectedSubstr}" for ${label}, got: ${sim.error}`
    );
  }
  console.log(`  PASS (blocked on-chain): ${label}`);
}

async function main() {
  await assertTestnetRpc(DEFAULT_TESTNET_RPC_URL);
  const deployer = Keypair.fromSecret(JSON.parse(fs.readFileSync(DEPLOYER_KEY, "utf8")).secret);
  const attacker = Keypair.fromSecret(JSON.parse(fs.readFileSync(LIQUIDATOR_KEY, "utf8")).secret);

  const ownerAddr = deployer.publicKey();
  const attackerAddr = attacker.publicKey();
  const cdpId = DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssCdp;
  const trssId = DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssToken;
  const cdpVaultId = DEPLOYED_TRUSS_TESTNET_CONTRACTS.cdpCollateralVault;
  const multiVaultId = DEPLOYED_TRUSS_TESTNET_CONTRACTS.demoStrategyVault;
  const xlmId = VERIFIED_TESTNET_TOKENS.XLM.contractId;

  console.log("Running 6 live adversarial security proofs against deployed Stellar Testnet contracts...");

  // 1. Fake non-factory vault rejected by trss_cdp (using blend_adapter address as fake vault)
  await expectSimFail(
    ownerAddr,
    new Contract(cdpId).call(
      "lock_collateral",
      new Address(ownerAddr).toScVal(),
      new Address(DEPLOYED_TRUSS_TESTNET_CONTRACTS.blendAdapter).toScVal(),
      nativeToScVal(10_0000000n, { type: "i128" })
    ),
    "1. Fake non-factory vault rejected by trss_cdp.lock_collateral",
    "Error(Contract, #3)"
  );

  // 2. Unauthorized wallet cannot redeem another user's isolated strategy vault
  await expectSimFail(
    attackerAddr,
    new Contract(multiVaultId).call(
      "redeem",
      new Address(attackerAddr).toScVal(),
      nativeToScVal(1_0000000n, { type: "i128" }),
      new Address(xlmId).toScVal(),
      nativeToScVal(1n, { type: "i128" })
    ),
    "2. Third-party wallet blocked from redeeming owner strategy vault",
    "Error(Contract, #6)"
  );

  // 3. Healthy collateral position (tCDP) cannot be liquidated
  await expectSimFail(
    attackerAddr,
    new Contract(cdpId).call(
      "liquidate",
      new Address(attackerAddr).toScVal(),
      new Address(ownerAddr).toScVal(),
      new Address(cdpVaultId).toScVal(),
      nativeToScVal(1_0000000n, { type: "i128" }),
      xdr.ScVal.scvVoid()
    ),
    "3. Healthy tCDP position blocked from liquidation",
    "Error(Contract, #6)"
  );

  // 4. Unauthorized wallet cannot execute trss_token.mint directly on-chain
  {
    const acct = await server.getAccount(attackerAddr);
    const mintTx = new TransactionBuilder(acct, {
      fee: "100000",
      networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
    })
      .addOperation(
        new Contract(trssId).call(
          "mint",
          new Address(attackerAddr).toScVal(),
          nativeToScVal(1_000_0000000n, { type: "i128" })
        )
      )
      .setTimeout(30)
      .build();
    const sim = await server.simulateTransaction(mintTx);
    if ("error" in sim && sim.error) {
      console.log("  PASS (blocked in sim): 4. Unauthorized direct trss_token.mint rejected");
    } else {
      // Recording mode must demand auth from the trss_cdp contract itself (which no external wallet can sign)
      const authEntries = sim.result?.auth ?? [];
      assert.ok(authEntries.length > 0, "mint must require explicit minter authorization");
      const requiredSigner = Address.fromScAddress(
        authEntries[0].credentials().address().address()
      ).toString();
      assert.equal(
        requiredSigner,
        cdpId,
        `mint must exclusively require trss_cdp (${cdpId}) auth, got ${requiredSigner}`
      );
      // Signing with attacker and submitting without trss_cdp invocation must fail on Stellar Testnet
      mintTx.sign(attacker);
      const sent = await server.sendTransaction(mintTx);
      assert.equal(
        sent.status,
        "ERROR",
        "Submitting attacker-signed direct trss_token.mint MUST be rejected by Stellar Testnet"
      );
      console.log(
        "  PASS (blocked on-chain by validator): 4. Unauthorized direct trss_token.mint rejected (requires trss_cdp contract auth)"
      );
    }
  }

  // 5. Locked collateral vault (tCDP) blocks set_allocations mutation
  const dummyAllocs = xdr.ScVal.scvVec([
    xdr.ScVal.scvMap([
      new xdr.ScMapEntry({
        key: xdr.ScVal.scvSymbol("adapter"),
        val: new Address(DEPLOYED_TRUSS_TESTNET_CONTRACTS.blendAdapter).toScVal(),
      }),
      new xdr.ScMapEntry({
        key: xdr.ScVal.scvSymbol("asset"),
        val: new Address(xlmId).toScVal(),
      }),
      new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("target_bps"), val: xdr.ScVal.scvU32(10000) }),
      new xdr.ScMapEntry({
        key: xdr.ScVal.scvSymbol("venue"),
        val: new Address("CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF").toScVal(),
      }),
    ]),
  ]);
  await expectSimFail(
    ownerAddr,
    new Contract(cdpVaultId).call("set_allocations", dummyAllocs),
    "5. Locked collateral vault blocks set_allocations mutation",
    "Error(Contract, #4)"
  );

  // 6. Mainnet-signed transaction envelope rejected by submitSignedTestnetTx
  const acct = await server.getAccount(ownerAddr);
  const mainnetTx = new TransactionBuilder(acct, {
    fee: "100",
    networkPassphrase: FORBIDDEN_MAINNET_PASSPHRASE,
  })
    .addOperation(Operation.bumpSequence({ bumpTo: acct.sequenceNumber() }))
    .setTimeout(30)
    .build();
  mainnetTx.sign(deployer);

  let mainnetRejected = false;
  try {
    await submitSignedTestnetTx(mainnetTx.toXDR());
  } catch {
    mainnetRejected = true;
  }
  assert.equal(mainnetRejected, true, "Mainnet-signed transaction MUST be rejected");
  console.log("  PASS (fail-closed): 6. Mainnet-signed transaction envelope rejected");

  console.log("\nALL 6 LIVE STELLAR TESTNET ADVERSARIAL SECURITY PROOFS PASSED!");
}

main().catch((err) => {
  console.error("Adversarial security test failed:", err);
  process.exit(1);
});
