# TRUSS Architecture Decision Records

## ADR-001: On-Chain Stellar Testnet Integrations Only
- **Decision:** Every integrated protocol, oracle, swap router, token, liquidity pool, and stability reserve runs on Stellar Testnet contracts. Candidate protocols without verified public Testnet deployments are deferred rather than stubbed.
- **Rationale:** Real Soroban integrations expose actual footprint limits, authorization trees, token SAC distinctions, and AMM slippage early in development.

## ADR-002: Soroban Core Contract Consolidation
- **Decision:** Consolidate protocol logic into 5 core Soroban contracts (`truss_core`, `truss_factory`, `truss_strategy_vault`, `trss_token`, `trss_cdp`) plus thin external protocol adapters (`blend_adapter`, `defindex_adapter`, `soroswap_adapter`).
- **Rationale:** Soroban enforces a 100M CPU instruction budget and strict transitive ledger footprint caps per transaction. Minimizing internal cross-contract hops keeps atomic multi-venue allocations, borrowing, repayment, and liquidations well within Soroban resource limits while preserving modular boundaries.

## ADR-003: Verified v1 External Integrations
- **Decision:** Integrate Blend v2, DeFindex Vaults (direct Soroban calls), Soroswap AMM, and Reflector SEP-40 CEX/DEX USD Oracle for v1. Defer Templar and Upshift until verified public Testnet deployments are available.
- **Rationale:** RPC verification at ledger `6304599` confirmed active utilization and interest accrual on Blend TestnetV2, shared `BLEND_USDC` and `NATIVE_XLM_SAC` alignment with DeFindex, active Soroswap pools, and fresh Reflector feeds.

## ADR-004: Token Identification Strictly by SAC Contract ID
- **Decision:** Key all assets strictly by their Soroban SAC contract ID rather than ticker symbol alone.
- **Rationale:** Stellar Testnet maintains separate live SACs for `BLEND_USDC` (`CAQCFV...`) and `CIRCLE_USDC` (`CBIELT...`).

## ADR-005: Unified Off-Chain Services
- **Decision:** Operate 1 Next.js web application (`apps/web` with wallet-gated `/admin`) and 1 unified TypeScript backend service (`services/backend`) combining the REST API, Soroban event indexer, snapshot worker, and risk monitor over PostgreSQL.
- **Rationale:** Keeps operational overhead minimal while keeping all financial balances, shares, collateral, and debt strictly on-chain.
