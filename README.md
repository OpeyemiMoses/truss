# TRUSS

**Build your strategy. Keep your capital working. Unlock its liquidity.**

TRUSS is a Stellar-native personal yield strategy and collateral-backed liquidity protocol built on Soroban for **Stellar Testnet**.

> **STELLAR TESTNET ONLY:** Every contract, integration, wallet check, and transaction in this repository targets Stellar Testnet (`Test SDF Network ; September 2015`). TRSS is a Testnet asset with no real monetary value and is not redeemable for real USD. Fail-closed guards reject Mainnet passphrases, RPC URLs, explorer URLs, and wallet networks.

---

## Who TRUSS Is For

- **Stellar DeFi holders:** Compose a diversified yield portfolio across Blend v2 (`XLM`, `USDC`, `wETH`, `wBTC`) and DeFindex (`XLM`, `USDC`) from a single `XLM` or `USDC` deposit without manually swapping or configuring classic asset trustlines.
- **Active borrowers & yield farmers:** Lock earning strategy vault shares in `trss_cdp` to mint **TRUSS Dollar (`TRSS`)** for immediate liquidity while keeping 100% of underlying Blend and DeFindex yield accruing.
- **DAO treasuries & strategy curators:** Auto-optimize allocations across risk profiles (`Conservative`, `Balanced`, `Max Yield`), inspect transparent pool risk scores driven by live utilization, and share 1-click strategy blueprint URLs (`/app?strategy=...`).

## Key Capabilities & Built for Stellar 2026

- **Risk-Scored Live Rate Router:** Reads live Blend v2 3-slope utilization curves and DeFindex rates on-chain, assigns deterministic risk tiers (`Low`, `Moderate`, `Elevated`) factoring in utilization squeeze risk and asset volatility, and auto-optimizes weights across all 6 venues.
- **Atomic Single-Asset Routing (`truss_strategy_vault`):** `deposit_and_convert` deduplicates target assets and swaps via Soroswap inside the vault (no user trustlines needed), `deploy_all_idle` deploys all venues in one transaction, `rebalance_prepare` corrects drift, and `prepare_exit` + `redeem` exits 100% cleanly in `XLM` or `USDC`.
- **Collateral-Backed TRUSS Dollar (`TRSS`) with Oracle Guards:** Enforces live Reflector SEP-40 price freshness (`<= 900s`), `5%` collateral haircut, `65%` Max LTV, `75%` liquidation threshold, `4.0%` annual rate, live monthly net-carry simulation, stability reserve redemptions, and a permissionless on-chain **Liquidations** inspector and executor.
- **Native Stellar Protocol 26 to 30 Stack:** Compiled and deployed on Stellar Testnet **Protocol 30 ("Bell")**, utilizing factory-managed shared vault WASM upgrades (`set_vault_wasm_hash`), automated persistent instance and WASM code TTL management (`scripts/testnet/manage-ttls.mjs`), and fail-closed Testnet network guards.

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

### Testnet Liquidity & Pool Provenance

TRUSS integrates with live third-party Stellar Testnet protocols and distinguishes clearly between official ecosystem pools and pools initialized by the TRUSS deployer for Testnet routing:

- **Official third-party Testnet pools (operated by their respective protocols):**
  - **Blend v2 (`TestnetV2`):** `XLM`, `BLEND_USDC`, `wETH`, and `wBTC` lending reserves (`CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF`)
  - **DeFindex Testnet:** `XLM` auto-compounding vault (`CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6`) and `USDC` auto-compounding vault (`CBMVK2JK6NTOT2O4HNQAIQFJY232BHKGLIMXDVQVHIIZKDACXDFZDWHN`)
  - **Soroswap Testnet:** `XLM / BLEND_USDC` (`CBR76WMT6J733CCVBP23M2EL5QGP5HXLPEFNFZGZ7IB6QHOJAHP7YM3V`)
  - **Reflector SEP-40 Oracle:** CEX/DEX USD price feeds (`CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63`)
- **Deployer-initialized Soroswap Testnet pools (permissionless pairs created on the official Soroswap Factory & Router):**
  - `TRSS / BLEND_USDC` (`CDLYOWY2FYZY7622TVCO5B3YCMXVMEKQEPXLGN4BMA3TMRT6IKI37URY`) and `TRSS / XLM` (`CBSQ6JFGKSWX4WFO2C5UQMUWUIAQOAGCEVNHEHUA5OOCMXID72N2Y2BV`): seeded with overcollateralized `TRSS` minted via `trss_cdp` to provide live secondary-market peg discovery (`scripts/testnet/seed-liquidity.mjs`).
  - `XLM / BLEND_WETH` (`CA7R2MS7SALRP5DFZYOEPIW2EHLEZRDEGDXQUGC2EPSAYE6MEL6QRKYW`), `XLM / BLEND_WBTC` (`CDLZ2V2GVYFLIUYUV5ZDIF2VJCVIEDVEB3KSKCCMAXQYRSLTYLTFMJR3`), `BLEND_USDC / BLEND_WETH` (`CB2SNJSOHHUXU74XOCQIHU7QLGI2ZAAFXE2VPG6CI3B52B6PE7EMMOMG`), and `BLEND_USDC / BLEND_WBTC` (`CDSCYRX33KJAJKJ6IJN5CKAO5C2XMPL2ZBYGEWDZHUTVJD4JY3KFOOUI`): Soroswap Testnet did not yet have active pairs for Blend TestnetV2's `wETH` and `wBTC` SAC tokens, so these four pools were initialized using official Blend Testnet faucet assets priced strictly at live Reflector SEP-40 oracle spot rates (`scripts/testnet/seed-wrapped-pairs.mjs`). This enables single-asset `XLM` or `USDC` vault deposits to auto-route across all six live Testnet yield markets. On Stellar Mainnet, TRUSS routes through existing ecosystem DEX liquidity without protocol-side pool seeding.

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
- Documentation & User Guide: `http://localhost:3000/docs` and `http://localhost:3000/guide`
- Legal & Disclosures: `http://localhost:3000/privacy`, `http://localhost:3000/policy`, `http://localhost:3000/disclaimer`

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
