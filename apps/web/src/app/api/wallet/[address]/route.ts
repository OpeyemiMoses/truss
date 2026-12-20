import { NextResponse } from "next/server";
import { Account, Contract, Keypair, StrKey, TransactionBuilder, scValToNative } from "@stellar/stellar-sdk";
import { Server } from "@stellar/stellar-sdk/rpc";
import {
  DEFAULT_TESTNET_HORIZON_URL,
  DEFAULT_TESTNET_RPC_URL,
  DEPLOYED_TRUSS_TESTNET_CONTRACTS,
  STELLAR_TESTNET_NETWORK,
  STELLAR_TESTNET_PASSPHRASE,
  VERIFIED_TESTNET_TOKENS,
  assertTestnetConfig,
  fetchLiveBlendReserves,
  fetchLiveReflectorPrices,
  fetchWalletPortfolio,
} from "@truss/stellar";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface HorizonOperation {
  id: string;
  type: string;
  created_at: string;
  transaction_hash: string;
  transaction_successful: boolean;
  amount?: string;
  asset_code?: string;
  asset_type?: string;
}

async function withRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let i = 1; i <= attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (i < attempts) {
        await new Promise((r) => setTimeout(r, 450 * i));
      }
    }
  }
  throw lastErr;
}

function summarizeOperation(op: HorizonOperation): { title: string; detail: string } {
  if (op.type === "invoke_host_function") {
    return {
      title: "Vault & Protocol Action",
      detail: op.transaction_successful ? "Confirmed on Stellar" : "Action reverted",
    };
  }
  if (op.type === "payment") {
    const asset = op.asset_type === "native" ? "XLM" : op.asset_code || "Asset";
    return {
      title: "Transfer",
      detail: op.amount ? `${Number(op.amount).toFixed(2)} ${asset}` : asset,
    };
  }
  if (op.type === "create_account") {
    return {
      title: "Wallet Funded",
      detail: op.amount ? `${Number(op.amount).toFixed(2)} XLM received` : "Account ready",
    };
  }
  if (op.type === "change_trust") {
    return {
      title: "Asset Enabled",
      detail: op.asset_code ? `${op.asset_code} enabled` : "Asset trustline updated",
    };
  }
  return {
    title: op.type.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()),
    detail: op.transaction_successful ? "Confirmed" : "Failed",
  };
}

async function fetchVaultOperatorStatus(
  vaultId: string,
  rpcUrl: string,
  latestLedger: number
): Promise<{
  supportsOperator: boolean;
  operator: {
    address: string;
    allowAllocationEdits: boolean;
    expiresAtLedger: number;
    active: boolean;
  } | null;
}> {
  try {
    const server = new Server(rpcUrl);
    const dummy = new Account(Keypair.random().publicKey(), "0");
    const tx = new TransactionBuilder(dummy, {
      fee: "100",
      networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
    })
      .addOperation(new Contract(vaultId).call("operator_config"))
      .setTimeout(30)
      .build();
    const sim = await server.simulateTransaction(tx);
    if ("error" in sim && sim.error) {
      return { supportsOperator: false, operator: null };
    }
    if (!("result" in sim) || !sim.result?.retval) {
      return { supportsOperator: true, operator: null };
    }
    const decoded = scValToNative(sim.result.retval) as
      | {
          operator?: string;
          allow_allocation_edits?: boolean;
          expires_at_ledger?: number | bigint;
        }
      | null
      | undefined;
    if (!decoded || !decoded.operator) {
      return { supportsOperator: true, operator: null };
    }
    const expiresAtLedger = Number(decoded.expires_at_ledger ?? 0);
    return {
      supportsOperator: true,
      operator: {
        address: String(decoded.operator),
        allowAllocationEdits: Boolean(decoded.allow_allocation_edits),
        expiresAtLedger,
        active: latestLedger === 0 ? expiresAtLedger > 0 : expiresAtLedger >= latestLedger,
      },
    };
  } catch {
    return { supportsOperator: false, operator: null };
  }
}

