# TRUSS

**Personal multi-venue yield strategy vaults, collateralized `TRSS` / `USDC` liquidity, and scoped AI agent delegation on Stellar Soroban.**

TRUSS unifies fragmented Stellar DeFi lending pools and auto-compounding vaults into isolated, self-custodial Soroban strategy vaults, then lets holders lock earning strategy shares to borrow liquidity (`TRSS` or `USDC`) without selling collateral or interrupting yield. Built natively for **Stellar Protocol 30**, TRUSS combines atomic single-asset routing across six live Blend v2 and DeFindex markets, on-chain Reflector Spot vs. 30-minute TWAP consensus guards, a hosted **Model Context Protocol (MCP)** server backed by mathematically scoped on-chain `Operator` permissions, and a live **Stellar `x402`** machine-payable risk intelligence API.

| | |
|---|---|
| **Category** | DeFi, Yield Aggregation, Collateralized Liquidity & Autonomous Agent Infrastructure |
| **Status** | Live Stellar Testnet MVP (Protocol 30 "Bell") |
| **Network** | Stellar Testnet (`Test SDF Network ; September 2015`) |
| **Live Web App** | [https://truss-bice.vercel.app](https://truss-bice.vercel.app) (Landing) / [https://truss-bice.vercel.app/app](https://truss-bice.vercel.app/app) (Dashboard) |
| **Demo Video** | [https://youtu.be/0S-mmTPdZmo](https://youtu.be/0S-mmTPdZmo) (Live End-to-End Stellar Testnet Walkthrough) |
| **Documentation Hub** | [https://truss-bice.vercel.app/docs](https://truss-bice.vercel.app/docs) (Architecture, Contracts, Risk Guards, MCP & x402, Manifest) |
| **User Guide** | [https://truss-bice.vercel.app/guide](https://truss-bice.vercel.app/guide) (Step-by-step Walkthrough & FAQ) |
| **Hosted MCP Server** | `GET` / `POST` [https://truss-bice.vercel.app/api/mcp](https://truss-bice.vercel.app/api/mcp) (Streamable HTTP JSON-RPC 2.0, 7 tools) |
| **Stellar `x402` API** | `GET` `https://truss-bice.vercel.app/api/x402/intel` (`HTTP 402` pay-per-call via Testnet `XLM`) |
| **AI & Judge Index** | [https://truss-bice.vercel.app/llms.txt](https://truss-bice.vercel.app/llms.txt) ([`apps/web/public/llms.txt`](apps/web/public/llms.txt)) |
| **Repository** | [github.com/OpeyemiMoses/truss](https://github.com/OpeyemiMoses/truss) |

---

## Judges Guide

This guide is structured for fast, independent evaluation by hackathon judges and technical reviewers.

### Project Summary

- **What TRUSS does:** Deploys isolated personal Soroban vaults (`truss_strategy_vault`) via `truss_factory` that auto-convert a single `XLM` or `USDC` deposit across six live Blend v2 (`XLM`, `USDC`, `wETH`, `wBTC`) and DeFindex (`XLM`, `USDC`) yield venues, lets owners borrow and repay liquidity in **`TRSS` or `USDC`** via `trss_cdp` while yield keeps accruing, and allows owners to delegate expiring, non-custodial rebalancing rights to AI coding agents (Claude Code, Codex, Cursor, Antigravity) over **MCP**.
- **Who it is for:** Stellar DeFi holders who want diversified multi-venue yield from a single deposit without manual trustlines, borrowers who need liquid `TRSS` or `USDC` without selling earning positions, DAO treasuries/curators sharing risk-scored strategy blueprints, and developers connecting autonomous AI agents (`MCP` / `x402`) without exposing wallet custody.
- **The problem it solves:** Stellar DeFi users face four friction points: (1) splitting capital across multiple pools requires manual swaps and classic trustlines for every wrapped asset, (2) accessing liquid dollars forces selling yield-bearing positions, (3) raw headline APYs hide utilization squeeze and oracle deviation risks, and (4) letting AI agents manage DeFi portfolios normally requires handing over private keys with full custody risk.
- **Core innovation:** Combines atomic in-vault multi-asset routing, factory-verified collateralized borrowing (with `TRSS` credit under the hood and optional `USDC` delivery/repayment at the edge), on-chain Reflector Spot vs. 30-minute TWAP consensus checks, and a **Soroban-enforced scoped `Operator` role** (`set_operator` / `revoke_operator`) paired with `/api/mcp` and `/api/x402/intel` so agents can optimize and rebalance vaults while being mathematically blocked on-chain from withdrawing, transferring shares, or borrowing.
- **Why it matters:** Composes Stellar's flagship 2026 primitives (Protocol 30 Soroban, Blend v2, DeFindex, Soroswap, Reflector SEP-40, MCP, and `x402` machine payments) into a single, genuinely useful self-custodial DeFi product.

### How to Evaluate (2-Minute Walkthrough)

#### Part A: Zero-Wallet Evaluation (Immediate, 60 Seconds)

Open [https://truss-bice.vercel.app/app](https://truss-bice.vercel.app/app) (or run locally with `pnpm dev:web`) to evaluate live Stellar Testnet state without connecting a wallet:

1. **Live Yield Matrix & On-Chain 30m TWAP Oracle Consensus (`/app` -> `Overview`):** Inspect live Reflector SEP-40 USD prices (`XLM`, `USDC`, `BTC`, `ETH`) paired with real-time 6-round (30m) on-chain Reflector TWAP spreads in basis points, all 6 live Blend v2 and DeFindex yield markets with deterministic risk tiers (`Low`, `Moderate`, `Elevated`), and real-time `TRSS` supply, debt, and stability reserves.
2. **Strategy Builder, Auto-Optimizer & Shareable Blueprints (`Vaults` -> `New Strategy`):** Toggle venues across all 6 live pools, click **Auto-Optimize** (`Conservative`, `Balanced`, `Max Yield`) for live rate-driven weights, and click **Share** to generate a reproducible strategy URL (`/app?strategy=...`).
3. **Live On-Chain CDP Health Inspector (`Borrow` -> `Liquidations`):** Query `trss_cdp.position_health` live on Soroban RPC for any vault and owner (for example verified vault `CCROOUSQWUMIURBSB2DXTMRXJYCKRKY5A76PPNXK5TDAU3JZAAM6IKEU`).
4. **Live MCP Server & `x402` HTTP 402 Machine Payments:**
   - Inspect live MCP discovery and tools: `curl -s https://truss-bice.vercel.app/api/mcp`
   - Run a live MCP strategy optimization tool call via JSON-RPC 2.0: `POST https://truss-bice.vercel.app/api/mcp` (`tools/call` -> `truss_optimize_strategy`)
   - Inspect the live Stellar Testnet `HTTP 402 Payment Required` challenge: `curl -i https://truss-bice.vercel.app/api/x402/intel`
5. **Editorial Documentation & Legal Portal:** Browse `/docs`, `/guide`, `/privacy`, `/policy`, `/disclaimer`, and `/llms.txt`.

#### Part B: Live Stellar Testnet Wallet Evaluation (Freighter on Testnet)

1. Switch **Freighter** to **Stellar Testnet** and fund via [Friendbot](https://friendbot.stellar.org).
2. Connect Freighter on `/app` -> **Vaults** -> **New Strategy**, compose 2 to 6 Blend/DeFindex venues, and sign `create_strategy_vault`.
3. Expand your strategy card -> enter `XLM` or `USDC` -> click **1. Convert & Deposit** (in-vault Soroswap conversion, no manual `wETH`/`wBTC` trustlines needed) -> click **2. Deploy to Venues** (single-tx deployment across every selected pool).
4. Expand **AI Agent Access (MCP)** on your vault card to delegate a scoped, expiring `Operator` public key (`set_operator`) or revoke it in 1 click (`revoke_operator`).
5. Open **Borrow**, toggle **`Receive Asset: TRSS | USDC`**, preview live Health Factor, Spot vs. 30m TWAP spread, and monthly net carry, and borrow liquidity without pausing yield.
6. Switch to **Repay & Unlock** (in **`TRSS` or `USDC`**), trade on **Swap** (`TRSS / USDC`, `TRSS / XLM`), or redeem from the **Stability Reserve**, then inspect every verified receipt on **Activity**.

### Onchain Verification

All contracts, WASM hashes, and transactions below are live on **Stellar Testnet** and recorded in [`docs/deployments/testnet.json`](docs/deployments/testnet.json).

#### Pinned Stellar Testnet Contracts

| Contract | Role | Stellar Testnet Contract ID |
|---|---|---|
| `truss_core` | Token SAC registry, protocol allowlists, roles, pause & staleness guards | [`CAFWJ44LHYZY7YCYSYQIMDIHS43W6YQWYUVJDUSLVRJBXW4PMMAVEEI7`](https://stellar.expert/explorer/testnet/contract/CAFWJ44LHYZY7YCYSYQIMDIHS43W6YQWYUVJDUSLVRJBXW4PMMAVEEI7) |
| `truss_factory` | Deterministic vault deployer, `is_valid_vault` provenance & shared WASM upgrades | [`CCVIOXPGT7P5HYFNKD55W5ZMS6EYB7S6ZYGNTYRRR2XZ2YA7YSQQXO6S`](https://stellar.expert/explorer/testnet/contract/CCVIOXPGT7P5HYFNKD55W5ZMS6EYB7S6ZYGNTYRRR2XZ2YA7YSQQXO6S) |
| `trss_token` | SEP-41 TRUSS Dollar (minting restricted exclusively to `trss_cdp`) | [`CD5KJTRLOLP6LI5OHGCA5SN5FRPHA6DRXMZ6AJPN5MY7DU7OBL35LNPL`](https://stellar.expert/explorer/testnet/contract/CD5KJTRLOLP6LI5OHGCA5SN5FRPHA6DRXMZ6AJPN5MY7DU7OBL35LNPL) |
| `trss_cdp` | Collateral custody, 4.0% interest accrual, borrow/repay, reserve & liquidations | [`CA6LKPX2N6SNOHIIUZP4AQSZWHD44ZX2DZIDQ2NMLSBC3X5REEOXJ347`](https://stellar.expert/explorer/testnet/contract/CA6LKPX2N6SNOHIIUZP4AQSZWHD44ZX2DZIDQ2NMLSBC3X5REEOXJ347) |
| `truss_cdp_router` | Stateless 1-click atomic `borrow_and_swap` and interest-drift-safe `swap_and_repay` router | [`CATFW65VJ72HPLKD7T7H4O37YPZ2CHOBTB4W34SSOLPWSTPULJUYG2QB`](https://stellar.expert/explorer/testnet/contract/CATFW65VJ72HPLKD7T7H4O37YPZ2CHOBTB4W34SSOLPWSTPULJUYG2QB) |
| `blend_adapter` | Blend v2 pool supply, withdraw & live `b_rate` valuation | [`CA4XSLVHQSNMHTD3YAAJNXHUEMJLZVGC7MIZVJ73RZLFAL232FL646Z4`](https://stellar.expert/explorer/testnet/contract/CA4XSLVHQSNMHTD3YAAJNXHUEMJLZVGC7MIZVJ73RZLFAL232FL646Z4) |
| `defindex_adapter` | DeFindex vault deposit, withdraw & share valuation | [`CC5EH4OKSA4M6S75YM6M5OTCLS7XWC2TYBFKU6EZXFZQVOAE5ZDMQF54`](https://stellar.expert/explorer/testnet/contract/CC5EH4OKSA4M6S75YM6M5OTCLS7XWC2TYBFKU6EZXFZQVOAE5ZDMQF54) |
| `soroswap_adapter` | Stateless Soroswap router swap execution | [`CDUEM7WCAVCE62QENWE5UPMQQYZWQZ7MPNSIQ3FGBKLZENSKZQVW34OH`](https://stellar.expert/explorer/testnet/contract/CDUEM7WCAVCE62QENWE5UPMQQYZWQZ7MPNSIQ3FGBKLZENSKZQVW34OH) |
| `multi_venue_vault` (`tMULTI`) | Verified live multi-venue strategy vault instance | [`CDTMQQQP4NTTHLDWTNNZZ5EQJ6ZUSAFPYJ3F5Y37N6Q676YVMCOMZVDL`](https://stellar.expert/explorer/testnet/contract/CDTMQQQP4NTTHLDWTNNZZ5EQJ6ZUSAFPYJ3F5Y37N6Q676YVMCOMZVDL) |
| `cdp_collateral_vault` (`tCDP`) | Verified live CDP collateral vault instance | [`CCROOUSQWUMIURBSB2DXTMRXJYCKRKY5A76PPNXK5TDAU3JZAAM6IKEU`](https://stellar.expert/explorer/testnet/contract/CCROOUSQWUMIURBSB2DXTMRXJYCKRKY5A76PPNXK5TDAU3JZAAM6IKEU) |
| **Blend TestnetV2 Pool** | External lending reserves (`XLM`, `USDC`, `wETH`, `wBTC`) | [`CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF`](https://stellar.expert/explorer/testnet/contract/CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF) |
| **DeFindex XLM / USDC Vaults** | External auto-compounding vaults | [`CCLV4H...4GFSF6`](https://stellar.expert/explorer/testnet/contract/CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6) / [`CBMVK2...FZDWHN`](https://stellar.expert/explorer/testnet/contract/CBMVK2JK6NTOT2O4HNQAIQFJY232BHKGLIMXDVQVHIIZKDACXDFZDWHN) |
| **Soroswap Router** | External AMM swap router | [`CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD`](https://stellar.expert/explorer/testnet/contract/CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD) |
| **Reflector SEP-40 Oracle** | External CEX/DEX USD spot & historical TWAP oracle | [`CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63`](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) |

Active `truss_strategy_vault` WASM hash on `truss_factory`: `373a359c9b2063f1d1724356ec16191a8448fafdff6e505b51f4bd8b21c9a93b` (extended to ~30-day TTL via [`5c1c1980...`](https://stellar.expert/explorer/testnet/tx/5c1c198024831097b8876f8fffac44c6473cf31f5a7cab3a781ffbf174df5c97)).

#### Stellar Testnet Transactions (Live Verified)

| Action | Verification Details | Stellar Expert Receipt |
|---|---|---|
| Factory Vault WASM Upgrade | Upgraded `truss_factory` to scoped non-custodial `Operator` vault WASM | [`f2f568f1...`](https://stellar.expert/explorer/testnet/tx/f2f568f1d4a9ff3ff696576d9ae1dcf6695e568142428cf0f915969b07f54111) |
| Delegate Scoped AI Operator | Owner authorized expiring MCP operator on vault `CAXSDK...Y66P` (`set_operator`) | [`bbe1dbe3...`](https://stellar.expert/explorer/testnet/tx/bbe1dbe35fa173bd49a7fd7ade3326c71a190106ddbe6fd08a21f29aa43091f7) |
| MCP Scoped Operator Deploy | Delegated AI agent deployed idle funds via `/api/mcp` without owner signature (`vault_redeem` hard-blocked) | [`0c55d297...`](https://stellar.expert/explorer/testnet/tx/0c55d297f533bca91fcd1c285ad4d9e68e963644b12efceeadc2552bdd163fa7) |
| Revoke AI Operator | Owner killed operator access in 1 click (`revoke_operator`); subsequent operator call rejected | [`148828e2...`](https://stellar.expert/explorer/testnet/tx/148828e262ecd8f38fd8f8d6bf40229fefdd19f31ab35a68244dce04d9f45730) |
| 1-Click Atomic Borrow -> `USDC` | Single-signature `truss_cdp_router.borrow_and_swap` (locks collateral, mints `TRSS`, delivers `USDC`) | [`9c4ed323...`](https://stellar.expert/explorer/testnet/tx/9c4ed323aabd23677a438f6acf26ee62ea5391cd8e9ff40be7a90ffa3fbdc6ef) |
| 1-Click Atomic Repay with `USDC` | Single-signature `truss_cdp_router.swap_and_repay` (swaps `USDC -> TRSS`, burns exact live debt, unlocks 100% shares) | [`f57b6bf3...`](https://stellar.expert/explorer/testnet/tx/f57b6bf3e0922e702305aad493b44724f5b8db2d1a45393b31db4890f9694573) |
| Create 6-Venue Strategy Vault | Deployed isolated personal vault spanning all 6 Blend + DeFindex markets | [`3ec0e639...`](https://stellar.expert/explorer/testnet/tx/3ec0e639a4ce16ada8064d683fd90d91ab46011e587eab650af199f4d786d637) |
| 1-Tap `deposit_and_convert` | Single `30 XLM` deposit auto-swapped into `USDC`, `wETH`, and `wBTC` inside vault | [`27c7460a...`](https://stellar.expert/explorer/testnet/tx/27c7460aa380dde8c640f81d70b01baac7aa05fd81bb081c6355ab8e16a0dfb5) |
| 1-Tx `deploy_all_idle` | Deployed all 6 venues across Blend v2 and DeFindex in one atomic transaction | [`961e68fc...`](https://stellar.expert/explorer/testnet/tx/961e68fc90f5835a1ffc30290d2b156d13c815fa758a586afafc1504d48732cc) |
| Lock & Borrow `TRSS` | Locked earning strategy shares in `trss_cdp` and minted `1.50 TRSS` | [`83b29e75...`](https://stellar.expert/explorer/testnet/tx/83b29e7505ff30e9cfd678b40474c7ae44e60ac942fdd5af45aa13f3363a5c2b) |
| Secondary Market Swap (`TRSS -> XLM`) | Swapped `0.50 TRSS` to `XLM` on live Soroswap Testnet pool | [`581faae4...`](https://stellar.expert/explorer/testnet/tx/581faae4eeb3c6e1dbb31d474928fd1b9b14778ec807e5eb2d398627aa01d8b7) |
| Stability Reserve Redemption | Burned `0.25 TRSS` directly against `trss_cdp` reserve for `XLM` at oracle price | [`45a4ae8d...`](https://stellar.expert/explorer/testnet/tx/45a4ae8d8f4751580a283cf8bf6dd010207fdd862080c2f1fd619c6e2d2e0869) |
| Full Repay & Collateral Unlock | Burned full accrued `TRSS` debt and released 100% of locked vault shares | [`c4a0ba22...`](https://stellar.expert/explorer/testnet/tx/c4a0ba22805d112589d63615cba5b2ff03dc07d90c5ae9c95699353b13f6d358) |
| Permissionless Liquidation | Liquidated underwater position (`HF 0.88x`), burned `7.0 TRSS`, `0` bad debt | [`617aa6d8...`](https://stellar.expert/explorer/testnet/tx/617aa6d8093545367c8f199c2d8e9dfc82a6a414eb3fbc7ddf6ce7a7d4ebe276) |
| Auto-Unwind Cross-Asset Exit | Auto-unwound live multi-venue positions during `redeem` back to `XLM` | [`45c31c99...`](https://stellar.expert/explorer/testnet/tx/45c31c9986397a28415530afbcab1792230af3e955dc3df5cc966f11e14b1f3b) |
| Stellar `x402` Paid Intel Call | Verified live `0.02 XLM` Testnet payment unlocking `/api/x402/intel` (`HTTP 200`) | [`29a74c39...`](https://stellar.expert/explorer/testnet/tx/29a74c39b92213106070c1e776a1482d725d191f02c57fe586dc5c26435546a1) |

### Testing Evidence

- **Soroban Rust Unit & Invariant Tests (`pnpm test:contracts`):** Covers `truss_core`, `truss_factory`, `truss_strategy_vault`, `trss_token`, and `trss_cdp`, including `scoped_operator_enforces_permissions_expiry_and_cannot_redeem` (proving delegated operators cannot bypass expiry, edit weights without permission, touch locked collateral, or redeem owner shares), virtual-share inflation defense, oracle staleness rejection, interest accrual, liquidation math, and bad-debt accounting.
- **TypeScript Unit Tests (`pnpm test:ts`):** Validates fail-closed Testnet network guards, Zod schemas, fixed-point formatters, and Soroswap constant-product AMM quoting.
- **Live Testnet Verification Scripts:** `pnpm verify:testnet-deps` checks live RPC protocol 30 health, Reflector freshness, Blend reserves, DeFindex vaults, and Soroswap pairs; `pnpm verify:ttls` audits all 15 deployed contracts and underlying WASM code TTLs (~30-day window); `pnpm test:security` validates live on-chain adversarial invariants.

### Important Notes

- **Stellar Testnet Only:** Every contract, RPC call, wallet check, and transaction targets Stellar Testnet (`Test SDF Network ; September 2015`). `TRSS` is a Testnet asset with no real monetary value and is not redeemable for real USD. Fail-closed guards reject Mainnet passphrases, RPC URLs, explorer URLs, and wallet networks.
- **Transparent Testnet Pool Provenance:**
  - **Official third-party Testnet pools:** Blend `TestnetV2` (`XLM`, `USDC`, `wETH`, `wBTC`), DeFindex (`XLM` and `USDC` vaults), Soroswap `XLM / BLEND_USDC`, and Reflector SEP-40 CEX/DEX oracle are operated untouched by their respective teams.
  - **Deployer-initialized Soroswap Testnet pairs:** To enable full 6-venue routing and `TRSS` market discovery on Testnet, the deployer permissionlessly initialized pairs on the official Soroswap Factory (`TRSS / USDC`, `TRSS / XLM`, `XLM / wETH`, `XLM / wBTC`, `USDC / wETH`, `USDC / wBTC`) using overcollateralized `TRSS` and official Blend Testnet faucet assets priced strictly at live Reflector SEP-40 spot rates (`scripts/testnet/seed-liquidity.mjs`, `scripts/testnet/seed-wrapped-pairs.mjs`). On Stellar Mainnet, TRUSS routes through existing ecosystem DEX liquidity without protocol-side pool seeding.

---

## Problem Statement

Stellar DeFi offers strong foundational primitives (Blend v2 lending pools, DeFindex auto-compounding vaults, Soroswap AMM routing, and Reflector SEP-40 oracles), yet depositors, treasuries, and autonomous agents still face five real gaps:

1. **Fragmented multi-venue execution:** Splitting capital across Blend and DeFindex pools requires separate swaps, transactions, and classic Stellar trustlines for wrapped assets (`wETH`, `wBTC`, `USDC`).
2. **Yield vs. liquidity trade-off:** Accessing liquid USD forces holders to unwind earning positions, interrupting compounding and incurring slippage.
3. **Opaque pool & oracle risk:** Headline Testnet/Mainnet APYs obscure 95%+ utilization squeeze risk and short-term spot volatility spikes.
4. **Shared-pool custody blast radius:** Pooled multi-strategy vaults expose every depositor to a single shared mutable allocation state.
5. **All-or-nothing AI agent permissions:** Connecting Claude, Codex, or autonomous keeper bots to manage DeFi portfolios typically requires handing over full wallet secret keys that can drain user funds.

## The Solution

TRUSS connects three composable Soroban layers into one self-custodial experience:

1. **Isolated Personal Yield Vaults (`truss_factory` + `truss_strategy_vault`):** Each user deploys a personal, factory-verified vault holding SEP-41 strategy shares. A single `XLM` or `USDC` deposit auto-converts inside the vault via Soroswap and deploys across up to 6 live Blend v2 and DeFindex markets in two total signatures, with zero manual trustlines.
2. **Collateralized `TRSS` / `USDC` Liquidity (`trss_cdp` + `trss_token` + `truss_cdp_router`):** Because `truss_factory` proves vault provenance and instant-liquidity eligibility, users lock earning shares to borrow at a predictable 4.0% rate (receiving `TRSS` or swapping atomically to `USDC` in **1 single Freighter signature**, and repaying with `TRSS` or `USDC` in **1 atomic signature**) while 100% of underlying Blend and DeFindex yield keeps accruing.
3. **Non-Custodial AI Agent Infrastructure (Scoped `Operator` + `/api/mcp` + `/api/x402/intel`):** Vault owners can grant expiring, revocable Soroban `Operator` permissions so AI agents connected over MCP can deploy idle funds and rebalance drift without ever having permission to withdraw, transfer shares, or borrow.

---

## Key Features

### 1. Isolated Personal Strategy Vaults
- **How it works:** `truss_factory` deploys a dedicated `truss_strategy_vault` instance from a factory-managed WASM hash (`set_vault_wasm_hash`) and certifies provenance via `is_valid_vault`. Each vault enforces exact target weights (10,000 bps) and virtual-share inflation protection.
- **Why it matters:** Eliminates shared-pool custody risk while allowing clean Protocol 30 vault upgrades for newly deployed strategies.

### 2. Atomic Single-Asset Routing & One-Tx Multi-Venue Deploy
- **How it works:** `deposit_and_convert` deduplicates target assets across venues and executes Soroswap swaps inside the vault contract itself, followed by `deploy_all_idle` to supply all selected Blend v2 and DeFindex venues in one transaction. `prepare_exit` + `redeem` unwinds cleanly back into `XLM` or `USDC`.
- **Why it matters:** Removes manual trustline setup for `wETH` and `wBTC` and collapses a 10+ step DeFi workflow into 2 wallet signatures.

### 3. Risk-Scored Yield Matrix, Auto-Optimizer & Shareable Blueprints
- **How it works:** Reads live Blend v2 3-slope utilization curves and DeFindex rates on-chain, computes deterministic risk tiers (`Low`, `Moderate`, `Elevated`) factoring in utilization squeeze and asset volatility, and powers one-click **Auto-Optimize** (`Conservative`, `Balanced`, `Max Yield`) plus shareable blueprint links (`/app?strategy=...`).
- **Why it matters:** Gives depositors transparent risk context alongside live APYs and lets curators or DAO treasuries share reproducible allocations.

### 4. 1-Click Atomic Borrowing & Repayment in `TRSS` or `USDC`
- **How it works:** `trss_cdp` locks factory-verified shares at 5% collateral haircut, 65% Max LTV, 75% liquidation threshold, and 4.0% fixed APR with live monthly net-carry simulation. Borrowers can toggle **Receive Asset: `TRSS` | `USDC`** and **Repay With: `TRSS` | `USDC`** right inside the Borrow tab; `truss_cdp_router` bundles Soroswap conversion and CDP borrow/repay into **1 single atomic transaction**, computing exact live accrued debt at execution time so repayments never fail from per-second interest drift.
- **Why it matters:** Keeps predictable, lender-independent 4.0% on-chain credit under the hood while giving borrowers true 1-click `USDC` entry and repayment with zero half-way stuck states.

### 5. Pre-Flight Gas, Balance & Live USD Allocation Guards
- **How it works:** Every vault allocation row displays live `$USD` placement alongside token balances and target vs. actual percentages. Across Vaults, Borrow, and Swap, live pre-flight checks verify the `0.50 XLM` Stellar network fee reserve, exact token balances, constant-product Soroswap `USDC` needed, free/locked shares, and `65%` Max LTV before Freighter ever opens.
- **Why it matters:** Prevents silent failures and wasted signatures by surfacing exact balance shortfalls inline before submission.

### 6. On-Chain Spot vs. 30m TWAP Oracle Consensus Guard
- **How it works:** Combines on-chain Reflector SEP-40 `lastprice` (`<= 900s` staleness guard) with live 6-round (30-minute) on-chain Reflector TWAP (`prices(asset, 6)`) and live Soroswap AMM pair reserves to compute real-time basis-point spread across `XLM`, `USDC`, `BTC`, and `ETH`.
- **Why it matters:** Provides pure on-chain oracle resilience with zero reliance on gated third-party HTTP APIs, surfacing volatility deviations immediately on Overview and Borrow.

### 7. Scoped Non-Custodial AI Agent Delegation (`Operator`) & Hosted MCP Server
- **How it works:** Vault owners call `set_operator(operator, allow_allocation_edits, expires_at_ledger)` (and `revoke_operator()` anytime) from the Vaults tab. Coding agents (Claude Code, Codex, Cursor, Antigravity) connect to `POST /api/mcp` (7 JSON-RPC 2.0 Streamable HTTP tools) to inspect markets, optimize strategies, deploy idle balances, and rebalance drift strictly inside the vault.
- **Why it matters:** Brings autonomous AI portfolio management to Stellar without ever exposing owner keys or custody risk.

### 8. Stellar `x402` Machine-Payable Intelligence API (`/api/x402/intel`)
- **How it works:** Exposes TRUSS's live 6-venue risk matrix, 30m TWAP oracle consensus, and auto-optimized strategy blueprints behind a standards-compliant `HTTP 402 Payment Required` gate verified live against Stellar Testnet Horizon (`>= 0.01 XLM` payment proof via `X-Payment: <tx_hash>`).
- **Why it matters:** Connects TRUSS directly to Stellar's 2026 machine-payments economy so external AI agents and keeper bots can purchase verified DeFi risk telemetry natively in `XLM`.

### 9. Permissionless Liquidations, Stability Reserve & Protocol 30 Hygiene
- **How it works:** Any user can inspect live on-chain `trss_cdp.position_health` and execute `cdp_liquidate` when `HF < 1.00x`, or redeem `TRSS` against `trss_cdp` Stability Reserves (`XLM` / `USDC`). Automated TTL tooling (`scripts/testnet/manage-ttls.mjs`) maintains ~30-day TTLs across all 15 deployed contracts and WASM code entries.
- **Why it matters:** Keeps solvency open and enforceable while preventing silent Soroban state expiration.

---

## AI Agent Integration (MCP & x402)

### Connect Claude Code, Codex, Cursor, or Antigravity via MCP

Add the TRUSS Streamable HTTP MCP server to your agent client configuration:

```json
{
  "mcpServers": {
    "truss": {
      "url": "https://truss-bice.vercel.app/api/mcp"
    }
  }
}
```

#### Available MCP Tools (`POST /api/mcp`)

| Tool | Access Scope | Description |
|---|---|---|
| `truss_get_live_markets` | Public Read | Live Blend v2 & DeFindex APYs, risk tiers, Reflector Spot vs. 30m TWAP consensus, and `TRSS` metrics |
| `truss_get_vault_portfolio` | Public Read | Wallet balances, owned vaults, per-venue drift, idle funds, CDP debt, and on-chain `Operator` status |
| `truss_optimize_strategy` | Public Read | Computes live deterministic `conservative` / `balanced` / `max_yield` weights + shareable blueprint URL |
| `truss_inspect_cdp_health` | Public Read | Live on-chain `trss_cdp.position_health` check for any `vaultId` + `owner` pair |
| `truss_operator_deploy_idle` | Scoped Operator | Deploys idle vault balances into allowlisted Blend/DeFindex venues (`operator_deploy_all_idle`) |
| `truss_operator_rebalance_vault` | Scoped Operator | Rebalances drift strictly inside a delegated vault (`operator_rebalance_prepare` + `operator_deploy_all_idle`) |
| `truss_prepare_owner_action` | Unsigned XDR Handoff | Builds unsigned Soroban XDR for owner-only custody actions (`set_operator`, `redeem`, `borrow`) for Freighter signing |

#### On-Chain Scoped `Operator` Security Matrix

| Capability | Vault Owner (Freighter) | Delegated AI Agent (`Operator`) |
|---|---|---|
| Deploy idle vault funds into allowlisted Blend / DeFindex pools | Yes | Yes (until expiry / revoke) |
| Rebalance drift strictly inside the vault contract | Yes | Yes (unlocked collateral only) |
| Update target weights across allowlisted adapters | Yes (unlocked only) | Only if owner enabled `allow_allocation_edits` |
| Redeem / withdraw assets to any external wallet | Yes | **Hard-blocked on-chain** |
| Transfer or approve SEP-41 vault shares | Yes | **Hard-blocked on-chain** |
| Lock collateral or borrow `TRSS` | Yes | **Hard-blocked on-chain** |
| Change owner, extend expiry, or revoke operator | Yes | **Hard-blocked on-chain** |

### Query Stellar `x402` Machine-Payable Intelligence

```bash
# 1. Request without payment -> receives HTTP 402 + X-Payment-Required Stellar Testnet challenge
curl -i https://truss-bice.vercel.app/api/x402/intel

# 2. Send >= 0.01 XLM on Stellar Testnet to payTo and retry with the tx hash
curl -H "X-Payment: 29a74c39b92213106070c1e776a1482d725d191f02c57fe586dc5c26435546a1" \
  https://truss-bice.vercel.app/api/x402/intel
```

---

## How It Works

1. **Design Strategy:** Select 1 to 6 live Blend v2 and DeFindex venues manually or via **Auto-Optimize**, inspect live weighted APY and risk badges, and deploy an isolated personal vault via `truss_factory`.
2. **Convert & Deploy:** Deposit a single asset (`XLM` or `USDC`). Step 1 (`deposit_and_convert`) swaps into exact target weights inside the vault and mints SEP-41 shares; Step 2 (`deploy_all_idle`) supplies all venues in one transaction.
3. **Earn, Rebalance, or Delegate:** Track Reflector-priced NAV and drift. Rebalance manually in 1 click or delegate a scoped, expiring **AI Agent Operator** (`set_operator`) so Claude or Codex can rebalance via `/api/mcp` with zero custody risk.
4. **Unlock Liquidity (`TRSS` or `USDC`):** Lock strategy shares in `trss_cdp` to mint `TRSS` (up to 65% LTV) or auto-convert directly to `USDC` while underlying Blend and DeFindex positions keep earning.
5. **Repay & Exit:** Repay debt in `TRSS` or `USDC` to unlock shares (`repay_and_release`), then unwind cleanly (`prepare_exit` + `redeem`) back to `XLM` or `USDC` at any time.

---

## System Architecture

```mermaid
flowchart LR
    User["User Wallet (Freighter on Testnet)"] --> Web["Next.js Web App (apps/web)"]
    Agent["AI Agents (Claude / Codex / x402 Bots)"] --> MCP["/api/mcp & /api/x402/intel"]
    Web --> BFF["Next.js API Routes (/api/*)"]
    MCP --> StellarPkg["@truss/stellar (Guards, RPC Reader, Tx Builder)"]
    BFF --> StellarPkg
    Backend["Optional Fastify Indexer (services/backend)"] --> StellarPkg

    StellarPkg --> Core["truss_core (Registry & Guards)"]
    StellarPkg --> Factory["truss_factory (Vault Deployer & WASM Hash)"]
    Factory --> Vault["truss_strategy_vault (SEP-41 Vault + Scoped Operator)"]
    StellarPkg --> CDP["trss_cdp (Collateral Custody & Stability Reserve)"]
    StellarPkg --> CdpRouter["truss_cdp_router (1-Click Atomic USDC Borrow/Repay)"]
    CdpRouter --> CDP
    CdpRouter --> Soroswap
    CDP --> TRSS["trss_token (SEP-41 TRSS)"]

    Vault --> BlendAdapter["blend_adapter"] --> Blend["Blend v2 Lending Pool"]
    Vault --> DefindexAdapter["defindex_adapter"] --> DeFindex["DeFindex Vaults"]
    Vault --> SwapAdapter["soroswap_adapter"] --> Soroswap["Soroswap AMM Router"]
    Vault --> Reflector["Reflector SEP-40 (Spot + 30m TWAP)"]
    CDP --> Reflector
    CDP --> Vault
```

### Monorepo Layout

```text
truss/
├── apps/web/                     # Next.js 15 web app, landing page, modular dashboard, /docs & legal portal
│   ├── public/                   # Brand SVGs and /llms.txt AI & judge index
│   └── src/
│       ├── app/                  # Pages & APIs (/api/live-testnet, /api/mcp, /api/x402/intel, /api/cdp-inspect, /api/tx/*)
│       ├── components/           # Landing, DocsShell, TrussDashboard + modular dashboard/ tabs & modals
│       └── lib/                  # Deterministic risk scoring, Auto-Optimizer, 30m TWAP oracle consensus, URL codec
├── contracts/                    # Rust / Soroban smart contract workspace (9 crates, Protocol 30)
│   ├── truss_core/               # Token SAC registry, protocol allowlists, roles, pause & staleness config
│   ├── truss_factory/            # Deterministic isolated vault deployer, is_valid_vault & WASM upgrade registry
│   ├── truss_strategy_vault/     # SEP-41 strategy shares, NAV, atomic convert/deploy/rebalance/exit, Scoped Operator
│   ├── trss_token/               # SEP-41 Testnet TRSS token (minter restricted to trss_cdp)
│   ├── trss_cdp/                 # Collateral custody, 4.0% interest, borrow/repay, reserve & liquidations
│   ├── truss_cdp_router/         # Stateless 1-click atomic borrow_and_swap & interest-drift-safe swap_and_repay
│   └── adapters/                 # blend_adapter, defindex_adapter, soroswap_adapter
├── packages/stellar/             # Fail-closed Testnet guards, RPC readers, Soroswap quoter, tx builders
├── packages/schemas/             # Shared Zod schemas & fixed-point formatters
├── services/backend/             # Optional Fastify API, Soroban event indexer, snapshot worker, risk monitor
├── scripts/checks/               # Testnet dependency, network guard, and punctuation lint checks
├── scripts/testnet/              # Deployment, liquidity seeding, and 30-day instance + WASM TTL scripts
├── tests/testnet/                # End-to-end API and live on-chain adversarial security tests
└── docs/                         # Deployment manifest, integration matrix, threat model, ADRs
```

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Smart Contracts** | Rust, `soroban-sdk`, Stellar CLI v30 (`wasm32v1-none`), SEP-40 (Oracle), SEP-41 (Token) |
| **Agent Protocols** | Model Context Protocol (JSON-RPC 2.0 Streamable HTTP `/api/mcp`), Stellar `x402` (`HTTP 402` `/api/x402/intel`) |
| **Frontend & Docs** | Next.js 15 (App Router), React 19, TypeScript 5.8, Tailwind CSS, Lucide Icons |
| **Stellar SDK & Tooling** | `@stellar/stellar-sdk` v14, `@stellar/freighter-api`, custom Soroban XDR builders & RPC readers |
| **Validation & Backend** | Zod (`@truss/schemas`), Fastify 5 (`services/backend`), PostgreSQL / JSON persistence |
| **CI & Quality Gates** | GitHub Actions (`.github/workflows/ci.yml`), `pnpm` workspaces, `cargo test`, Node test runner |

## Integrations and Ecosystem

| Ecosystem Protocol | Integration Depth | Purpose in TRUSS |
|---|---|---|
| **Blend v2** | Live on-chain Soroban contract calls (`blend_adapter`) + RPC reserve reader | Supplies `XLM`, `USDC`, `wETH`, and `wBTC` into Blend `TestnetV2` and reads live `b_rate` and 3-slope utilization APYs |
| **DeFindex** | Live on-chain Soroban contract calls (`defindex_adapter`) + RPC vault reader | Deposits into auto-compounding `XLM` and `USDC` DeFindex vaults and prices shares on-chain |
| **Soroswap** | Live on-chain router swaps (`soroswap_adapter`) + off-chain AMM quoter | Executes in-vault single-asset conversions, drift rebalances, cross-asset exits, `TRSS`/`USDC` borrow/repay routing, and secondary markets |
| **Reflector** | Live on-chain SEP-40 `lastprice` + 6-round `prices()` TWAP calls | Prices vault NAV, collateral health, reserve redemptions, and liquidations (`<= 900s` freshness) plus 30m Spot-vs-TWAP consensus checks |
| **Freighter** | Browser wallet signing (`@stellar/freighter-api`) | Non-custodial Testnet transaction signing with fail-closed network passphrase verification |

---

## Route Directory

| Route | Purpose |
|---|---|
| `/` | TRUSS product landing page with live protocol framing and section navigation |
| `/app` | Interactive TRUSS Dashboard (`Overview`, `Vaults`, `Borrow`, `Swap`, `Activity`) with shareable `?strategy=` deep-link support |
| `/docs` | Technical documentation hub (Architecture, Smart Contracts, Yield Venues, Oracle Guards, MCP & x402, Manifest) with `Cmd+K` search |
| `/guide` | Step-by-step interactive user walkthrough from Freighter setup through borrowing, swapping, and exiting |
| `/privacy` | Privacy policy detailing client-side wallet interaction and public Stellar ledger visibility |
| `/policy` | Protocol operational policy, risk parameters, and Testnet governance disclosures |
| `/disclaimer` | Testnet risk disclaimer and non-monetary `TRSS` disclosure |
| `/llms.txt` | Machine-readable product, contract, API, and verification index for AI assistants and automated evaluators |

---

## How to Run

### Live Demo (No Setup Needed)

Open [https://truss-bice.vercel.app](https://truss-bice.vercel.app) (or [https://truss-bice.vercel.app/app](https://truss-bice.vercel.app/app)) directly in your browser. All live Stellar Testnet markets, MCP tools (`/api/mcp`), and `x402` endpoints (`/api/x402/intel`) are deployed and ready.

### Run Locally (One Command)

**Prerequisites:** Node.js 20+ and `pnpm` 9+ (optional: Rust + `wasm32v1-none` + Stellar CLI v30+ only if compiling or testing Soroban contracts).

**Environment variables (no secrets required):** All defaults target public Stellar Testnet endpoints (`NEXT_PUBLIC_STELLAR_NETWORK=TESTNET`, `NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE="Test SDF Network ; September 2015"`, `NEXT_PUBLIC_STELLAR_RPC_URL="https://soroban-testnet.stellar.org"`). See [`.env.example`](.env.example).

```bash
git clone https://github.com/OpeyemiMoses/truss.git
cd truss
pnpm install
cp .env.example .env

# One command to build shared Stellar packages and start the demo on http://localhost:3000
pnpm demo
```

Open `http://localhost:3000` (landing page), `http://localhost:3000/app` (dashboard), `http://localhost:3000/docs` (docs), or connect your MCP agent to `http://localhost:3000/api/mcp`.

Optional environment variable (only needed if you want the server to auto-sign scoped operator transactions on behalf of vaults that explicitly delegated it via `set_operator`):

```bash
TRUSS_MCP_OPERATOR_SECRET=S... # Optional dedicated low-privilege Testnet operator keypair
```

### Optional: Backend Indexer & Soroban Contract Builds

```bash
pnpm dev:backend
pnpm test:contracts
pnpm build:contracts
```

---

## Security and Trust

TRUSS enforces non-custodial Soroban invariants documented in [`docs/security/THREAT_MODEL.md`](docs/security/THREAT_MODEL.md) and [`docs/decisions/ARCHITECTURE_DECISIONS.md`](docs/decisions/ARCHITECTURE_DECISIONS.md):

- **Non-Custodial Authorization:** Every state-mutating vault and CDP entry point enforces Soroban `require_auth()` for the position owner; neither the frontend nor any backend holds owner keys.
- **Scoped On-Chain `Operator` Isolation:** Delegated MCP operators can only invoke `operator_deploy_all_idle`, `operator_rebalance_prepare`, and (if explicitly enabled) `operator_set_allocations` before `expires_at_ledger`. Withdrawals, share transfers, borrows, and owner changes remain strictly owner-only on-chain.
- **Factory Provenance Enforcement:** `trss_cdp` only accepts collateral from vaults verified by `truss_factory.is_valid_vault(vault_id)`, preventing spoofed share-price collateral attacks.
- **Virtual-Share Inflation Protection:** `truss_strategy_vault` applies virtual share and asset offsets on mint/burn to defend against first-depositor donation inflation attacks.
- **Oracle Freshness, 30m TWAP & Haircut Guards:** Reflector SEP-40 quotes are rejected on-chain if older than `900s`, cross-checked against 6-round (30m) on-chain Reflector TWAP, and haircut by `5%` before enforcing `65%` Max LTV and `75%` liquidation thresholds.
- **Locked-Collateral Mutation Guard:** Once vault shares are locked in `trss_cdp`, strategy weight edits, rebalances, and unapproved withdrawals are blocked on-chain until debt is repaid.
- **Fail-Closed Network Guards:** `packages/stellar/src/guard.ts` and `scripts/checks/verify-network-guards.mjs` reject Mainnet passphrases, RPC URLs, and wallet networks across the workspace.

---

## Testing and Verification

```bash
# Run punctuation lint, fail-closed Testnet guards, builds, typecheck, TS unit tests, and Soroban Rust tests
pnpm check:all

# Read-only live Stellar Testnet dependency and 30-day instance + WASM TTL audits
pnpm verify:testnet-deps
pnpm verify:ttls

# End-to-end API and live on-chain adversarial invariant suites (against running app)
pnpm test:api-e2e
pnpm test:security
```

---

## Roadmap

### Completed
- Deployed and verified all 9 Soroban contracts and adapters on Stellar Testnet Protocol 30 (including stateless `truss_cdp_router`) with automated ~30-day instance and WASM code TTL maintenance.
- Enabled all 6 live Blend v2 (`XLM`, `USDC`, `wETH`, `wBTC`) and DeFindex (`XLM`, `USDC`) yield markets with atomic single-asset conversion (`deposit_and_convert`), single-tx multi-venue deploy (`deploy_all_idle`), live `$USD` placement per allocation, drift rebalancing, and clean cross-asset exits.
- Shipped full `TRSS` CDP lifecycle plus **1-click atomic Borrow & Repay in `TRSS` or `USDC`** (`truss_cdp_router`), live monthly net-carry simulation, pre-flight gas/balance/LTV guards, Stability Reserve redemptions, and permissionless on-chain liquidation inspection/execution.
- Added on-chain Reflector Spot vs. 30-minute TWAP consensus guards, deterministic pool risk scoring, Auto-Optimizer (`Conservative`, `Balanced`, `Max Yield`), and shareable strategy blueprint URLs.
- Upgraded `truss_factory` vault WASM (`373a359c...`) with scoped non-custodial `Operator` delegation, shipped the hosted **Streamable HTTP MCP Server (`/api/mcp`)**, shipped the live **Stellar `x402` Intelligence API (`/api/x402/intel`)**, and built the full `/docs`, `/guide`, `/privacy`, `/policy`, `/disclaimer`, and `/llms.txt` portal.

### Planned
- Independent third-party Soroban smart contract security audit prior to any Stellar Mainnet deployment.
- Stellar SEP-24 regulated anchor off-ramp integration (such as MoneyGram Access / bank anchors) to convert borrowed `USDC` directly into fiat USD.
- Additional Stellar DeFi yield adapters (Aquarius, Curve/Sushi Stellar pools, and Blend v2 isolated RWA markets).
- Passkey smart-wallet onboarding (`Smart Account Kit`) and Soroban fee sponsorship for gasless consumer deposits.

---

## Limitations and Known Issues

- **Testnet Utilization Skew:** Blend `TestnetV2` pools frequently run at 85% to 98%+ utilization on Testnet because test accounts borrow aggressively without real capital cost. This produces high quoted Testnet APYs; TRUSS flags high-utilization markets transparently with `Elevated` risk badges.
- **Testnet Liquidity Depth vs. Mainnet:** Deployer-seeded Testnet pairs (`TRSS/*` and `wETH`/`wBTC` routing pairs) carry modest Testnet liquidity suitable for realistic testing rather than large swaps. Large Testnet trades incur higher AMM price impact.
- **Legacy vs. New Vault Operator Support:** Vaults deployed prior to the `373a359c...` factory WASM upgrade continue functioning normally for owners; every newly created strategy vault automatically supports scoped `Operator` delegation (`set_operator` / `revoke_operator`).
- **Not Audited for Mainnet:** Contracts have passed unit, invariant, and live Testnet verification but have not undergone a formal external audit and must not be deployed to Stellar Mainnet as-is.

---

## API and Developer Documentation

### Web Application API Routes (`apps/web/src/app/api/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/live-testnet` | `GET` | Aggregated live Stellar Testnet snapshot: Reflector USD prices, 30m on-chain Reflector TWAP consensus, Blend v2 reserves & APYs, DeFindex vaults, `TRSS` CDP metrics, and Soroswap reserves |
| `/api/wallet/[address]` | `GET` | Live wallet balances (`XLM`, `USDC`, `TRSS`), owned strategy vaults, per-venue deployed amounts, drift %, share prices, locked CDP positions, and on-chain `Operator` status |
| `/api/swap-quote` | `GET` | Real-time Soroswap AMM constant-product quote (1-hop or 2-hop) for `XLM`, `USDC`, `wETH`, `wBTC`, and `TRSS` |
| `/api/cdp-inspect` | `GET` | Live on-chain `trss_cdp.position_health` lookup for any `vaultId` + `owner` pair (returns collateral USD, debt, Health Factor, and liquidation eligibility) |
| `/api/mcp` | `GET` / `POST` | Streamable HTTP JSON-RPC 2.0 Model Context Protocol (MCP) server (7 tools) for Claude Code, Codex, Cursor, and Antigravity with scoped non-custodial vault operator execution |
| `/api/x402/intel` | `GET` | Stellar Testnet HTTP 402 (`x402`) machine-payable risk & yield intelligence API verified live against Horizon (`>= 0.01 XLM` payment proof in `X-Payment` header) |
| `/api/tx/build` | `POST` | Builds and simulates unsigned Soroban Testnet XDR transactions (`create_strategy_vault`, `vault_deposit_and_convert`, `vault_deploy_all_idle`, `vault_rebalance_prepare`, `vault_prepare_exit`, `vault_redeem`, `vault_set_operator`, `vault_revoke_operator`, `operator_deploy_all_idle`, `operator_rebalance_prepare`, `cdp_lock_and_borrow`, `cdp_repay_and_release`, `cdp_borrow_and_swap`, `cdp_swap_and_repay`, `cdp_redeem_from_reserve`, `cdp_liquidate`, `soroswap_direct_swap`, `add_usdc_trustline`) |
| `/api/tx/submit` | `POST` | Submits Freighter-signed XDR transactions to Stellar Testnet RPC and polls until ledger finality |

### Optional Backend Indexer (`services/backend/`)

Provides `/health`, `/api/v1/markets`, `/api/v1/protocol/summary`, `/api/v1/vaults/:vaultId`, `/api/v1/events`, and `/api/v1/alerts` backed by Soroban event indexing and NAV snapshot polling.

---

## Contributing

Contributions, issue reports, and technical reviews are welcome. See [`CONTRIBUTING.md`](CONTRIBUTING.md) for workspace conventions, coding rules (including fail-closed Testnet guards and punctuation checks), and PR verification commands.

## License

This project is licensed under the **MIT License**. See [`LICENSE`](LICENSE) for full details.

## Contact and Links

- **Live Web App:** [https://truss-bice.vercel.app](https://truss-bice.vercel.app)
- **Repository:** [https://github.com/OpeyemiMoses/truss](https://github.com/OpeyemiMoses/truss)
- **Deployment Manifest:** [`docs/deployments/testnet.json`](docs/deployments/testnet.json)
- **Threat Model:** [`docs/security/THREAT_MODEL.md`](docs/security/THREAT_MODEL.md)
- **Architecture Decisions:** [`docs/decisions/ARCHITECTURE_DECISIONS.md`](docs/decisions/ARCHITECTURE_DECISIONS.md)
- **Testnet Integration Matrix:** [`docs/integrations/TESTNET_INTEGRATIONS.md`](docs/integrations/TESTNET_INTEGRATIONS.md)
