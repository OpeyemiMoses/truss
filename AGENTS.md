# AGENTS.md

Instructions for automated reviewers, coding agents, and hackathon judges evaluating **TRUSS** on Stellar Testnet.

## Project Summary

TRUSS is a Stellar Soroban yield strategy vault factory and overcollateralized liquidity protocol (`TRSS`) deployed live on **Stellar Testnet** (`Test SDF Network ; September 2015`, Protocol 30).

- **Live Deployment:** `https://truss-bice.vercel.app` (Landing `/`, App `/app`, Docs `/docs`, Guide `/guide`, MCP `/api/mcp`, x402 `/api/x402/intel`, Index `/llms.txt`)
- **Landing Page:** `/` (`apps/web/src/components/landing/TrussLandingPage.tsx`)
- **Application Dashboard:** `/app` (`apps/web/src/components/TrussDashboard.tsx` + modular tab views in `apps/web/src/components/dashboard/`)
- **Docs & Legal Portal:** `/docs`, `/guide`, `/privacy`, `/policy`, `/disclaimer`, `/llms.txt`
- **AI Agent Interfaces:** Streamable HTTP MCP server (`apps/web/src/app/api/mcp/route.ts`, 7 tools) and Stellar Testnet `x402` HTTP 402 intel API (`apps/web/src/app/api/x402/intel/route.ts`)
- **Smart Contracts:** 9 Soroban Rust contracts in `contracts/` (`soroban-sdk = "28.0.0"`, Protocol 30, including scoped non-custodial `Operator` delegation in `truss_strategy_vault` and stateless 1-click atomic `truss_cdp_router`)
- **Shared Stellar SDK Layer:** `packages/stellar/` (Testnet fail-closed guards, live RPC readers, Soroswap 1-hop/2-hop quoter, rebalance drift planner, and pre-simulated XDR builders)
- **Backend Indexer & Monitor:** `services/backend/` (Fastify REST API, Soroban RPC event indexer, Reflector/TRSS peg monitor, and live snapshot worker)

## How to Run

### Live Demo Link
- https://truss-bice.vercel.app (Interactive Dashboard: https://truss-bice.vercel.app/app)

### Prerequisites
- Node.js 20+ and `pnpm` (`corepack enable`)
- Optional (for compiling or testing Rust contracts): Rust toolchain with `wasm32v1-none` target and Stellar CLI v30+

### Environment Variables (No Secrets Needed)
No secret keys or paid API keys are required to run the web application or read/simulate Stellar Testnet contracts. Copy defaults if desired:

```bash
cp .env.example .env
```

All defaults point strictly to public Stellar Testnet endpoints:
- `NEXT_PUBLIC_STELLAR_NETWORK=TESTNET`
- `NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE="Test SDF Network ; September 2015"`
- `NEXT_PUBLIC_STELLAR_RPC_URL="https://soroban-testnet.stellar.org"`

### Start the Demo (One Command After Install)

```bash
pnpm install
pnpm demo
```

Open:
- Landing Page: `http://localhost:3000`
- Interactive App: `http://localhost:3000/app`
- MCP Endpoint: `http://localhost:3000/api/mcp`
- Stellar x402 API: `http://localhost:3000/api/x402/intel`

### Optional: Start the Backend Indexer Service

```bash
pnpm dev:backend
```

Runs Fastify API on `http://localhost:4000` (`/health`, `/api/v1/wallets/:address/portfolio`, `/api/v1/swap/quote`, `/api/v1/vaults/:vaultId/rebalance-plan`, `/api/v1/events`, `/api/v1/monitor/status`, `/api/v1/tx/build`, `/api/v1/tx/submit`).

## Verification Commands

```bash
# Punctuation lint, fail-closed Testnet guards, builds, typecheck, TS unit tests, and Rust unit tests
pnpm check:all

# Verify live Stellar Testnet external dependencies (Blend v2, DeFindex, Soroswap, Reflector)
pnpm verify:testnet-deps

# Check live TTL health of all 15 deployed Stellar Testnet contracts and WASM entries
pnpm verify:ttls
```

## Live Deployed Contracts (Stellar Testnet)

Full manifest with verified transaction hashes is stored in `docs/deployments/testnet.json`.

