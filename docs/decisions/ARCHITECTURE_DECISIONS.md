# TRUSS Architecture Decision Records

## ADR-001: Zero-Mock Real Stellar Testnet Policy
- **Decision:** Every integrated protocol, oracle, swap router, token, liquidity pool, and stability reserve must run live on Stellar Testnet. Mock adapters, hardcoded APYs, synthetic historical charts, and admin price overrides are strictly prohibited outside local Rust `#[cfg(test)]` unit tests.
- **Rationale:** Real Soroban integrations expose real footprint limits, auth-tree constraints, token SAC mismatches, and AMM slippage that mocks hide.

## ADR-002: Soroban 6-Contract Consolidation
- **Decision:** Consolidate the 13 logical modules from Blueprint v1 into 6 core Soroban contracts (`truss_core`, `truss_factory`, `truss_strategy_vault`, `trss_token`, `trss_cdp`) plus thin external protocol adapters (`blend_adapter`, `defindex_adapter`, `soroswap_adapter`).
- **Rationale:** Soroban enforces a 100M CPU instruction budget and strict transitive ledger footprint caps per transaction. Reducing unnecessary internal cross-contract hops keeps atomic multi-venue deposits, borrow/repay, and liquidations within Soroban resource limits while preserving modular code boundaries.

## ADR-003: Live Verified v1 Integrations (Blend v2, DeFindex, Soroswap, Reflector)
- **Decision:** Target Blend TestnetV2, DeFindex Testnet Vaults (direct Soroban contract calls), Soroswap Testnet AMM, and Reflector SEP-40 CEX/DEX USD Oracle for v1. Defer Templar and Upshift until verified live Testnet deployments exist.
- **Rationale:** Live RPC probing at ledger `6304599` confirmed active utilization and real interest accrual on Blend TestnetV2, shared `BLEND_USDC` and `NATIVE_XLM_SAC` alignment with DeFindex, deep Soroswap `XLM/BLEND_USDC` and `XLM/CIRCLE_USDC` liquidity, and fresh Reflector feeds.

## ADR-004: Token Identification Strictly by SAC Contract ID
- **Decision:** Key all tokens strictly by their Soroban contract address, never by symbol string alone.
- **Rationale:** Stellar Testnet has separate live SACs for `BLEND_USDC` (`CAQCFV...`) and `CIRCLE_USDC` (`CBIELT...`).

## ADR-005: Streamlined Off-Chain Stack
- **Decision:** Use 1 Next.js application (`apps/web` with wallet-gated `/admin`) and 1 unified TypeScript backend/indexer service (`services/backend`) backed by PostgreSQL instead of 2 web apps and 4 separate microservices.
- **Rationale:** Preserves 100% of product scope while eliminating operational sprawl and keeping all financial truth on-chain.
