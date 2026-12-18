import {
  Address,
  Contract,
  Keypair,
  TransactionBuilder,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { Server } from "@stellar/stellar-sdk/rpc";
import {
  DEFAULT_TESTNET_RPC_URL,
  DEPLOYED_TRUSS_TESTNET_CONTRACTS,
  STELLAR_TESTNET_PASSPHRASE,
  VERIFIED_TESTNET_PROTOCOLS,
  VERIFIED_TESTNET_TOKENS,
} from "./constants.js";
import { assertTestnetRpc } from "./guard.js";

export interface LiveOracleQuote {
  symbol: string;
  priceRaw: string;
  decimals: number;
  priceUsd: string;
  timestamp: number;
  ageSeconds: number;
  oracleContractId: string;
}

export interface LiveBlendReserveSnapshot {
  tokenKey: string;
  symbol: string;
  displayLabel: string;
  assetContractId: string;
  bSupply: string;
  dSupply: string;
  bRate: string;
  dRate: string;
  totalSuppliedRaw: string;
  tvlUsd?: number;
  utilizationBps: number;
  collateralFactorBps: number;
  borrowAprPct: number;
  supplyAprPct: number;
  supplyApyPct: number;
  lastUpdatedTimestamp: number;
  enabled: boolean;
}

export interface LiveSoroswapPairSnapshot {
  label: string;
  pairContractId: string;
  token0: string;
  token1: string;
  reserve0: string;
  reserve1: string;
}

export interface LiveVaultPositionBreakdown {
  adapter: string;
  venue: string;
  asset: string;
  assetLabel: string;
  protocolLabel: string;
  targetBps: number;
  deployedAmount: string;
}

export interface LiveDeployedVaultSnapshot {
  vaultContractId: string;
  factoryContractId: string;
  coreContractId: string;
  name: string;
  symbol: string;
  totalSupplyShares: string;
  navUsd1e14: string;
  navUsdFormatted: string;
  sharePriceUsd1e14: string;
  sharePriceUsdFormatted: string;
  isValidVaultProvenance: boolean;
  isCollateralEligible: boolean;
  strategyCount: number;
  idleXlm: string;
  idleBlendUsdc: string;
  idleBlendWeth?: string;
  idleBlendWbtc?: string;
  positions: LiveVaultPositionBreakdown[];
}

export interface LiveTrssPegMarket {
  pairContractId: string;
  label: string;
  trssReserve: string;
  quoteReserve: string;
  quoteSymbol: string;
  spotPriceUsd: string;
  deviationBps: number;
}

export interface LiveTrssProtocolSnapshot {
  trssTokenContractId: string;
  trssCdpContractId: string;
  trssTotalSupply: string;
  totalDebt: string;
  badDebt: string;
  reserveXlmBalance: string;
  reserveBlendUsdcBalance: string;
  pegMarkets: LiveTrssPegMarket[];
}

export interface LiveTestnetOverview {
  network: "TESTNET";
  passphrase: string;
  protocolVersion: number;
  latestLedger: number;
  latestLedgerCloseTime: number;
  oracles: LiveOracleQuote[];
  blendReserves: LiveBlendReserveSnapshot[];
  soroswapPairs: LiveSoroswapPairSnapshot[];
  deployedVault: LiveDeployedVaultSnapshot | null;
  trssProtocol: LiveTrssProtocolSnapshot | null;
  fetchedAt: string;
}

function makeDummyAccount() {
  const pub = Keypair.random().publicKey();
  return {
    accountId: () => pub,
    sequenceNumber: () => "0",
    incrementSequenceNumber: () => {},
  };
}

async function simulateRead<T = unknown>(
  server: Server,
  contractId: string,
  method: string,
  args: xdr.ScVal[] = []
): Promise<T> {
  const tx = new TransactionBuilder(makeDummyAccount(), {
    fee: "100",
    networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
  })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(30)
    .build();

  const sim = await server.simulateTransaction(tx);
  if ("error" in sim && sim.error) {
    throw new Error(`Simulation error on ${contractId}.${method}: ${sim.error}`);
  }
  if (!("result" in sim) || !sim.result?.retval) {
    throw new Error(`Empty simulation return on ${contractId}.${method}`);
  }
  return scValToNative(sim.result.retval) as T;
}

function formatScaled(raw: bigint, decimals: number, precision: number = 6): string {
  const scale = 10n ** BigInt(decimals);
  const whole = raw / scale;
  const frac = (raw % scale).toString().padStart(decimals, "0").slice(0, precision);
  return `${whole.toString()}.${frac}`;
}

export async function fetchLiveReflectorPrices(
  rpcUrl: string = DEFAULT_TESTNET_RPC_URL,
  symbols: string[] = ["XLM", "USDC", "BTC", "ETH"]
): Promise<LiveOracleQuote[]> {
  await assertTestnetRpc(rpcUrl);
  const server = new Server(rpcUrl);
  const oracleId = VERIFIED_TESTNET_PROTOCOLS.reflector.cexDexUsd;
  const health = (await server.getHealth()) as {
    latestLedger: number;
    latestLedgerCloseTime?: string | number;
  };
  const ledgerTime = Number(health.latestLedgerCloseTime ?? Math.floor(Date.now() / 1000));
  const decimals = Number(await simulateRead<number>(server, oracleId, "decimals"));

  const results = await Promise.all(
    symbols.map(async (symbol): Promise<LiveOracleQuote> => {
      const arg = xdr.ScVal.scvVec([
        xdr.ScVal.scvSymbol("Other"),
        xdr.ScVal.scvSymbol(symbol),
      ]);
      const data = await simulateRead<{ price: bigint; timestamp: bigint }>(
        server,
        oracleId,
        "lastprice",
        [arg]
      );
      const priceBig = BigInt(data.price);
      const ts = Number(data.timestamp);
      return {
        symbol,
        priceRaw: priceBig.toString(),
        decimals,
        priceUsd: formatScaled(priceBig, decimals, 6),
        timestamp: ts,
        ageSeconds: Math.max(0, ledgerTime - ts),
        oracleContractId: oracleId,
      };
    })
  );

  return results;
}

export async function fetchLiveBlendReserves(
  rpcUrl: string = DEFAULT_TESTNET_RPC_URL
): Promise<LiveBlendReserveSnapshot[]> {
  await assertTestnetRpc(rpcUrl);
  const server = new Server(rpcUrl);
  const poolId = VERIFIED_TESTNET_PROTOCOLS.blend.testnetV2Pool;

  const trackedTokens = [
    VERIFIED_TESTNET_TOKENS.XLM,
    VERIFIED_TESTNET_TOKENS.BLEND_USDC,
    VERIFIED_TESTNET_TOKENS.BLEND_WETH,
    VERIFIED_TESTNET_TOKENS.BLEND_WBTC,
  ];

  const poolConfig = await simulateRead<{
    bstop_rate: number;
  }>(server, poolId, "get_config").catch(() => ({ bstop_rate: 1_000_000 }));
  const backstopTakeRate = Number(poolConfig.bstop_rate ?? 1_000_000) / 10_000_000;

  return Promise.all(
    trackedTokens.map(async (token): Promise<LiveBlendReserveSnapshot> => {
      const reserve = await simulateRead<{
        data: {
          b_supply: bigint;
          d_supply: bigint;
          b_rate: bigint;
          d_rate: bigint;
          ir_mod: bigint;
          last_time: bigint;
        };
        config: {
          c_factor: number;
          enabled: boolean;
          r_base: number;
          r_one: number;
          r_two: number;
          r_three: number;
          util: number;
          max_util: number;
        };
      }>(server, poolId, "get_reserve", [new Address(token.contractId).toScVal()]);

      const bSupply = BigInt(reserve.data.b_supply);
      const dSupply = BigInt(reserve.data.d_supply);
      const bRate = BigInt(reserve.data.b_rate);
      const dRate = BigInt(reserve.data.d_rate);

      // Underlying supplied = b_supply * b_rate / 1e12; borrowed = d_supply * d_rate / 1e12
      const totalSupplied = (bSupply * bRate) / 1_000_000_000_000n;
      const totalBorrowed = (dSupply * dRate) / 1_000_000_000_000n;
      const utilization =
        totalSupplied > 0n
          ? Number((totalBorrowed * 10_000_000n) / totalSupplied) / 10_000_000
          : 0;
      const utilizationBps = Math.round(utilization * 10_000);

      // Blend v2 3-slope reactive interest rate model (all parameters scaled by 1e7)
      const uTarget = Number(reserve.config.util ?? 7_000_000) / 10_000_000;
      const rBase = Number(reserve.config.r_base ?? 0) / 10_000_000;
      const rOne = Number(reserve.config.r_one ?? 0) / 10_000_000;
      const rTwo = Number(reserve.config.r_two ?? 0) / 10_000_000;
      const rThree = Number(reserve.config.r_three ?? 0) / 10_000_000;
      const irMod = Number(reserve.data.ir_mod ?? 10_000_000n) / 10_000_000;

      let borrowApr = rBase;
      if (utilization <= uTarget && uTarget > 0) {
        borrowApr = irMod * (utilization / uTarget) * rOne + rBase;
      } else if (utilization <= 0.95) {
        const denom = Math.max(0.01, 0.95 - uTarget);
        borrowApr = irMod * (rOne + ((utilization - uTarget) / denom) * rTwo) + rBase;
      } else {
        borrowApr = ((utilization - 0.95) / 0.05) * rThree + irMod * (rOne + rTwo) + rBase;
      }

      // Suppliers earn borrower APR * utilization * (1 - backstopTakeRate)
      const supplyApr = Math.max(0, borrowApr * utilization * (1 - backstopTakeRate));
      // Weekly compounding APY matching Blend SDK convention
      const supplyApy = Math.pow(1 + supplyApr / 52, 52) - 1;

      // Blend c_factor uses 7 decimals (10_000_000 = 100%)
      const collateralFactorBps = Math.round(Number(reserve.config.c_factor) / 1_000);

      return {
        tokenKey: token.key,
        symbol: token.symbol,
        displayLabel: token.displayLabel,
        assetContractId: token.contractId,
        bSupply: bSupply.toString(),
        dSupply: dSupply.toString(),
        bRate: bRate.toString(),
        dRate: dRate.toString(),
        totalSuppliedRaw: totalSupplied.toString(),
        utilizationBps,
        collateralFactorBps,
        borrowAprPct: Number((borrowApr * 100).toFixed(2)),
        supplyAprPct: Number((supplyApr * 100).toFixed(2)),
        supplyApyPct: Number((supplyApy * 100).toFixed(2)),
        lastUpdatedTimestamp: Number(reserve.data.last_time),
        enabled: Boolean(reserve.config.enabled),
      };
    })
  );
}

export async function fetchLiveSoroswapPairs(
  rpcUrl: string = DEFAULT_TESTNET_RPC_URL
): Promise<LiveSoroswapPairSnapshot[]> {
  await assertTestnetRpc(rpcUrl);
  const server = new Server(rpcUrl);

  const pairs: Array<{ label: string; id: string }> = [
    {
      label: "XLM / USDC (Blend Testnet)",
      id: VERIFIED_TESTNET_PROTOCOLS.soroswap.pairs.xlmBlendUsdc,
    },
    {
      label: "XLM / USDC (Circle Testnet)",
      id: VERIFIED_TESTNET_PROTOCOLS.soroswap.pairs.xlmCircleUsdc,
    },
    {
      label: "USDC (Blend) / USDC (Circle)",
      id: VERIFIED_TESTNET_PROTOCOLS.soroswap.pairs.circleBlendUsdc,
    },
    {
      label: "XLM / wETH (Blend Testnet)",
      id: VERIFIED_TESTNET_PROTOCOLS.soroswap.pairs.xlmBlendWeth,
    },
    {
      label: "XLM / wBTC (Blend Testnet)",
      id: VERIFIED_TESTNET_PROTOCOLS.soroswap.pairs.xlmBlendWbtc,
    },
    {
      label: "USDC / wETH (Blend Testnet)",
      id: VERIFIED_TESTNET_PROTOCOLS.soroswap.pairs.usdcBlendWeth,
    },
    {
      label: "USDC / wBTC (Blend Testnet)",
      id: VERIFIED_TESTNET_PROTOCOLS.soroswap.pairs.usdcBlendWbtc,
    },
  ];

  return Promise.all(
    pairs.map(async (pair): Promise<LiveSoroswapPairSnapshot> => {
      const [token0, token1, reserves] = await Promise.all([
        simulateRead<string>(server, pair.id, "token_0"),
        simulateRead<string>(server, pair.id, "token_1"),
        simulateRead<[bigint, bigint]>(server, pair.id, "get_reserves"),
      ]);
      return {
        label: pair.label,
        pairContractId: pair.id,
        token0: String(token0),
        token1: String(token1),
        reserve0: BigInt(reserves[0]).toString(),
        reserve1: BigInt(reserves[1]).toString(),
      };
    })
  );
}

export async function fetchLiveDeployedVaultSnapshot(
  rpcUrl: string = DEFAULT_TESTNET_RPC_URL,
  vaultId: string = DEPLOYED_TRUSS_TESTNET_CONTRACTS.demoStrategyVault
): Promise<LiveDeployedVaultSnapshot> {
  await assertTestnetRpc(rpcUrl);
  const server = new Server(rpcUrl);
  const factoryId = DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussFactory;
  const coreId = DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussCore;

  const [
    name,
    symbol,
    totalSupply,
    navUsd,
    sharePriceUsd,
    isValid,
    isEligible,
    strategyCount,
    rawPositions,
    idleXlmRaw,
    idleUsdcRaw,
    idleWethRaw,
    idleWbtcRaw,
  ] = await Promise.all([
    simulateRead<string>(server, vaultId, "name"),
    simulateRead<string>(server, vaultId, "symbol"),
    simulateRead<bigint>(server, vaultId, "total_supply"),
    simulateRead<bigint>(server, vaultId, "nav_usd"),
    simulateRead<bigint>(server, vaultId, "share_price_usd"),
    simulateRead<boolean>(server, factoryId, "is_valid_vault", [new Address(vaultId).toScVal()]),
    simulateRead<boolean>(server, vaultId, "is_collateral_eligible"),
    simulateRead<bigint>(server, factoryId, "strategy_count"),
    simulateRead<
      Array<{
        adapter: string;
        venue: string;
        asset: string;
        target_bps: number;
        deployed_amount: bigint;
      }>
    >(server, vaultId, "position_breakdown").catch(() => []),
    simulateRead<bigint>(server, VERIFIED_TESTNET_TOKENS.XLM.contractId, "balance", [
      new Address(vaultId).toScVal(),
    ]).catch(() => 0n),
    simulateRead<bigint>(server, VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId, "balance", [
      new Address(vaultId).toScVal(),
    ]).catch(() => 0n),
    simulateRead<bigint>(server, VERIFIED_TESTNET_TOKENS.BLEND_WETH.contractId, "balance", [
      new Address(vaultId).toScVal(),
    ]).catch(() => 0n),
    simulateRead<bigint>(server, VERIFIED_TESTNET_TOKENS.BLEND_WBTC.contractId, "balance", [
      new Address(vaultId).toScVal(),
    ]).catch(() => 0n),
  ]);

  const tokenByContract = new Map(
    Object.values(VERIFIED_TESTNET_TOKENS).map((t) => [t.contractId, t.displayLabel])
  );
  const positions: LiveVaultPositionBreakdown[] = rawPositions.map((p) => {
    const adapter = String(p.adapter);
    const protocolLabel =
      adapter === DEPLOYED_TRUSS_TESTNET_CONTRACTS.blendAdapter
        ? "Blend TestnetV2"
        : adapter === DEPLOYED_TRUSS_TESTNET_CONTRACTS.defindexAdapter
          ? "DeFindex Testnet"
          : "Adapter";
    return {
      adapter,
      venue: String(p.venue),
      asset: String(p.asset),
      assetLabel: tokenByContract.get(String(p.asset)) ?? String(p.asset),
      protocolLabel,
      targetBps: Number(p.target_bps),
      deployedAmount: BigInt(p.deployed_amount).toString(),
    };
  });

  const navBig = BigInt(navUsd);
  const priceBig = BigInt(sharePriceUsd);

  return {
    vaultContractId: vaultId,
    factoryContractId: factoryId,
    coreContractId: coreId,
    name: String(name),
    symbol: String(symbol),
    totalSupplyShares: BigInt(totalSupply).toString(),
    navUsd1e14: navBig.toString(),
    navUsdFormatted: formatScaled(navBig, 14, 6),
    sharePriceUsd1e14: priceBig.toString(),
    sharePriceUsdFormatted: formatScaled(priceBig, 14, 6),
    isValidVaultProvenance: Boolean(isValid),
    isCollateralEligible: Boolean(isEligible),
    strategyCount: Number(strategyCount),
    idleXlm: BigInt(idleXlmRaw).toString(),
    idleBlendUsdc: BigInt(idleUsdcRaw).toString(),
    idleBlendWeth: BigInt(idleWethRaw).toString(),
    idleBlendWbtc: BigInt(idleWbtcRaw).toString(),
    positions,
  };
}

export async function fetchLiveTrssProtocolSnapshot(
  rpcUrl: string = DEFAULT_TESTNET_RPC_URL,
  oracles?: LiveOracleQuote[]
): Promise<LiveTrssProtocolSnapshot> {
  await assertTestnetRpc(rpcUrl);
  const server = new Server(rpcUrl);
  const trssTokenId = DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssToken;
  const trssCdpId = DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssCdp;
  const xlmId = VERIFIED_TESTNET_TOKENS.XLM.contractId;
  const blendUsdcId = VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId;
  const usdcPairId = DEPLOYED_TRUSS_TESTNET_CONTRACTS.soroswapTrssUsdcPair;
  const xlmPairId = DEPLOYED_TRUSS_TESTNET_CONTRACTS.soroswapTrssXlmPair;

  const [
    trssSupply,
    totalDebt,
    badDebt,
    reserveXlm,
    reserveUsdc,
    usdcPairTok0,
    usdcPairReserves,
    xlmPairTok0,
    xlmPairReserves,
  ] = await Promise.all([
    simulateRead<bigint>(server, trssTokenId, "total_supply"),
    simulateRead<bigint>(server, trssCdpId, "total_debt"),
    simulateRead<bigint>(server, trssCdpId, "bad_debt"),
    simulateRead<bigint>(server, trssCdpId, "reserve_balance", [new Address(xlmId).toScVal()]),
    simulateRead<bigint>(server, trssCdpId, "reserve_balance", [new Address(blendUsdcId).toScVal()]),
    simulateRead<string>(server, usdcPairId, "token_0"),
    simulateRead<[bigint, bigint]>(server, usdcPairId, "get_reserves"),
    simulateRead<string>(server, xlmPairId, "token_0"),
    simulateRead<[bigint, bigint]>(server, xlmPairId, "get_reserves"),
  ]);

  const xlmUsd = Number(oracles?.find((o) => o.symbol === "XLM")?.priceUsd ?? "0");
  const usdcUsd = Number(oracles?.find((o) => o.symbol === "USDC")?.priceUsd ?? "1");

  const pegMarkets: LiveTrssPegMarket[] = [];

  // 1. TRSS / BLEND_USDC spot price
  const usdcPairTrssIs0 = String(usdcPairTok0) === trssTokenId;
  const trssResU = BigInt(usdcPairTrssIs0 ? usdcPairReserves[0] : usdcPairReserves[1]);
  const usdcResU = BigInt(usdcPairTrssIs0 ? usdcPairReserves[1] : usdcPairReserves[0]);
  if (trssResU > 0n) {
    const spot = (Number(usdcResU) / Number(trssResU)) * usdcUsd;
    pegMarkets.push({
      pairContractId: usdcPairId,
      label: "TRSS / USDC (Blend Testnet)",
      trssReserve: trssResU.toString(),
      quoteReserve: usdcResU.toString(),
      quoteSymbol: "USDC",
      spotPriceUsd: spot.toFixed(4),
      deviationBps: Math.round((spot - 1.0) * 10_000),
    });
  }

  // 2. TRSS / XLM spot price * Reflector XLM/USD
  const xlmPairTrssIs0 = String(xlmPairTok0) === trssTokenId;
  const trssResX = BigInt(xlmPairTrssIs0 ? xlmPairReserves[0] : xlmPairReserves[1]);
  const xlmResX = BigInt(xlmPairTrssIs0 ? xlmPairReserves[1] : xlmPairReserves[0]);
  if (trssResX > 0n && xlmUsd > 0) {
    const spot = (Number(xlmResX) / Number(trssResX)) * xlmUsd;
    pegMarkets.push({
      pairContractId: xlmPairId,
      label: "TRSS / XLM (Native SAC)",
      trssReserve: trssResX.toString(),
      quoteReserve: xlmResX.toString(),
      quoteSymbol: "XLM",
      spotPriceUsd: spot.toFixed(4),
      deviationBps: Math.round((spot - 1.0) * 10_000),
    });
  }

  return {
    trssTokenContractId: trssTokenId,
    trssCdpContractId: trssCdpId,
    trssTotalSupply: BigInt(trssSupply).toString(),
    totalDebt: BigInt(totalDebt).toString(),
    badDebt: BigInt(badDebt).toString(),
    reserveXlmBalance: BigInt(reserveXlm).toString(),
    reserveBlendUsdcBalance: BigInt(reserveUsdc).toString(),
    pegMarkets,
  };
}

export interface WalletVaultSummary {
  vault: LiveDeployedVaultSnapshot;
  ownerUnlockedShares: string;
  cdpPosition: {
    lockedShares: string;
    collateralValueTrss: string;
    borrowCapacityTrss: string;
    principalDebt: string;
    accruedInterest: string;
    totalDebt: string;
    healthFactor1e7: string;
    liquidatable: boolean;
  } | null;
}

export interface LiveWalletPortfolio {
  ownerAddress: string;
  network: "TESTNET";
  balances: {
    xlm: string;
    blendUsdc: string;
    circleUsdc: string;
    trss: string;
  };
  strategyCount: number;
  totalPortfolioNavUsd1e14: string;
  totalPortfolioNavUsdFormatted: string;
  totalTrssDebt: string;
  vaults: WalletVaultSummary[];
  fetchedAt: string;
}

export async function fetchWalletPortfolio(
  ownerAddress: string,
  rpcUrl: string = DEFAULT_TESTNET_RPC_URL
): Promise<LiveWalletPortfolio> {
  await assertTestnetRpc(rpcUrl);
  const server = new Server(rpcUrl);
  const ownerScVal = new Address(ownerAddress).toScVal();

  const safeBalance = async (tokenContractId: string): Promise<bigint> => {
    try {
      const b = await simulateRead<bigint>(server, tokenContractId, "balance", [ownerScVal]);
      return BigInt(b);
    } catch {
      return 0n;
    }
  };

  const [xlmBal, blendUsdcBal, circleUsdcBal, trssBal, ownerVaultIds] = await Promise.all([
    safeBalance(VERIFIED_TESTNET_TOKENS.XLM.contractId),
    safeBalance(VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId),
    safeBalance(VERIFIED_TESTNET_TOKENS.CIRCLE_USDC.contractId),
    safeBalance(DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssToken),
    simulateRead<string[]>(
      server,
      DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussFactory,
      "get_owner_vaults",
      [ownerScVal]
    ).catch(() => []),
  ]);

  const vaults: WalletVaultSummary[] = await Promise.all(
    ownerVaultIds.map(async (vid): Promise<WalletVaultSummary> => {
      const vaultId = String(vid);
      const [vaultSnap, unlockedShares, rawHealth] = await Promise.all([
        fetchLiveDeployedVaultSnapshot(rpcUrl, vaultId),
        safeBalance(vaultId),
        simulateRead<{
          locked_shares: bigint;
          collateral_value_trss: bigint;
          borrow_capacity_trss: bigint;
          principal_debt: bigint;
          accrued_interest: bigint;
          total_debt: bigint;
          health_factor_1e7: bigint;
          liquidatable: boolean;
        }>(server, DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssCdp, "position_health", [
          ownerScVal,
          new Address(vaultId).toScVal(),
        ]).catch(() => null),
      ]);

      return {
        vault: vaultSnap,
        ownerUnlockedShares: unlockedShares.toString(),
        cdpPosition: rawHealth
          ? {
              lockedShares: BigInt(rawHealth.locked_shares).toString(),
              collateralValueTrss: BigInt(rawHealth.collateral_value_trss).toString(),
              borrowCapacityTrss: BigInt(rawHealth.borrow_capacity_trss).toString(),
              principalDebt: BigInt(rawHealth.principal_debt).toString(),
              accruedInterest: BigInt(rawHealth.accrued_interest).toString(),
              totalDebt: BigInt(rawHealth.total_debt).toString(),
              healthFactor1e7: BigInt(rawHealth.health_factor_1e7).toString(),
              liquidatable: Boolean(rawHealth.liquidatable),
            }
          : null,
      };
    })
  );

  let totalNav = 0n;
  let totalDebt = 0n;
  for (const v of vaults) {
    totalNav += BigInt(v.vault.navUsd1e14);
    if (v.cdpPosition) {
      totalDebt += BigInt(v.cdpPosition.totalDebt);
    }
  }

  return {
    ownerAddress,
    network: "TESTNET",
    balances: {
      xlm: xlmBal.toString(),
      blendUsdc: blendUsdcBal.toString(),
      circleUsdc: circleUsdcBal.toString(),
      trss: trssBal.toString(),
    },
    strategyCount: vaults.length,
    totalPortfolioNavUsd1e14: totalNav.toString(),
    totalPortfolioNavUsdFormatted: formatScaled(totalNav, 14, 6),
    totalTrssDebt: totalDebt.toString(),
    vaults,
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchLiveTestnetOverview(
  rpcUrl: string = DEFAULT_TESTNET_RPC_URL
): Promise<LiveTestnetOverview> {
  const net = await assertTestnetRpc(rpcUrl);
  const server = new Server(rpcUrl);
  const health = (await server.getHealth()) as {
    latestLedger: number;
    latestLedgerCloseTime?: string | number;
  };

  const [oracles, blendReserves, soroswapPairs, deployedVault] = await Promise.all([
    fetchLiveReflectorPrices(rpcUrl),
    fetchLiveBlendReserves(rpcUrl),
    fetchLiveSoroswapPairs(rpcUrl),
    fetchLiveDeployedVaultSnapshot(rpcUrl).catch(() => null),
  ]);

  const oracleBySymbol = new Map(oracles.map((o) => [o.symbol.toUpperCase(), Number(o.priceUsd)]));
  const enrichedReserves = blendReserves.map((r) => {
    const symMap: Record<string, string> = {
      XLM: "XLM",
      USDC: "USDC",
      WETH: "ETH",
      WBTC: "BTC",
    };
    const price = oracleBySymbol.get(symMap[r.symbol.toUpperCase()] ?? r.symbol.toUpperCase()) ?? 0;
    const suppliedTokens = Number(r.totalSuppliedRaw) / 1e7;
    const tvlUsd = Number.isFinite(suppliedTokens * price) ? Number((suppliedTokens * price).toFixed(2)) : 0;
    return { ...r, tvlUsd };
  });

  const trssProtocol = await fetchLiveTrssProtocolSnapshot(rpcUrl, oracles).catch(() => null);

  return {
    network: "TESTNET",
    passphrase: net.passphrase,
    protocolVersion: net.protocolVersion,
    latestLedger: health.latestLedger,
    latestLedgerCloseTime: Number(health.latestLedgerCloseTime ?? Math.floor(Date.now() / 1000)),
    oracles,
    blendReserves: enrichedReserves,
    soroswapPairs,
    deployedVault,
    trssProtocol,
    fetchedAt: new Date().toISOString(),
  };
}
