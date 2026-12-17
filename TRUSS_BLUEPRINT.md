# TRUSS: Complete Product & Technical Blueprint (v2.0 - Zero-Mock Real Testnet Edition)

**Document:** `TRUSS_BLUEPRINT.md`\
**Version:** 2.0 (Revised after live Stellar Testnet verification)\
**Product:** TRUSS\
**Native dollar-targeted test asset:** TRSS\
**Blockchain:** Stellar\
**Smart-contract platform:** Soroban\
**Deployment environment:** **STELLAR TESTNET ONLY (100% REAL ON-CHAIN, ZERO MOCKS)**\
**Status:** Product and architecture specification for implementation

------------------------------------------------------------------------

## 0. Critical build instruction: REAL STELLAR TESTNET ONLY - ZERO MOCKS

These two requirements are strict and non-negotiable:

### 0.1 Stellar Testnet Only
**Every part of this project must be developed, deployed, integrated and demonstrated on Stellar Testnet. Do not deploy any TRUSS or TRSS contract to Stellar Mainnet.**

-   Configure the application, wallet connection, SDKs, RPC clients, indexers, explorers and contract deployment scripts for **Stellar Testnet** (`Test SDF Network ; September 2015`).
-   Use real Stellar Testnet assets (native XLM SAC, Blend Testnet USDC SAC, Circle Testnet USDC SAC, etc.) and live Stellar Testnet protocol deployments only.
-   The TRSS token created for this project is a **Testnet demonstration asset**, not money, not a redeemable dollar, and not a production stablecoin.
-   Add prominent `TESTNET` indicators in the UI, transaction confirmations, documentation and deployment output.
-   Add explicit fail-closed network guards to the frontend, backend and deployment scripts. Reject execution if the connected network is not Stellar Testnet.
-   Do not include a Mainnet deployment command in the normal build or deployment workflow.
-   Keep any future Mainnet migration as a separate, unimplemented production-readiness project requiring independent security audits, legal review, economic validation and explicit authorization.

### 0.2 Strict Zero-Mock / Zero-Fabrication Policy
**Nothing in the running application, contracts, adapters, indexer, or UI may be mocked, hardcoded, or fabricated.**

-   **No mock adapters or stub venues:** Every integrated protocol, vault, swap router, and oracle must be a live, RPC-verified smart contract on Stellar Testnet. If a candidate protocol (such as Templar or Upshift) lacks a verified live Testnet deployment, **exclude it** from the registry rather than creating a mock adapter.
-   **No fabricated financial numbers:** Balances, strategy NAV, share price, APY/yield, swap quotes, slippage, oracle prices, borrowing capacity, debt, accrued interest, health factors, liquidation bonuses, and stability reserves must all be computed strictly from **live Stellar Testnet contract state and events**.
-   **No synthetic historical charts:** Never backfill fake 7-day or 30-day NAV/APY charts. Record real on-chain ledger snapshots from the moment each vault is deployed and display honest elapsed history (including `0` yield before ledgers elapse).
-   **Real Testnet liquidity instead of simulated liquidity:** Deploy real permissionless Soroswap Testnet LP pools (e.g., `TRSS / BLEND_USDC`, `TRSS / XLM`) and fund the real on-chain `trss_cdp` stability/redemption reserve with real Testnet tokens acquired via Friendbot and Testnet faucets.
-   **Real oracle feeds only:** All collateral and NAV pricing must come from live **Reflector SEP-40** Testnet oracle contracts combined with on-chain external vault share conversion rates. Never include an admin "mock price override" in production-style Testnet contracts.
-   **Local Rust unit tests** (`cargo test` via Soroban `Env::default()`) may use local test-harness contracts strictly inside `#[cfg(test)]` suites to verify math and adversarial edge cases, but **zero mock contracts or fake data paths may ever be deployed to Testnet or exposed in the app**.

------------------------------------------------------------------------

## 1. Product overview

### 1.1 Product definition

TRUSS is a Stellar-native personal yield strategy and collateral-backed liquidity protocol.

It allows each user to construct, own and manage personal yield strategies across verified live Stellar Testnet DeFi protocols. Users choose their own allocation percentages, deposit supported Testnet assets, monitor live on-chain performance, rebalance and withdraw. The user receives unified strategy shares representing ownership of that personal portfolio.

Eligible strategy shares can be locked as collateral to borrow TRSS, a transferable dollar-targeted Testnet asset. Borrowers repay the debt; the protocol atomically burns the repaid TRSS and releases eligible collateral.

TRUSS combines two connected products:

1.  **Personal yield strategy platform:** portfolio construction, multi-protocol execution, unified SEP-41/SEP-56-style shares, live NAV, analytics, deposits, withdrawals and rebalancing.
2.  **Collateral-backed liquidity protocol:** collateral custody, borrowing, TRSS issuance, repayment, burning, liquidation and on-chain peg/redemption infrastructure.

### 1.2 Product promise

**Build your strategy. Keep your capital working. Unlock its liquidity.**

### 1.3 Core principles