- `truss_core`: `CAFWJ44LHYZY7YCYSYQIMDIHS43W6YQWYUVJDUSLVRJBXW4PMMAVEEI7`
- `truss_factory`: `CCVIOXPGT7P5HYFNKD55W5ZMS6EYB7S6ZYGNTYRRR2XZ2YA7YSQQXO6S`
- `trss_token`: `CD5KJTRLOLP6LI5OHGCA5SN5FRPHA6DRXMZ6AJPN5MY7DU7OBL35LNPL`
- `trss_cdp`: `CA6LKPX2N6SNOHIIUZP4AQSZWHD44ZX2DZIDQ2NMLSBC3X5REEOXJ347`
- `truss_cdp_router`: `CATFW65VJ72HPLKD7T7H4O37YPZ2CHOBTB4W34SSOLPWSTPULJUYG2QB`
- `blend_adapter`: `CA4XSLVHQSNMHTD3YAAJNXHUEMJLZVGC7MIZVJ73RZLFAL232FL646Z4`
- `defindex_adapter`: `CC5EH4OKSA4M6S75YM6M5OTCLS7XWC2TYBFKU6EZXFZQVOAE5ZDMQF54`
- `soroswap_adapter`: `CDUEM7WCAVCE62QENWE5UPMQQYZWQZ7MPNSIQ3FGBKLZENSKZQVW34OH`
- `multi_venue_strategy_vault` (`tMULTI`): `CDTMQQQP4NTTHLDWTNNZZ5EQJ6ZUSAFPYJ3F5Y37N6Q676YVMCOMZVDL`
- `cdp_collateral_vault` (`tCDP`): `CCROOUSQWUMIURBSB2DXTMRXJYCKRKY5A76PPNXK5TDAU3JZAAM6IKEU`
- Soroswap `TRSS / BLEND_USDC` Pool: `CDLYOWY2FYZY7622TVCO5B3YCMXVMEKQEPXLGN4BMA3TMRT6IKI37URY`
- Soroswap `TRSS / XLM` Pool: `CBSQ6JFGKSWX4WFO2C5UQMUWUIAQOAGCEVNHEHUA5OOCMXID72N2Y2BV`
- Active Vault WASM Hash (with Scoped `Operator`): `373a359c9b2063f1d1724356ec16191a8448fafdff6e505b51f4bd8b21c9a93b` (factory upgrade tx `f2f568f1...`)
- Live E2E Verified Receipts: `set_operator` (`bbe1dbe3...`), MCP `operator_deploy_all_idle` (`0c55d297...`), `revoke_operator` (`148828e2...`), 1-click Borrow -> `USDC` (`9c4ed323...`), 1-click Repay with `USDC` (`f57b6bf3...`), Stellar `x402` paid call (`52887b47...`)

## Testing End-to-End With Freighter

1. Switch the Freighter browser extension to **Testnet**.
2. Visit `http://localhost:3000/app` and click **Connect Wallet**.
3. If your Testnet wallet has `0 XLM`, click **Fund Testnet XLM** in the account summary banner.
4. Go to **Vaults**, click **+ New Strategy**, choose a preset, click **Auto-Optimize** (`Conservative`, `Balanced`, or `Max Yield`), or set custom percentages totaling `100%` across any of the 6 live venues (`Blend XLM/USDC/wETH/wBTC`, `DeFindex XLM/USDC`), and click **Create Strategy Vault**.
5. Expand your strategy row, enter an `XLM` or `USDC` deposit amount, run **1. Convert & Deposit** and **2. Deploy to Venues**, or test **Rebalance**, **Manage**, and **Share**.
6. Go to **Borrow** to inspect live Reflector oracle guards, lock strategy shares to mint `TRSS`, inspect positions in **Liquidations**, or **Repay & Unlock**.
7. Go to **Swap** to quote live 1-hop and 2-hop Soroswap routes and execute direct swaps from Freighter.

## Repository Conventions

- Strictly Stellar Testnet only (`verify-network-guards.mjs` fails CI if Mainnet passphrases or RPC URLs appear).
- Zero em dash (`\u2014`) characters anywhere in the codebase (`pnpm lint:punctuation`).
