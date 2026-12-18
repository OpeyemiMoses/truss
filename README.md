# TRUSS

**Build your strategy. Keep your capital working. Unlock its liquidity.**

TRUSS is a Stellar-native personal yield strategy and collateral-backed liquidity protocol built on Soroban for **Stellar Testnet**.

> **STELLAR TESTNET ONLY:** Every contract, integration, wallet check, and transaction in this repository targets Stellar Testnet (`Test SDF Network ; September 2015`). TRSS is a Testnet asset with no real monetary value and is not redeemable for real USD. Fail-closed guards reject Mainnet passphrases, RPC URLs, explorer URLs, and wallet networks.

---

## Architecture

TRUSS connects two on-chain systems:

1. **Personal Yield Strategy Vaults:** Isolated per-strategy Soroban vaults (`truss_strategy_vault`) deployed via `truss_factory`, allocating user deposits across verified Stellar Testnet protocols (Blend v2 and DeFindex) with Soroswap multi-hop routing and Reflector SEP-40 on-chain NAV valuation.
2. **TRSS Collateralized Liquidity Protocol:** Lock factory-verified, instant-liquidity strategy shares in `trss_cdp` to mint transferable SEP-41 `TRSS`, trade on Soroswap Testnet liquidity pools, repay and atomically burn `TRSS`, and execute permissionless liquidations or stability reserve redemptions.

### Soroban Smart Contracts (`contracts/`)

| Contract | Responsibility |
|---|---|
| `truss_core` | Token SAC registry, protocol/adapter allowlists, role access control, pause switches, oracle staleness config, risk classes |
| `truss_factory` | Deterministic isolated `truss_strategy_vault` deployer and `is_valid_vault` provenance registry |
| `truss_strategy_vault` | SEP-41 strategy shares, virtual-share inflation protection, Reflector NAV, allocation/swap/unwind execution, collateral-lock guards |
| `trss_token` | SEP-41 Testnet TRSS token with minting restricted exclusively to `trss_cdp` |
| `trss_cdp` | Collateral custody, fixed-point interest accrual, atomic borrow/repay/burn/release, permissionless liquidation, bad-debt accounting, stability reserve |
| `adapters/blend_adapter` | Blend v2 pool supply/withdraw and live `b_rate` valuation |
| `adapters/defindex_adapter` | DeFindex vault deposit/withdraw and share-to-asset valuation |
| `adapters/soroswap_adapter` | Stateless Soroswap router swap execution |

---

## Stellar Testnet Deployments

Full deployment metadata and verified transaction links are recorded in [docs/deployments/testnet.json](docs/deployments/testnet.json). External protocol addresses and token SAC mappings are documented in [docs/integrations/TESTNET_INTEGRATIONS.md](docs/integrations/TESTNET_INTEGRATIONS.md).

| Contract | Stellar Testnet Contract ID |
|---|---|
| `truss_core` | `CAFWJ44LHYZY7YCYSYQIMDIHS43W6YQWYUVJDUSLVRJBXW4PMMAVEEI7` |
| `truss_factory` | `CCVIOXPGT7P5HYFNKD55W5ZMS6EYB7S6ZYGNTYRRR2XZ2YA7YSQQXO6S` |
| `trss_token` | `CD5KJTRLOLP6LI5OHGCA5SN5FRPHA6DRXMZ6AJPN5MY7DU7OBL35LNPL` |
| `trss_cdp` | `CA6LKPX2N6SNOHIIUZP4AQSZWHD44ZX2DZIDQ2NMLSBC3X5REEOXJ347` |
| `blend_adapter` | `CA4XSLVHQSNMHTD3YAAJNXHUEMJLZVGC7MIZVJ73RZLFAL232FL646Z4` |
| `defindex_adapter` | `CC5EH4OKSA4M6S75YM6M5OTCLS7XWC2TYBFKU6EZXFZQVOAE5ZDMQF54` |
| `soroswap_adapter` | `CDUEM7WCAVCE62QENWE5UPMQQYZWQZ7MPNSIQ3FGBKLZENSKZQVW34OH` |
| `multi_venue_vault` (`tMULTI`) | `CDTMQQQP4NTTHLDWTNNZZ5EQJ6ZUSAFPYJ3F5Y37N6Q676YVMCOMZVDL` |
| `cdp_collateral_vault` (`tCDP`) | `CCROOUSQWUMIURBSB2DXTMRXJYCKRKY5A76PPNXK5TDAU3JZAAM6IKEU` |
| Soroswap `TRSS / BLEND_USDC` Pool | `CDLYOWY2FYZY7622TVCO5B3YCMXVMEKQEPXLGN4BMA3TMRT6IKI37URY` |
| Soroswap `TRSS / XLM` Pool | `CBSQ6JFGKSWX4WFO2C5UQMUWUIAQOAGCEVNHEHUA5OOCMXID72N2Y2BV` |

---

## Repository Layout

```text
truss/
├── apps/web/                     # Next.js web application
├── services/backend/             # Fastify API, Soroban event indexer, snapshot worker, risk monitor
├── contracts/                    # Rust / Soroban smart contract workspace
├── packages/stellar/             # Testnet guards, RPC readers, Soroswap quoter, rebalance planner, tx builders
├── packages/schemas/             # Shared Zod validation schemas & fixed-point formatters
├── scripts/checks/               # Testnet dependency, network guard, and punctuation checks
├── scripts/testnet/              # Testnet deployment, liquidity seeding, and TTL management scripts
├── tests/testnet/                # End-to-end API and on-chain adversarial security test suites
└── docs/                         # Integration matrix, deployment manifest, threat model, ADRs
```

---

## How to run

### Prerequisites
- Node.js 20+ and `pnpm`
- Freighter browser wallet switched to **Stellar Testnet** (for signing interactive transactions)
- Optional (for compiling or testing Rust contracts): Rust toolchain with `wasm32v1-none` target (`rustup target add wasm32v1-none`) and Stellar CLI v30+

### 1. Install and Start the Web Application
No private keys or paid API keys are required to run the app. All defaults target public Stellar Testnet endpoints (see `.env.example`).

```bash
pnpm install
cp .env.example .env
pnpm --filter @truss/schemas --filter @truss/stellar build
pnpm dev:web
```

Then open:
- Landing Page: `http://localhost:3000`
- Interactive App: `http://localhost:3000/app`

### 2. Optional: Start the Backend Indexer & API
```bash
pnpm dev:backend
```

### 3. Verify Contracts, Tests, and Live Stellar Testnet State
```bash
# Run punctuation lint, fail-closed Testnet guards, TypeScript tests, and Rust Soroban unit tests
pnpm check:all

# Compile optimized Soroban WASMs (requires stellar-cli v30+)
pnpm build:contracts

# Verify live Stellar Testnet external dependencies and deployed contract TTLs
pnpm verify:testnet-deps
pnpm verify:ttls
```

See [AGENTS.md](AGENTS.md) for a concise agent and judge walkthrough, and [docs/deployments/testnet.json](docs/deployments/testnet.json) for verifiable Stellar Expert links to all deployed contracts and end-to-end transactions.

---

## Security & Documentation

- [docs/security/THREAT_MODEL.md](docs/security/THREAT_MODEL.md)
- [docs/decisions/ARCHITECTURE_DECISIONS.md](docs/decisions/ARCHITECTURE_DECISIONS.md)
- [docs/integrations/TESTNET_INTEGRATIONS.md](docs/integrations/TESTNET_INTEGRATIONS.md)
