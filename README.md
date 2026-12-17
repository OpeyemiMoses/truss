# TRUSS

**Build your strategy. Keep your capital working. Unlock its liquidity.**

TRUSS is a Stellar-native personal yield strategy and collateral-backed liquidity protocol built on Soroban (**Stellar Testnet only, 100% real on-chain, zero mocks**).

> **STELLAR TESTNET ONLY:** Every contract, integration, wallet check, and demonstration in this repository targets **Stellar Testnet** (`Test SDF Network ; September 2015`). TRSS is a Testnet demonstration asset with no real monetary value and is not redeemable for real dollars. Mainnet configurations are rejected by fail-closed guards across frontend, backend, and deployment scripts.

---

## Architecture Overview

TRUSS combines two connected on-chain systems:

1. **Personal Yield Strategy Platform:** Isolated per-strategy Soroban vaults (`truss_strategy_vault`) deployed by `truss_factory`, allocating user deposits across live verified Stellar Testnet DeFi protocols (Blend TestnetV2 and DeFindex Testnet) with live Soroswap Testnet routing and Reflector SEP-40 on-chain NAV valuation.
2. **TRSS Collateral-Backed Liquidity Protocol:** Lock factory-verified, instant-liquidity strategy shares in `trss_cdp` to mint transferable SEP-41 `TRSS`, trade on live Soroswap Testnet LP pools, repay and atomically burn `TRSS`, and execute permissionless liquidations and on-chain Testnet reserve redemptions.

### Soroban-Consolidated Contracts (`contracts/`)

| Contract | Responsibility |
|---|---|
| `truss_core` | Approved token SAC registry, protocol/vault/adapter allowlists, roles, pauses, timelocks |
| `truss_factory` | Deterministic isolated `truss_strategy_vault` deployer and `is_valid_vault` provenance registry |
| `truss_strategy_vault` | SEP-41/SEP-56-style personal vault shares, allocation targets (10,000 bps), live Reflector NAV, collateral-lock guards |
| `trss_token` | SEP-41 Testnet TRSS token with mint/burn authority restricted to `trss_cdp` |
| `trss_cdp` | Collateral custody, Reflector SEP-40 reader, fixed-point debt/interest, atomic borrow/repay/burn, permissionless liquidation, on-chain redemption reserve |
| `adapters/blend_adapter` | Live Blend TestnetV2 adapter (`CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF`) |
| `adapters/defindex_adapter` | Live DeFindex Testnet vault adapter (`CDSCWE4GLNBYYTES2OCYDFQA2LLY4RBIAX6ZI32VSUXD7GO6HRPO4A32`) |
| `adapters/soroswap_adapter` | Live Soroswap Testnet router adapter (`CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD`) |

---

## Repository Structure

```text
truss/
├── apps/web/                     # Next.js institutional UI + wallet-gated /admin
├── services/backend/             # Fastify API + Soroban Testnet RPC & event indexer
├── contracts/                    # Rust / Soroban smart contracts workspace
├── packages/stellar/             # Fail-closed Stellar Testnet guards & verified SAC registry
├── packages/schemas/             # Shared Zod schemas & fixed-point math utilities
├── scripts/checks/               # Live Testnet RPC probe, network-guard check, no-em-dash check
├── docs/integrations/            # Verified live Stellar Testnet Compatibility Matrix
├── docs/security/                # Threat model & security invariants
└── docs/decisions/               # Architecture Decision Records
```

---

## Verified Live Testnet Dependencies

See [docs/integrations/COMPATIBILITY_MATRIX.md](docs/integrations/COMPATIBILITY_MATRIX.md) for full RPC-verified addresses, TTLs, reserve utilization, and SAC token alignment (`NATIVE_XLM_SAC`, `BLEND_USDC`, `CIRCLE_USDC`).

---

## Quick Start (Phase 1)

### Prerequisites
- Node.js 20+ and `pnpm`
- Rust toolchain with `wasm32v1-none` target (`rustup target add wasm32v1-none`)
- Stellar CLI v30+ (`stellar --version`)

### Install and Verify
```bash
pnpm install
cp .env.example .env

# Run all quality, zero-em-dash, network-guard, TypeScript, and Rust tests
pnpm check:all

# Probe live Stellar Testnet RPC to verify Blend, DeFindex, Soroswap, and Reflector
pnpm check:testnet

# Build Soroban contracts to WASM
pnpm build:contracts
```

### Run Web and Backend (Testnet)
```bash
pnpm dev:backend
pnpm dev:web
```

---

## Security and Limitations

- **Testnet only:** Not audited and not approved for Stellar Mainnet.
- **Zero mocks:** All displayed prices, pool reserves, and protocol states come directly from live Stellar Testnet RPC.
- See [TRUSS_BLUEPRINT.md](TRUSS_BLUEPRINT.md), [docs/security/THREAT_MODEL.md](docs/security/THREAT_MODEL.md), and [docs/decisions/ARCHITECTURE_DECISIONS.md](docs/decisions/ARCHITECTURE_DECISIONS.md).
