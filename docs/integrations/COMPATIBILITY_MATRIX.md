# TRUSS - Stellar Testnet Integration Compatibility Matrix

**Verification date:** 2026-12-17  
**Network:** Stellar Testnet (`Test SDF Network ; September 2015`)  
**RPC probed:** `https://soroban-testnet.stellar.org` (Protocol v30, healthy at ledger `6304599`)  
**Policy:** **ZERO MOCKS.** Only protocols with live, RPC-verified Stellar Testnet contracts are approved for integration.

---

## 1. Verified Testnet Token SACs (Token Alignment Map)

> **CRITICAL:** Stellar Testnet has **two distinct `USDC` SAC contracts** issued by different accounts. Blend TestnetV2 and DeFindex Testnet Vaults both use **`BLEND_USDC` (`CAQCFV...`)**, whereas Circle's Testnet faucet issues **`CIRCLE_USDC` (`CBIELT...`)**. TRUSS must track tokens strictly by **contract ID**, never by ticker symbol alone.

| Label | Contract ID (SAC) | Classic Asset / Issuer | Decimals | Status | Shared Across |
|---|---|---|---|---|---|
| `NATIVE_XLM_SAC` | `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` | Native XLM | 7 | **LIVE** (TTL +3.10M ledgers) | Blend, DeFindex, Soroswap, Friendbot |
| `BLEND_USDC` | `CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU` | `USDC:GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56` | 7 | **LIVE** (TTL +1.87M ledgers) | Blend TestnetV2, DeFindex USDC Vault, Soroswap (`XLM/BLEND_USDC`, `CIRCLE_USDC/BLEND_USDC`) |
| `CIRCLE_USDC` | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` | `USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` | 7 | **LIVE** (TTL +2.97M ledgers) | Soroswap (`XLM/CIRCLE_USDC`, `CIRCLE_USDC/BLEND_USDC`), Circle Testnet Faucet |
| `BLEND_BLND` | `CB22KRA3YZVCNCQI64JQ5WE7UY2VAV7WFLK6A2JN3HEX56T2EDAFO7QF` | `BLND:GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56` | 7 | **LIVE** (TTL +115k ledgers) | Blend Backstop / Emitter (no Soroswap XLM pair yet) |
| `BLEND_WETH` | `CAZAQB3D7KSLSNOSQKYD2V4JP5V2Y3B4RDJZRLBFCCIXDCTE3WHSY3UE` | `wETH:GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56` | 7 | **LIVE** (TTL +843k ledgers) | Blend TestnetV2 (no Soroswap pair yet) |
| `BLEND_WBTC` | `CAP5AMC2OHNVREO66DFIN6DHJMPOBAJ2KCDDIMFBR7WWJH5RZBFM3UEI` | `wBTC:GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56` | 7 | **LIVE** (TTL +843k ledgers) | Blend TestnetV2 (no Soroswap pair yet) |

---

## 2. Protocol Integration Matrix

| Protocol | Category | Testnet Status | Approved for v1 Build? | Contract IDs (Verified Live) | Notes & Limitations |
|---|---|---|---|---|---|
| **Blend v2** | Yield / Lending | **LIVE & ACTIVE** | **YES (Primary Yield Venue)** | Pool `TestnetV2`: `CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF`<br>Factory V2: `CDV6RX4CGPCOKGTBFS52V3LMWQGZN3LCQTXF5RVPOOCG4XVMHXQ4NTF6`<br>Backstop V2: `CBDVWXT433PRVTUNM56C3JREF3HIZHRBA64NB2C3B2UNCKIS65ZYCLZA` | Pool `status: 0` (active). All 4 reserves (`XLM`, `BLEND_USDC`, `wETH`, `wBTC`) have active real borrowing utilization (~64%-83.5%) and live `b_rate` accrual. Interface is Blend `submit(requests)` (not SEP-56); adapter must translate to `RequestType::Supply` / `Withdraw`. |
| **DeFindex** | Yield Vaults | **LIVE** | **YES (Secondary Yield Venue)** | Factory: `CDSCWE4GLNBYYTES2OCYDFQA2LLY4RBIAX6ZI32VSUXD7GO6HRPO4A32`<br>USDC Vault: `CBMVK2JK6NTOT2O4HNQAIQFJY232BHKGLIMXDVQVHIIZKDACXDFZDWHN`<br>XLM Vault: `CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6`<br>USDC Blend Strategy: `CALLOM5I7XLQPPOPQMYAHUWW4N7O3JKT42KQ4ASEEVBXDJQNJOALFSUY`<br>XLM Blend Strategy: `CDVLOSPJPQOTB6ZCWO5VSGTOLGMKTXSFWYTUP572GTPNOWX4F76X3HPM` | Uses exact same `BLEND_USDC` and `NATIVE_XLM_SAC` as Blend. Call Soroban contracts **directly** (DeFindex REST API now requires an API key). Note: existing PaltaLabs Testnet vaults currently hold idle balances (`invested_amount = 0`); calling `deposit(..., invest=true)` or deploying a TRUSS-created vault via `DEFINDEX_FACTORY` invests funds into Blend on-chain. |
| **Soroswap** | Swaps & TRSS LP | **LIVE & LIQUID** | **YES (Primary Swap & Liquidity Venue)** | Factory: `CDP3HMUH6SMS3S7NPGNDJLULCOXXEPSHY4JKUKMBNQMATHDHWXRRJTBY`<br>Router: `CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD` | 1,050 live pairs. Verified live pools:<br>• `XLM / BLEND_USDC`: `CBR76WMT6J733CCVBP23M2EL5QGP5HXLPEFNFZGZ7IB6QHOJAHP7YM3V` (15,836.73 USDC / 64,242.47 XLM)<br>• `XLM / CIRCLE_USDC`: `CCBX3NZTCQLQFSPG7HBOKL4P2RVPOPVFHDNRTOSCCJWBTPL2GHEH7RQS` (986,408.48 USDC / 1,673,991.38 XLM)<br>• `CIRCLE_USDC / BLEND_USDC`: `CB5RQPROXU5NSELOVMTJADHRJZ6QPNBUBPEAVA4CCJJ4O2WBSMQD2IBX` (577.93 Blend USDC / 1,737.69 Circle USDC - skewed ratio; route via XLM when cheaper).<br>No pairs exist yet for `BLEND_WETH` or `BLEND_WBTC`; TRUSS bootstrap will also deploy real permissionless `TRSS / BLEND_USDC` and `TRSS / XLM` pairs here. |
| **Reflector** | Price Oracle (SEP-40) | **LIVE & FRESH** | **YES (Primary On-Chain Oracle)** | CEX/DEX (USD base): `CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63`<br>SDEX: `CAVLP5DH2GJPZMVO7IJY4CVOD5MWEFTJFVPD2YY2FQXOQHRGHK4D6HLP`<br>Fiat: `CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W` | `REFLECTOR_CEX_DEX` has 14 decimals, USD base (`Other("USD")`), 300s (5-min) resolution, and 16 live feeds including `XLM` (`$0.1210`), `USDC` (`$1.0000`), `BTC` (`$45,600`), `ETH` (`$1,474`), `USDT`, `EURC`. Verified fresh timestamps (updated within 60s of probe). Vault shares are valued by composing external vault share conversion (`convert_to_assets` / Blend `b_rate`) × Reflector base-asset price. |
| **Templar** | Curated Vaults | **NOT VERIFIED PUBLICLY ON TESTNET** | **NO (Deferred)** | None verified | Requires self-deploying a curator vault stack via `tmplr-soroban-vault`. Excluded until a live public Testnet vault is verified; **never mock**. |
| **Upshift** | Tokenized Vaults | **NOT VERIFIED PUBLICLY ON TESTNET** | **NO (Deferred)** | None verified | Public vaults (`earnUSDC`, `earnXLM`) target Mainnet. Excluded unless verified on Testnet; **never mock**. |

---

## 3. Live On-Chain Blend TestnetV2 Snapshot (Ledger `6304599`)

| Asset | Contract ID | `b_supply` (base units) | `d_supply` (base units) | `b_rate` (1e12 scale) | Approx. Utilization | Collateral Factor |
|---|---|---|---|---|---|---|
| `XLM` | `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` | `530,886,987,681,688` | `368,439,790,889,510` | `3,364,017,676,055` | ~69.4% | 90% |
| `BLEND_USDC` | `CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU` | `1,647,280,594,182` | `1,375,610,263,692` | `1,079,690,399,161` | ~83.5% | 95% |
| `BLEND_WETH` | `CAZAQB3D7KSLSNOSQKYD2V4JP5V2Y3B4RDJZRLBFCCIXDCTE3WHSY3UE` | `210,332,808` | `135,066,073` | `10,222,935,349,201` | ~64.2% | 85% |
| `BLEND_WBTC` | `CAP5AMC2OHNVREO66DFIN6DHJMPOBAJ2KCDDIMFBR7WWJH5RZBFM3UEI` | `23,110,756` | `16,641,598` | `5,414,924,937,981` | ~72.0% | 90% |

---

## 4. Testnet Reset Policy

Stellar Testnet resets periodically (roughly quarterly). All contract IDs above must be re-verified via the repo's Testnet probe script (`scripts/checks/verify-testnet.mjs`) after any reset, and `TRUSS` deployment scripts must pull fresh manifest addresses from official upstream repos (`blend-capital/blend-utils`, `soroswap/core`, `paltalabs/defindex`, Reflector docs) rather than assuming stale IDs remain valid forever.
