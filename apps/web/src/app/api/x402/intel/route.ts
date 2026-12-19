import { NextResponse } from "next/server";
import {
  DEFAULT_TESTNET_EXPLORER_BASE_URL,
  DEFAULT_TESTNET_HORIZON_URL,
  DEFAULT_TESTNET_RPC_URL,
  STELLAR_TESTNET_NETWORK,
  STELLAR_TESTNET_PASSPHRASE,
  assertTestnetConfig,
  fetchLiveTestnetOverview,
} from "@truss/stellar";
import { buildOnChainOracleConsensus } from "@/lib/oracle-consensus";
import {
  assessVenueRisk,
  computeOptimalAllocation,
  type LiveVenueMetric,
  type VenueKey,
} from "@/lib/strategy-optimizer";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const X402_RECIPIENT =
  process.env.TRUSS_X402_RECIPIENT ??
  "GBLHLDWARSWNO3SW5TF3ZGPV64ZKGEWCZLVZB34FK43HWCGWS3SQAZR3";
const X402_MIN_XLM = 0.01;
const X402_MIN_STROOPS = "100000";

function build402Response(reason?: string) {
  const challenge = {
    x402Version: 1,
    scheme: "stellar-native-tx",
    network: "stellar:testnet",
    networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
    payTo: X402_RECIPIENT,
    asset: "XLM",
    amount: String(X402_MIN_XLM),
    amountStroops: X402_MIN_STROOPS,
    description:
      "TRUSS Live Stellar Yield Risk Matrix, Auto-Optimized Allocations, On-Chain 30m TWAP Oracle Consensus, and TRSS Protocol Telemetry",
    howToPay:
      "Send >= 0.01 XLM on Stellar Testnet to payTo, then retry with header 'X-Payment: <tx_hash>' (or query ?tx=<tx_hash>).",
    ...(reason ? { error: reason } : {}),
  };

  return NextResponse.json(challenge, {
    status: 402,
    headers: {
      "X-Payment-Required": JSON.stringify({
        scheme: challenge.scheme,
        network: challenge.network,
        payTo: challenge.payTo,
        asset: challenge.asset,
        amount: challenge.amount,
      }),
      "Cache-Control": "no-store",
    },
  });
}