-   Personal strategies only. Each user controls their own capital and allocations.
-   No public strategy marketplace, copy trading, creator-managed portfolios or pooled creator strategies.
-   No third party can silently change a user's allocations.
-   User-triggered actions require explicit Stellar wallet authorization.
-   On-chain Soroban contracts are the single source of truth for ownership, balances, debt, collateral and financial accounting.
-   The backend indexes and presents live on-chain data; it must never fabricate or override financial balances.
-   Risk controls are protocol-enforced on-chain, not merely frontend warnings.
-   The complete product vision must be preserved. Implementation is sequenced, never stripped down or mocked.
-   All development, deployments, and demonstrations run 100% live on Stellar Testnet.

------------------------------------------------------------------------

## 2. Product scope

### 2.1 Personal strategy platform

Users must be able to:

-   Discover verified live Stellar Testnet yield opportunities (starting with Blend TestnetV2 and DeFindex Testnet Vaults).
-   Compare vaults by protocol, underlying asset SAC, live on-chain utilization/APY, historical indexed performance, fees, liquidity, risk, capacity and withdrawal constraints.
-   Create multiple isolated personal strategies.
-   Choose multiple supported live vaults or yield venues.
-   Set custom allocation weights in integer basis points totaling exactly `10,000` bps (`100%`).
-   Save and edit strategy configurations.
-   Deposit supported Testnet assets (`XLM`, `BLEND_USDC`, `CIRCLE_USDC`, etc.).
-   Use live **Soroswap Testnet** swaps to acquire the exact asset SACs required by selected venues.
-   Allocate deposits across selected venues on-chain.
-   Receive unified strategy shares representing ownership of their personal portfolio.
-   View live portfolio NAV, share price, realized/unrealized yield, fees and protocol exposures.
-   Add capital, withdraw, rebalance and manage their own positions.
-   View queued or delayed withdrawals and their live status when applicable.
-   See which strategies and positions are eligible for TRSS collateral.

### 2.2 Collateral-backed liquidity

Users must be able to:

-   Select eligible strategy shares (verified by `truss_factory` provenance and 100% instant-liquidity venues).
-   Deposit and lock them as collateral in `trss_cdp`.
-   See live Reflector-backed collateral valuation, haircuts, LTV, borrowing capacity and health factor.
-   Borrow/mint TRSS within on-chain protocol limits and global debt ceilings.
-   Transfer and swap TRSS on live Stellar Testnet wallets and Soroswap Testnet LP pools.
-   Repay outstanding debt (partial or full, covering accrued interest + principal).
-   Atomically burn repaid TRSS and release collateral when health requirements are satisfied.
-   Monitor liquidation thresholds and real-time risk alerts.

### 2.3 Monetary and peg-support architecture (100% On-Chain on Testnet)

The protocol must deploy real, functional on-chain mechanisms on Stellar Testnet for:

-   Restricted TRSS issuance and burn permissions (`trss_token` -> `trss_cdp` only).
-   Borrowing limits, per-collateral caps, and global debt ceilings.
-   Deterministic fixed-point interest-rate accrual per ledger timestamp.
-   **On-chain redemption facility** funded with real Testnet reserves (e.g., `BLEND_USDC` / `XLM`) allowing TRSS holders to redeem TRSS for Testnet reserve assets under explicit fee/cap rules.
-   **Real secondary-market liquidity:** Permissionless `TRSS / BLEND_USDC` and `TRSS / XLM` pools deployed and seeded on Soroswap Testnet.
-   Permissionless liquidation incentives and deterministic bad-debt accounting.
-   Circuit breakers and emergency pause controls.
-   Live on-chain supply, debt, collateral, Soroswap market price, and reserve reconciliation.

On Testnet, the UI must clearly state that TRSS is a Testnet asset backed by Testnet collateral and Testnet reserves with no real monetary value.

------------------------------------------------------------------------

## 3. Product boundaries and non-goals

The following are explicitly out of scope:

-   Mainnet deployment.
-   Real money or production collateral.
-   Production stablecoin issuance.
-   Any mocked adapters, simulated quotes, fake price feeds, synthetic charts, or hardcoded APY/NAV values.
-   Public strategy marketplace, copy trading, or creator-managed pooled strategies.
-   Unapproved third-party custody of user funds.
-   Autonomous allocation changes without explicit user authorization.
-   Frontend-only or database-only financial accounting.

------------------------------------------------------------------------

## 4. User roles

### 4.1 User

Connects a Stellar Testnet wallet (Freighter / Stellar Wallets Kit), creates and manages personal strategies, deposits real Testnet assets, holds strategy shares, locks eligible shares as collateral, borrows/transfers/repays Testnet TRSS, and monitors live analytics.

### 4.2 Protocol administrator

Manages protocol configuration, approved asset SACs, adapter registry, vault allowlists, risk parameters, pause states and timelocked contract upgrades via explicit on-chain access-control rules in `truss_core`. Administrative actions emit on-chain events. Sensitive risk-increasing changes use multisignature authorization and timelocks. **Admins can never arbitrarily withdraw user funds or seize healthy collateral.**

### 4.3 Liquidator / keeper

Permissionlessly monitors unhealthy collateral positions (`health_factor < 1.0`) and executes deterministic on-chain liquidations on `trss_cdp`, receiving the liquidation incentive.

