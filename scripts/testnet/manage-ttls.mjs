#!/usr/bin/env node
/**
 * TRUSS Soroban Contract TTL Health Monitor & Active Extender (Stellar Testnet Only).
 * Usage:
 *   node scripts/testnet/manage-ttls.mjs          # Read-only TTL audit
 *   node scripts/testnet/manage-ttls.mjs --extend # Actively extends any contract below 200,000 ledgers
 */
import fs from "node:fs";
import path from "node:path";
import {
  Address,
  Keypair,
  Operation,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";
import { Server, assembleTransaction } from "@stellar/stellar-sdk/rpc";
import {
  DEFAULT_TESTNET_RPC_URL,
  DEPLOYED_TRUSS_TESTNET_CONTRACTS,
  STELLAR_TESTNET_PASSPHRASE,
  assertTestnetRpc,
} from "../../packages/stellar/dist/src/index.js";

const RPC_URL = process.env.SOROBAN_RPC_URL || DEFAULT_TESTNET_RPC_URL;
const WARN_LEDGERS = 50_000; // ~3 days
const EXTEND_THRESHOLD = 200_000; // ~11.5 days
const EXTEND_TO = 518_400; // ~30 days
const SHOULD_EXTEND = process.argv.includes("--extend");
const KEY_FILE = path.join(
  process.env.HOME || "/tmp",
  ".config/stellar/identity/truss-testnet-deployer.json"
);

async function extendContractInstanceTtl(server, signer, name, contractId) {
  const account = await server.getAccount(signer.publicKey());
  const footprintKey = xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: Address.fromString(contractId).toScAddress(),
      key: xdr.ScVal.scvLedgerKeyContractInstance(),
      durability: xdr.ContractDataDurability.persistent(),
    })
  );

  const tx = new TransactionBuilder(account, {
    fee: "100000",
    networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
  })
    .addOperation(Operation.extendFootprintTtl({ extendTo: EXTEND_TO }))
    .setSorobanData(
      new xdr.SorobanTransactionData({
        ext: new xdr.SorobanTransactionDataExt(0),
        resources: new xdr.SorobanResources({
          footprint: new xdr.LedgerFootprint({
            readOnly: [footprintKey],
            readWrite: [],
          }),
          instructions: 0,
          diskReadBytes: 0,
          writeBytes: 0,
        }),
        resourceFee: xdr.Int64.fromString("0"),
      })
    )
    .setTimeout(60)
    .build();

  const sim = await server.simulateTransaction(tx);
  if ("error" in sim && sim.error) {
    throw new Error(`TTL extend sim failed for ${name}: ${sim.error}`);
  }
  const prepared = assembleTransaction(tx, sim).build();
  prepared.sign(signer);
  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR") {
    throw new Error(`TTL extend send failed for ${name}: ${JSON.stringify(sent.errorResult)}`);
  }
  for (let i = 0; i < 30; i++) {
    const status = await server.getTransaction(sent.hash);
    if (status.status === "SUCCESS") {
      console.log(`  EXTENDED ${name} -> +${EXTEND_TO} ledgers | tx=${sent.hash}`);
      return;
    }
    if (status.status === "FAILED") {
      throw new Error(`TTL extend FAILED for ${name} (tx=${sent.hash})`);
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
}

async function main() {
  const net = await assertTestnetRpc(RPC_URL);
  const server = new Server(RPC_URL);
  console.log(
    `Checking Soroban TTLs on Stellar Testnet (protocol ${net.protocolVersion}, extend=${SHOULD_EXTEND})...`
  );

  let signer = null;
  if (SHOULD_EXTEND) {
    const saved = JSON.parse(fs.readFileSync(KEY_FILE, "utf8"));
    signer = Keypair.fromSecret(saved.secret);
  }

  let failed = false;
  for (const [name, contractId] of Object.entries(DEPLOYED_TRUSS_TESTNET_CONTRACTS)) {
    const key = xdr.LedgerKey.contractData(
      new xdr.LedgerKeyContractData({
        contract: Address.fromString(contractId).toScAddress(),
        key: xdr.ScVal.scvLedgerKeyContractInstance(),
        durability: xdr.ContractDataDurability.persistent(),
      })
    );
    const res = await server.getLedgerEntries(key);
    const entry = res.entries?.[0];
    if (!entry) {
      console.error(`ARCHIVED/MISSING: ${name} (${contractId})`);
      failed = true;
      continue;
    }
    const rem = entry.liveUntilLedgerSeq - res.latestLedger;
    const days = (rem * 5) / 86_400;
    const tag = rem < WARN_LEDGERS ? "LOW_TTL" : "OK";
    console.log(
      `${tag.padEnd(8)} ${name.padEnd(22)} ${contractId} | +${rem} ledgers (~${days.toFixed(1)} days)`
    );

    if (SHOULD_EXTEND && signer && rem < EXTEND_THRESHOLD) {
      await extendContractInstanceTtl(server, signer, name, contractId);
    } else if (rem < WARN_LEDGERS) {
      failed = true;
    }
  }

  if (failed) process.exit(1);
}

main().catch((err) => {
  console.error("TTL check failed:", err);
  process.exit(1);
});