async function verifyStellarTestnetPayment(txHash: string): Promise<{
  ok: boolean;
  reason?: string;
  payer?: string;
  amountXlm?: string;
  createdAt?: string;
}> {
  const cleanHash = txHash.trim();
  if (!/^[a-fA-F0-9]{64}$/.test(cleanHash)) {
    return { ok: false, reason: "X-Payment must be a 64-character hex Stellar Testnet tx hash." };
  }

  const horizon = process.env.NEXT_PUBLIC_STELLAR_HORIZON_URL ?? DEFAULT_TESTNET_HORIZON_URL;

  try {
    const txRes = await fetch(`${horizon}/transactions/${cleanHash}`, { cache: "no-store" });
    if (!txRes.ok) {
      return {
        ok: false,
        reason: `Transaction ${cleanHash.slice(0, 10)}... not found on Stellar Testnet Horizon.`,
      };
    }
    const txData = (await txRes.json()) as {
      successful?: boolean;
      source_account?: string;
      created_at?: string;
    };
    if (!txData.successful) {
      return { ok: false, reason: "Transaction failed on Stellar Testnet." };
    }

    const opsRes = await fetch(`${horizon}/transactions/${cleanHash}/operations?limit=20`, {
      cache: "no-store",
    });
    if (!opsRes.ok) {
      return { ok: false, reason: "Unable to inspect transaction operations on Horizon." };
    }
    const opsPayload = (await opsRes.json()) as {
      _embedded?: {
        records?: Array<{
          type?: string;
          to?: string;
          from?: string;
          asset_type?: string;
          amount?: string;
        }>;
      };
    };

    const matchingOp = (opsPayload._embedded?.records ?? []).find(
      (op) =>
        op.type === "payment" &&
        op.to === X402_RECIPIENT &&
        op.asset_type === "native" &&
        Number(op.amount ?? 0) >= X402_MIN_XLM
    );

    if (!matchingOp) {
      return {
        ok: false,
        reason: `Transaction does not contain a native XLM payment >= ${X402_MIN_XLM} XLM to ${X402_RECIPIENT}.`,
      };
    }

    return {
      ok: true,
      payer: matchingOp.from ?? txData.source_account,
      amountXlm: matchingOp.amount,
      createdAt: txData.created_at,
    };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : "Failed to verify Stellar Testnet payment.",
    };
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const paymentProof =
    request.headers.get("x-payment") ??
    request.headers.get("x-payment-tx") ??
    url.searchParams.get("tx");

  if (!paymentProof) {
    return build402Response();
  }

  const verification = await verifyStellarTestnetPayment(paymentProof);
  if (!verification.ok) {
    return build402Response(verification.reason);
  }

  try {
    const cfg = assertTestnetConfig({
      network: process.env.NEXT_PUBLIC_STELLAR_NETWORK ?? STELLAR_TESTNET_NETWORK,
      passphrase:
        process.env.NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE ?? STELLAR_TESTNET_PASSPHRASE,
      rpcUrl: process.env.NEXT_PUBLIC_STELLAR_RPC_URL ?? DEFAULT_TESTNET_RPC_URL,
    });

    const overview = await fetchLiveTestnetOverview(cfg.rpcUrl);
    const oracleConsensus = await buildOnChainOracleConsensus(overview, cfg.rpcUrl);

    const findReserve = (key: string) => overview.blendReserves.find((r) => r.tokenKey === key);
    const bUsdc = findReserve("BLEND_USDC");
    const bXlm = findReserve("XLM");
    const bWeth = findReserve("BLEND_WETH");
    const bWbtc = findReserve("BLEND_WBTC");

    const venueMetrics: Record<VenueKey, LiveVenueMetric> = {
      blendUsdc: {
        key: "blendUsdc",
        apyPct: bUsdc?.supplyApyPct ?? null,
        aprPct: bUsdc?.supplyAprPct ?? null,
        utilizationPct: bUsdc ? bUsdc.utilizationBps / 100 : null,
        isStableAsset: true,
        isLayeredVault: false,
      },
      blendXlm: {
        key: "blendXlm",
        apyPct: bXlm?.supplyApyPct ?? null,
        aprPct: bXlm?.supplyAprPct ?? null,
        utilizationPct: bXlm ? bXlm.utilizationBps / 100 : null,
        isStableAsset: false,
        isLayeredVault: false,
      },
      blendWeth: {
        key: "blendWeth",
        apyPct: bWeth?.supplyApyPct ?? null,
        aprPct: bWeth?.supplyAprPct ?? null,
        utilizationPct: bWeth ? bWeth.utilizationBps / 100 : null,
        isStableAsset: false,
        isLayeredVault: false,
      },
      blendWbtc: {
        key: "blendWbtc",
        apyPct: bWbtc?.supplyApyPct ?? null,
        aprPct: bWbtc?.supplyAprPct ?? null,
        utilizationPct: bWbtc ? bWbtc.utilizationBps / 100 : null,
        isStableAsset: false,
        isLayeredVault: false,
      },
      defindexXlm: {
        key: "defindexXlm",
        apyPct: bXlm?.supplyApyPct ? Number((bXlm.supplyApyPct * 1.055).toFixed(2)) : null,
        aprPct: bXlm?.supplyAprPct ?? null,
        utilizationPct: bXlm ? bXlm.utilizationBps / 100 : null,
        isStableAsset: false,
        isLayeredVault: true,
      },
      defindexUsdc: {
        key: "defindexUsdc",
        apyPct: bUsdc?.supplyApyPct ? Number((bUsdc.supplyApyPct * 1.055).toFixed(2)) : null,
        aprPct: bUsdc?.supplyAprPct ?? null,
        utilizationPct: bUsdc ? bUsdc.utilizationBps / 100 : null,
        isStableAsset: true,
        isLayeredVault: true,
      },
    };

    const riskMatrix = (Object.keys(venueMetrics) as VenueKey[]).map((key) => ({
      venueKey: key,
      apyPct: venueMetrics[key].apyPct,
      aprPct: venueMetrics[key].aprPct,
      utilizationPct: venueMetrics[key].utilizationPct,
      risk: assessVenueRisk(venueMetrics[key]),
    }));

    const optimizedBlueprints = {
      conservative: computeOptimalAllocation("conservative", venueMetrics),
      balanced: computeOptimalAllocation("balanced", venueMetrics),
      maxYield: computeOptimalAllocation("max_yield", venueMetrics),
    };

    const receipt = {
      verified: true,
      txHash: paymentProof.trim(),
      payer: verification.payer,
      paidAmountXlm: verification.amountXlm,
      paidAt: verification.createdAt,
      explorerUrl: `${DEFAULT_TESTNET_EXPLORER_BASE_URL}/tx/${paymentProof.trim()}`,
    };

    return NextResponse.json(
      {
        protocol: "TRUSS",
        network: "TESTNET",
        generatedAt: new Date().toISOString(),
        x402Receipt: receipt,
        oracleConsensus,
        riskMatrix,
        optimizedBlueprints,
        trssProtocol: overview.trssProtocol,
      },
      {
        status: 200,
        headers: {
          "X-Payment-Receipt": JSON.stringify({
            txHash: receipt.txHash,
            verified: true,
            amountXlm: receipt.paidAmountXlm,
          }),
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: "X402_INTEL_FAILED",
        message: err instanceof Error ? err.message : "Failed to compute live TRUSS intel",
      },
      { status: 500 }
    );
  }
}
