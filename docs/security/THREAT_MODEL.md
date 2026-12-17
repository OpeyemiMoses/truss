# TRUSS Threat Model

**Status:** Active working document (Phase 1 baseline)  
**Environment:** Stellar Testnet only

## 1. Critical Attack Surfaces & Mitigations

| # | Threat | Impact | Protocol-Enforced Mitigation |
|---|---|---|---|
| 1 | **Fake Strategy Vault Collateral Injection** | Attacker deploys a malicious contract reporting inflated NAV and mints unlimited TRSS. | `trss_cdp` calls `truss_factory.is_valid_vault(vault)` before accepting any strategy shares as collateral. |
| 2 | **Post-Lock Strategy Mutation / Liquidity Drain** | Owner locks strategy shares, borrows TRSS, then rebalances into a volatile/illiquid venue or withdraws underlying assets. | `truss_strategy_vault` tracks `locked_shares` synced with `trss_cdp`. While `locked_shares > 0`, adding non-collateral venues is blocked and any rebalance/withdraw requires a synchronous health-factor check against `trss_cdp`. |
| 3 | **First-Depositor Share Inflation Attack** | Attacker donates tokens to an empty vault to manipulate share price and steal subsequent deposits. | OpenZeppelin `stellar-tokens` vault pattern with virtual shares/assets (`decimals_offset`) plus strict rounding down on minted shares. |
| 4 | **Stale or Manipulated Oracle Pricing** | Stale Reflector timestamp allows borrowing against dropped collateral or blocks liquidations. | `trss_cdp` and `truss_strategy_vault` validate `env.ledger().timestamp() - price.timestamp <= max_staleness` on live Reflector SEP-40 reads and fail closed if stale or missing. |
| 5 | **Queued-Withdrawal Liquidation Deadlock** | Liquidator seizes shares backed by an async/queued vault and cannot realize underlying value. | Collateral eligibility is restricted on-chain to strategies composed 100% of allowlisted instant-liquidity venues (`is_instant_withdrawal == true`). |
| 6 | **Testnet Token SAC Confusion** | Treating `CIRCLE_USDC` and `BLEND_USDC` as interchangeable breaks swaps or accounting. | All contracts, adapters, and UI components key assets exclusively by Soroban SAC contract ID and route swaps through Soroswap when needed. |
| 7 | **Soroban Storage Archival / TTL Expiry** | Critical vault or debt entries expire on ledger, causing unexpected contract failures. | Mandatory `extend_ttl` calls on every instance/persistent write and read, backed by a periodic TTL keeper script. |
| 8 | **Accidental Mainnet Targeting** | Config mistake routes wallets, RPC, or deployment commands to Stellar Mainnet. | Fail-closed Testnet guards in `packages/stellar`, backend startup RPC verification (`getNetwork()`), wallet passphrase checks, and hardcoded `--network testnet` scripts. |

## 2. Unresolved / Future Production-Readiness Risks

The following are explicitly out of scope for Testnet and must be resolved before any future Mainnet consideration:
- Independent smart-contract security audit of all Rust/Soroban contracts and adapters.
- Formal economic stress modeling of TRSS peg stability, liquidation cascades, and redemption reserve sizing.
- Hardware multisignature governance ceremony and timelock operations.
- Legal and regulatory review of any dollar-targeted asset issuance.