### 4.4 Integration adapter

A thin, allowlisted Soroban contract that translates a live external protocol's exact interface (e.g., Blend v2 `submit`, DeFindex `deposit`/`withdraw`, Soroswap `swap_exact_tokens_for_tokens`) into TRUSS's internal adapter interface. Holds zero persistent user funds between calls.

------------------------------------------------------------------------

## 5. System architecture (Soroban-Consolidated)

### 5.1 Why Soroban Contract Consolidation Matters

Soroban enforces strict per-transaction **CPU instruction limits (100M instructions)**, **ledger footprint entry limits**, and **`diskReadBytes` / `writeBytes` budgets**. Splitting core flows across 12-13 separate contracts adds excessive transitive WASM loads and cross-contract call overhead, causing atomic multi-venue deposits and liquidations to fail with `RESOURCE_LIMIT_EXCEEDED`.

Therefore, TRUSS preserves all logical module boundaries in clean Rust crates/modules while consolidating deployment into **6 core Soroban contracts + thin external adapters**:

| Contract | Consolidated Responsibilities |
|---|---|
| `truss_core` | Global config, approved token SAC registry, approved protocol/vault/adapter registry, role-based access control, pause flags, timelock queue, and parameter change events. |
| `truss_factory` | Deterministic deployment of isolated personal `truss_strategy_vault` instances via `deployer().deploy_v2(...)`, plus authoritative on-chain `is_valid_vault(vault) -> bool` provenance registry. |
| `truss_strategy_vault` | Isolated per-strategy vault implementing SEP-41 + SEP-56-style shares (using OpenZeppelin Stellar Contracts `stellar-tokens` with `decimals_offset` inflation protection), custody, allocation targets (bps), inline live NAV calculation, deposit/swap/withdraw/rebalance coordination, and collateral-lock guards. |
| `truss_adapters/*` | Thin, stateless, allowlisted external protocol adapters deployed separately so any single protocol can be upgraded or disabled independently: `blend_adapter`, `defindex_adapter`, `soroswap_adapter`. |
| `trss_token` | SEP-41 fungible Testnet token (OpenZeppelin `stellar-tokens`) with mint/burn authority strictly locked to `trss_cdp`. |
| `trss_cdp` | Consolidated collateral custody, factory-verified share locking, Reflector SEP-40 oracle reader & freshness validation, borrowing, fixed-point interest accrual, atomic repayment + burn + collateral release, permissionless liquidation, bad-debt accounting, and on-chain Testnet stability/redemption reserve. |

### 5.2 Soroban State Archival & TTL Management (Mandatory)

Every persistent and instance storage entry on Stellar Testnet expires if its TTL is not extended. All 6 TRUSS contracts **must**:

-   Call `env.storage().instance().extend_ttl(threshold, extend_to)` on every state-mutating entry point.
-   Call `env.storage().persistent().extend_ttl(&key, threshold, extend_to)` on user positions, debt records, vault registry entries, and share balances whenever read/written.
-   Provide a lightweight TTL keeper job in `services/backend` that periodically pings/extends TTLs on deployed TRUSS contracts during active Testnet operation.
-   Maintain an **idempotent one-command Testnet bootstrapper** (`scripts/testnet/bootstrap.sh`) to survive Stellar's periodic quarterly Testnet resets.

### 5.3 Soroban Auth & Execution Pattern

When a user deposits an asset requiring a swap + multi-venue allocation:

1.  User transfers the input asset to their `truss_strategy_vault` (single clean user-signed transfer auth).
2.  `truss_strategy_vault` invokes `soroswap_adapter` and yield adapters using `env.authorize_as_current_contract(...)`, keeping Freighter wallet signing clean and avoiding brittle deeply-nested user sub-invocation trees.

------------------------------------------------------------------------

## 6. Personal strategy model

### 6.1 Isolated strategies

Each user-created strategy is deployed as its own isolated `truss_strategy_vault` contract instance via `truss_factory`.

Each strategy tracks on-chain:

-   `owner: Address`
-   `strategy_id: u64` & `vault_address: Address`
-   `base_asset: Address` (accounting denomination, e.g., `BLEND_USDC` or `NATIVE_XLM_SAC`)
-   `allocations: Vec<AllocationTarget>` (each referencing an allowlisted adapter + external venue + underlying asset SAC + `target_bps`)
-   Strategy share supply & balances (SEP-41)
-   `locked_shares: i128` (synchronized with `trss_cdp`)
-   `collateral_eligible: bool` (dynamically derived from whether all target venues are allowlisted instant-liquidity collateral venues)
-   Lifecycle & pause status

Different users' portfolio assets and accounting remain strictly isolated on-chain.

### 6.2 Allocation rules

-   Allocations use integer basis points (`u32`) and must sum to **exactly `10,000` bps (`100%`)**.
-   Every referenced venue, adapter, and token SAC must be active and allowlisted in `truss_core`.
-   Editing target allocations updates configuration only; funds never move until the owner explicitly signs a deposit or rebalance transaction.

### 6.3 Critical Collateral-Lock Safety Guards (Mandatory)

