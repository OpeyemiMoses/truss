import type React from "react";
import {
  ArrowLeftRight,
  Clock,
  Coins,
  Layers,
  LayoutGrid,
} from "lucide-react";
import {
  DEPLOYED_TRUSS_TESTNET_CONTRACTS,
  VERIFIED_TESTNET_TOKENS,
} from "@truss/stellar";
import type { LiveTestnetOverview } from "@truss/stellar";
import type { ProtocolKey } from "@/components/brand/ProtocolIcons";
import type { OnChainOracleConsensus } from "@/lib/oracle-consensus";

export type LiveMarketSnapshot = LiveTestnetOverview & {
  oracleConsensus?: OnChainOracleConsensus;
};

export type AppTab = "overview" | "vaults" | "borrow" | "swap" | "activity";

export interface UserVaultItem {
  vaultId: string;
  name: string;
  symbol: string;
  navUsd: string;
  earningUsd: string;
  idleUsd: string;
  idleXlm: string;
  idleUsdc: string;
  hasIdleAssets: boolean;
  maxDriftPct: number;
  needsRebalance: boolean;
  estDailyUsd: string;
  estMonthlyUsd: string;
  estYearlyUsd: string;
  sharePriceUsd: string;
  estimatedApyPct: number | null;
  estimatedAprPct: number | null;
  unlockedShares: string;
  unlockedSharesRaw: string;
  lockedShares: string;
  lockedSharesRaw: string;
  debtTrss: string;
  debtTrssRaw?: string;
  borrowCapacityTrss: string;
  healthFactor: string | null;
  liquidatable: boolean;
  collateralEligible: boolean;
  supportsOperator?: boolean;
  operator?: {
    address: string;
    allowAllocationEdits: boolean;
    expiresAtLedger: number;
    active: boolean;
  } | null;
  positions: Array<{
    index: number;
    adapter: string;
    venue: string;
    assetId: string;
    protocolKey: ProtocolKey;
    protocol: string;
    asset: string;
    yieldSource: string;
    apyPct: number | null;
    aprPct: number | null;
    utilizationPct: number | null;
    weightPct: number;
    actualPct: number;
    driftPct: number;
    deployed: string;
    deployedRaw: string;
    deployedUsd: string;
  }>;
}

export interface UserActivityItem {
  id: string;
  title: string;
  detail: string;
  timestamp: string;
  txHash: string;
  successful: boolean;
  explorerUrl: string;
}

export interface WalletPortfolioResponse {
  address: string;
  funded: boolean;
  hasUsdcTrustline?: boolean;
  balances: { xlm: string; usdc: string; trss: string; trssRaw?: string };
  prices?: { xlmUsd: number; usdcUsd: number; ethUsd?: number; btcUsd?: number };
  riskParams?: {
    borrowRatePct: number;
    haircutPct: number;
    maxLtvPct: number;
    liquidationThresholdPct: number;
  };
  summary: {
    totalVaultNavUsd: string;
    totalEarningUsd?: string;
    totalIdleUsd?: string;
    totalEstMonthlyUsd?: string;
    totalDebtTrss: string;
    activeVaultCount: number;
    hasLockedCollateral: boolean;
    hasLowHealth: boolean;
  };
  vaults: UserVaultItem[];
  activities: UserActivityItem[];
}

export interface SwapQuoteData {
  amountIn: string;
  expectedAmountOut: string;
  minAmountOut: string;
  hopCount: number;
  path: string[];
  pathLabels: string[];
  priceImpactBps: number;
}

export const APP_TABS: Array<{
  id: AppTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "overview", label: "Overview", icon: LayoutGrid },
  { id: "vaults", label: "Vaults", icon: Layers },
  { id: "borrow", label: "Borrow", icon: Coins },
  { id: "swap", label: "Swap", icon: ArrowLeftRight },
  { id: "activity", label: "Activity", icon: Clock },
];

export const SWAP_ASSETS = [
  { key: "XLM", label: "XLM", id: VERIFIED_TESTNET_TOKENS.XLM.contractId },
  { key: "USDC", label: "USDC", id: VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId },
  { key: "TRSS", label: "TRSS", id: DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssToken },
] as const;

export const STRATEGY_PRESETS = [
  {
    name: "Balanced Multi-Venue",
    symbol: "tBAL",
    blendUsdc: 50,
    blendXlm: 30,
    blendWeth: 0,
    blendWbtc: 0,
    defindexXlm: 20,
    defindexUsdc: 0,
    summary:
      "50% Blend USDC + 30% Blend XLM + 20% DeFindex XLM. Balances stable USDC lending yield with native XLM growth and auto-compounding.",
  },
  {
    name: "Blue-Chip Multi-Asset",
    symbol: "tBLUE",
    blendUsdc: 0,
    blendXlm: 0,
    blendWeth: 40,
    blendWbtc: 30,
    defindexXlm: 0,
    defindexUsdc: 30,
    summary:
      "40% Blend wETH + 30% Blend wBTC + 30% DeFindex USDC. Auto-converts single-asset XLM or USDC deposits across BTC, ETH, and USDC yield pools.",
  },
  {
    name: "Collateral Yield",
    symbol: "tCOL",
    blendUsdc: 0,
    blendXlm: 60,
    blendWeth: 0,
    blendWbtc: 0,
    defindexXlm: 40,
    defindexUsdc: 0,
    summary:
      "60% Blend XLM + 40% DeFindex XLM. Stays 100% in native XLM across two instant-withdrawal venues, built for locking shares to borrow TRSS.",
  },
  {
    name: "Pure Blend Lending",
    symbol: "tLND",
    blendUsdc: 60,
    blendXlm: 40,
    blendWeth: 0,
    blendWbtc: 0,
    defindexXlm: 0,
    defindexUsdc: 0,
    summary:
      "60% Blend USDC + 40% Blend XLM. Concentrates strictly in Blend lending reserves for direct pool yield and deep instant liquidity.",
  },
] as const;

export function shortAddr(addr: string): string {
  return `${addr.slice(0, 5)}...${addr.slice(-4)}`;
}

export function formatStroops(raw: string | undefined, decimals = 2): string {
  if (!raw) return "0.00";
  const num = Number(raw) / 1e7;
  if (!Number.isFinite(num)) return "0.00";
  return num.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function formatRatePct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "--";
  const decimals = value >= 100 ? 1 : 2;
  return `${value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`;
}

export function formatCompactUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) return "--";
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  return `$${value.toFixed(0)}`;
}