function stroopsToFixed(raw: string | undefined, decimals = 2): string {
  if (!raw) return "0.00";
  const num = Number(raw) / 1e7;
  if (!Number.isFinite(num)) return "0.00";
  return num.toFixed(decimals);
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ address: string }> }
) {
  const { address } = await context.params;
  if (!StrKey.isValidEd25519PublicKey(address)) {
    return NextResponse.json(
      { error: "INVALID_WALLET_ADDRESS", message: "Please provide a valid Stellar public key." },
      { status: 400 }
    );
  }

  try {
    const cfg = assertTestnetConfig({
      network: process.env.NEXT_PUBLIC_STELLAR_NETWORK ?? STELLAR_TESTNET_NETWORK,
      passphrase:
        process.env.NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE ?? STELLAR_TESTNET_PASSPHRASE,
      rpcUrl: process.env.NEXT_PUBLIC_STELLAR_RPC_URL ?? DEFAULT_TESTNET_RPC_URL,
    });

    const [acctRes, opsRes] = await Promise.all([
      withRetry(() => fetch(`${DEFAULT_TESTNET_HORIZON_URL}/accounts/${address}`, { cache: "no-store" })).catch(
        () => null
      ),
      withRetry(() =>
        fetch(`${DEFAULT_TESTNET_HORIZON_URL}/accounts/${address}/operations?limit=15&order=desc`, {
          cache: "no-store",
        })
      ).catch(() => null),
    ]);

    const funded = Boolean(acctRes && acctRes.ok);
    let fallbackXlm = "0.00";
    let fallbackUsdc = "0.00";
    let hasUsdcTrustline = false;

    if (acctRes && acctRes.ok) {
      const acctJson = (await acctRes.json()) as {
        balances?: Array<{
          asset_type: string;
          asset_code?: string;
          asset_issuer?: string;
          balance: string;
        }>;
      };
      for (const bal of acctJson.balances ?? []) {
        if (bal.asset_type === "native") {
          fallbackXlm = Number(bal.balance).toFixed(2);
        } else if (
          bal.asset_code === "USDC" &&
          (bal.asset_issuer === VERIFIED_TESTNET_TOKENS.BLEND_USDC.issuer ||
            bal.asset_issuer === VERIFIED_TESTNET_TOKENS.CIRCLE_USDC.issuer)
        ) {
          if (bal.asset_issuer === VERIFIED_TESTNET_TOKENS.BLEND_USDC.issuer) {
            hasUsdcTrustline = true;
          }
          fallbackUsdc = (Number(fallbackUsdc) + Number(bal.balance)).toFixed(2);
        }
      }
    }

    const activities: Array<{
      id: string;
      title: string;
      detail: string;
      timestamp: string;
      txHash: string;
      successful: boolean;
      explorerUrl: string;
    }> = [];

    if (opsRes && opsRes.ok) {
      const opsJson = (await opsRes.json()) as {
        _embedded?: { records?: HorizonOperation[] };
      };
      for (const op of opsJson._embedded?.records ?? []) {
        const summary = summarizeOperation(op);
        activities.push({
          id: op.id,
          title: summary.title,
          detail: summary.detail,
          timestamp: op.created_at,
          txHash: op.transaction_hash,
          successful: op.transaction_successful,
          explorerUrl: `https://stellar.expert/explorer/testnet/tx/${op.transaction_hash}`,
        });
      }
    }

    // Retry Soroban RPC portfolio read + live Blend rates + Reflector prices in parallel
    let portfolio = null;
    const [portfolioRes, blendReserves, oracleQuotes] = await Promise.all([
      funded
        ? withRetry(() => fetchWalletPortfolio(address, cfg.rpcUrl), 3).catch(() => null)
        : Promise.resolve(null),
      withRetry(() => fetchLiveBlendReserves(cfg.rpcUrl), 2).catch(() => []),
      withRetry(() => fetchLiveReflectorPrices(cfg.rpcUrl, ["XLM", "USDC", "ETH", "BTC"]), 2).catch(
        () => []
      ),
    ]);
    portfolio = portfolioRes;

    const reserveByAsset = new Map(blendReserves.map((r) => [r.assetContractId, r]));
    const xlmReserve = reserveByAsset.get(VERIFIED_TESTNET_TOKENS.XLM.contractId);
    const xlmPriceUsd = Number(oracleQuotes.find((q) => q.symbol === "XLM")?.priceUsd ?? "0.12");
    const usdcPriceUsd = Number(oracleQuotes.find((q) => q.symbol === "USDC")?.priceUsd ?? "1.00");
    const ethPriceUsd = Number(oracleQuotes.find((q) => q.symbol === "ETH")?.priceUsd ?? "1425.00");
    const btcPriceUsd = Number(oracleQuotes.find((q) => q.symbol === "BTC")?.priceUsd ?? "44300.00");

    const priceForAssetId = (assetId: string): number => {
      if (assetId === VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId) return usdcPriceUsd;
      if (assetId === VERIFIED_TESTNET_TOKENS.BLEND_WETH.contractId) return ethPriceUsd;
      if (assetId === VERIFIED_TESTNET_TOKENS.BLEND_WBTC.contractId) return btcPriceUsd;
      return xlmPriceUsd;
    };

    const xlm = portfolio ? stroopsToFixed(portfolio.balances.xlm) : fallbackXlm;
    const usdcRaw = portfolio
      ? BigInt(portfolio.balances.blendUsdc ?? "0") + BigInt(portfolio.balances.circleUsdc ?? "0")
      : null;
    const usdc = usdcRaw !== null ? stroopsToFixed(usdcRaw.toString()) : fallbackUsdc;
    const trss = portfolio ? stroopsToFixed(portfolio.balances.trss) : "0.00";

    const latestLedger = await new Server(cfg.rpcUrl)
      .getLatestLedger()
      .then((l) => l.sequence)
      .catch(() => 0);

    const operatorEntries = await Promise.all(
      (portfolio?.vaults ?? []).map(async (item) => [
        item.vault.vaultContractId,
        await fetchVaultOperatorStatus(item.vault.vaultContractId, cfg.rpcUrl, latestLedger),
      ] as const)
    );
    const operatorByVault = new Map(operatorEntries);

    const vaults = (portfolio?.vaults ?? []).map((item) => {
      const lockedShares = BigInt(item.cdpPosition?.lockedShares ?? "0");
      const debtRaw = BigInt(item.cdpPosition?.totalDebt ?? "0");
      const hfRaw = Number(item.cdpPosition?.healthFactor1e7 ?? "0") / 1e7;

      const idleXlmNum = Number(item.vault.idleXlm ?? "0") / 1e7;
      const idleUsdcNum = Number(item.vault.idleBlendUsdc ?? "0") / 1e7;
      const idleWethNum = Number(item.vault.idleBlendWeth ?? "0") / 1e7;
      const idleWbtcNum = Number(item.vault.idleBlendWbtc ?? "0") / 1e7;
      const idleUsdNum =
        idleXlmNum * xlmPriceUsd +
        idleUsdcNum * usdcPriceUsd +
        idleWethNum * ethPriceUsd +
        idleWbtcNum * btcPriceUsd;

      const rawLegs = item.vault.positions.map((p, index) => {
        const isDefindex = p.adapter === DEPLOYED_TRUSS_TESTNET_CONTRACTS.defindexAdapter;
        const protocolKey: "blend" | "defindex" = isDefindex ? "defindex" : "blend";
        const matchedReserve = reserveByAsset.get(p.asset) ?? (isDefindex ? xlmReserve : undefined);

        let apyPct: number | null = null;
        let aprPct: number | null = null;
        let utilizationPct: number | null = null;

        if (matchedReserve) {
          aprPct = matchedReserve.supplyAprPct;
          utilizationPct = Number((matchedReserve.utilizationBps / 100).toFixed(2));
          if (isDefindex) {
            const dailyApy = (Math.pow(1 + matchedReserve.supplyAprPct / 100 / 365, 365) - 1) * 100;
            apyPct = Number(dailyApy.toFixed(2));
          } else {
            apyPct = matchedReserve.supplyApyPct;
          }
        }

        const shortProtocol = isDefindex ? "DeFindex" : "Blend";
        const isUsdc = p.asset === VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId;
        const isWeth = p.asset === VERIFIED_TESTNET_TOKENS.BLEND_WETH.contractId;
        const isWbtc = p.asset === VERIFIED_TESTNET_TOKENS.BLEND_WBTC.contractId;
        const shortAsset = isUsdc
          ? "USDC"
          : isWeth
            ? "wETH"
            : isWbtc
              ? "wBTC"
              : p.asset === VERIFIED_TESTNET_TOKENS.XLM.contractId
                ? "XLM"
                : p.assetLabel.split(" ")[0] || p.assetLabel;

        const yieldSource = isDefindex
          ? `Auto-compounded Blend ${shortAsset} lending via DeFindex.`
          : `Borrower interest paid on Blend V2 ${shortAsset} lending pool.`;

        const deployedNum = Number(p.deployedAmount) / 1e7;
        const deployedUsd = deployedNum * priceForAssetId(p.asset);
        const displayDecimals = isWbtc ? 6 : isWeth ? 5 : 2;

        return {
          index,
          adapter: p.adapter,
          venue: p.venue,
          assetId: p.asset,
          protocolKey,
          protocol: shortProtocol,
          asset: shortAsset,
          yieldSource,
          apyPct,
          aprPct,
          utilizationPct,
          weightPct: Math.round(p.targetBps / 100),
          deployed: stroopsToFixed(p.deployedAmount, displayDecimals),
          deployedRaw: p.deployedAmount,
          deployedUsd,
        };
      });

      const earningUsdNum = rawLegs.reduce((sum, leg) => sum + leg.deployedUsd, 0);
      const positions = rawLegs.map((leg) => {
        const actualPct =
          earningUsdNum > 0.01 ? Math.round((leg.deployedUsd / earningUsdNum) * 100) : 0;
        const driftPct = earningUsdNum > 0.01 ? actualPct - leg.weightPct : 0;
        return {
          ...leg,
          deployedUsd: leg.deployedUsd.toFixed(2),
          actualPct,
          driftPct,
        };
      });

      const maxDriftPct =
        earningUsdNum > 0.05
          ? Math.max(...positions.map((pos) => Math.abs(pos.driftPct)), 0)
          : 0;
      const needsRebalance = earningUsdNum > 0.05 && maxDriftPct >= 5;
      const hasIdleAssets = idleUsdNum >= 0.05;

      const hasRates = positions.some((pos) => pos.apyPct !== null);
      const estimatedApyPct = hasRates
        ? Number(
            positions
              .reduce((acc, pos) => acc + (pos.apyPct ?? 0) * (pos.weightPct / 100), 0)
              .toFixed(2)
          )
        : null;
      const estimatedAprPct = hasRates
        ? Number(
            positions
              .reduce((acc, pos) => acc + (pos.aprPct ?? 0) * (pos.weightPct / 100), 0)
              .toFixed(2)
          )
        : null;

      // Conservative daily/monthly earnings from live base APR on earning capital (or total NAV if newly created)
      const yieldPrincipalUsd = earningUsdNum > 0.01 ? earningUsdNum : 0;
      const annualSimpleUsd =
        estimatedAprPct !== null ? yieldPrincipalUsd * (estimatedAprPct / 100) : 0;
      const estDailyUsd = annualSimpleUsd / 365;
      const estMonthlyUsd = annualSimpleUsd / 12;

      return {
        vaultId: item.vault.vaultContractId,
        name: item.vault.name,
        symbol: item.vault.symbol,
        navUsd: Number(item.vault.navUsdFormatted).toFixed(2),
        earningUsd: earningUsdNum.toFixed(2),
        idleUsd: idleUsdNum.toFixed(2),
        idleXlm: idleXlmNum.toFixed(2),
        idleUsdc: idleUsdcNum.toFixed(2),
        hasIdleAssets,
        maxDriftPct,
        needsRebalance,
        estDailyUsd: estDailyUsd.toFixed(2),
        estMonthlyUsd: estMonthlyUsd.toFixed(2),
        estYearlyUsd: annualSimpleUsd.toFixed(2),
        sharePriceUsd: Number(item.vault.sharePriceUsdFormatted).toFixed(4),
        estimatedApyPct,
        estimatedAprPct,
        unlockedShares: stroopsToFixed(item.ownerUnlockedShares, 4),
        unlockedSharesRaw: item.ownerUnlockedShares,
        lockedShares: stroopsToFixed(lockedShares.toString(), 4),
        lockedSharesRaw: lockedShares.toString(),
        debtTrss: stroopsToFixed(debtRaw.toString(), 2),
        debtTrssRaw: debtRaw.toString(),
        borrowCapacityTrss: stroopsToFixed(item.cdpPosition?.borrowCapacityTrss, 2),
        healthFactor: debtRaw > 0n ? hfRaw.toFixed(2) : null,
        liquidatable: Boolean(item.cdpPosition?.liquidatable),
        collateralEligible: item.vault.isCollateralEligible,
        supportsOperator: operatorByVault.get(item.vault.vaultContractId)?.supportsOperator ?? false,
        operator: operatorByVault.get(item.vault.vaultContractId)?.operator ?? null,
        positions,
      };
    });

    const hasLockedCollateral = vaults.some((v) => BigInt(v.lockedSharesRaw) > 0n);
    const hasLowHealth = vaults.some(
      (v) => v.healthFactor !== null && Number(v.healthFactor) < 1.25
    );
    const totalEarningUsd = vaults.reduce((s, v) => s + Number(v.earningUsd), 0);
    const totalIdleUsd = vaults.reduce((s, v) => s + Number(v.idleUsd), 0);
    const totalEstMonthlyUsd = vaults.reduce((s, v) => s + Number(v.estMonthlyUsd), 0);

    return NextResponse.json({
      address,
      funded,
      hasUsdcTrustline,
      partial: funded && portfolio === null,
      balances: {
        xlm,
        usdc,
        trss,
        trssRaw: portfolio?.balances.trss ?? "0",
      },
      prices: { xlmUsd: xlmPriceUsd, usdcUsd: usdcPriceUsd, ethUsd: ethPriceUsd, btcUsd: btcPriceUsd },
      riskParams: {
        borrowRatePct: 4.0,
        haircutPct: 5,
        maxLtvPct: 65,
        liquidationThresholdPct: 75,
      },
      summary: {
        totalVaultNavUsd: portfolio
          ? Number(portfolio.totalPortfolioNavUsdFormatted).toFixed(2)
          : "0.00",
        totalEarningUsd: totalEarningUsd.toFixed(2),
        totalIdleUsd: totalIdleUsd.toFixed(2),
        totalEstMonthlyUsd: totalEstMonthlyUsd.toFixed(2),
        totalDebtTrss: stroopsToFixed(portfolio?.totalTrssDebt, 2),
        activeVaultCount: vaults.length,
        hasLockedCollateral,
        hasLowHealth,
      },
      vaults,
      activities,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "WALLET_PORTFOLIO_FAILED",
        message: err instanceof Error ? err.message : "Failed to load wallet portfolio",
      },
      { status: 502 }
    );
  }
}