Because the strategy owner controls their own isolated vault, `truss_strategy_vault` **must enforce on-chain**:

1.  **Locked-Share Transfer Block:** Shares locked in `trss_cdp` cannot be transferred or redeemed by the owner until released by `trss_cdp`.
2.  **Post-Lock Rebalance & Venue-Mutation Guard:** While `locked_shares > 0` for a strategy vault:
 - The owner **cannot** add non-collateral-eligible or queued-withdrawal venues to the strategy.
 - Any rebalance or underlying withdrawal must call `trss_cdp.assert_healthy_after_change(vault)` (or be blocked if `locked_shares > 0` and slippage/risk increases) so a borrower can never swap safe Blend USDC into a volatile asset or drain vault liquidity while holding TRSS debt.
3.  **Factory Provenance Guard:** `trss_cdp` **must** call `truss_factory.is_valid_vault(vault)` before accepting any strategy share token as collateral, preventing attackers from deploying fake vaults with fabricated NAV.

------------------------------------------------------------------------

## 7. Strategy shares and live NAV accounting

### 7.1 Share model

`truss_strategy_vault` implements SEP-41 fungible shares with SEP-56-aligned conversion math and **OpenZeppelin `decimals_offset` virtual shares/assets** to prevent first-depositor inflation/donation attacks.

### 7.2 Live Composed NAV Calculation (Zero Mock Pricing)

Conceptually:

`Strategy NAV (USD, 14 decimals) = Sum(idle_asset_i × Reflector_price_i) + Sum(adapter_j.underlying_value(vault) × Reflector_price_j) - accrued_fees`

Where:

-   `adapter_j.underlying_value(vault)` queries the **real external Testnet contract** on-chain:
 - **Blend adapter:** reads live pool `get_positions(vault)` bToken supply × live `get_reserve(asset).data.b_rate` (converted to exact underlying token base units).
 - **DeFindex adapter:** reads live vault `balance(vault)` × `get_asset_amounts_per_shares` / `fetch_total_managed_funds`.
-   `Reflector_price` queries live **Reflector CEX/DEX SEP-40** (`CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63`) using the asset's verified feed mapping (`XLM`, `USDC`, `BTC`, `ETH`), validating freshness (`now - timestamp <= max_staleness`).
-   Never trust off-chain database values or third-party UI APYs for share minting, redemption, or collateral valuation.

### 7.3 Required protections

-   Virtual shares/assets (`decimals_offset`) against first-deposit inflation attacks.
-   Conservative rounding: round **down** on share minting and withdrawal outputs; round **up** on debt/repayment calculations.
-   Explicit slippage bounds (`min_shares_out`, `min_amount_out`) on every deposit, swap, rebalance, and withdrawal.
-   Reject stale or missing Reflector prices (fail closed).
-   Reconcile actual received external tokens/bTokens after every adapter call.

------------------------------------------------------------------------

## 8. Verified Testnet protocol adapters

> Full verified addresses, TTLs, reserve depths, and token SAC mappings are maintained in `docs/integrations/COMPATIBILITY_MATRIX.md` (verified live on Stellar Testnet Protocol v30, ledger `6304599`).

### 8.1 Approved Live Testnet Integrations (v1)

1.  **Blend Protocol v2 (`blend_adapter`):**
 - Live Pool `TestnetV2`: `CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF` (`status: 0`, active borrowing utilization 64%-83.5% across `XLM`, `BLEND_USDC`, `wETH`, `wBTC` - real live on-chain interest accrual).
 - Translates TRUSS adapter calls into Blend `submit(vault, vault, vault, Vec<Request>)` (`RequestType::Supply`, `RequestType::Withdraw`).
