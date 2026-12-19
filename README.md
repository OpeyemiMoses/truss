# TRUSS

**Personal multi-venue yield strategy vaults and collateral-backed liquidity on Stellar Soroban.**

TRUSS turns fragmented Stellar DeFi lending pools and auto-compounding vaults into a single self-custodial strategy vault, then lets holders lock their earning strategy shares to borrow **TRUSS Dollar (`TRSS`)** liquidity without unwinding their positions or interrupting yield. Deposit one asset (`XLM` or `USDC`), route atomically across six live Stellar Testnet yield markets (Blend v2 and DeFindex), inspect deterministic pool risk scores, rebalance drift in one click, and manage overcollateralized debt with live Reflector SEP-40 pricing.

| | |
|---|---|
| **Category** | DeFi, Yield Aggregation, Collateralized Debt & Liquidity |
| **Status** | Working Stellar Testnet MVP (Protocol 30) |
| **Network** | Stellar Testnet (`Test SDF Network ; September 2015`) |
| **Web App (Local)** | `http://localhost:3000` (Landing) / `http://localhost:3000/app` (Dashboard) |
| **Documentation Hub** | `/docs` (Architecture, Contracts, Risk Parameters, API) |
| **User Guide** | `/guide` (Step-by-step Walkthrough & FAQ) |
| **AI & Judge Index** | [`apps/web/public/llms.txt`](apps/web/public/llms.txt) (served at `/llms.txt`) |
| **Repository** | [github.com/OpeyemiMoses/truss](https://github.com/OpeyemiMoses/truss) |

---

## Judges Guide

This section is structured for fast, independent evaluation by hackathon judges and technical reviewers.

### Project Summary

- **What TRUSS does:** Deploys isolated, per-strategy Soroban vaults (`truss_strategy_vault`) via `truss_factory` that allocate a single `XLM` or `USDC` deposit across Blend v2 (`XLM`, `USDC`, `wETH`, `wBTC`) and DeFindex (`XLM`, `USDC`) yield venues, and integrates directly with `trss_cdp` so users can lock their earning SEP-41 strategy shares as collateral to borrow transferable **TRUSS Dollar (`TRSS`)**.
- **The problem it solves:** Stellar DeFi capital is fragmented across separate lending markets, vaults, and DEX pairs. Users who want diversified yield must manually configure multiple classic asset trustlines, execute separate Soroswap swaps, monitor utilization and drift, and sell their earning positions whenever they need liquid spending capital.
- **Core innovation:** Atomic single-asset routing inside isolated personal vaults (no manual user trustlines required for underlying target assets), combined with factory-proven collateral custody (`truss_factory.is_valid_vault`) that keeps underlying Blend and DeFindex yield accruing while shares back `TRSS` debt, protected by live Reflector SEP-40 staleness guards and permissionless liquidations.
- **Why it matters:** TRUSS composes Stellar's flagship DeFi primitives (Blend v2, DeFindex, Soroswap, and Reflector) into one cohesive self-custodial experience that improves capital efficiency on Stellar Protocol 30 without pooled custody risk.

### How to Evaluate (2-Minute Walkthrough)

#### Part A: Zero-Wallet Evaluation (Immediate, 60 Seconds)

Run the web app locally (`pnpm install && pnpm --filter @truss/schemas --filter @truss/stellar build && pnpm dev:web`) and visit `http://localhost:3000/app` without connecting a wallet:

1. **Inspect Live Stellar Testnet Telemetry (`Overview`):** View live Reflector SEP-40 USD prices (`XLM`, `USDC`, `BTC`, `ETH`), all 6 live Stellar Testnet yield markets (Blend v2 3-slope utilization curves and DeFindex vaults), deterministic risk ratings (`Low`, `Moderate`, `Elevated`), and real-time `TRSS` protocol metrics (supply, total debt, stability reserves).
2. **Test the Strategy Builder & Auto-Optimizer (`Vaults` -> `New Strategy`):** Toggle venues across Blend and DeFindex, click **Auto-Optimize** (`Conservative`, `Balanced`, `Max Yield`) to compute deterministic live weights, and click **Share** to generate a reproducible strategy blueprint URL (`/app?strategy=...`).
3. **Inspect Live On-Chain CDP Health (`Borrow` -> `Liquidations`):** Enter any vault contract ID (for example the verified CDP collateral vault `CCROOUSQWUMIURBSB2DXTMRXJYCKRKY5A76PPNXK5TDAU3JZAAM6IKEU`) and owner address to query live `trss_cdp.position_health` directly from Soroban RPC.
4. **Explore Editorial Documentation:** Browse `/docs`, `/guide`, `/privacy`, `/policy`, `/disclaimer`, and `/llms.txt`.

#### Part B: Live Stellar Testnet Wallet Evaluation (Freighter on Testnet)

1. Switch **Freighter** to **Stellar Testnet** and fund your account via [Friendbot](https://friendbot.stellar.org).
2. Connect Freighter on `/app` -> `Vaults` -> **New Strategy**, select your desired venues (2 to 6 pools), and sign `create_strategy_vault`.
3. Expand your new strategy card -> enter an `XLM` or `USDC` deposit -> click **1. Convert & Deposit** (automatically swaps target weights via Soroswap inside the vault and mints SEP-41 strategy shares) -> click **2. Deploy to Venues** (routes all idle balances into Blend v2 and DeFindex in a single transaction).
4. Open **Borrow**, choose your vault, preview monthly net carry (Strategy APY vs. 4.0% borrow rate) and Health Factor, and execute **Lock & Borrow TRSS**.
5. Open **Swap** to trade `TRSS` on live Soroswap Testnet pools (`TRSS / USDC`, `TRSS / XLM`) or redeem directly from the `trss_cdp` Stability Reserve.
6. Return to **Borrow** to run **Repay & Unlock** (burns `TRSS` and unlocks vault shares) and verify every transaction on **Activity** with direct Stellar Expert links.

### Key Features to Test

- **Risk-Scored Live Yield Matrix:** Live Blend v2 utilization curves, DeFindex rates, and deterministic `Low` / `Moderate` / `Elevated` risk badges.
- **One-Tap Multi-Asset Deposit & Single-Tx Deploy:** Single `XLM` or `USDC` input auto-splits via Soroswap into all selected venue assets without requiring user trustlines for `wETH` or `wBTC`.
- **Auto-Optimizer & Shareable Strategy URLs:** Live rate-driven weight allocation plus URL-encoded blueprints (`/app?strategy=...&name=...&w=...`).
- **One-Click Rebalance & Clean Cross-Asset Exit:** Drift detection (`rebalance_prepare`) and full exit (`prepare_exit` + `redeem`) back to `XLM` or `USDC`.
- **Collateralized TRSS Borrowing with Oracle Guards:** Enforces live Reflector freshness (`<= 900s`), 5% collateral haircut, 65% Max LTV, 75% liquidation threshold, 4.0% annual rate, and locked-collateral mutation blocks.
- **Borrow & Repay in `TRSS` or `USDC`:** Keep `trss_cdp` as a predictable 4.0% on-chain credit engine while toggling **Receive: `TRSS` | `USDC`** on Borrow and **Repay With: `TRSS` | `USDC`** on Repay (2-step guided Soroswap conversion right inside the Borrow tab).
- **On-Chain Spot vs. 30m TWAP Oracle Consensus Guard:** Cross-checks Reflector SEP-40 live spot (`<= 900s` staleness check) against 6-round (30m) on-chain Reflector TWAP (`prices(asset, 6)`) and live Soroswap pool reserves, displaying real-time basis-point spread on Overview and Borrow.
- **Scoped On-Chain AI Agent Delegation & Hosted MCP Server (`/api/mcp`):** Vault owners can delegate an expiring, revocable Soroban `Operator` (`set_operator` / `revoke_operator`) so Claude Code, Codex, Cursor, or Antigravity can deploy idle funds and rebalance drift via JSON-RPC 2.0 Streamable HTTP MCP without ever gaining custody, withdrawal, transfer, or borrow permissions.
- **Stellar `x402` Machine-Payable Intelligence API (`/api/x402/intel`):** Real HTTP `402 Payment Required` endpoint verified live against Stellar Testnet Horizon (`>= 0.01 XLM`) returning live risk-scored yields, 30m TWAP oracle consensus, and auto-optimized strategy blueprints for autonomous agents.
- **Permissionless Liquidations Inspector & Executor:** Live on-chain health check for any CDP vault and permissionless `cdp_liquidate` execution when `HF < 1.00x`.

### Technology and Ecosystem Integration

- **Stellar Protocol 30 ("Bell") & Soroban Rust SDK:** 8 modular Soroban smart contracts compiled to `wasm32v1-none` with factory-managed vault WASM upgrades (`set_vault_wasm_hash`) and automated 30-day instance + WASM code TTL monitoring (`scripts/testnet/manage-ttls.mjs`).
- **Blend v2:** Direct lending pool `submit` / `withdraw` adapter reading live `b_rate` valuation and 3-slope utilization interest curves.
- **DeFindex:** Auto-compounding vault adapter supporting `deposit` / `withdraw` and share-to-underlying valuation for `XLM` and `USDC`.
- **Soroswap:** Stateless multi-hop router adapter for in-vault asset conversion, drift rebalancing, clean exits, and `TRSS` secondary-market pools.
- **Reflector SEP-40 Oracle:** Live CEX/DEX USD price feeds enforced on-chain during NAV calculation, borrowing, redemptions, and liquidations.

### Onchain Verification

All contracts and transactions below are live on **Stellar Testnet** and recorded in [`docs/deployments/testnet.json`](docs/deployments/testnet.json).

#### Pinned Stellar Testnet Contracts

| Contract | Role | Stellar Testnet Contract ID |
|---|---|---|
| `truss_core` | Token SAC registry, protocol allowlists, roles, pause & staleness guards | [`CAFWJ44LHYZY7YCYSYQIMDIHS43W6YQWYUVJDUSLVRJBXW4PMMAVEEI7`](https://stellar.expert/explorer/testnet/contract/CAFWJ44LHYZY7YCYSYQIMDIHS43W6YQWYUVJDUSLVRJBXW4PMMAVEEI7) |
| `truss_factory` | Deterministic vault deployer & `is_valid_vault` provenance registry | [`CCVIOXPGT7P5HYFNKD55W5ZMS6EYB7S6ZYGNTYRRR2XZ2YA7YSQQXO6S`](https://stellar.expert/explorer/testnet/contract/CCVIOXPGT7P5HYFNKD55W5ZMS6EYB7S6ZYGNTYRRR2XZ2YA7YSQQXO6S) |
| `trss_token` | SEP-41 TRUSS Dollar (minting restricted exclusively to `trss_cdp`) | [`CD5KJTRLOLP6LI5OHGCA5SN5FRPHA6DRXMZ6AJPN5MY7DU7OBL35LNPL`](https://stellar.expert/explorer/testnet/contract/CD5KJTRLOLP6LI5OHGCA5SN5FRPHA6DRXMZ6AJPN5MY7DU7OBL35LNPL) |
| `trss_cdp` | Collateral custody, interest accrual, borrow/repay, reserve & liquidations | [`CA6LKPX2N6SNOHIIUZP4AQSZWHD44ZX2DZIDQ2NMLSBC3X5REEOXJ347`](https://stellar.expert/explorer/testnet/contract/CA6LKPX2N6SNOHIIUZP4AQSZWHD44ZX2DZIDQ2NMLSBC3X5REEOXJ347) |
| `blend_adapter` | Blend v2 pool supply, withdraw & live `b_rate` valuation | [`CA4XSLVHQSNMHTD3YAAJNXHUEMJLZVGC7MIZVJ73RZLFAL232FL646Z4`](https://stellar.expert/explorer/testnet/contract/CA4XSLVHQSNMHTD3YAAJNXHUEMJLZVGC7MIZVJ73RZLFAL232FL646Z4) |
| `defindex_adapter` | DeFindex vault deposit, withdraw & share valuation | [`CC5EH4OKSA4M6S75YM6M5OTCLS7XWC2TYBFKU6EZXFZQVOAE5ZDMQF54`](https://stellar.expert/explorer/testnet/contract/CC5EH4OKSA4M6S75YM6M5OTCLS7XWC2TYBFKU6EZXFZQVOAE5ZDMQF54) |
| `soroswap_adapter` | Stateless Soroswap router swap execution | [`CDUEM7WCAVCE62QENWE5UPMQQYZWQZ7MPNSIQ3FGBKLZENSKZQVW34OH`](https://stellar.expert/explorer/testnet/contract/CDUEM7WCAVCE62QENWE5UPMQQYZWQZ7MPNSIQ3FGBKLZENSKZQVW34OH) |
| `multi_venue_vault` (`tMULTI`) | Verified live multi-venue strategy vault instance | [`CDTMQQQP4NTTHLDWTNNZZ5EQJ6ZUSAFPYJ3F5Y37N6Q676YVMCOMZVDL`](https://stellar.expert/explorer/testnet/contract/CDTMQQQP4NTTHLDWTNNZZ5EQJ6ZUSAFPYJ3F5Y37N6Q676YVMCOMZVDL) |
| `cdp_collateral_vault` (`tCDP`) | Verified live CDP collateral vault instance | [`CCROOUSQWUMIURBSB2DXTMRXJYCKRKY5A76PPNXK5TDAU3JZAAM6IKEU`](https://stellar.expert/explorer/testnet/contract/CCROOUSQWUMIURBSB2DXTMRXJYCKRKY5A76PPNXK5TDAU3JZAAM6IKEU) |
| **Blend TestnetV2 Pool** | External lending reserves (`XLM`, `USDC`, `wETH`, `wBTC`) | [`CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF`](https://stellar.expert/explorer/testnet/contract/CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF) |
| **DeFindex XLM / USDC Vaults** | External auto-compounding vaults | [`CCLV4H...4GFSF6`](https://stellar.expert/explorer/testnet/contract/CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6) / [`CBMVK2...FZDWHN`](https://stellar.expert/explorer/testnet/contract/CBMVK2JK6NTOT2O4HNQAIQFJY232BHKGLIMXDVQVHIIZKDACXDFZDWHN) |
| **Soroswap Router** | External AMM swap router | [`CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD`](https://stellar.expert/explorer/testnet/contract/CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD) |
| **Reflector SEP-40 Oracle** | External CEX/DEX USD price oracle | [`CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63`](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) |

Active `truss_strategy_vault` WASM hash on `truss_factory`: `373a359c9b2063f1d1724356ec16191a8448fafdff6e505b51f4bd8b21c9a93b` (upgraded live on Testnet via [`f2f568f1...`](https://stellar.expert/explorer/testnet/tx/f2f568f1d4a9ff3ff696576d9ae1dcf6695e568142428cf0f915969b07f54111) with scoped non-custodial `Operator` delegation).

#### Stellar Testnet Transactions (Live Verified)

| Action | Verification Details | Stellar Expert Receipt |
|---|---|---|
| Create 6-Venue Strategy Vault | Deployed isolated personal vault spanning all 6 Blend + DeFindex markets | [`3ec0e639...`](https://stellar.expert/explorer/testnet/tx/3ec0e639a4ce16ada8064d683fd90d91ab46011e587eab650af199f4d786d637) |
| 1-Tap `deposit_and_convert` | Single `30 XLM` deposit auto-swapped into `USDC`, `wETH`, and `wBTC` inside vault | [`27c7460a...`](https://stellar.expert/explorer/testnet/tx/27c7460aa380dde8c640f81d70b01baac7aa05fd81bb081c6355ab8e16a0dfb5) |
| 1-Tx `deploy_all_idle` | Deployed all 6 venues across Blend v2 and DeFindex in one atomic transaction | [`961e68fc...`](https://stellar.expert/explorer/testnet/tx/961e68fc90f5835a1ffc30290d2b156d13c815fa758a586afafc1504d48732cc) |
| Lock & Borrow `TRSS` | Locked earning strategy shares in `trss_cdp` and minted `1.50 TRSS` | [`83b29e75...`](https://stellar.expert/explorer/testnet/tx/83b29e7505ff30e9cfd678b40474c7ae44e60ac942fdd5af45aa13f3363a5c2b) |
| Secondary Market Swap (`TRSS -> XLM`) | Swapped `0.50 TRSS` to `XLM` on live Soroswap Testnet pool | [`581faae4...`](https://stellar.expert/explorer/testnet/tx/581faae4eeb3c6e1dbb31d474928fd1b9b14778ec807e5eb2d398627aa01d8b7) |
| Stability Reserve Redemption | Burned `0.25 TRSS` directly against `trss_cdp` reserve for `XLM` at oracle price | [`45a4ae8d...`](https://stellar.expert/explorer/testnet/tx/45a4ae8d8f4751580a283cf8bf6dd010207fdd862080c2f1fd619c6e2d2e0869) |
| Full Repay & Collateral Unlock | Burned full accrued `TRSS` debt and released 100% of locked vault shares | [`c4a0ba22...`](https://stellar.expert/explorer/testnet/tx/c4a0ba22805d112589d63615cba5b2ff03dc07d90c5ae9c95699353b13f6d358) |
| Permissionless Liquidation | Liquidated underwater position (`HF 0.88x`), burned `7.0 TRSS`, delivered `XLM` with `0` bad debt | [`617aa6d8...`](https://stellar.expert/explorer/testnet/tx/617aa6d8093545367c8f199c2d8e9dfc82a6a414eb3fbc7ddf6ce7a7d4ebe276) |
| Auto-Unwind Cross-Asset Exit | Auto-unwound live multi-venue positions during `redeem` back to `XLM` | [`45c31c99...`](https://stellar.expert/explorer/testnet/tx/45c31c9986397a28415530afbcab1792230af3e955dc3df5cc966f11e14b1f3b) |
| Factory Vault WASM Upgrade | Upgraded `truss_factory` to scoped non-custodial `Operator` vault WASM | [`f2f568f1...`](https://stellar.expert/explorer/testnet/tx/f2f568f1d4a9ff3ff696576d9ae1dcf6695e568142428cf0f915969b07f54111) |
| Stellar `x402` Paid Intel Call | Verified live `0.02 XLM` Testnet payment unlocking `/api/x402/intel` (`HTTP 200`) | [`29a74c39...`](https://stellar.expert/explorer/testnet/tx/29a74c39b92213106070c1e776a1482d725d191f02c57fe586dc5c26435546a1) |

### Testing Evidence

- **Soroban Rust Unit & Invariant Tests (`pnpm test:contracts`):** Covers `truss_core`, `truss_factory`, `truss_strategy_vault`, `trss_token`, and `trss_cdp` (virtual-share inflation defense, oracle staleness rejection, locked-collateral mutation blocks, interest accrual, liquidation math, and bad-debt accounting).
- **TypeScript Unit Tests (`pnpm test:ts`):** Validates fail-closed Testnet network guards, Zod schemas, fixed-point math, and Soroswap constant-product AMM quoting.
- **Live Testnet Verification Scripts:** `pnpm verify:testnet-deps` checks live RPC protocol version, Reflector freshness, Blend reserves, DeFindex vaults, and Soroswap pairs; `pnpm verify:ttls` audits all 15 deployed contracts and underlying WASM code TTLs (~30-day window); `pnpm test:security` validates live on-chain adversarial invariants.

### Important Notes

- **Stellar Testnet Only:** Every contract, RPC call, wallet check, and transaction targets Stellar Testnet (`Test SDF Network ; September 2015`). `TRSS` is a Testnet asset with no real monetary value and is not redeemable for real USD. Fail-closed guards reject Mainnet passphrases, RPC URLs, explorer URLs, and wallet networks.
- **Transparent Testnet Pool Provenance:**
  - **Official third-party Testnet pools:** Blend `TestnetV2` (`XLM`, `USDC`, `wETH`, `wBTC`), DeFindex (`XLM` and `USDC` vaults), Soroswap `XLM / BLEND_USDC`, and Reflector SEP-40 CEX/DEX oracle are operated by their respective protocol teams.
  - **Deployer-initialized Soroswap Testnet pairs:** To enable full 6-venue routing and `TRSS` market discovery on Testnet, the TRUSS deployer initialized permissionless pairs on the official Soroswap Factory (`TRSS / USDC`, `TRSS / XLM`, `XLM / wETH`, `XLM / wBTC`, `USDC / wETH`, and `USDC / wBTC`) using overcollateralized `TRSS` and official Blend Testnet faucet assets priced strictly at live Reflector SEP-40 spot rates (`scripts/testnet/seed-liquidity.mjs`, `scripts/testnet/seed-wrapped-pairs.mjs`). On Stellar Mainnet, TRUSS routes through existing ecosystem DEX liquidity without protocol-side pool seeding.

---

## Problem Statement

Stellar DeFi has strong foundational primitives (Blend v2 lending pools, DeFindex auto-compounding vaults, Soroswap AMM routing, and Reflector SEP-40 oracles), yet everyday holders and treasuries still face four practical barriers:

1. **Fragmented multi-venue execution:** Splitting capital across multiple pools requires separate transactions, manual swaps, and classic Stellar trustlines for every target asset (`wETH`, `wBTC`, `USDC`).
2. **Yield vs. liquidity trade-off:** Accessing liquid capital forces users to withdraw and sell yield-bearing positions, interrupting compounding and triggering slippage.
3. **Opaque utilization risk:** Raw headline APYs on lending pools often mask 95%+ utilization spikes that create withdrawal squeeze risk.
4. **Shared-pool custody blast radius:** Pooled multi-strategy aggregators expose all depositors to a single shared contract state rather than isolating each user's allocation.

## The Solution

TRUSS separates strategy execution from collateralized liquidity across two composable Soroban layers:

1. **Isolated Personal Yield Strategy Vaults (`truss_factory` + `truss_strategy_vault`):** Each user deploys a personal, factory-verified Soroban vault holding SEP-41 strategy shares. A single `XLM` or `USDC` deposit auto-converts inside the vault via Soroswap and deploys across up to 6 live Blend v2 and DeFindex markets in two total transactions, with zero manual trustline setup.
2. **Collateral-Backed TRUSS Dollar (`trss_cdp` + `trss_token`):** Because `truss_factory` certifies vault provenance and strategy eligibility, users can lock their earning vault shares in `trss_cdp` to mint transferable `TRSS` at up to 65% LTV while 100% of their underlying Blend and DeFindex yield continues accruing.

---

## Key Features

### 1. Isolated Personal Strategy Vaults
- **How it works:** `truss_factory` deploys a dedicated `truss_strategy_vault` instance from a shared audited WASM hash and registers it via `is_valid_vault`. Each vault enforces exact target weights (summing to 10,000 bps) and issues SEP-41 shares with virtual-share inflation protection.
- **Why it matters:** Users own their strategy configuration without sharing mutable allocation risk with unrelated depositors.

### 2. Atomic Single-Asset Routing & One-Tx Multi-Venue Deploy
- **How it works:** `deposit_and_convert` deduplicates target assets across venues and executes Soroswap swaps inside the vault contract itself, followed by `deploy_all_idle` to supply all selected Blend v2 and DeFindex venues in one transaction. `prepare_exit` + `redeem` unwinds positions cleanly back into `XLM` or `USDC`.
- **Why it matters:** Eliminates manual trustline configuration for wrapped assets (`wETH`, `wBTC`) and turns a 10+ step DeFi workflow into 2 wallet signatures.

### 3. Risk-Scored Yield Matrix & Auto-Optimizer
- **How it works:** Reads live Blend v2 3-slope utilization curves and DeFindex rates on-chain, computes deterministic risk tiers (`Low`, `Moderate`, `Elevated`) factoring in utilization squeeze risk and asset volatility, and powers one-click **Auto-Optimize** profiles (`Conservative`, `Balanced`, `Max Yield`) plus shareable blueprint links (`/app?strategy=...`).
- **Why it matters:** Gives depositors transparent risk context alongside live APYs and enables DAO treasuries or curators to share reproducible strategies.

### 4. Collateralized `TRSS` Borrowing with Live Net-Carry Simulator
- **How it works:** `trss_cdp` locks factory-verified vault shares, prices collateral via live Reflector SEP-40 feeds with a 5% haircut, enforces 65% Max LTV and 4.0% annual fixed-point interest, and lets users preview monthly net carry (Strategy APY minus 4.0% borrow cost) and Health Factor before signing.
- **Why it matters:** Unlocks liquid spending capital without selling productive collateral or pausing Blend and DeFindex yield.

### 5. Permissionless Liquidations & Stability Reserve
- **How it works:** Any participant can inspect any vault's live on-chain `position_health` in the **Liquidations** panel and execute `cdp_liquidate` when Health Factor falls below `1.00x`, burning `TRSS` to seize discounted collateral. Holders can also redeem `TRSS` directly against `trss_cdp` Stability Reserves (`XLM` or `USDC`) at oracle price.
- **Why it matters:** Keeps `TRSS` solvency and peg mechanics verifiable, open, and enforceable on-chain.

### 6. Protocol 30 Operational Hygiene & Fail-Closed Testnet Guards
- **How it works:** Automated TTL management (`scripts/testnet/manage-ttls.mjs`) monitors and extends both Soroban contract instances and underlying WASM code entries to ~30 days. Compile-time and runtime guards (`packages/stellar/src/guard.ts`) reject Mainnet passphrases, RPC endpoints, and wallet networks.
- **Why it matters:** Prevents silent contract archival during evaluation windows and guarantees users can never accidentally sign Mainnet transactions.

---

## How It Works

1. **Design Strategy:** Choose 1 to 6 live Blend v2 and DeFindex markets manually or via **Auto-Optimize**, review live weighted APY and risk score, and deploy an isolated personal vault via `truss_factory`.
2. **Convert & Deploy:** Deposit a single asset (`XLM` or `USDC`). Step 1 (`deposit_and_convert`) swaps into exact target weights inside the vault and mints SEP-41 shares; Step 2 (`deploy_all_idle`) supplies all venues in one transaction.
3. **Earn & Rebalance:** Monitor live Reflector-priced NAV, drift percentage, and accrued yield. Correct drift in one click (`rebalance_prepare` + `deploy_all_idle`) or edit target allocations when collateral is unlocked.
4. **Unlock Liquidity (`TRSS`):** Lock strategy shares in `trss_cdp` to mint `TRSS` (up to 65% LTV) while underlying venues keep earning. Swap `TRSS` on Soroswap Testnet pools or redeem against the Stability Reserve.
5. **Repay & Exit:** Repay accrued `TRSS` debt to unlock shares (`repay_and_release`), then unwind cleanly (`prepare_exit` + `redeem`) back to `XLM` or `USDC` at any time.

---

## System Architecture

```mermaid
flowchart LR
    User["User Wallet (Freighter on Testnet)"] --> Web["Next.js Web App (apps/web)"]
    Web --> BFF["Next.js API Routes (/api/*)"]
    BFF --> StellarPkg["@truss/stellar (Guards, RPC Reader, Tx Builder)"]
    Backend["Optional Fastify Indexer & Monitor (services/backend)"] --> StellarPkg

    StellarPkg --> Core["truss_core (Registry & Guards)"]
    StellarPkg --> Factory["truss_factory (Vault Deployer)"]
    Factory --> Vault["truss_strategy_vault (SEP-41 Personal Vault)"]
    StellarPkg --> CDP["trss_cdp (Collateral Custody & Reserve)"]
    CDP --> TRSS["trss_token (SEP-41 TRSS)"]

    Vault --> BlendAdapter["blend_adapter"] --> Blend["Blend v2 Lending Pool"]
    Vault --> DefindexAdapter["defindex_adapter"] --> DeFindex["DeFindex Auto-Compounding Vaults"]
    Vault --> SwapAdapter["soroswap_adapter"] --> Soroswap["Soroswap AMM Router"]
    Vault --> Reflector["Reflector SEP-40 Oracle"]
    CDP --> Reflector
    CDP --> Vault
```

### Monorepo Layout

```text
truss/
├── apps/web/                     # Next.js 15 web app, landing page, modular dashboard, /docs & legal portal
│   ├── public/                   # Brand SVGs and /llms.txt AI & judge index
│   └── src/
│       ├── app/                  # App Router pages & BFF API routes (/api/*)
│       ├── components/           # Landing, DocsShell, TrussDashboard + modular dashboard/ tabs
│       └── lib/                  # Deterministic risk scoring, Auto-Optimizer, URL strategy codec
├── contracts/                    # Rust / Soroban smart contract workspace (8 crates)
│   ├── truss_core/               # Token SAC registry, protocol allowlists, roles, pause & staleness config
│   ├── truss_factory/            # Deterministic isolated vault deployer & is_valid_vault registry
│   ├── truss_strategy_vault/     # SEP-41 strategy shares, NAV, atomic convert/deploy/rebalance/exit
│   ├── trss_token/               # SEP-41 Testnet TRSS token (minter restricted to trss_cdp)
│   ├── trss_cdp/                 # Collateral custody, interest, borrow/repay, reserve & liquidations
│   └── adapters/                 # blend_adapter, defindex_adapter, soroswap_adapter
├── packages/stellar/             # Fail-closed Testnet guards, RPC readers, Soroswap quoter, tx builders
├── packages/schemas/             # Shared Zod schemas & fixed-point formatters
├── services/backend/             # Optional Fastify API, Soroban event indexer, snapshot worker, risk monitor
├── scripts/checks/               # Testnet dependency, network guard, and punctuation lint checks
├── scripts/testnet/              # Deployment, liquidity seeding, and 30-day TTL management scripts
├── tests/testnet/                # End-to-end API and live on-chain adversarial security tests
└── docs/                         # Deployment manifest, integration matrix, threat model, ADRs
```

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Smart Contracts** | Rust, `soroban-sdk`, Stellar CLI v30 (`wasm32v1-none`), SEP-40 (Oracle), SEP-41 (Token) |
| **Frontend & Docs** | Next.js 15 (App Router), React 19, TypeScript 5.8, Tailwind CSS, Lucide Icons |
| **Stellar SDK & Tooling** | `@stellar/stellar-sdk` v14, `@stellar/freighter-api`, custom Soroban XDR builders & RPC readers |
| **Validation & Backend** | Zod (`@truss/schemas`), Fastify 5 (`services/backend`), PostgreSQL / JSON persistence |
| **CI & Quality Gates** | GitHub Actions (`.github/workflows/ci.yml`), `pnpm` workspaces, `cargo test`, Vitest / Node test runner |

## Integrations and Ecosystem

| Ecosystem Protocol | Integration Depth | Purpose in TRUSS |
|---|---|---|
| **Blend v2** | Live on-chain Soroban contract calls (`blend_adapter`) + RPC reserve reader | Supplies `XLM`, `USDC`, `wETH`, and `wBTC` into Blend `TestnetV2` and reads live `b_rate` and 3-slope utilization APYs |
| **DeFindex** | Live on-chain Soroban contract calls (`defindex_adapter`) + RPC vault reader | Deposits into auto-compounding `XLM` and `USDC` DeFindex vaults and prices shares on-chain |
| **Soroswap** | Live on-chain router swaps (`soroswap_adapter`) + off-chain AMM quoter | Executes in-vault single-asset conversions, drift rebalances, cross-asset exits, and `TRSS` secondary-market trades |
| **Reflector** | Live on-chain SEP-40 `lastprice` calls + frontend price feed | Prices all vault holdings, collateral health factors, stability reserve redemptions, and liquidation payouts with `<= 900s` staleness checks |
| **Freighter** | Browser wallet signing (`@stellar/freighter-api`) | Non-custodial Testnet transaction signing with fail-closed network passphrase verification |

---

## Route Directory

| Route | Purpose |
|---|---|
| `/` | TRUSS product landing page with live protocol framing and section navigation |
| `/app` | Interactive TRUSS Dashboard (`Overview`, `Vaults`, `Borrow`, `Swap`, `Activity`) with shareable `?strategy=` deep-link support |
| `/docs` | Technical documentation hub (Architecture, Smart Contracts, Yield Venues, Risk & Oracle Guards, API, Testnet Manifest) with `Cmd+K` search |
| `/guide` | Step-by-step interactive user walkthrough from Freighter setup through borrowing, swapping, and exiting |
| `/privacy` | Privacy policy detailing client-side wallet interaction and public Stellar ledger visibility |
| `/policy` | Protocol operational policy, risk parameters, and Testnet governance disclosures |
| `/disclaimer` | Testnet risk disclaimer and non-monetary `TRSS` disclosure |
| `/llms.txt` | Machine-readable product, contract, and verification index for AI assistants and automated evaluators |

---

## Getting Started

### Prerequisites

- **Node.js 20+** and **pnpm 9+**
- **Freighter** browser wallet switched to **Stellar Testnet** (optional for read-only exploration, required for signing live transactions)
- **Optional (only for compiling or testing Rust contracts):** Rust toolchain with `wasm32v1-none` target (`rustup target add wasm32v1-none`) and Stellar CLI v30+

### 1. Installation

```bash
git clone https://github.com/OpeyemiMoses/truss.git
cd truss
pnpm install
```

### 2. Environment Configuration

No private keys or paid API keys are required. All defaults point to public Stellar Testnet endpoints:

```bash
cp .env.example .env
```

### 3. Build Shared Packages & Start the Web App

```bash
pnpm --filter @truss/schemas --filter @truss/stellar build
pnpm dev:web
```

Open `http://localhost:3000` (landing page) or `http://localhost:3000/app` (dashboard).

### 4. Optional: Start the Backend Indexer & Risk Monitor

```bash
pnpm dev:backend
```

### 5. Optional: Build & Test Soroban Smart Contracts

```bash
pnpm test:contracts
pnpm build:contracts
```

---

## Security and Trust

TRUSS is engineered around non-custodial Soroban invariants documented in [`docs/security/THREAT_MODEL.md`](docs/security/THREAT_MODEL.md) and [`docs/decisions/ARCHITECTURE_DECISIONS.md`](docs/decisions/ARCHITECTURE_DECISIONS.md):

- **Non-Custodial Authorization:** Every state-mutating vault and CDP entry point enforces Soroban `require_auth()` for the position owner; neither the frontend nor any backend holds user signing keys.
- **Factory Provenance Enforcement:** `trss_cdp` only accepts collateral from vaults verified by `truss_factory.is_valid_vault(vault_id)`, preventing spoofed share-price collateral attacks.
- **Virtual-Share Inflation Protection:** `truss_strategy_vault` applies virtual share and asset offsets on mint/burn to defend against first-depositor share-inflation attacks.
- **Oracle Freshness & Haircut Guards:** Reflector SEP-40 quotes are rejected on-chain if older than `900s` (`max_oracle_age_secs`), and CDP valuation applies a `5%` collateral haircut before enforcing `65%` Max LTV and `75%` liquidation thresholds.
- **Locked-Collateral Mutation Guard:** Once vault shares are locked in `trss_cdp`, strategy weight mutations and unapproved withdrawals are blocked on-chain until debt is repaid.
- **Fail-Closed Network Guards:** `packages/stellar/src/guard.ts` and `scripts/checks/verify-network-guards.mjs` prevent accidental Mainnet passphrases, RPC endpoints, or wallet networks across all packages and apps.

---

## Testing and Verification

Run the complete local verification pipeline (punctuation lint, fail-closed Testnet guards, workspace build, TypeScript checks, TypeScript unit tests, and Soroban Rust contract tests):

```bash
pnpm check:all
```

Run live Stellar Testnet dependency and 30-day TTL audits (read-only, no signing keys required):

```bash
pnpm verify:testnet-deps
pnpm verify:ttls
```

Run end-to-end API and live on-chain adversarial invariant suites against a running local app:

```bash
pnpm test:api-e2e
pnpm test:security
```

---

## Roadmap

### Completed
- Deployed and verified all 8 Soroban contracts and adapters on Stellar Testnet Protocol 30 with 30-day instance and WASM code TTL maintenance.
- Integrated all 6 live Blend v2 (`XLM`, `USDC`, `wETH`, `wBTC`) and DeFindex (`XLM`, `USDC`) markets with single-asset atomic conversion (`deposit_and_convert`), single-tx multi-venue deploy (`deploy_all_idle`), drift rebalancing, and clean cross-asset exits.
- Shipped full `TRSS` CDP lifecycle (lock & borrow, monthly net-carry simulation, Soroswap secondary pools, Stability Reserve redemptions, full repay & unlock, and permissionless on-chain liquidation inspector/executor).
- Built deterministic pool risk scoring, Auto-Optimizer (`Conservative`, `Balanced`, `Max Yield`), shareable strategy blueprint URLs, and full `/docs`, `/guide`, `/privacy`, `/policy`, `/disclaimer`, and `/llms.txt` portal.

### Planned
- Independent third-party Soroban smart contract security audit prior to any Stellar Mainnet consideration.
- Additional Stellar DeFi yield adapters (Aqua, Aquarius, and additional Blend v2 isolated markets as liquidity matures).
- Automated keeper notifications and optional Soroban fee-sponsorship / passkey smart-wallet onboarding.
- Multi-hop path payment integration combining Stellar Classic SDEX liquidity with Soroswap AMM routing.

---

## Limitations and Known Issues

- **Testnet Utilization Skew:** Blend `TestnetV2` pools frequently run at 85% to 98%+ utilization on Testnet because test accounts borrow aggressively without real capital cost. This produces high quoted Testnet APYs and occasional `rebalance` drift noise; TRUSS flags high-utilization markets transparently with `Elevated` risk badges.
- **Testnet Liquidity Depth vs. Mainnet:** Deployer-seeded Testnet pairs (`TRSS/*` and `wETH`/`wBTC` routing pairs) carry modest Testnet liquidity suitable for realistic testing rather than whale-sized swaps. Large Testnet trades incur higher AMM price impact.
- **Periodic Stellar Testnet Resets:** Stellar Testnet resets periodically; re-deployment scripts (`scripts/testnet/deploy-core.mjs`, `deploy-adapters.mjs`, `deploy-cdp.mjs`, `seed-liquidity.mjs`, `seed-wrapped-pairs.mjs`) are provided to reproduce the full environment cleanly.
- **Not Audited for Mainnet:** Contracts have passed unit, invariant, and live Testnet verification but have not undergone a formal external audit and must not be deployed to Stellar Mainnet as-is.

---

## API and Developer Documentation

### Web Application API Routes (`apps/web/src/app/api/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/live-testnet` | `GET` | Aggregated live Stellar Testnet snapshot: Reflector USD prices, Blend v2 reserves & APYs, DeFindex vaults, `TRSS` CDP supply/debt/reserves, and Soroswap pool reserves |
| `/api/wallet/[address]` | `GET` | Live wallet balances (`XLM`, `USDC`, `TRSS`), owned/discovered strategy vaults, per-venue deployed amounts, share prices, and locked CDP positions |
| `/api/swap-quote` | `GET` | Real-time Soroswap AMM constant-product quote (direct and multi-hop) for `XLM`, `USDC`, `wETH`, `wBTC`, and `TRSS` |
| `/api/cdp-inspect` | `GET` | Live on-chain `trss_cdp.position_health` lookup for any `vaultId` + `owner` pair (returns collateral USD, debt, Health Factor, and liquidation eligibility) |
| `/api/mcp` | `GET` / `POST` | Streamable HTTP JSON-RPC 2.0 Model Context Protocol (MCP) server (7 tools) for Claude Code, Codex, Cursor, and Antigravity with scoped non-custodial vault operator execution |
| `/api/x402/intel` | `GET` | Stellar Testnet HTTP 402 (`x402`) machine-payable risk & yield intelligence API verified live against Horizon (`>= 0.01 XLM` payment proof in `X-Payment` header) |
| `/api/tx/build` | `POST` | Builds and simulates unsigned Soroban Testnet XDR transactions (`create_vault`, `deposit_and_convert`, `deploy_all_idle`, `rebalance_prepare`, `prepare_exit`, `redeem`, `vault_set_operator`, `vault_revoke_operator`, `operator_deploy_all_idle`, `operator_rebalance_prepare`, `cdp_lock_and_borrow`, `cdp_repay_and_release`, `cdp_redeem_from_reserve`, `cdp_liquidate`, `soroswap_direct_swap`) |
| `/api/tx/submit` | `POST` | Submits Freighter-signed XDR transactions to Stellar Testnet RPC and polls until ledger finality |

### Optional Backend Indexer (`services/backend/`)

Provides `/health`, `/api/v1/markets`, `/api/v1/protocol/summary`, `/api/v1/vaults/:vaultId`, `/api/v1/events`, and `/api/v1/alerts` backed by Soroban event indexing and NAV snapshot polling.

---

## Contributing

Contributions, issue reports, and technical reviews are welcome. See [`CONTRIBUTING.md`](CONTRIBUTING.md) for workspace conventions, coding rules (including fail-closed Testnet guards and punctuation checks), and PR verification commands.

## License

This project is licensed under the **MIT License**. See [`LICENSE`](LICENSE) for full details.

## Contact and Links

- **Repository:** [https://github.com/OpeyemiMoses/truss](https://github.com/OpeyemiMoses/truss)
- **Deployment Manifest:** [`docs/deployments/testnet.json`](docs/deployments/testnet.json)
- **Threat Model:** [`docs/security/THREAT_MODEL.md`](docs/security/THREAT_MODEL.md)
- **Architecture Decisions:** [`docs/decisions/ARCHITECTURE_DECISIONS.md`](docs/decisions/ARCHITECTURE_DECISIONS.md)
- **Testnet Integration Matrix:** [`docs/integrations/TESTNET_INTEGRATIONS.md`](docs/integrations/TESTNET_INTEGRATIONS.md)
