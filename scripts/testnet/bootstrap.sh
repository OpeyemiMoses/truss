#!/usr/bin/env bash
set -euo pipefail

# TRUSS Stellar Testnet Bootstrap Script
# Locked to Stellar Testnet. Rejects any non-TESTNET configuration.

export PATH="/Users/user/.local/bin:$PATH"

if [[ "${STELLAR_NETWORK:-TESTNET}" != "TESTNET" ]]; then
  echo "FAIL-CLOSED: Refusing non-TESTNET bootstrap." >&2
  exit 1
fi

echo "=== 1. Verifying Stellar Testnet external dependencies ==="
pnpm verify:testnet-deps

echo "=== 2. Building Soroban contracts (wasm32v1-none) ==="
pnpm build:contracts

echo "=== 3. Building shared TypeScript packages ==="
pnpm --filter @truss/schemas --filter @truss/stellar --filter @truss/backend build

echo "=== 4. Deploying core contracts (truss_core, truss_factory, vault WASM) ==="
node scripts/testnet/deploy-core.mjs

echo "=== Next steps after a full Testnet reset ==="
echo "Update DEPLOYED_TRUSS_TESTNET_CONTRACTS in packages/stellar/src/constants.ts"
echo "from docs/deployments/testnet.json, rebuild @truss/stellar, then run:"
echo "  node scripts/testnet/deploy-adapters.mjs"
echo "  node scripts/testnet/deploy-cdp.mjs"
echo "  node scripts/testnet/seed-liquidity.mjs"