2.  **DeFindex Vaults (`defindex_adapter`):**
 - Live Factory: `CDSCWE4GLNBYYTES2OCYDFQA2LLY4RBIAX6ZI32VSUXD7GO6HRPO4A32`.
 - Live Vaults: `usdc_paltalabs_vault` (`CBMVK2JK6NTOT2O4HNQAIQFJY232BHKGLIMXDVQVHIIZKDACXDFZDWHN`), `xlm_paltalabs_vault` (`CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6`), plus ability to deploy TRUSS-configured auto-invest DeFindex vaults via the live Factory.
 - Integrates **directly via Soroban contract calls** (no dependency on DeFindex's API-key-gated REST service).
3.  **Soroswap AMM (`soroswap_adapter`):**
 - Live Factory: `CDP3HMUH6SMS3S7NPGNDJLULCOXXEPSHY4JKUKMBNQMATHDHWXRRJTBY`, Router: `CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD`.
 - Verified live pools: `XLM / BLEND_USDC`, `XLM / CIRCLE_USDC`, `CIRCLE_USDC / BLEND_USDC`.
 - Also hosts real permissionless **`TRSS / BLEND_USDC`** and **`TRSS / XLM`** Testnet liquidity pools deployed by the TRUSS bootstrapper.
4.  **Reflector SEP-40 Oracle (integrated directly in `trss_cdp` & `truss_strategy_vault`):**
 - Live CEX/DEX USD Oracle: `CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63` (14 decimals, 300s cadence, verified live prices for `XLM`, `USDC`, `BTC`, `ETH`, `USDT`, `EURC`).

### 8.2 Deferred Integrations (Excluded Until Live Testnet Verification)

-   **Templar** and **Upshift** are **excluded from v1** because no live public Testnet vaults are verified. They may only be added later if real Testnet contract deployments are verified via RPC. **Never create mock adapters for them.**

### 8.3 Token SAC Discipline (Critical Testnet Rule)

Stellar Testnet has two distinct `USDC` SACs:
-   `BLEND_USDC`: `CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU` (used by Blend TestnetV2, DeFindex USDC Vault, and Soroswap `XLM/BLEND_USDC`)
-   `CIRCLE_USDC`: `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` (issued by Circle Testnet Faucet; swappable via Soroswap `XLM/CIRCLE_USDC` -> `XLM/BLEND_USDC`)
-   `NATIVE_XLM_SAC`: `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` (shared across Friendbot, Blend, DeFindex, and Soroswap)

TRUSS must identify every asset strictly by its **Soroban contract ID**, display the issuer/SAC badge clearly in the UI, and route swaps automatically via Soroswap when a user deposits `XLM` or `CIRCLE_USDC` into a `BLEND_USDC` venue.

### 8.4 Common internal adapter interface

```rust
pub trait YieldAdapter {
    fn deposit(env: Env, vault: Address, venue: Address, asset: Address, amount: i128, min_out: i128) -> i128;
    fn withdraw(env: Env, vault: Address, venue: Address, asset: Address, amount: i128, min_out: i128) -> i128;
    fn underlying_value(env: Env, vault: Address, venue: Address, asset: Address) -> i128;
    fn liquidity_available(env: Env, venue: Address, asset: Address) -> i128;
    fn is_instant_withdrawal(env: Env, venue: Address) -> bool;
}
```

------------------------------------------------------------------------

## 9. Deposits, swaps, rebalancing and withdrawals

### 9.1 Atomic vs. Multi-Step Execution

-   Prefer atomic Soroban execution (`deposit + Soroswap swap + Blend/DeFindex supply + share mint`) whenever simulation confirms footprint and CPU instructions stay comfortably below Soroban limits (typically 1-3 venues).
-   For complex rebalances across many venues, use an explicit durable transaction state machine in `services/backend`:
    `CREATED -> QUOTED -> SIMULATED -> AWAITING_SIGNATURE -> SUBMITTED -> CONFIRMED -> RECONCILED` (with explicit `FAILED` / `REQUIRES_RECONCILIATION` recovery states).
-   Every transaction is pre-simulated via `simulateTransaction` on `https://soroban-testnet.stellar.org` before presenting exact expected outputs, real Soroswap price impact, fees, and resource costs to the user for Freighter signing.

### 9.2 Rebalancing & Withdrawals

-   Rebalance planner reads live on-chain positions, compares actual vs. target bps, computes real Soroswap quotes (choosing optimal hop routes, e.g., avoiding skewed direct pairs when routing via `XLM` yields better output), checks collateral lock status, and presents an execution plan before signing.
-   Withdrawals distinguish clearly between:
 - Total live NAV
 - Idle vault balance
 - Immediately withdrawable venue liquidity (queried live from Blend/DeFindex)
 - Locked collateral shares (unavailable until debt repayment)
 - Queued/pending withdrawals (if any async venue is added in the future)

------------------------------------------------------------------------

## 10. TRSS token, collateralized borrowing, liquidation & stability

### 10.1 TRSS Token (`trss_token`)

-   Name: `TRSS (Testnet)` / Symbol: `TRSS` / Decimals: `7` (matching Stellar native/SAC convention).
-   SEP-41 compliant via OpenZeppelin `stellar-tokens`.
-   Only `trss_cdp` holds `mint` and `burn` authorization.
-   Do not use the `TUSD` ticker. Clearly label as Testnet asset with no real monetary value.

### 10.2 Collateral Eligibility & Borrowing (`trss_cdp`)

-   **Strict Eligibility:** Only `truss_factory`-verified strategy vaults whose venues are 100% allowlisted **instant-liquidity** venues (`is_instant_withdrawal == true`) are eligible as TRSS collateral.
-   **Valuation & Capacity:**
 - `Collateral Value (USD) = Locked Shares × Live Strategy Share Price (composed from live Blend/DeFindex balances × Reflector SEP-40 USD prices)`
 - `Adjusted Collateral Value = Collateral Value × (10_000 - haircut_bps) / 10_000`
 - `Max Borrowable TRSS = Adjusted Collateral Value × max_ltv_bps / 10_000`
 - Risk parameters (`haircut_bps`, `max_ltv_bps`, `liquidation_threshold_bps`, `liquidation_bonus_bps`, `debt_ceiling`, `borrow_rate_bps`) are configurable per risk class in `truss_core`.
-   **Fixed-Point Interest Accrual:** Deterministic per-second simple/compound index accrual stored as `i128` fixed-point (`1e12` scale), updated on every borrow, repay, or liquidation.
-   **Atomic Flows:**
 - `lock_and_borrow`: verifies provenance -> validates fresh Reflector prices -> locks strategy shares -> updates vault lock state -> updates debt & global ceiling -> mints TRSS.
 - `repay_and_release`: accrues interest -> transfers & burns TRSS -> reduces interest then principal -> releases requested shares only if remaining `health_factor >= min_release_hf` (or debt == 0).

### 10.3 Permissionless Liquidation (100% Real On-Chain - Zero Mocked Prices)

-   `Health Factor = (Collateral Value × liquidation_threshold_bps / 10_000) / Total Debt` (scaled `1e7`).
-   When `Health Factor < 1.0`, any liquidator can call `liquidate(borrower, vault, repay_amount)`:
    1.  Transfers and burns `repay_amount` of TRSS (capped by `close_factor_bps`).
    2.  Seizes strategy shares worth `repay_amount × (10_000 + liquidation_bonus_bps) / 10_000`.
    3.  Supports optional atomic `liquidate_and_redeem` so the liquidator can immediately redeem seized shares from instant-liquidity underlying Blend/DeFindex venues into underlying `XLM`/`BLEND_USDC`.
    4.  If remaining collateral is exhausted while debt > 0, records `bad_debt` explicitly on-chain and absorbs it against the `trss_cdp` stability reserve where funded.
-   **How to demonstrate real liquidation on Testnet without mocking Reflector:**
 - Open a real Testnet position backed by a volatile Reflector-priced strategy (e.g., Blend XLM) near max LTV so a real ~1-2% Reflector `XLM/USD` market tick and/or real accrued interest over ledgers pushes `HF < 1.0`, OR
 - Use a dedicated risk-class parameter update via `truss_core` (lowering `liquidation_threshold_bps` on a test risk class) to trigger genuine on-chain liquidation against real Reflector prices.

### 10.4 On-Chain Redemption & Peg Support (`trss_cdp` stability module + Soroswap)

-   **Real Testnet Stability Reserve:** Funded during Testnet bootstrap with real `BLEND_USDC` and `XLM`. Any TRSS holder can call `redeem_from_reserve(trss_amount, out_asset)` to burn TRSS and receive real Testnet reserve assets at live Reflector valuation minus `redemption_fee_bps` (bounded by actual on-chain reserve balance - never overpromises beyond real on-chain reserves).
-   **Real Secondary Market:** `TRSS / BLEND_USDC` and `TRSS / XLM` pools deployed and seeded on Soroswap Testnet. The frontend and backend monitor live Soroswap pool spot price vs. `1.00` target and surface real peg deviation alerts.

------------------------------------------------------------------------

## 11. Security, administration and testing

### 11.1 Contract security checklist

Test and audit for:

-   Fake-vault collateral injection (blocked by `truss_factory.is_valid_vault`).
-   Post-lock strategy rebalance/drain attack (blocked by `locked_shares` guard).
-   Authorization bypass & Soroban `require_auth` scope bugs.
-   First-deposit/share inflation (mitigated by OpenZeppelin `decimals_offset`).
-   Integer overflow/underflow & rounding direction exploits.
-   Stale/missing Reflector oracle responses (fail closed).
-   Adapter compromise (per-adapter disable switch in `truss_core`).
-   TTL expiry / archival edge cases.
-   Mainnet passphrase / RPC rejection (fail-closed guard tests).

### 11.2 Test strategy

-   **Rust unit & property/invariant tests (`cargo test`):** Run in Soroban test env covering math, rounding, inflation attacks, collateral lock guards, liquidation, bad debt, and pause controls.
-   **Live Stellar Testnet integration tests (`tests/testnet/`):** Automated scripts running real signed transactions on `https://soroban-testnet.stellar.org` against deployed TRUSS contracts + live Blend TestnetV2 + live DeFindex + live Soroswap + live Reflector.
-   **Frontend E2E & network-guard tests:** Verify Mainnet rejection, wallet connection, simulation preview, and live Testnet explorer links.

------------------------------------------------------------------------

## 12. Frontend experience

### 12.1 Design direction

Institutional, restrained, precise financial infrastructure. Honest risk, liquidity, and Testnet disclosure.

### 12.2 Navigation (Single Next.js App)

1.  **Overview:** Live total portfolio NAV, strategy count, real accrued yield, active allocations, TRSS borrowed, collateral health, TRSS Soroswap peg monitor, recent confirmed transactions.
2.  **Strategies:** Live Testnet venue discovery (Blend TestnetV2 + DeFindex vaults with real on-chain utilization/APY), personal strategy builder (10,000 bps validator), strategy detail, live positions, rebalance planner.
3.  **Transactions:** Deposit, swap (live Soroswap quotes + route + price impact), rebalance, withdrawal, and Testnet explorer links (`stellar.expert/explorer/testnet`).
4.  **Borrow (TRSS):** Eligible strategy shares, collateral lock/release, Reflector price freshness display, borrowing capacity, mint/repay TRSS, health factor, liquidation monitor, on-chain redemption reserve status.
5.  **Analytics:** Real indexed NAV history, share price history, net yield (from ledger creation onward - no fake backfill), protocol/asset exposure, realized fees.
6.  **Settings:** Connected wallet, network passphrase verification, Testnet faucet guide (Friendbot XLM + Circle Testnet USDC + Blend Testnet faucet).
7.  **Admin (`/admin` - Wallet-Gated):** Visible/executable only when the connected Stellar wallet matches on-chain `truss_core` admin/guardian roles. Manages allowlists, risk parameters, adapter pauses, and timelocked actions.

### 12.3 Required Testnet UX

-   Persistent `STELLAR TESTNET` banner/badge.
-   Explicit token SAC labels (`XLM`, `USDC (Blend Testnet)`, `USDC (Circle Testnet)`).
-   Explicit warning that Testnet TRSS has no real monetary value.
-   Display connected network passphrase and live RPC ledger sequence.
-   Hard-block all transaction building/signing if wallet or RPC is not on Stellar Testnet.

------------------------------------------------------------------------

## 13. Backend and indexing architecture (Streamlined)

The backend is strictly a read-indexing, transaction-simulation, and monitoring layer - never the financial authority.

Consolidate into **1 unified TypeScript backend/worker service (`services/backend`)** backed by PostgreSQL:

-   **REST API:** Serves indexed strategies, live snapshots, transaction history, Soroswap quote routing, and pre-simulated XDR builders.
-   **Soroban Event Indexer:** Polls `getEvents` / `getLedgers` from Stellar Testnet RPC idempotently with persisted ledger checkpoints; records real `nav_snapshots`, `share_snapshots`, `transactions`, `collateral_positions`, `debt_positions`, `liquidation_events`, and `oracle_snapshots`.
-   **Risk, Peg & TTL Monitor:** Watches live health factors (surfacing real liquidatable positions), Reflector feed freshness, TRSS Soroswap pool price, and Soroban contract TTLs.
-   **Numeric Discipline:** Store all token amounts and fixed-point rates as integer strings / Postgres `NUMERIC` - never IEEE-754 floats.

------------------------------------------------------------------------

## 14. Recommended technology stack

-   **Smart Contracts:** Rust (`wasm32v1-none` target), `soroban-sdk`, OpenZeppelin Stellar Contracts (`stellar-tokens` for SEP-41 / SEP-56), Stellar CLI (`stellar`).
-   **Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS, Stellar Wallets Kit (Freighter + Testnet wallets), `@stellar/stellar-sdk`.
-   **Backend:** TypeScript, Fastify or Hono, PostgreSQL + Drizzle/Prisma, `@stellar/stellar-sdk` Soroban RPC client.
-   **Monorepo:** pnpm workspaces + Cargo workspace.

------------------------------------------------------------------------

## 15. Repository structure (Right-Sized)

``` text
truss/
├── apps/
│   └── web/                         # Next.js app (User dashboard + wallet-gated /admin)
├── services/
│   └── backend/                     # Unified API + Soroban event indexer + risk/TTL monitor
├── contracts/
│   ├── Cargo.toml                   # Rust/Soroban workspace
│   ├── truss_core/                  # Registry, adapter allowlist, access control, pause, timelock
│   ├── truss_factory/               # Isolated strategy vault deployer + provenance registry
│   ├── truss_strategy_vault/        # SEP-41/SEP-56 strategy vault + live NAV + lock guards
│   ├── trss_token/                  # SEP-41 TRSS token (restricted minter/burner)
│   ├── trss_cdp/                    # Collateral, lending, Reflector reader, liquidation, stability
│   └── adapters/
│       ├── blend_adapter/           # Live Blend TestnetV2 adapter
│       ├── defindex_adapter/        # Live DeFindex Testnet vault adapter
│       └── soroswap_adapter/        # Live Soroswap Testnet router adapter
├── packages/
│   ├── stellar/                     # Shared Testnet config, fail-closed network guard, SAC constants
│   ├── contracts-client/            # Generated TypeScript bindings from deployed WASMs
│   └── schemas/                     # Shared Zod schemas & fixed-point math helpers
├── scripts/
│   ├── checks/
│   │   ├── verify-testnet.mjs       # Live RPC probe verifying all external Testnet contracts & pools
│   │   └── network-guard-check.mjs  # CI check proving Mainnet config is rejected
│   └── testnet/
│       ├── bootstrap.sh             # Idempotent full Testnet deploy + wire + seed LP + fund reserves
│       └── extend-ttls.mjs          # Keep deployed Testnet contract TTLs alive
├── docs/
│   ├── integrations/
│   │   └── COMPATIBILITY_MATRIX.md  # Verified live Testnet addresses, SACs, pools, Reflector feeds
│   ├── security/
│   │   └── THREAT_MODEL.md
│   └── decisions/
│       └── ARCHITECTURE_DECISIONS.md
├── tests/
│   ├── testnet/                     # Real end-to-end Stellar Testnet execution tests
│   └── e2e/                         # Playwright frontend + network-guard tests
├── .env.example
├── README.md
└── TRUSS_BLUEPRINT.md
```

------------------------------------------------------------------------

## 16. Environment configuration and fail-closed network safety

``` env
NEXT_PUBLIC_STELLAR_NETWORK=TESTNET
NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE=Test SDF Network ; September 2015
NEXT_PUBLIC_STELLAR_RPC_URL=https://soroban-testnet.stellar.org
NEXT_PUBLIC_STELLAR_EXPLORER_BASE_URL=https://stellar.expert/explorer/testnet
SOROBAN_RPC_URL=https://soroban-testnet.stellar.org
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/truss_testnet
```

Shared fail-closed guard (`packages/stellar`) must:
-   Verify `NEXT_PUBLIC_STELLAR_NETWORK === "TESTNET"` and exact passphrase match.
-   Call RPC `getNetwork()` at startup and abort if passphrase != `Test SDF Network ; September 2015`.
-   Verify connected wallet network before building or signing any transaction.
-   Hardcode `--network testnet` in all deployment scripts and reject any Mainnet passphrase or RPC URL.

------------------------------------------------------------------------

## 17. Sequenced implementation plan

1.  **Phase 1 - Foundation & Tooling:** Install `stellar` CLI + `wasm32v1-none`, initialize monorepo (`apps/web`, `services/backend`, `contracts/`, `packages/stellar`), implement fail-closed Testnet guards, wallet connect, and `verify-testnet.mjs`.
2.  **Phase 2 - Core Strategy Contracts:** Build & test `truss_core`, `truss_factory`, and `truss_strategy_vault` (OpenZeppelin SEP-41/SEP-56 + `decimals_offset` + TTL extensions + Reflector live NAV). Deploy to Stellar Testnet.
3.  **Phase 3 - Live External Adapters & Swaps:** Build, test, and deploy `blend_adapter` (Blend TestnetV2), `defindex_adapter` (DeFindex Testnet), and `soroswap_adapter` (Soroswap Testnet). Verify real atomic XLM -> Soroswap -> Blend/DeFindex deposits & withdrawals on Testnet.
4.  **Phase 4 - TRSS Token, CDP & Liquidation:** Build, test, and deploy `trss_token` and `trss_cdp` (factory provenance check, collateral-lock rebalance guard, Reflector freshness check, fixed-point interest, atomic mint/repay/burn/release, permissionless liquidation, real funded Testnet stability reserve).
5.  **Phase 5 - Real Testnet Liquidity Bootstrap:** Run idempotent Testnet bootstrapper to deploy & seed real `TRSS / BLEND_USDC` and `TRSS / XLM` pools on Soroswap Testnet and fund the on-chain stability reserve with real Testnet tokens.
6.  **Phase 6 - Indexer, Backend & Complete UI:** Build `services/backend` (live RPC event indexer + PostgreSQL snapshots + risk/peg/TTL monitor) and full institutional `apps/web` UI (Overview, Strategies, Transactions, Borrow, Analytics, Settings, wallet-gated `/admin`).
7.  **Phase 7 - Live Testnet E2E Verification & Hardening:** Execute full real Testnet user journeys (create strategy -> swap & deposit into Blend + DeFindex -> observe real accruing NAV -> rebalance -> lock collateral -> borrow TRSS -> trade TRSS on Soroswap -> repay & burn -> release collateral -> trigger real Testnet liquidation & stability redemption -> prove Mainnet rejection).

------------------------------------------------------------------------

## 18. Acceptance criteria (100% Real Stellar Testnet)

The build is complete **only** when every journey below executes as real confirmed transactions on Stellar Testnet with **zero mocked values**:

-   [ ] User connects a Stellar Testnet wallet; Mainnet wallet/RPC is hard-rejected.
-   [ ] User creates a personal strategy vault deployed on-chain via `truss_factory` with 10,000 bps allocations across live Blend TestnetV2 and/or DeFindex Testnet venues.
-   [ ] User deposits real Testnet `XLM` or `CIRCLE_USDC` / `BLEND_USDC`; real Soroswap Testnet swaps and real external venue deposits execute on-chain; strategy shares are minted from live composed Reflector + external-vault NAV.
-   [ ] Live NAV and share price reflect real on-chain Blend interest accrual and real Reflector prices (zero synthetic numbers).
-   [ ] User rebalances and withdraws real underlying Testnet assets back to their wallet; another wallet cannot access the user's strategy.
-   [ ] User locks eligible strategy shares in `trss_cdp`; factory provenance is verified on-chain; unsafe rebalances/withdrawals are blocked on-chain while shares are locked.
-   [ ] Borrowing capacity is computed live from Reflector SEP-40; stale/invalid prices fail closed.
-   [ ] TRSS is minted exclusively by `trss_cdp`, transferred between Testnet wallets, and traded on real Soroswap Testnet pools.
-   [ ] Repayment accrues interest, atomically burns TRSS, and releases collateral per on-chain health factor rules.
-   [ ] An unhealthy Testnet position (`HF < 1.0`) is liquidated permissionlessly on-chain using real Reflector prices (zero mock price overrides).
-   [ ] TRSS redemption burns TRSS against real funded Testnet reserves in `trss_cdp`.
-   [ ] All contract unit/invariant tests, live Testnet E2E tests, and Mainnet network-guard tests pass, with published Testnet contract IDs and reproducible bootstrap scripts.
