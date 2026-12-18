#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const envExample = fs.readFileSync(path.join(ROOT, ".env.example"), "utf8");

assert.ok(
  envExample.includes("NEXT_PUBLIC_STELLAR_NETWORK=TESTNET"),
  ".env.example must pin NEXT_PUBLIC_STELLAR_NETWORK=TESTNET"
);
assert.ok(
  envExample.includes("Test SDF Network ; September 2015"),
  ".env.example must include exact Stellar Testnet passphrase"
);
assert.ok(
  !envExample.includes("Public Global Stellar Network"),
  ".env.example must never include Stellar Mainnet passphrase"
);
assert.ok(
  !envExample.includes("mainnet.sorobanrpc.com"),
  ".env.example must never reference Mainnet RPC"
);

// Verify no script in scripts/ contains "--network mainnet" or "--network public"
const scriptsDir = path.join(ROOT, "scripts");
function scanDir(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) scanDir(full);
    else if (entry.isFile() && !full.endsWith("verify-network-guards.mjs")) {
      const text = fs.readFileSync(full, "utf8");
      assert.ok(
        !/--network\s+(mainnet|public)/i.test(text),
        `Forbidden Mainnet deployment flag found in ${path.relative(ROOT, full)}`
      );
    }
  }
}
scanDir(scriptsDir);

console.log("OK: Fail-closed Stellar Testnet configuration guards verified.");
