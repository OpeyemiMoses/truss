# TRUSS - Stellar Testnet Integration Compatibility Matrix

**Verification date:** 2026-12-17  
**Network:** Stellar Testnet (`Test SDF Network ; September 2015`)  
**RPC probed:** `https://soroban-testnet.stellar.org` (Protocol v30, healthy at ledger `6304599`)  
**Policy:** Only protocols with verified Stellar Testnet contract deployments are approved for integration.

---

## 1. Verified Testnet Token SACs (Token Alignment Map)

> **CRITICAL:** Stellar Testnet has **two distinct `USDC` SAC contracts** issued by different accounts. Blend TestnetV2 and DeFindex Testnet Vaults both use **`BLEND_USDC` (`CAQCFV...`)**, whereas Circle's Testnet faucet issues **`CIRCLE_USDC` (`CBIELT...`)**. TRUSS must track tokens strictly by **contract ID**, never by ticker symbol alone.

| Label | Contract ID (SAC) | Classic Asset / Issuer | Decimals | Status | Shared Across |
|---|---|---|---|---|---|
| `NATIVE_XLM_SAC` | `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` | Native XLM | 7 | **LIVE** (TTL +3.10M ledgers) | Blend, DeFindex, Soroswap, Friendbot |
| `BLEND_USDC` | `CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU` | `USDC:GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56` | 7 | **LIVE** (TTL +1.87M ledgers) | Blend TestnetV2, DeFindex USDC Vault, Soroswap (`XLM/BLEND_USDC`, `CIRCLE_USDC/BLEND_USDC`) |
| `CIRCLE_USDC` | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` | `USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` | 7 | **LIVE** (TTL +2.97M ledgers) | Soroswap (`XLM/CIRCLE_USDC`, `CIRCLE_USDC/BLEND_USDC`), Circle Testnet Faucet |
| `BLEND_BLND` | `CB22KRA3YZVCNCQI64JQ5WE7UY2VAV7WFLK6A2JN3HEX56T2EDAFO7QF` | `BLND:GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56` | 7 | **LIVE** (TTL +115k ledgers) | Blend Backstop / Emitter (no Soroswap XLM pair yet) |
| `BLEND_WETH` | `CAZAQB3D7KSLSNOSQKYD2V4JP5V2Y3B4RDJZRLBFCCIXDCTE3WHSY3UE` | `wETH:GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56` | 7 | **LIVE** (TTL +843k ledgers) | Blend TestnetV2, Soroswap (`XLM/BLEND_WETH`, `BLEND_USDC/BLEND_WETH` deployer-seeded) |
| `BLEND_WBTC` | `CAP5AMC2OHNVREO66DFIN6DHJMPOBAJ2KCDDIMFBR7WWJH5RZBFM3UEI` | `wBTC:GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56` | 7 | **LIVE** (TTL +843k ledgers) | Blend TestnetV2, Soroswap (`XLM/BLEND_WBTC`, `BLEND_USDC/BLEND_WBTC` deployer-seeded) |

---

## 2. Protocol Integration Matrix

| Protocol | Category | Testnet Status | Approved for v1 Build? | Contract IDs (Verified Live) | Notes & Limitations |
|---|---|---|---|---|---|
| **Blend v2** | Yield / Lending | **LIVE & ACTIVE** | **YES (Primary Yield Venue)** | Pool `TestnetV2`: `CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF`<br>Factory V2: `CDV6RX4CGPCOKGTBFS52V3LMWQGZN3LCQTXF5RVPOOCG4XVMHXQ4NTF6`<br>Backstop V2: `CBDVWXT433PRVTUNM56C3JREF3HIZHRBA64NB2C3B2UNCKIS65ZYCLZA` | Pool `status: 0` (active). All 4 reserves (`XLM`, `BLEND_USDC`, `wETH`, `wBTC`) have active real borrowing utilization (~64%-83.5%) and live `b_rate` accrual. Interface is Blend `submit(requests)` (not SEP-56); adapter must translate to `RequestType::Supply` / `Withdraw`. |
| **DeFindex** | Yield Vaults | **LIVE** | **YES (Secondary Yield Venue)** | Factory: `CDSCWE4GLNBYYTES2OCYDFQA2LLY4RBIAX6ZI32VSUXD7GO6HRPO4A32`<br>USDC Vault: `CBMVK2JK6NTOT2O4HNQAIQFJY232BHKGLIMXDVQVHIIZKDACXDFZDWHN`<br>XLM Vault: `CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6`<br>USDC Blend Strategy: `CALLOM5I7XLQPPOPQMYAHUWW4N7O3JKT42KQ4ASEEVBXDJQNJOALFSUY`<br>XLM Blend Strategy: `CDVLOSPJPQOTB6ZCWO5VSGTOLGMKTXSFWYTUP572GTPNOWX4F76X3HPM` | Uses exact same `BLEND_USDC` and `NATIVE_XLM_SAC` as Blend. Call Soroban contracts **directly** (DeFindex REST API now requires an API key). Note: existing PaltaLabs Testnet vaults currently hold idle balances (`invested_amount = 0`); calling `deposit(..., invest=true)` or deploying a TRUSS-created vault via `DEFINDEX_FACTORY` invests funds into Blend on-chain. |
| **Soroswap** | Swaps & TRSS LP | **LIVE & LIQUID** | **YES (Primary Swap & Liquidity Venue)** | Factory: `CDP3HMUH6SMS3S7NPGNDJLULCOXXEPSHY4JKUKMBNQMATHDHWXRRJTBY`<br>Router: `CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD` | Official live pools:<br>• `XLM / BLEND_USDC`: `CBR76WMT6J733CCVBP23M2EL5QGP5HXLPEFNFZGZ7IB6QHOJAHP7YM3V`<br>• `XLM / CIRCLE_USDC`: `CCBX3NZTCQLQFSPG7HBOKL4P2RVPOPVFHDNRTOSCCJWBTPL2GHEH7RQS`<br>• `CIRCLE_USDC / BLEND_USDC`: `CB5RQPROXU5NSELOVMTJADHRJZ6QPNBUBPEAVA4CCJJ4O2WBSMQD2IBX`<br>Deployer-initialized permissionless Testnet pairs (priced at live Reflector spot rates):<br>• `TRSS / BLEND_USDC`: `CDLYOWY2FYZY7622TVCO5B3YCMXVMEKQEPXLGN4BMA3TMRT6IKI37URY`<br>• `TRSS / XLM`: `CBSQ6JFGKSWX4WFO2C5UQMUWUIAQOAGCEVNHEHUA5OOCMXID72N2Y2BV`<br>• `XLM / BLEND_WETH`: `CA7R2MS7SALRP5DFZYOEPIW2EHLEZRDEGDXQUGC2EPSAYE6MEL6QRKYW`<br>• `XLM / BLEND_WBTC`: `CDLZ2V2GVYFLIUYUV5ZDIF2VJCVIEDVEB3KSKCCMAXQYRSLTYLTFMJR3`<br>• `BLEND_USDC / BLEND_WETH`: `CB2SNJSOHHUXU74XOCQIHU7QLGI2ZAAFXE2VPG6CI3B52B6PE7EMMOMG`<br>• `BLEND_USDC / BLEND_WBTC`: `CDSCYRX33KJAJKJ6IJN5CKAO5C2XMPL2ZBYGEWDZHUTVJD4JY3KFOOUI` |
| **Reflector** | Price Oracle (SEP-40) | **LIVE & FRESH** | **YES (Primary On-Chain Oracle)** | CEX/DEX (USD base): `CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63`<br>SDEX: `CAVLP5DH2GJPZMVO7IJY4CVOD5MWEFTJFVPD2YY2FQXOQHRGHK4D6HLP`<br>Fiat: `CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W` | `REFLECTOR_CEX_DEX` has 14 decimals, USD base (`Other("USD")`), 300s (5-min) resolution, and 16 live feeds including `XLM` (`$0.1210`), `USDC` (`$1.0000`), `BTC` (`$45,600`), `ETH` (`$1,474`), `USDT`, `EURC`. Verified fresh timestamps (updated within 60s of probe). Vault shares are valued by composing external vault share conversion (`convert_to_assets` / Blend `b_rate`) × Reflector base-asset price. |
| **Templar** | Curated Vaults | **NOT VERIFIED PUBLICLY ON TESTNET** | **NO (Deferred)** | None verified | Requires self-deploying a curator vault stack via `tmplr-soroban-vault`. Deferred until a public Testnet vault is verified. |
| **Upshift** | Tokenized Vaults | **NOT VERIFIED PUBLICLY ON TESTNET** | **NO (Deferred)** | None verified | Public vaults (`earnUSDC`, `earnXLM`) target Mainnet. Deferred until a public Testnet vault is verified. |

---

## 3. Live On-Chain Blend TestnetV2 Snapshot (Ledger `6304599`)

| Asset | Contract ID | `b_supply` (base units) | `d_supply` (base units) | `b_rate` (1e12 scale) | Approx. Utilization | Collateral Factor |
|---|---|---|---|---|---|---|
| `XLM` | `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` | `530,886,987,681,688` | `368,439,790,889,510` | `3,364,017,676,055` | ~69.4% | 90% |
| `BLEND_USDC` | `CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU` | `1,647,280,594,182` | `1,375,610,263,692` | `1,079,690,399,161` | ~83.5% | 95% |
| `BLEND_WETH` | `CAZAQB3D7KSLSNOSQKYD2V4JP5V2Y3B4RDJZRLBFCCIXDCTE3WHSY3UE` | `210,332,808` | `135,066,073` | `10,222,935,349,201` | ~64.2% | 85% |
| `BLEND_WBTC` | `CAP5AMC2OHNVREO66DFIN6DHJMPOBAJ2KCDDIMFBR7WWJH5RZBFM3UEI` | `23,110,756` | `16,641,598` | `5,414,924,937,981` | ~72.0% | 90% |

---

## 4. Deployer-Seeded Testnet Pool Disclosure

On Stellar Testnet, Soroswap did not have existing pools for Blend TestnetV2's `wETH` (`CAZAQB...`) or `wBTC` (`CAP5AM...`) SAC tokens, and `TRSS` is TRUSS's own protocol dollar. To support full multi-asset vault routing and secondary-market `TRSS` trading on Testnet, the TRUSS deployer permissionlessly initialized six standard Soroswap pairs on the official Soroswap Factory (`CDP3HM...`) and Router (`CCJUD5...`):

| Pair | Pair Contract ID | Seeding Script | Pricing Basis |
|---|---|---|---|
| `TRSS / BLEND_USDC` | `CDLYOWY2FYZY7622TVCO5B3YCMXVMEKQEPXLGN4BMA3TMRT6IKI37URY` | `scripts/testnet/seed-liquidity.mjs` | 1:1 USD peg |
| `TRSS / XLM` | `CBSQ6JFGKSWX4WFO2C5UQMUWUIAQOAGCEVNHEHUA5OOCMXID72N2Y2BV` | `scripts/testnet/seed-liquidity.mjs` | Live Reflector `XLM/USD` |
| `XLM / BLEND_WETH` | `CA7R2MS7SALRP5DFZYOEPIW2EHLEZRDEGDXQUGC2EPSAYE6MEL6QRKYW` | `scripts/testnet/seed-wrapped-pairs.mjs` | Live Reflector `ETH/USD` & `XLM/USD` |
| `XLM / BLEND_WBTC` | `CDLZ2V2GVYFLIUYUV5ZDIF2VJCVIEDVEB3KSKCCMAXQYRSLTYLTFMJR3` | `scripts/testnet/seed-wrapped-pairs.mjs` | Live Reflector `BTC/USD` & `XLM/USD` |
| `BLEND_USDC / BLEND_WETH` | `CB2SNJSOHHUXU74XOCQIHU7QLGI2ZAAFXE2VPG6CI3B52B6PE7EMMOMG` | `scripts/testnet/seed-wrapped-pairs.mjs` | Live Reflector `ETH/USD` & `USDC/USD` |
| `BLEND_USDC / BLEND_WBTC` | `CDSCYRX33KJAJKJ6IJN5CKAO5C2XMPL2ZBYGEWDZHUTVJD4JY3KFOOUI` | `scripts/testnet/seed-wrapped-pairs.mjs` | Live Reflector `BTC/USD` & `USDC/USD` |

All wrapped-asset seeding transactions used official Blend Testnet faucet tokens (`GATALT...`) and are recorded with Stellar Expert links in [docs/deployments/testnet.json](../deployments/testnet.json). A Mainnet deployment would route directly through existing ecosystem DEX pools without protocol-side pair seeding.

---

## 5. Testnet Reset Policy

Stellar Testnet resets periodically (roughly quarterly). All contract IDs above must be re-verified via `scripts/checks/verify-testnet-deps.mjs` after any reset, and TRUSS deployment scripts must pull fresh manifest addresses from official upstream repos (`blend-capital/blend-utils`, `soroswap/core`, `paltalabs/defindex`, Reflector docs) rather than assuming stale IDs remain valid forever.
