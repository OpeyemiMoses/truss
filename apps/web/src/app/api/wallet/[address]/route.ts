import { NextResponse } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import {
  DEFAULT_TESTNET_HORIZON_URL,
  DEFAULT_TESTNET_RPC_URL,
  DEPLOYED_TRUSS_TESTNET_CONTRACTS,
  STELLAR_TESTNET_NETWORK,
  STELLAR_TESTNET_PASSPHRASE,
  VERIFIED_TESTNET_TOKENS,
  assertTestnetConfig,
  fetchLiveBlendReserves,
  fetchWalletPortfolio,
} from "@truss/stellar";

export const dynamic = "force-dynamic";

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

    // Retry Soroban RPC portfolio read + live Blend rates in parallel
    let portfolio = null;
    const [portfolioRes, blendReserves] = await Promise.all([
      funded
        ? withRetry(() => fetchWalletPortfolio(address, cfg.rpcUrl), 3).catch(() => null)
        : Promise.resolve(null),
      withRetry(() => fetchLiveBlendReserves(cfg.rpcUrl), 2).catch(() => []),
    ]);
    portfolio = portfolioRes;

    const reserveByAsset = new Map(blendReserves.map((r) => [r.assetContractId, r]));
    const xlmReserve = reserveByAsset.get(VERIFIED_TESTNET_TOKENS.XLM.contractId);

    const xlm = portfolio ? stroopsToFixed(portfolio.balances.xlm) : fallbackXlm;
    const usdcRaw = portfolio
      ? BigInt(portfolio.balances.blendUsdc ?? "0") + BigInt(portfolio.balances.circleUsdc ?? "0")
      : null;
    const usdc = usdcRaw !== null ? stroopsToFixed(usdcRaw.toString()) : fallbackUsdc;
    const trss = portfolio ? stroopsToFixed(portfolio.balances.trss) : "0.00";

    const vaults = (portfolio?.vaults ?? []).map((item) => {
      const lockedShares = BigInt(item.cdpPosition?.lockedShares ?? "0");
      const debtRaw = BigInt(item.cdpPosition?.totalDebt ?? "0");
      const hfRaw = Number(item.cdpPosition?.healthFactor1e7 ?? "0") / 1e7;

      const positions = item.vault.positions.map((p, index) => {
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
            // DeFindex XLM Vault runs Blend XLM strategy with daily auto-compounding
            const dailyApy = (Math.pow(1 + matchedReserve.supplyAprPct / 100 / 365, 365) - 1) * 100;
            apyPct = Number(dailyApy.toFixed(2));
          } else {
            apyPct = matchedReserve.supplyApyPct;
          }
        }

        const shortProtocol = isDefindex ? "DeFindex" : "Blend";
        const shortAsset =
          p.asset === VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId
            ? "USDC"
            : p.asset === VERIFIED_TESTNET_TOKENS.XLM.contractId
              ? "XLM"
              : p.assetLabel.split(" ")[0] || p.assetLabel;

        const yieldSource = isDefindex
          ? "Auto-compounded Blend XLM lending via DeFindex."
          : `Borrower interest paid on Blend V2 ${shortAsset} lending pool.`;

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
          deployed: stroopsToFixed(p.deployedAmount, 2),
          deployedRaw: p.deployedAmount,
        };
      });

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

      return {
        vaultId: item.vault.vaultContractId,
        name: item.vault.name,
        symbol: item.vault.symbol,
        navUsd: Number(item.vault.navUsdFormatted).toFixed(2),
        sharePriceUsd: Number(item.vault.sharePriceUsdFormatted).toFixed(4),
        estimatedApyPct,
        estimatedAprPct,
        unlockedShares: stroopsToFixed(item.ownerUnlockedShares, 4),
        unlockedSharesRaw: item.ownerUnlockedShares,
        lockedShares: stroopsToFixed(lockedShares.toString(), 4),
        lockedSharesRaw: lockedShares.toString(),
        debtTrss: stroopsToFixed(debtRaw.toString(), 2),
        borrowCapacityTrss: stroopsToFixed(item.cdpPosition?.borrowCapacityTrss, 2),
        healthFactor: debtRaw > 0n ? hfRaw.toFixed(2) : null,
        liquidatable: Boolean(item.cdpPosition?.liquidatable),
        collateralEligible: item.vault.isCollateralEligible,
        positions,
      };
    });

    const hasLockedCollateral = vaults.some((v) => BigInt(v.lockedSharesRaw) > 0n);
    const hasLowHealth = vaults.some(
      (v) => v.healthFactor !== null && Number(v.healthFactor) < 1.25
    );

    return NextResponse.json({
      address,
      funded,
      partial: funded && portfolio === null,
      balances: { xlm, usdc, trss },
      summary: {
        totalVaultNavUsd: portfolio
          ? Number(portfolio.totalPortfolioNavUsdFormatted).toFixed(2)
          : "0.00",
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
