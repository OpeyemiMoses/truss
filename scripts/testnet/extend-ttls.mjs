#!/usr/bin/env node
/**
 * TRUSS Soroban Contract TTL Health Monitor (Stellar Testnet Only).
 * Inspects remaining instance TTL across all deployed TRUSS contracts and Soroswap TRSS pools
 * and exits non-zero if any contract is archived or below the safe threshold.
 */
import { Address, xdr } from "@stellar/stellar-sdk";
import { Server } from "@stellar/stellar-sdk/rpc";
import {
  DEFAULT_TESTNET_RPC_URL,
  DEPLOYED_TRUSS_TESTNET_CONTRACTS,
  assertTestnetRpc,
} from "../../packages/stellar/dist/src/index.js";

const RPC_URL = process.env.SOROBAN_RPC_URL || DEFAULT_TESTNET_RPC_URL;
const WARN_LEDGERS = 50_000; // ~3 days

async function main() {
  const net = await assertTestnetRpc(RPC_URL);
  const server = new Server(RPC_URL);
  console.log(`Checking Soroban TTLs on Stellar Testnet (protocol ${net.protocolVersion})...`);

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
    if (rem < WARN_LEDGERS) failed = true;
  }

  if (failed) process.exit(1);
}

main().catch((err) => {
  console.error("TTL check failed:", err);
  process.exit(1);
});
