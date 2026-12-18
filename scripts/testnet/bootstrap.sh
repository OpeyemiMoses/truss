#!/usr/bin/env bash
set -euo pipefail

# TRUSS One-Command Idempotent Stellar Testnet Reset Bootstrapper
# Strictly locked to Stellar Testnet. Never accepts Mainnet configuration.

export PATH="/Users/user/.local/bin:$PATH"

if [[ "${STELLAR_NETWORK:-TESTNET}" != "TESTNET" ]]; then
  echo "FAIL-CLOSED: Refusing non-TESTNET bootstrap." >&2
  exit 1
fi

echo "=== 1. Verifying live Stellar Testnet external dependencies ==="
pnpm check:testnet

echo "=== 2. Building optimized Soroban contracts (wasm32v1-none) ==="
pnpm build:contracts

echo "=== 3. Building shared TypeScript packages ==="
pnpm --filter @truss/schemas --filter @truss/stellar --filter @truss/backend build

echo "=== 4. Running Phase 2 Core + Factory + Vault Testnet deployment ==="
node scripts/testnet/deploy-phase2.mjs

echo "=== 5. Syncing deployed Phase 2 addresses, then deploying Phase 3 Adapters ==="
echo "Note: After a full quarterly Stellar Testnet reset, update DEPLOYED_TRUSS_TESTNET_CONTRACTS"
echo "in packages/stellar/src/constants.ts from docs/deployments/testnet.json, rebuild @truss/stellar,"
echo "and run deploy-phase3.mjs -> deploy-phase4.mjs -> bootstrap-phase5-liquidity.mjs."
