"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  getAddress,
  getNetworkDetails,
  isConnected,
  requestAccess,
  signTransaction,
} from "@stellar/freighter-api";
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Coins,
  Layers,
  LayoutGrid,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  DEPLOYED_TRUSS_TESTNET_CONTRACTS,
  STELLAR_TESTNET_PASSPHRASE,
  VERIFIED_TESTNET_PROTOCOLS,
  VERIFIED_TESTNET_TOKENS,
  type LiveTestnetOverview,
} from "@truss/stellar";
import { TrussLockup, TrussMark } from "@/components/brand/TrussLogo";
import { ProtocolLogo, type ProtocolKey } from "@/components/brand/ProtocolIcons";
import { TrussMascot, type MascotState } from "@/components/brand/TrussMascot";
import { AnimatedNumber, RiseIn, WriteOnText } from "@/components/ui/MotionPrimitives";
import { formatFriendlyError } from "@/lib/format-error";

type AppTab = "overview" | "vaults" | "borrow" | "swap" | "activity";

interface UserVaultItem {
  vaultId: string;
  name: string;
  symbol: string;
  navUsd: string;
  sharePriceUsd: string;
  estimatedApyPct: number | null;
  estimatedAprPct: number | null;
  unlockedShares: string;
  unlockedSharesRaw: string;
  lockedShares: string;
  lockedSharesRaw: string;
  debtTrss: string;
  borrowCapacityTrss: string;
  healthFactor: string | null;
  liquidatable: boolean;
  collateralEligible: boolean;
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
    deployed: string;
    deployedRaw: string;
  }>;
}

interface UserActivityItem {
  id: string;
  title: string;
  detail: string;
  timestamp: string;
  txHash: string;
  successful: boolean;
  explorerUrl: string;
}

interface WalletPortfolioResponse {
  address: string;
  funded: boolean;
  balances: { xlm: string; usdc: string; trss: string };
  summary: {
    totalVaultNavUsd: string;
    totalDebtTrss: string;
    activeVaultCount: number;
    hasLockedCollateral: boolean;
    hasLowHealth: boolean;
  };
  vaults: UserVaultItem[];
  activities: UserActivityItem[];
}

interface SwapQuoteData {
  amountIn: string;
  expectedAmountOut: string;
  minAmountOut: string;
  hopCount: number;
  path: string[];
  pathLabels: string[];
  priceImpactBps: number;
}

const APP_TABS: Array<{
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

const SWAP_ASSETS = [
  { key: "XLM", label: "XLM", id: VERIFIED_TESTNET_TOKENS.XLM.contractId },
  { key: "USDC", label: "USDC", id: VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId },
  { key: "TRSS", label: "TRSS", id: DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssToken },
] as const;

const STRATEGY_PRESETS = [
  {
    name: "Balanced Multi-Venue",
    symbol: "tBAL",
    blendUsdc: 50,
    blendXlm: 30,
    defindexXlm: 20,
    summary:
      "50% Blend USDC + 30% Blend XLM + 20% DeFindex XLM. Balances stable USDC lending yield with native XLM growth and auto-compounding.",
  },
  {
    name: "Collateral Yield",
    symbol: "tCOL",
    blendUsdc: 0,
    blendXlm: 60,
    defindexXlm: 40,
    summary:
      "60% Blend XLM + 40% DeFindex XLM. Stays 100% in native XLM across two instant-withdrawal venues, built for locking shares to borrow TRSS.",
  },
  {
    name: "Pure Blend Lending",
    symbol: "tLND",
    blendUsdc: 60,
    blendXlm: 40,
    defindexXlm: 0,
    summary:
      "60% Blend USDC + 40% Blend XLM. Concentrates strictly in Blend lending reserves for direct pool yield and deep instant liquidity.",
  },
] as const;

function shortAddr(addr: string): string {
  return `${addr.slice(0, 5)}...${addr.slice(-4)}`;
}

function formatStroops(raw: string | undefined, decimals = 2): string {
  if (!raw) return "0.00";
  const num = Number(raw) / 1e7;
  if (!Number.isFinite(num)) return "0.00";
  return num.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

function formatRatePct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "--";
  const decimals = value >= 100 ? 1 : 2;
  return `${value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`;
}

export function TrussDashboard() {
  const [activeTab, setActiveTab] = useState<AppTab>("overview");
  const [marketData, setMarketData] = useState<LiveTestnetOverview | null>(null);
  const [refreshingMarkets, setRefreshingMarkets] = useState(false);

  // Connected user wallet state
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [portfolio, setPortfolio] = useState<WalletPortfolioResponse | null>(null);
  const [loadingPortfolio, setLoadingPortfolio] = useState(false);

  // Live transaction status driving reactive companion state
  const [txState, setTxState] = useState<"idle" | "busy" | "confirmed" | "error">("idle");
  const [txMessage, setTxMessage] = useState<string | null>(null);
  const [txExplorerUrl, setTxExplorerUrl] = useState<string | null>(null);

  // Vault builder state (direct percentage number inputs, no sliders)
  const [vaultName, setVaultName] = useState("Balanced Multi-Venue");
  const [vaultSymbol, setVaultSymbol] = useState("tBAL");
  const [selectedPresetSummary, setSelectedPresetSummary] = useState<string>(
    STRATEGY_PRESETS[0].summary
  );
  const [blendUsdcInput, setBlendUsdcInput] = useState("50");
  const [blendXlmInput, setBlendXlmInput] = useState("30");
  const [defindexXlmInput, setDefindexXlmInput] = useState("20");

  const blendUsdcPct = Math.max(0, Math.min(100, Number(blendUsdcInput) || 0));
  const blendXlmPct = Math.max(0, Math.min(100, Number(blendXlmInput) || 0));
  const defindexXlmPct = Math.max(0, Math.min(100, Number(defindexXlmInput) || 0));
  const totalAllocationPct = blendUsdcPct + blendXlmPct + defindexXlmPct;

  // Deposit / Redeem quick inputs
  const [depositVaultId, setDepositVaultId] = useState("");
  const [depositAmountXlm, setDepositAmountXlm] = useState("50");
  const [redeemSharesInput, setRedeemSharesInput] = useState("10");

  // Deployed Strategy Management editor state
  const [editingVaultId, setEditingVaultId] = useState<string | null>(null);
  const [editBlendUsdcInput, setEditBlendUsdcInput] = useState("50");
  const [editBlendXlmInput, setEditBlendXlmInput] = useState("30");
  const [editDefindexXlmInput, setEditDefindexXlmInput] = useState("20");

  const editBlendUsdcPct = Math.max(0, Math.min(100, Number(editBlendUsdcInput) || 0));
  const editBlendXlmPct = Math.max(0, Math.min(100, Number(editBlendXlmInput) || 0));
  const editDefindexXlmPct = Math.max(0, Math.min(100, Number(editDefindexXlmInput) || 0));
  const editTotalPct = editBlendUsdcPct + editBlendXlmPct + editDefindexXlmPct;

  // Live on-chain venue yield rates derived directly from Blend V2 & DeFindex Stellar Testnet pools
  const liveBlendUsdcReserve = marketData?.blendReserves.find((r) => r.tokenKey === "BLEND_USDC");
  const liveBlendXlmReserve = marketData?.blendReserves.find((r) => r.tokenKey === "XLM");
  const liveBlendUsdcApy = liveBlendUsdcReserve?.supplyApyPct ?? null;
  const liveBlendUsdcApr = liveBlendUsdcReserve?.supplyAprPct ?? null;
  const liveBlendUsdcUtil = liveBlendUsdcReserve
    ? Number((liveBlendUsdcReserve.utilizationBps / 100).toFixed(1))
    : null;
  const liveBlendXlmApy = liveBlendXlmReserve?.supplyApyPct ?? null;
  const liveBlendXlmApr = liveBlendXlmReserve?.supplyAprPct ?? null;
  const liveBlendXlmUtil = liveBlendXlmReserve
    ? Number((liveBlendXlmReserve.utilizationBps / 100).toFixed(1))
    : null;
  const liveDefindexXlmApy =
    liveBlendXlmApr !== null
      ? Number(((Math.pow(1 + liveBlendXlmApr / 100 / 365, 365) - 1) * 100).toFixed(2))
      : null;
  const liveDefindexXlmApr = liveBlendXlmApr;

  const computeBlendedRate = (
    usdcW: number,
    xlmW: number,
    defindexW: number,
    kind: "apy" | "apr"
  ): number | null => {
    const rUsdc = kind === "apy" ? liveBlendUsdcApy : liveBlendUsdcApr;
    const rXlm = kind === "apy" ? liveBlendXlmApy : liveBlendXlmApr;
    const rDef = kind === "apy" ? liveDefindexXlmApy : liveDefindexXlmApr;
    if (rUsdc === null || rXlm === null || rDef === null) return null;
    const total = usdcW + xlmW + defindexW;
    if (total <= 0) return 0;
    return Number(((usdcW * rUsdc + xlmW * rXlm + defindexW * rDef) / total).toFixed(2));
  };

  const composerProjectedApy = computeBlendedRate(
    blendUsdcPct,
    blendXlmPct,
    defindexXlmPct,
    "apy"
  );
  const composerProjectedApr = computeBlendedRate(
    blendUsdcPct,
    blendXlmPct,
    defindexXlmPct,
    "apr"
  );
  const editProjectedApy = computeBlendedRate(
    editBlendUsdcPct,
    editBlendXlmPct,
    editDefindexXlmPct,
    "apy"
  );

  // Borrow / Repay / Reserve Redeem state
  const [borrowVaultId, setBorrowVaultId] = useState("");
  const [borrowMode, setBorrowMode] = useState<"borrow" | "repay" | "reserve">("borrow");
  const [lockSharesInput, setLockSharesInput] = useState("10");
  const [trssAmountInput, setTrssAmountInput] = useState("5");
  const [reserveOutAsset, setReserveOutAsset] = useState<"XLM" | "USDC">("XLM");

  // Swap state
  const [swapInKey, setSwapInKey] = useState<"XLM" | "USDC" | "TRSS">("XLM");
  const [swapOutKey, setSwapOutKey] = useState<"XLM" | "USDC" | "TRSS">("USDC");
  const [swapAmount, setSwapAmount] = useState("10");
  const [swapQuote, setSwapQuote] = useState<SwapQuoteData | null>(null);
  const [quotingSwap, setQuotingSwap] = useState(false);

  const loadMarkets = useCallback(async () => {
    setRefreshingMarkets(true);
    try {
      const res = await fetch("/api/live-testnet", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as LiveTestnetOverview;
        if (data.network === "TESTNET") {
          setMarketData(data);
        }
      }
    } catch {
      // Keep previous market snapshot if transient network issue
    } finally {
      setRefreshingMarkets(false);
    }
  }, []);

  useEffect(() => {
    loadMarkets();
  }, [loadMarkets]);

  // Load strictly THIS connected user's portfolio & activity (keeps prior snapshot on transient retry)
  const loadUserPortfolio = useCallback(async (address: string) => {
    setLoadingPortfolio(true);
    try {
      const res = await fetch(`/api/wallet/${address}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Stellar Testnet is syncing. Click Sync to retry.");
      const data = (await res.json()) as WalletPortfolioResponse;
      setWalletError(null);
      setPortfolio(data);
      if (data.vaults.length > 0) {
        setDepositVaultId((prev) => prev || data.vaults[0].vaultId);
        setBorrowVaultId((prev) => prev || data.vaults[0].vaultId);
      }
    } catch (err) {
      setWalletError(formatFriendlyError(err));
    } finally {
      setLoadingPortfolio(false);
    }
  }, []);

  // Restore existing Freighter connection if already authorized on Testnet
  useEffect(() => {
    (async () => {
      try {
        const conn = await isConnected();
        if (!conn.isConnected) return;
        const net = await getNetworkDetails();
        if (net.networkPassphrase !== STELLAR_TESTNET_PASSPHRASE) return;
        const addr = await getAddress();
        if (addr.address) {
          setWalletAddress(addr.address);
          loadUserPortfolio(addr.address);
        }
      } catch {
        // Silent restore check
      }
    })();
  }, [loadUserPortfolio]);

  // Live Soroswap quote on Swap tab
  useEffect(() => {
    if (activeTab !== "swap") return;
    if (swapInKey === swapOutKey) {
      setSwapQuote(null);
      return;
    }
    const parsed = Number(swapAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setSwapQuote(null);
      return;
    }

    const tokenIn = SWAP_ASSETS.find((a) => a.key === swapInKey)?.id;
    const tokenOut = SWAP_ASSETS.find((a) => a.key === swapOutKey)?.id;
    if (!tokenIn || !tokenOut) return;

    const timer = setTimeout(async () => {
      setQuotingSwap(true);
      try {
        const raw = BigInt(Math.round(parsed * 1e7)).toString();
        const res = await fetch(
          `/api/swap-quote?tokenIn=${tokenIn}&tokenOut=${tokenOut}&amountIn=${raw}`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const q = (await res.json()) as SwapQuoteData;
          setSwapQuote(q);
        } else {
          setSwapQuote(null);
        }
      } catch {
        setSwapQuote(null);
      } finally {
        setQuotingSwap(false);
      }
    }, 320);

    return () => clearTimeout(timer);
  }, [activeTab, swapInKey, swapOutKey, swapAmount]);

  async function handleConnectWallet() {
    setWalletError(null);
    setTxMessage(null);
    try {
      const conn = await isConnected();
      if (!conn.isConnected) {
        setWalletError("Freighter wallet extension was not detected. Install Freighter to continue.");
        return;
      }
      const access = await requestAccess();
      if (access.error) {
        setWalletError(String(access.error));
        return;
      }
      const net = await getNetworkDetails();
      if (net.networkPassphrase !== STELLAR_TESTNET_PASSPHRASE) {
        setWalletError("Switch your Freighter wallet to Stellar Testnet and reconnect.");
        return;
      }
      const addr = await getAddress();
      if (!addr.address) {
        setWalletError("No Stellar account returned by Freighter.");
        return;
      }
      setWalletAddress(addr.address);
      await loadUserPortfolio(addr.address);
    } catch (err) {
      setWalletError(err instanceof Error ? err.message : "Failed to connect Freighter.");
    }
  }

  function handleDisconnectWallet() {
    setWalletAddress(null);
    setPortfolio(null);
    setWalletError(null);
    setTxState("idle");
    setTxMessage(null);
    setTxExplorerUrl(null);
  }

  async function handleFriendbotFund() {
    if (!walletAddress) return;
    setTxState("busy");
    setTxMessage("Requesting Testnet XLM for your account...");
    setTxExplorerUrl(null);
    try {
      const res = await fetch(`https://friendbot.stellar.org/?addr=${walletAddress}`);
      if (!res.ok) {
        throw new Error("Account may already be funded or Testnet faucet is busy.");
      }
      setTxState("confirmed");
      setTxMessage("Testnet XLM received. Your wallet is funded and ready.");
      await loadUserPortfolio(walletAddress);
    } catch (err) {
      setTxState("error");
      setTxMessage(err instanceof Error ? err.message : "Unable to fund account.");
    }
  }

  async function executeWalletAction(
    payload: Record<string, unknown>,
    pendingLabel: string,
    successLabel: string
  ) {
    if (!walletAddress) {
      setWalletError("Connect your Freighter wallet first.");
      return;
    }
    setTxState("busy");
    setTxMessage(pendingLabel);
    setTxExplorerUrl(null);
    setWalletError(null);

    try {
      const buildRes = await fetch("/api/tx/build", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const built = await buildRes.json();
      if (!buildRes.ok) {
        throw new Error(built.message || "Unable to prepare transaction.");
      }

      setTxMessage("Waiting for your approval in Freighter...");
      const signed = await signTransaction(built.unsignedXdr, {
        networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
        address: walletAddress,
      });
      if (signed.error || !signed.signedTxXdr) {
        throw new Error(signed.error || "Signature was cancelled in Freighter.");
      }

      setTxMessage("Confirming on Stellar...");
      const submitRes = await fetch("/api/tx/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signedXdr: signed.signedTxXdr }),
      });
      const submitted = await submitRes.json();
      if (!submitRes.ok || submitted.status !== "SUCCESS") {
        throw new Error(submitted.message || "Transaction did not confirm.");
      }

      setTxState("confirmed");
      setTxMessage(successLabel);
      setTxExplorerUrl(submitted.explorerUrl ?? null);
      await Promise.all([loadUserPortfolio(walletAddress), loadMarkets()]);
    } catch (err) {
      setTxState("error");
      setTxMessage(formatFriendlyError(err, String(payload.type ?? "")));
    }
  }

  async function handleCreateVault(e: React.FormEvent) {
    e.preventDefault();
    if (!walletAddress) return;
    if (totalAllocationPct !== 100) {
      setTxState("error");
      setTxMessage(`Allocations must total 100% (currently ${totalAllocationPct}%).`);
      return;
    }

    const allocations: Array<{
      adapter: string;
      venue: string;
      asset: string;
      targetBps: number;
    }> = [];
    if (blendUsdcPct > 0) {
      allocations.push({
        adapter: DEPLOYED_TRUSS_TESTNET_CONTRACTS.blendAdapter,
        venue: VERIFIED_TESTNET_PROTOCOLS.blend.testnetV2Pool,
        asset: VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId,
        targetBps: blendUsdcPct * 100,
      });
    }
    if (blendXlmPct > 0) {
      allocations.push({
        adapter: DEPLOYED_TRUSS_TESTNET_CONTRACTS.blendAdapter,
        venue: VERIFIED_TESTNET_PROTOCOLS.blend.testnetV2Pool,
        asset: VERIFIED_TESTNET_TOKENS.XLM.contractId,
        targetBps: blendXlmPct * 100,
      });
    }
    if (defindexXlmPct > 0) {
      allocations.push({
        adapter: DEPLOYED_TRUSS_TESTNET_CONTRACTS.defindexAdapter,
        venue: VERIFIED_TESTNET_PROTOCOLS.defindex.xlmVault,
        asset: VERIFIED_TESTNET_TOKENS.XLM.contractId,
        targetBps: defindexXlmPct * 100,
      });
    }

    await executeWalletAction(
      {
        type: "create_strategy_vault",
        sourceAddress: walletAddress,
        name: vaultName.trim() || "My TRUSS Vault",
        symbol: vaultSymbol.trim().toUpperCase() || "tSTRAT",
        baseAsset: VERIFIED_TESTNET_TOKENS.XLM.contractId,
        riskClass: 1,
        allocations,
      },
      "Preparing your personal strategy vault...",
      "Strategy vault created on Stellar."
    );
  }

  async function handleDeposit(vaultId: string) {
    if (!walletAddress) return;
    const amt = Number(depositAmountXlm);
    if (!Number.isFinite(amt) || amt <= 0) {
      setTxState("error");
      setTxMessage("Enter a valid deposit amount.");
      return;
    }
    await executeWalletAction(
      {
        type: "vault_deposit",
        sourceAddress: walletAddress,
        vaultId,
        asset: VERIFIED_TESTNET_TOKENS.XLM.contractId,
        amount: BigInt(Math.round(amt * 1e7)).toString(),
        minSharesOut: "1",
      },
      "Preparing deposit...",
      `Deposited ${amt} XLM into your vault.`
    );
  }

  async function handleRedeem(vault: UserVaultItem) {
    if (!walletAddress) return;
    const shares = Number(redeemSharesInput);
    const available = Number(vault.unlockedShares);
    if (!Number.isFinite(shares) || shares <= 0) {
      setTxState("error");
      setTxMessage("Enter a valid share amount to withdraw.");
      return;
    }
    if (available <= 0) {
      setTxState("error");
      setTxMessage("This vault has no free shares to withdraw yet. Deposit XLM first.");
      return;
    }
    if (shares > available) {
      setTxState("error");
      setTxMessage(
        `You can withdraw up to ${vault.unlockedShares} free shares from ${vault.name}.`
      );
      return;
    }
    await executeWalletAction(
      {
        type: "vault_redeem",
        sourceAddress: walletAddress,
        vaultId: vault.vaultId,
        shares: BigInt(Math.round(shares * 1e7)).toString(),
        outAsset: VERIFIED_TESTNET_TOKENS.XLM.contractId,
        minAmountOut: "1",
      },
      "Preparing atomic withdrawal...",
      `Withdrew ${shares} shares back to XLM.`
    );
  }

  function openVaultEditor(vault: UserVaultItem) {
    if (editingVaultId === vault.vaultId) {
      setEditingVaultId(null);
      return;
    }
    let bUsdc = 0;
    let bXlm = 0;
    let dXlm = 0;
    for (const p of vault.positions) {
      if (
        p.adapter === DEPLOYED_TRUSS_TESTNET_CONTRACTS.blendAdapter &&
        p.assetId === VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId
      ) {
        bUsdc += p.weightPct;
      } else if (
        p.adapter === DEPLOYED_TRUSS_TESTNET_CONTRACTS.blendAdapter &&
        p.assetId === VERIFIED_TESTNET_TOKENS.XLM.contractId
      ) {
        bXlm += p.weightPct;
      } else if (p.adapter === DEPLOYED_TRUSS_TESTNET_CONTRACTS.defindexAdapter) {
        dXlm += p.weightPct;
      }
    }
    if (bUsdc + bXlm + dXlm === 0) {
      bUsdc = 50;
      bXlm = 30;
      dXlm = 20;
    }
    setEditBlendUsdcInput(String(bUsdc));
    setEditBlendXlmInput(String(bXlm));
    setEditDefindexXlmInput(String(dXlm));
    setEditingVaultId(vault.vaultId);
  }

  async function handleUpdateVaultAllocations(vault: UserVaultItem) {
    if (!walletAddress) return;
    if (BigInt(vault.lockedSharesRaw) > 0n) {
      setTxState("error");
      setTxMessage(
        "Strategy weights cannot be edited while shares are locked as TRSS collateral."
      );
      return;
    }
    if (editTotalPct !== 100) {
      setTxState("error");
      setTxMessage(`Updated weights must total 100% (currently ${editTotalPct}%).`);
      return;
    }

    const allocations: Array<{
      adapter: string;
      venue: string;
      asset: string;
      targetBps: number;
    }> = [];
    if (editBlendUsdcPct > 0) {
      allocations.push({
        adapter: DEPLOYED_TRUSS_TESTNET_CONTRACTS.blendAdapter,
        venue: VERIFIED_TESTNET_PROTOCOLS.blend.testnetV2Pool,
        asset: VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId,
        targetBps: editBlendUsdcPct * 100,
      });
    }
    if (editBlendXlmPct > 0) {
      allocations.push({
        adapter: DEPLOYED_TRUSS_TESTNET_CONTRACTS.blendAdapter,
        venue: VERIFIED_TESTNET_PROTOCOLS.blend.testnetV2Pool,
        asset: VERIFIED_TESTNET_TOKENS.XLM.contractId,
        targetBps: editBlendXlmPct * 100,
      });
    }
    if (editDefindexXlmPct > 0) {
      allocations.push({
        adapter: DEPLOYED_TRUSS_TESTNET_CONTRACTS.defindexAdapter,
        venue: VERIFIED_TESTNET_PROTOCOLS.defindex.xlmVault,
        asset: VERIFIED_TESTNET_TOKENS.XLM.contractId,
        targetBps: editDefindexXlmPct * 100,
      });
    }

    await executeWalletAction(
      {
        type: "vault_set_allocations",
        sourceAddress: walletAddress,
        vaultId: vault.vaultId,
        allocations,
      },
      `Updating strategy weights for ${vault.name}...`,
      `Updated allocation weights on ${vault.name}.`
    );
    setEditingVaultId(null);
  }

  async function handleAllocateIdle(vault: UserVaultItem) {
    if (!walletAddress) return;
    await executeWalletAction(
      {
        type: "vault_allocate_idle",
        sourceAddress: walletAddress,
        vaultId: vault.vaultId,
        asset: VERIFIED_TESTNET_TOKENS.XLM.contractId,
        minOutBps: 9500,
      },
      `Deploying idle XLM in ${vault.name} into yield venues...`,
      `Allocated idle XLM across your configured venues in ${vault.name}.`
    );
  }

  async function handleUnwindVenue(vault: UserVaultItem, allocIndex: number, deployedRaw: string) {
    if (!walletAddress) return;
    if (BigInt(deployedRaw || "0") <= 0n) return;
    await executeWalletAction(
      {
        type: "vault_withdraw_from_venue",
        sourceAddress: walletAddress,
        vaultId: vault.vaultId,
        allocIndex,
        amount: deployedRaw,
      },
      `Pulling deployed liquidity back into ${vault.name}...`,
      `Unwound venue position back to idle balance in ${vault.name}.`
    );
  }

  async function handleDirectSwap() {
    if (!walletAddress || !swapQuote) return;
    await executeWalletAction(
      {
        type: "soroswap_direct_swap",
        sourceAddress: walletAddress,
        path: swapQuote.path,
        amountIn: swapQuote.amountIn,
        amountOutMin: swapQuote.minAmountOut,
      },
      `Swapping ${swapAmount} ${swapInKey} to ${swapOutKey} via Soroswap...`,
      `Swapped ${swapAmount} ${swapInKey} to ${swapOutKey} on Stellar.`
    );
  }

  async function handleBorrowAction(e: React.FormEvent) {
    e.preventDefault();
    if (!walletAddress) return;
    const sharesAmt = Number(lockSharesInput);
    const trssAmt = Number(trssAmountInput);

    if (borrowMode === "reserve") {
      if (!Number.isFinite(trssAmt) || trssAmt <= 0) return;
      await executeWalletAction(
        {
          type: "cdp_redeem_from_reserve",
          sourceAddress: walletAddress,
          trssAmount: BigInt(Math.round(trssAmt * 1e7)).toString(),
          outAsset:
            reserveOutAsset === "XLM"
              ? VERIFIED_TESTNET_TOKENS.XLM.contractId
              : VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId,
          minAmountOut: "1",
        },
        `Preparing ${trssAmt} TRSS reserve redemption...`,
        `Redeemed ${trssAmt} TRSS from the stability reserve.`
      );
      return;
    }

    if (!borrowVaultId || !Number.isFinite(sharesAmt) || !Number.isFinite(trssAmt)) return;

    if (borrowMode === "borrow") {
      await executeWalletAction(
        {
          type: "cdp_lock_and_borrow",
          sourceAddress: walletAddress,
          vaultId: borrowVaultId,
          shares: BigInt(Math.round(sharesAmt * 1e7)).toString(),
          trssAmount: BigInt(Math.round(trssAmt * 1e7)).toString(),
        },
        "Preparing collateral lock and TRSS borrow...",
        `Borrowed ${trssAmt} TRSS against your vault shares.`
      );
    } else {
      await executeWalletAction(
        {
          type: "cdp_repay_and_release",
          sourceAddress: walletAddress,
          vaultId: borrowVaultId,
          trssAmount: BigInt(Math.round(trssAmt * 1e7)).toString(),
          releaseShares: BigInt(Math.round(sharesAmt * 1e7)).toString(),
        },
        "Preparing TRSS repayment and collateral unlock...",
        `Repaid ${trssAmt} TRSS and unlocked your shares.`
      );
    }
  }

  // Derive live reactive Companion Mascot state directly from the user's real state
  const companionState: MascotState = (() => {
    if (walletError || txState === "error" || portfolio?.summary.hasLowHealth) return "alert";
    if (txState === "busy" || loadingPortfolio || quotingSwap) return "curious";
    if (txState === "confirmed") return "celebrate";
    if (!walletAddress) return "curious";
    if (!portfolio || portfolio.summary.activeVaultCount === 0) return "sleeping";
    if (portfolio.summary.hasLockedCollateral) return "locked";
    return "idle";
  })();

  const companionCaption = (() => {
    if (walletError) return walletError;
    if (txMessage) return txMessage;
    if (!walletAddress) {
      return "Connect your Freighter wallet to view your personal balances, vaults, and activity.";
    }
    if (portfolio && !portfolio.funded) {
      return "This Stellar Testnet account has no balance yet. Fund it with Testnet XLM to begin.";
    }
    if (portfolio && portfolio.summary.hasLowHealth) {
      return "One of your collateral positions is approaching its safety threshold. Consider repaying TRSS.";
    }
    if (portfolio && portfolio.summary.activeVaultCount === 0) {
      return "Your account is connected. Create your first yield vault whenever you are ready.";
    }
    if (portfolio?.summary.hasLockedCollateral) {
      return "Your locked vault shares are protected and continuing to earn yield while backing TRSS.";
    }
    return "Your vaults are active and synced with live Stellar balances.";
  })();

  return (
    <div className="relative h-screen w-full overflow-hidden bg-[#F4F5F8] text-[#090A0D]">
      {/* ====================================================================
          TRANSPARENT FIXED STICKY NAVBAR (CENTERED APP NAVIGATION)
         ==================================================================== */}
      <header className="fixed top-0 inset-x-0 z-50 bg-transparent pointer-events-none">
        <div className="max-w-6xl mx-auto px-6 sm:px-8 h-[82px] grid grid-cols-[1fr_auto_1fr] items-center">
          {/* Left: Official TRUSS Lockup back to Landing Page */}
          <div className="flex items-center pointer-events-auto">
            <Link href="/" className="inline-flex items-center" aria-label="Back to TRUSS Home">
              <TrussLockup
                markSize={25}
                wordmarkHeight={17}
                surface="light"
                cutColor="#F4F5F8"
              />
            </Link>
          </div>

          {/* Center: Dashboard Navigation (No Transparency Page, Black Underline) */}
          <nav
            aria-label="App navigation"
            className="hidden md:flex items-center justify-center gap-7 pointer-events-auto"
          >
            {APP_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-active={active ? "true" : "false"}
                  onClick={() => setActiveTab(tab.id)}
                  className={`truss-underline py-1 text-[13.5px] font-medium transition-colors ${
                    active ? "text-[#090A0D] font-semibold" : "text-[#525560] hover:text-[#090A0D]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right: Softly Squared Wallet Action */}
          <div className="flex items-center justify-end pointer-events-auto">
            {walletAddress ? (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => loadUserPortfolio(walletAddress)}
                  className="truss-btn-secondary px-1.5 py-1.5 text-[12.5px] font-mono font-semibold text-[#090A0D]"
                  title="Refresh your balances"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>{shortAddr(walletAddress)}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDisconnectWallet}
                  aria-label="Disconnect wallet"
                  className="truss-underline py-1 text-[#646875] hover:text-[#090A0D]"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleConnectWallet}
                className="truss-btn-primary inline-flex items-center gap-2 bg-[#090A0D] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#1E2028]"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>Connect Wallet</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ====================================================================
          MASKED SCROLL VIEWPORT (ELEMENTS SCROLLING UP FADE TO 0 OPACITY)
         ==================================================================== */}
      <div className="truss-scroll-viewport">
        <main className="max-w-6xl mx-auto px-6 sm:px-8 pt-[110px] pb-24 space-y-8">
          {/* Mobile Tab Bar */}
          <div className="flex md:hidden items-center justify-center gap-5 overflow-x-auto pb-2 border-b border-black/[0.06]">
            {APP_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-active={active ? "true" : "false"}
                  onClick={() => setActiveTab(tab.id)}
                  className={`truss-underline py-1.5 text-[13px] font-medium shrink-0 ${
                    active ? "text-[#090A0D] font-semibold" : "text-[#525560]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* ================================================================
              OBSIDIAN HERO ACCOUNT SUMMARY + REACTIVE COMPANION
             ================================================================ */}
          <section className="rounded-[24px] bg-[#090A0D] text-white p-7 sm:p-9 shadow-[0_24px_54px_-24px_rgba(9,10,13,0.45)]">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
              <div className="space-y-6 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-2.5 text-[12px] uppercase tracking-[0.16em] text-[#8E93A2]">
                    <TrussMark size={16} surface="dark" />
                    <span>{walletAddress ? "Your Account Summary" : "TRUSS Workspace"}</span>
                  </div>
                  <div className="flex items-center gap-5">
                    <button
                      type="button"
                      onClick={() => {
                        loadMarkets();
                        if (walletAddress) loadUserPortfolio(walletAddress);
                      }}
                      className="truss-underline text-[12px] font-medium text-white/75 hover:text-white"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${refreshingMarkets ? "animate-spin" : ""}`}
                      />
                      <span>Sync</span>
                    </button>
                  </div>
                </div>

                {/* User Metrics Grid (Strictly User-Owned Data with Counter Animation & Skeletons) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
                  {[
                    {
                      label: "Your Vault Value",
                      num: walletAddress ? Number(portfolio?.summary.totalVaultNavUsd ?? 0) : 0,
                      prefix: "$",
                    },
                    {
                      label: "Wallet XLM",
                      num: walletAddress ? Number(portfolio?.balances.xlm ?? 0) : 0,
                      prefix: "",
                    },
                    {
                      label: "Wallet TRSS",
                      num: walletAddress ? Number(portfolio?.balances.trss ?? 0) : 0,
                      prefix: "",
                    },
                    {
                      label: "Borrowed TRSS",
                      num: walletAddress ? Number(portfolio?.summary.totalDebtTrss ?? 0) : 0,
                      prefix: "",
                    },
                  ].map((m) => (
                    <div key={m.label}>
                      <div className="text-[12px] text-[#8E93A2]">{m.label}</div>
                      {walletAddress && loadingPortfolio && !portfolio ? (
                        <div className="mt-2 h-8 w-28 rounded-lg bg-white/15 animate-pulse" />
                      ) : (
                        <div className="mt-1 text-[26px] sm:text-[30px] font-extrabold font-mono tracking-tight">
                          <AnimatedNumber value={m.num} decimals={2} prefix={m.prefix} />
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Companion Status Bar + Quick Action Links */}
                <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5 text-[13px] text-[#D0D4DE]">
                    {companionState === "alert" ? (
                      <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0" />
                    ) : companionState === "celebrate" ? (
                      <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
                    ) : (
                      <ShieldCheck className="w-4 h-4 text-white/70 shrink-0" />
                    )}
                    <WriteOnText text={companionCaption} speedMs={14} startDelayMs={20} />
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    {txExplorerUrl && (
                      <a
                        href={txExplorerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="truss-btn-secondary py-1 text-[12.5px] font-semibold text-white"
                      >
                        <span>View receipt</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                    )}
                    {walletAddress && portfolio && !portfolio.funded && (
                      <button
                        type="button"
                        onClick={handleFriendbotFund}
                        className="truss-btn-primary bg-white text-[#090A0D] px-4 py-1.5 text-[12.5px] font-semibold hover:bg-[#E7E9EF]"
                      >
                        Fund Testnet XLM
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Reactive Companion Mascot */}
              <div className="flex flex-col items-center justify-center shrink-0 lg:pl-6 lg:border-l border-white/10">
                <TrussMascot
                  state={companionState}
                  tone={companionState === "locked" ? "titanium" : "silver"}
                  size={134}
                  onDarkBg
                />
              </div>
            </div>
          </section>

          {/* ================================================================
              TAB 1: OVERVIEW (LIVE MARKETS + TRSS PROTOCOL + YOUR POSITION)
             ================================================================ */}
          {activeTab === "overview" && (
            <div className="space-y-8">
              {/* Live Asset Prices */}
              <section className="grid grid-cols-2 lg:grid-cols-4 gap-5">
                {(marketData?.oracles ?? []).map((q, idx) => (
                  <RiseIn key={q.symbol} delayMs={idx * 70}>
                    <div className="truss-card-light rounded-[20px] p-5 space-y-2">
                      <div className="flex items-center justify-between text-[12px] text-[#646875]">
                        <span className="font-medium">{q.symbol} / USD</span>
                        <TrendingUp className="w-3.5 h-3.5 text-[#090A0D]" />
                      </div>
                      <div className="text-[24px] font-extrabold font-mono tracking-tight text-[#090A0D]">
                        <AnimatedNumber
                          value={Number(q.priceUsd)}
                          decimals={q.symbol === "XLM" ? 4 : 2}
                          prefix="$"
                        />
                      </div>
                      <div className="text-[11.5px] text-[#767A87]">Live market rate</div>
                    </div>
                  </RiseIn>
                ))}
                {!marketData &&
                  ["XLM", "USDC", "BTC", "ETH"].map((sym) => (
                    <div key={sym} className="truss-card-light rounded-[20px] p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="h-3.5 w-16 rounded bg-black/[0.08] animate-pulse" />
                        <div className="h-3.5 w-3.5 rounded bg-black/[0.08] animate-pulse" />
                      </div>
                      <div className="h-7 w-24 rounded-md bg-black/[0.1] animate-pulse" />
                      <div className="h-3 w-20 rounded bg-black/[0.06] animate-pulse" />
                    </div>
                  ))}
              </section>

              {/* Two-Column Live Yield Venues + TRSS Liquidity Overview */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left: Live Blend Yield Markets */}
                <div className="lg:col-span-7 truss-card-light rounded-[22px] p-7 space-y-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Layers className="w-4 h-4 text-[#090A0D]" />
                      <h2 className="text-[16px] font-bold text-[#090A0D]">
                        Live Stellar Yield Markets
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("vaults")}
                      className="truss-btn-secondary py-0.5 text-[12.5px] font-semibold text-[#090A0D]"
                    >
                      <span>Create Vault</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[13px]">
                      <thead>
                        <tr className="border-b border-black/[0.07] text-[11px] uppercase tracking-wider text-[#767A87]">
                          <th className="pb-3 pr-3 font-medium">Venue &amp; Yield Source</th>
                          <th className="pb-3 pl-4 font-medium text-right whitespace-nowrap">
                            Supply APY
                          </th>
                          <th className="pb-3 pl-4 font-medium text-right whitespace-nowrap">
                            Util.
                          </th>
                          <th className="pb-3 pl-4 font-medium text-right whitespace-nowrap">
                            Collateral
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/[0.05]">
                        {!marketData &&
                          [0, 1, 2, 3].map((idx) => (
                            <tr key={idx}>
                              <td className="py-3.5 pr-3">
                                <div className="flex items-center gap-3">
                                  <div className="h-7 w-7 rounded-[8px] bg-black/[0.08] animate-pulse" />
                                  <div className="space-y-1.5">
                                    <div className="h-3.5 w-28 rounded bg-black/[0.08] animate-pulse" />
                                    <div className="h-3 w-40 rounded bg-black/[0.06] animate-pulse" />
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 pl-4 text-right">
                                <div className="ml-auto h-4 w-16 rounded bg-black/[0.08] animate-pulse" />
                              </td>
                              <td className="py-3.5 pl-4 text-right">
                                <div className="ml-auto h-4 w-14 rounded bg-black/[0.06] animate-pulse" />
                              </td>
                              <td className="py-3.5 pl-4 text-right">
                                <div className="ml-auto h-4 w-10 rounded bg-black/[0.06] animate-pulse" />
                              </td>
                            </tr>
                          ))}
                        {(marketData?.blendReserves ?? []).map((r) => (
                          <tr key={r.tokenKey} className="hover:bg-[#FAFAFC]">
                            <td className="py-3.5 pr-3">
                              <div className="flex items-center gap-3">
                                <ProtocolLogo protocol="blend" size={28} />
                                <div>
                                  <div className="font-bold text-[#090A0D]">
                                    Blend Lending · {r.symbol}
                                  </div>
                                  <div className="text-[11.5px] text-[#767A87]">
                                    Borrower interest on Blend V2 {r.symbol} pool
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 pl-4 text-right font-mono whitespace-nowrap">
                              <div className="font-bold text-[#090A0D]">
                                {formatRatePct(r.supplyApyPct)}
                              </div>
                              <div className="text-[11px] text-[#767A87]">
                                {formatRatePct(r.supplyAprPct)} APR
                              </div>
                            </td>
                            <td className="py-3.5 pl-4 text-right font-mono font-semibold text-[#090A0D] whitespace-nowrap">
                              <AnimatedNumber
                                value={r.utilizationBps / 100}
                                decimals={1}
                                suffix="%"
                              />
                            </td>
                            <td className="py-3.5 pl-4 text-right font-mono text-[#525560] whitespace-nowrap">
                              {(r.collateralFactorBps / 100).toFixed(0)}%
                            </td>
                          </tr>
                        ))}
                        {marketData && (
                          <tr className="hover:bg-[#FAFAFC]">
                            <td className="py-3.5 pr-3">
                              <div className="flex items-center gap-3">
                                <ProtocolLogo protocol="defindex" size={28} />
                                <div>
                                  <div className="font-bold text-[#090A0D]">
                                    DeFindex Vault · XLM
                                  </div>
                                  <div className="text-[11.5px] text-[#767A87]">
                                    Auto-compounded Blend XLM yield strategy
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 pl-4 text-right font-mono whitespace-nowrap">
                              <div className="font-bold text-[#090A0D]">
                                {formatRatePct(liveDefindexXlmApy)}
                              </div>
                              <div className="text-[11px] text-[#767A87]">
                                {formatRatePct(liveDefindexXlmApr)} base APR
                              </div>
                            </td>
                            <td className="py-3.5 pl-4 text-right font-mono font-semibold text-[#090A0D] whitespace-nowrap">
                              Active
                            </td>
                            <td className="py-3.5 pl-4 text-right font-mono text-[#525560] whitespace-nowrap">
                              Instant
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Right: Live TRSS Liquidity & Stability Reserves */}
                <div className="lg:col-span-5 truss-card-light rounded-[22px] p-7 space-y-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Coins className="w-4 h-4 text-[#090A0D]" />
                      <h2 className="text-[16px] font-bold text-[#090A0D]">
                        TRSS Liquidity &amp; Reserves
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("borrow")}
                      className="truss-btn-secondary py-0.5 text-[12.5px] font-semibold text-[#090A0D]"
                    >
                      <span>Borrow</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3.5">
                    {[
                      {
                        label: "TRSS Supply",
                        num: Number(marketData?.trssProtocol?.trssTotalSupply ?? 0) / 1e7,
                      },
                      {
                        label: "Total Debt",
                        num: Number(marketData?.trssProtocol?.totalDebt ?? 0) / 1e7,
                      },
                      {
                        label: "Reserve XLM",
                        num: Number(marketData?.trssProtocol?.reserveXlmBalance ?? 0) / 1e7,
                      },
                      {
                        label: "Reserve USDC",
                        num: Number(marketData?.trssProtocol?.reserveBlendUsdcBalance ?? 0) / 1e7,
                      },
                    ].map((tile) => (
                      <div
                        key={tile.label}
                        className="rounded-xl bg-[#F8F9FB] border border-black/[0.06] p-4"
                      >
                        <div className="text-[11.5px] text-[#767A87]">{tile.label}</div>
                        {!marketData ? (
                          <div className="mt-2 h-6 w-20 rounded bg-black/[0.09] animate-pulse" />
                        ) : (
                          <div className="mt-1 text-[18px] font-bold font-mono text-[#090A0D]">
                            <AnimatedNumber value={tile.num} decimals={2} />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {(marketData?.trssProtocol?.pegMarkets ?? []).length > 0 && (
                    <div className="pt-3 border-t border-black/[0.06] space-y-2.5">
                      <div className="text-[11.5px] uppercase tracking-wider text-[#767A87]">
                        Secondary Pool Prices
                      </div>
                      {marketData!.trssProtocol!.pegMarkets.map((mkt) => (
                        <div
                          key={mkt.pairContractId}
                          className="flex items-center justify-between text-[13px]"
                        >
                          <span className="font-medium text-[#525560]">
                            TRSS / {mkt.quoteSymbol}
                          </span>
                          <span className="font-mono font-bold text-[#090A0D]">
                            ${mkt.spotPriceUsd}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* ================================================================
              TAB 2: VAULTS (YOUR OWNED VAULTS + STRATEGY BUILDER)
             ================================================================ */}
          {activeTab === "vaults" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
              {/* Left: Your Owned Vaults Only */}
              <div className="lg:col-span-7 space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-[20px] font-bold text-[#090A0D]">Your Strategy Vaults</h2>
                  {walletAddress && (
                    <button
                      type="button"
                      onClick={() => loadUserPortfolio(walletAddress)}
                      className="truss-btn-secondary py-1 text-[12.5px] font-medium text-[#525560] hover:text-[#090A0D]"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Refresh</span>
                    </button>
                  )}
                </div>

                {!walletAddress ? (
                  <div className="truss-card-light rounded-[22px] p-10 text-center flex flex-col items-center space-y-4">
                    <TrussMascot state="curious" tone="obsidian" size={116} />
                    <div className="space-y-1.5">
                      <h3 className="text-[17px] font-bold text-[#090A0D]">Wallet not connected</h3>
                      <p className="text-[13.5px] text-[#646875] max-w-sm">
                        Connect Freighter to manage your personal vaults or create a new yield
                        strategy.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleConnectWallet}
                      className="truss-btn-primary inline-flex items-center gap-2 bg-[#090A0D] px-5 py-2.5 text-[13px] font-semibold text-white"
                    >
                      <Wallet className="w-4 h-4" />
                      <span>Connect Wallet</span>
                    </button>
                  </div>
                ) : loadingPortfolio && !portfolio ? (
                  <div className="space-y-4">
                    {[0, 1].map((idx) => (
                      <div key={idx} className="truss-card-light rounded-[22px] p-6 space-y-5">
                        <div className="flex items-start justify-between">
                          <div className="space-y-2">
                            <div className="h-5 w-40 rounded bg-black/[0.09] animate-pulse" />
                            <div className="h-3.5 w-28 rounded bg-black/[0.06] animate-pulse" />
                          </div>
                          <div className="h-7 w-20 rounded bg-black/[0.09] animate-pulse" />
                        </div>
                        <div className="grid grid-cols-3 gap-3 rounded-xl bg-[#F8F9FB] p-4">
                          <div className="h-9 rounded bg-black/[0.07] animate-pulse" />
                          <div className="h-9 rounded bg-black/[0.07] animate-pulse" />
                          <div className="h-9 rounded bg-black/[0.07] animate-pulse" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (portfolio?.vaults.length ?? 0) === 0 ? (
                  <div className="truss-card-light rounded-[22px] p-10 text-center flex flex-col items-center space-y-4">
                    <TrussMascot state="sleeping" tone="titanium" size={120} />
                    <div className="space-y-1.5">
                      <h3 className="text-[17px] font-bold text-[#090A0D]">No vaults yet</h3>
                      <p className="text-[13.5px] text-[#646875] max-w-sm">
                        Use the composer on the right to deploy your first personal multi-venue
                        vault.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {portfolio!.vaults.map((v) => (
                      <div key={v.vaultId} className="truss-card-light rounded-[22px] p-6 space-y-5">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div>
                            <div className="text-[16px] font-bold text-[#090A0D]">{v.name}</div>
                            <div className="text-[12.5px] text-[#646875]">
                              {v.symbol} · Share price ${v.sharePriceUsd}
                            </div>
                          </div>
                          <div className="flex items-start gap-6 text-right">
                            <div>
                              <div className="text-[11px] uppercase tracking-wider text-[#767A87]">
                                Live Est. APY
                              </div>
                              <div className="text-[20px] font-extrabold font-mono text-[#090A0D]">
                                {formatRatePct(v.estimatedApyPct)}
                              </div>
                              {v.estimatedAprPct !== null && (
                                <div className="text-[11px] font-mono text-[#767A87]">
                                  {formatRatePct(v.estimatedAprPct)} APR
                                </div>
                              )}
                            </div>
                            <div>
                              <div className="text-[11px] uppercase tracking-wider text-[#767A87]">
                                Vault Value
                              </div>
                              <div className="text-[22px] font-extrabold font-mono text-[#090A0D]">
                                <AnimatedNumber value={Number(v.navUsd)} decimals={2} prefix="$" />
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-3 rounded-xl bg-[#F8F9FB] border border-black/[0.06] p-4 text-[12.5px]">
                          <div>
                            <div className="text-[#767A87]">Free Shares</div>
                            <div className="mt-0.5 font-mono font-bold text-[#090A0D]">
                              {v.unlockedShares}
                            </div>
                          </div>
                          <div>
                            <div className="text-[#767A87]">Locked Collateral</div>
                            <div className="mt-0.5 font-mono font-bold text-[#090A0D]">
                              {v.lockedShares}
                            </div>
                          </div>
                          <div>
                            <div className="text-[#767A87]">Borrowed TRSS</div>
                            <div className="mt-0.5 font-mono font-bold text-[#090A0D]">
                              {v.debtTrss}
                            </div>
                          </div>
                        </div>

                        {/* Deposit & Withdraw Controls with Max buttons */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          <div className="flex items-center gap-2">
                            <div className="relative flex items-center flex-1">
                              <input
                                type="number"
                                min="1"
                                step="1"
                                value={depositVaultId === v.vaultId ? depositAmountXlm : "50"}
                                onChange={(e) => {
                                  setDepositVaultId(v.vaultId);
                                  setDepositAmountXlm(e.target.value);
                                }}
                                className="w-full rounded-[10px] border border-black/[0.12] bg-white pl-3 pr-12 py-2 text-[13px] font-mono text-[#090A0D] focus:border-[#090A0D] focus:outline-none"
                                placeholder="XLM"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const maxXlm = Math.max(
                                    0,
                                    Number(portfolio?.balances.xlm ?? 0) - 2
                                  );
                                  setDepositVaultId(v.vaultId);
                                  setDepositAmountXlm(maxXlm.toFixed(2));
                                }}
                                className="absolute right-2.5 text-[10.5px] font-mono font-bold uppercase text-[#525560] hover:text-[#090A0D]"
                              >
                                Max
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeposit(v.vaultId)}
                              className="truss-btn-primary inline-flex items-center gap-1.5 bg-[#090A0D] px-4 py-2 text-[12.5px] font-semibold text-white shrink-0"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Deposit</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-2">
                            <div className="relative flex items-center flex-1">
                              <input
                                type="number"
                                min="0.1"
                                step="0.5"
                                value={redeemSharesInput}
                                onChange={(e) => setRedeemSharesInput(e.target.value)}
                                className="w-full rounded-[10px] border border-black/[0.12] bg-white pl-3 pr-12 py-2 text-[13px] font-mono text-[#090A0D] focus:border-[#090A0D] focus:outline-none"
                                placeholder="Shares"
                              />
                              <button
                                type="button"
                                onClick={() => setRedeemSharesInput(v.unlockedShares)}
                                disabled={Number(v.unlockedShares) <= 0}
                                className="absolute right-2.5 text-[10.5px] font-mono font-bold uppercase text-[#525560] hover:text-[#090A0D] disabled:opacity-35"
                              >
                                Max
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRedeem(v)}
                              disabled={Number(v.unlockedShares) <= 0 || txState === "busy"}
                              className="truss-btn-secondary py-1.5 px-2 text-[12.5px] font-semibold text-[#090A0D] disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                            >
                              <span>Withdraw</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Current Venue Allocations + Deploy / Manage Strategy Actions */}
                        <div className="pt-4 border-t border-black/[0.06] space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11.5px] uppercase tracking-wider text-[#767A87]">
                              Strategy Allocations
                            </span>
                            <div className="flex items-center gap-4">
                              <button
                                type="button"
                                onClick={() => handleAllocateIdle(v)}
                                disabled={txState === "busy"}
                                className="truss-underline text-[12px] font-semibold text-[#090A0D] disabled:opacity-40"
                              >
                                <Layers className="w-3.5 h-3.5" />
                                <span>Allocate Idle</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openVaultEditor(v)}
                                className="truss-underline text-[12px] font-semibold text-[#090A0D]"
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                                <span>
                                  {editingVaultId === v.vaultId ? "Close Editor" : "Manage Strategy"}
                                </span>
                              </button>
                            </div>
                          </div>

                          <div className="space-y-2">
                            {v.positions.map((p) => (
                              <div
                                key={`${v.vaultId}-${p.index}`}
                                className="rounded-xl bg-[#FAFAFC] border border-black/[0.05] px-3.5 py-3 flex flex-wrap items-center justify-between gap-3 text-[12px]"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <ProtocolLogo protocol={p.protocolKey} size={28} />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-semibold text-[#090A0D]">
                                        {p.protocol}
                                      </span>
                                      <span className="text-[#767A87]">· {p.asset}</span>
                                    </div>
                                    <div className="text-[11px] text-[#767A87] truncate">
                                      {p.yieldSource}
                                      {p.utilizationPct !== null
                                        ? ` (${p.utilizationPct}% util)`
                                        : ""}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-3.5 shrink-0 font-mono">
                                  <div className="text-right">
                                    <div className="font-bold text-[#090A0D]">
                                      {formatRatePct(p.apyPct)} APY
                                    </div>
                                    <div className="text-[10.5px] text-[#767A87]">
                                      {p.weightPct}% weight · {p.deployed} deployed
                                    </div>
                                  </div>
                                  {BigInt(p.deployedRaw || "0") > 0n && (
                                    <button
                                      type="button"
                                      onClick={() => handleUnwindVenue(v, p.index, p.deployedRaw)}
                                      disabled={txState === "busy"}
                                      className="truss-underline text-[11px] font-sans font-semibold text-[#090A0D] disabled:opacity-40"
                                    >
                                      Unwind
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>

                          {/* Inline Deployed Strategy Weight Editor */}
                          {editingVaultId === v.vaultId && (
                            <div className="mt-3 rounded-xl bg-[#F4F5F8] border border-black/[0.08] p-4 space-y-4">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                                <div>
                                  <span className="font-bold text-[#090A0D]">
                                    Edit Strategy Weights
                                  </span>
                                  {editProjectedApy !== null && (
                                    <span className="ml-2.5 font-mono text-[11.5px] text-[#525560]">
                                      Projected: {formatRatePct(editProjectedApy)} APY
                                    </span>
                                  )}
                                </div>
                                <span
                                  className={`font-mono font-bold ${
                                    editTotalPct === 100 ? "text-[#090A0D]" : "text-[#DC2626]"
                                  }`}
                                >
                                  Total: {editTotalPct}% / 100%
                                </span>
                              </div>

                              {BigInt(v.lockedSharesRaw) > 0n && (
                                <p className="text-[12px] text-[#B45309]">
                                  Weights are protected while vault shares back active TRSS debt.
                                  Repay and unlock shares first to update this strategy.
                                </p>
                              )}

                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                {[
                                  {
                                    label: "Blend USDC %",
                                    val: editBlendUsdcInput,
                                    set: setEditBlendUsdcInput,
                                    fill: () =>
                                      setEditBlendUsdcInput(
                                        String(
                                          Math.max(0, 100 - editBlendXlmPct - editDefindexXlmPct)
                                        )
                                      ),
                                  },
                                  {
                                    label: "Blend XLM %",
                                    val: editBlendXlmInput,
                                    set: setEditBlendXlmInput,
                                    fill: () =>
                                      setEditBlendXlmInput(
                                        String(
                                          Math.max(0, 100 - editBlendUsdcPct - editDefindexXlmPct)
                                        )
                                      ),
                                  },
                                  {
                                    label: "DeFindex XLM %",
                                    val: editDefindexXlmInput,
                                    set: setEditDefindexXlmInput,
                                    fill: () =>
                                      setEditDefindexXlmInput(
                                        String(Math.max(0, 100 - editBlendUsdcPct - editBlendXlmPct))
                                      ),
                                  },
                                ].map((f) => (
                                  <label key={f.label} className="space-y-1 text-[11.5px]">
                                    <div className="flex justify-between text-[#525560]">
                                      <span>{f.label}</span>
                                      <button
                                        type="button"
                                        onClick={f.fill}
                                        className="font-mono font-bold uppercase text-[#090A0D]"
                                      >
                                        Max
                                      </button>
                                    </div>
                                    <input
                                      type="number"
                                      min={0}
                                      max={100}
                                      step={1}
                                      value={f.val}
                                      onChange={(e) => f.set(e.target.value)}
                                      disabled={BigInt(v.lockedSharesRaw) > 0n}
                                      className="w-full rounded-[10px] border border-black/[0.12] bg-white px-3 py-1.5 text-right text-[13px] font-mono font-bold text-[#090A0D] disabled:opacity-45 focus:border-[#090A0D] focus:outline-none"
                                    />
                                  </label>
                                ))}
                              </div>

                              <div className="flex items-center justify-end gap-4">
                                <button
                                  type="button"
                                  onClick={() => setEditingVaultId(null)}
                                  className="truss-underline text-[12px] font-medium text-[#525560]"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateVaultAllocations(v)}
                                  disabled={
                                    BigInt(v.lockedSharesRaw) > 0n ||
                                    editTotalPct !== 100 ||
                                    txState === "busy"
                                  }
                                  className="truss-btn-primary bg-[#090A0D] text-white px-4 py-2 text-[12.5px] font-semibold disabled:opacity-40"
                                >
                                  Save Strategy Weights
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Right: Strategy Composer Card */}
              <div className="lg:col-span-5">
                <form
                  onSubmit={handleCreateVault}
                  className="truss-card-light rounded-[22px] p-7 space-y-6"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <SlidersHorizontal className="w-4 h-4 text-[#090A0D]" />
                      <h3 className="text-[17px] font-bold text-[#090A0D]">
                        Create Strategy Vault
                      </h3>
                    </div>
                  </div>

                  {/* Live Projected Blended APY Summary Strip */}
                  <div className="rounded-xl bg-[#090A0D] text-white px-4 py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-[#9CA1B0]">
                        Projected Strategy APY
                      </div>
                      <div className="text-[11.5px] text-[#9CA1B0] mt-0.5">
                        Live weighted rate from Stellar yield pools
                      </div>
                    </div>
                    <div className="text-right font-mono shrink-0">
                      {!marketData ? (
                        <div className="h-6 w-20 rounded bg-white/15 animate-pulse ml-auto" />
                      ) : (
                        <>
                          <div className="text-[22px] font-extrabold leading-tight">
                            {formatRatePct(composerProjectedApy)}
                          </div>
                          <div className="text-[11px] text-[#9CA1B0]">
                            {formatRatePct(composerProjectedApr)} base APR
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Quick Strategy Presets with Live APY & Explanation */}
                  <div className="space-y-3 border-b border-black/[0.06] pb-4">
                    <div className="flex flex-wrap items-center gap-4 text-[12px]">
                      {STRATEGY_PRESETS.map((preset) => {
                        const presetApy = computeBlendedRate(
                          preset.blendUsdc,
                          preset.blendXlm,
                          preset.defindexXlm,
                          "apy"
                        );
                        return (
                          <button
                            key={preset.symbol}
                            type="button"
                            data-active={vaultSymbol === preset.symbol ? "true" : "false"}
                            onClick={() => {
                              setVaultName(preset.name);
                              setVaultSymbol(preset.symbol);
                              setBlendUsdcInput(String(preset.blendUsdc));
                              setBlendXlmInput(String(preset.blendXlm));
                              setDefindexXlmInput(String(preset.defindexXlm));
                              setSelectedPresetSummary(preset.summary);
                            }}
                            className={`truss-underline py-0.5 font-semibold ${
                              vaultSymbol === preset.symbol
                                ? "text-[#090A0D]"
                                : "text-[#525560] hover:text-[#090A0D]"
                            }`}
                          >
                            <span>{preset.name}</span>
                            {presetApy !== null && (
                              <span className="font-mono text-[11px] text-[#767A87]">
                                ({formatRatePct(presetApy)})
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[12px] leading-relaxed text-[#646875]">
                      {selectedPresetSummary}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1.5 text-[12px] font-medium text-[#525560]">
                      <span>Vault Name</span>
                      <input
                        type="text"
                        value={vaultName}
                        onChange={(e) => setVaultName(e.target.value)}
                        className="w-full rounded-[10px] border border-black/[0.12] bg-[#FAFAFC] px-3.5 py-2.5 text-[13px] text-[#090A0D] focus:border-[#090A0D] focus:bg-white focus:outline-none"
                      />
                    </label>
                    <label className="space-y-1.5 text-[12px] font-medium text-[#525560]">
                      <span>Symbol</span>
                      <input
                        type="text"
                        maxLength={8}
                        value={vaultSymbol}
                        onChange={(e) => setVaultSymbol(e.target.value)}
                        className="w-full rounded-[10px] border border-black/[0.12] bg-[#FAFAFC] px-3.5 py-2.5 text-[13px] font-mono text-[#090A0D] focus:border-[#090A0D] focus:bg-white focus:outline-none"
                      />
                    </label>
                  </div>

                  {/* Visual Monochrome Allocation Bar */}
                  <div className="space-y-2">
                    <div className="h-2.5 w-full rounded-md bg-[#E8EBF2] overflow-hidden flex">
                      <div
                        style={{
                          width: `${Math.min(100, blendUsdcPct)}%`,
                        }}
                        className="bg-[#090A0D] transition-all"
                      />
                      <div
                        style={{
                          width: `${Math.min(100 - Math.min(100, blendUsdcPct), blendXlmPct)}%`,
                        }}
                        className="bg-[#525560] transition-all"
                      />
                      <div
                        style={{
                          width: `${Math.max(
                            0,
                            Math.min(
                              100 - Math.min(100, blendUsdcPct + blendXlmPct),
                              defindexXlmPct
                            )
                          )}%`,
                        }}
                        className="bg-[#A0A4B0] transition-all"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11.5px] font-mono">
                      <span className="text-[#767A87]">Target Allocation Total</span>
                      <span
                        className={
                          totalAllocationPct === 100
                            ? "font-bold text-[#090A0D]"
                            : "font-bold text-[#DC2626]"
                        }
                      >
                        {totalAllocationPct}% / 100%
                      </span>
                    </div>
                  </div>

                  {/* Direct Percentage Number Text Inputs with Live APY, Yield Source & Protocol Logos */}
                  <div className="space-y-3">
                    {[
                      {
                        label: "Blend USDC Lending",
                        protocolKey: "blend" as ProtocolKey,
                        apy: liveBlendUsdcApy,
                        hint:
                          liveBlendUsdcUtil !== null
                            ? `Borrower interest on Blend V2 USDC pool (${liveBlendUsdcUtil}% util)`
                            : "Borrower interest on Blend V2 USDC lending pool",
                        value: blendUsdcInput,
                        onChange: (v: string) => {
                          setBlendUsdcInput(v);
                          setSelectedPresetSummary(
                            "Custom allocation split across your chosen Stellar yield venues."
                          );
                        },
                        onFillRemaining: () => {
                          const rem = Math.max(0, 100 - blendXlmPct - defindexXlmPct);
                          setBlendUsdcInput(String(rem));
                        },
                      },
                      {
                        label: "Blend XLM Lending",
                        protocolKey: "blend" as ProtocolKey,
                        apy: liveBlendXlmApy,
                        hint:
                          liveBlendXlmUtil !== null
                            ? `Borrower interest on Blend V2 XLM pool (${liveBlendXlmUtil}% util)`
                            : "Borrower interest on Blend V2 XLM lending pool",
                        value: blendXlmInput,
                        onChange: (v: string) => {
                          setBlendXlmInput(v);
                          setSelectedPresetSummary(
                            "Custom allocation split across your chosen Stellar yield venues."
                          );
                        },
                        onFillRemaining: () => {
                          const rem = Math.max(0, 100 - blendUsdcPct - defindexXlmPct);
                          setBlendXlmInput(String(rem));
                        },
                      },
                      {
                        label: "DeFindex Auto-Compound XLM",
                        protocolKey: "defindex" as ProtocolKey,
                        apy: liveDefindexXlmApy,
                        hint: "Auto-compounded Blend XLM lending via DeFindex Vault",
                        value: defindexXlmInput,
                        onChange: (v: string) => {
                          setDefindexXlmInput(v);
                          setSelectedPresetSummary(
                            "Custom allocation split across your chosen Stellar yield venues."
                          );
                        },
                        onFillRemaining: () => {
                          const rem = Math.max(0, 100 - blendUsdcPct - blendXlmPct);
                          setDefindexXlmInput(String(rem));
                        },
                      },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="rounded-xl bg-[#F8F9FB] border border-black/[0.06] px-3.5 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <ProtocolLogo
                            protocol={row.protocolKey}
                            size={30}
                            className="mt-0.5"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[12.5px] font-semibold text-[#090A0D]">
                                {row.label}
                              </span>
                              <span className="text-[11px] font-mono font-bold text-[#090A0D]">
                                {formatRatePct(row.apy)} APY
                              </span>
                            </div>
                            <div className="text-[11px] text-[#767A87] leading-snug">
                              {row.hint}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={row.onFillRemaining}
                            className="text-[10.5px] font-mono font-bold uppercase text-[#646875] hover:text-[#090A0D]"
                            title="Fill remaining percentage to reach 100%"
                          >
                            Max
                          </button>
                          <div className="relative flex items-center">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step={1}
                              value={row.value}
                              onChange={(e) => row.onChange(e.target.value)}
                              className="w-20 rounded-[10px] border border-black/[0.12] bg-white pl-3 pr-7 py-1.5 text-right text-[13px] font-mono font-bold text-[#090A0D] focus:border-[#090A0D] focus:outline-none"
                            />
                            <span className="pointer-events-none absolute right-2.5 text-[12px] font-mono text-[#767A87]">
                              %
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="submit"
                    disabled={!walletAddress || txState === "busy" || totalAllocationPct !== 100}
                    className="truss-btn-primary w-full inline-flex items-center justify-center gap-2 bg-[#090A0D] px-5 py-3 text-[13.5px] font-semibold text-white hover:bg-[#1E2028] disabled:opacity-45"
                  >
                    <Plus className="w-4 h-4" />
                    <span>
                      {!walletAddress
                        ? "Connect Wallet First"
                        : totalAllocationPct !== 100
                          ? `Adjust Weights to 100% (${totalAllocationPct}%)`
                          : "Create Strategy Vault"}
                    </span>
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* ================================================================
              TAB 3: BORROW TRSS / REPAY / STABILITY RESERVE REDEEM
             ================================================================ */}
          {activeTab === "borrow" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
              <div className="lg:col-span-6 space-y-5">
                <h2 className="text-[20px] font-bold text-[#090A0D]">Your Collateral Positions</h2>
                {!walletAddress || (portfolio?.vaults.length ?? 0) === 0 ? (
                  <div className="truss-card-light rounded-[22px] p-10 text-center flex flex-col items-center space-y-4">
                    <TrussMascot
                      state={walletAddress ? "sleeping" : "curious"}
                      tone="obsidian"
                      size={118}
                    />
                    <div className="space-y-1.5">
                      <h3 className="text-[17px] font-bold text-[#090A0D]">
                        {walletAddress ? "No eligible vaults yet" : "Connect wallet to borrow TRSS"}
                      </h3>
                      <p className="text-[13.5px] text-[#646875] max-w-sm">
                        {walletAddress
                          ? "Create and fund a strategy vault first, then lock its shares here to borrow TRSS."
                          : "Your collateral positions and TRSS debt appear here once connected."}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {portfolio!.vaults.map((v) => (
                      <div key={v.vaultId} className="truss-card-light rounded-[22px] p-6 space-y-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-[15.5px] font-bold text-[#090A0D]">{v.name}</div>
                            <div className="text-[12px] text-[#646875]">
                              Locked: {v.lockedShares} shares
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-[11px] text-[#767A87]">Health Factor</div>
                            <div className="text-[18px] font-bold font-mono text-[#090A0D]">
                              {v.healthFactor ? `${v.healthFactor}x` : "No Debt"}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between pt-3 border-t border-black/[0.06] text-[13px]">
                          <span className="text-[#646875]">Active Debt</span>
                          <span className="font-mono font-bold text-[#090A0D]">
                            {v.debtTrss} TRSS
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-6">
                <form
                  onSubmit={handleBorrowAction}
                  className="truss-card-light rounded-[22px] p-7 space-y-6"
                >
                  <div className="flex flex-wrap items-center gap-6 border-b border-black/[0.07] pb-3">
                    <button
                      type="button"
                      data-active={borrowMode === "borrow" ? "true" : "false"}
                      onClick={() => setBorrowMode("borrow")}
                      className={`truss-underline pb-1 text-[13.5px] font-bold ${
                        borrowMode === "borrow" ? "text-[#090A0D]" : "text-[#767A87]"
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Borrow</span>
                    </button>
                    <button
                      type="button"
                      data-active={borrowMode === "repay" ? "true" : "false"}
                      onClick={() => setBorrowMode("repay")}
                      className={`truss-underline pb-1 text-[13.5px] font-bold ${
                        borrowMode === "repay" ? "text-[#090A0D]" : "text-[#767A87]"
                      }`}
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Repay &amp; Unlock</span>
                    </button>
                    <button
                      type="button"
                      data-active={borrowMode === "reserve" ? "true" : "false"}
                      onClick={() => setBorrowMode("reserve")}
                      className={`truss-underline pb-1 text-[13.5px] font-bold ${
                        borrowMode === "reserve" ? "text-[#090A0D]" : "text-[#767A87]"
                      }`}
                    >
                      <Coins className="w-3.5 h-3.5" />
                      <span>Redeem Reserve</span>
                    </button>
                  </div>

                  {borrowMode === "reserve" ? (
                    <div className="space-y-4">
                      <p className="text-[13px] text-[#646875]">
                        Burn TRSS directly against the stability reserve to receive XLM or USDC at
                        current market rates.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <label className="space-y-1.5 text-[12.5px] font-medium text-[#525560]">
                          <div className="flex items-center justify-between">
                            <span>TRSS Amount</span>
                            <button
                              type="button"
                              onClick={() => setTrssAmountInput(portfolio?.balances.trss ?? "0")}
                              className="text-[10.5px] font-mono font-bold uppercase text-[#525560] hover:text-[#090A0D]"
                            >
                              Max
                            </button>
                          </div>
                          <input
                            type="number"
                            min="0.1"
                            step="0.5"
                            value={trssAmountInput}
                            onChange={(e) => setTrssAmountInput(e.target.value)}
                            className="w-full rounded-[10px] border border-black/[0.12] bg-[#FAFAFC] px-3.5 py-2.5 text-[13.5px] font-mono text-[#090A0D] focus:border-[#090A0D] focus:bg-white focus:outline-none"
                          />
                        </label>
                        <label className="space-y-1.5 text-[12.5px] font-medium text-[#525560]">
                          <span>Receive Asset</span>
                          <select
                            value={reserveOutAsset}
                            onChange={(e) => setReserveOutAsset(e.target.value as "XLM" | "USDC")}
                            className="w-full rounded-[10px] border border-black/[0.12] bg-[#FAFAFC] px-3.5 py-2.5 text-[13.5px] font-semibold text-[#090A0D] focus:border-[#090A0D] focus:bg-white focus:outline-none"
                          >
                            <option value="XLM">XLM</option>
                            <option value="USDC">USDC</option>
                          </select>
                        </label>
                      </div>
                    </div>
                  ) : (
                    <>
                      <label className="block space-y-1.5 text-[12.5px] font-medium text-[#525560]">
                        <span>Select Vault</span>
                        <select
                          value={borrowVaultId}
                          onChange={(e) => setBorrowVaultId(e.target.value)}
                          className="w-full rounded-[10px] border border-black/[0.12] bg-[#FAFAFC] px-3.5 py-2.5 text-[13.5px] text-[#090A0D] focus:border-[#090A0D] focus:bg-white focus:outline-none"
                        >
                          {(portfolio?.vaults ?? []).length === 0 && (
                            <option value="">No owned vaults available</option>
                          )}
                          {(portfolio?.vaults ?? []).map((v) => (
                            <option key={v.vaultId} value={v.vaultId}>
                              {v.name} ({v.unlockedShares} free / {v.lockedShares} locked)
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <label className="space-y-1.5 text-[12.5px] font-medium text-[#525560]">
                          <div className="flex items-center justify-between">
                            <span>
                              {borrowMode === "borrow" ? "Shares to Lock" : "Shares to Unlock"}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const selected = portfolio?.vaults.find(
                                  (v) => v.vaultId === borrowVaultId
                                );
                                if (!selected) return;
                                setLockSharesInput(
                                  borrowMode === "borrow"
                                    ? selected.unlockedShares
                                    : selected.lockedShares
                                );
                              }}
                              className="text-[10.5px] font-mono font-bold uppercase text-[#525560] hover:text-[#090A0D]"
                            >
                              Max
                            </button>
                          </div>
                          <input
                            type="number"
                            min="0"
                            step="0.1"
                            value={lockSharesInput}
                            onChange={(e) => setLockSharesInput(e.target.value)}
                            className="w-full rounded-[10px] border border-black/[0.12] bg-[#FAFAFC] px-3.5 py-2.5 text-[13.5px] font-mono text-[#090A0D] focus:border-[#090A0D] focus:bg-white focus:outline-none"
                          />
                        </label>
                        <label className="space-y-1.5 text-[12.5px] font-medium text-[#525560]">
                          <div className="flex items-center justify-between">
                            <span>
                              {borrowMode === "borrow" ? "TRSS to Borrow" : "TRSS to Repay"}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const selected = portfolio?.vaults.find(
                                  (v) => v.vaultId === borrowVaultId
                                );
                                if (!selected) return;
                                if (borrowMode === "borrow") {
                                  const sharesTotal =
                                    Number(selected.lockedShares) +
                                    (Number(lockSharesInput) || 0);
                                  const safeTrss = Math.max(
                                    0,
                                    sharesTotal * Number(selected.sharePriceUsd) * 0.55 -
                                      Number(selected.debtTrss)
                                  );
                                  setTrssAmountInput(safeTrss.toFixed(2));
                                } else {
                                  const maxRepay = Math.min(
                                    Number(portfolio?.balances.trss ?? 0),
                                    Number(selected.debtTrss)
                                  );
                                  setTrssAmountInput(maxRepay.toFixed(2));
                                }
                              }}
                              className="text-[10.5px] font-mono font-bold uppercase text-[#525560] hover:text-[#090A0D]"
                            >
                              Max
                            </button>
                          </div>
                          <input
                            type="number"
                            min="0"
                            step="0.1"
                            value={trssAmountInput}
                            onChange={(e) => setTrssAmountInput(e.target.value)}
                            className="w-full rounded-[10px] border border-black/[0.12] bg-[#FAFAFC] px-3.5 py-2.5 text-[13.5px] font-mono text-[#090A0D] focus:border-[#090A0D] focus:bg-white focus:outline-none"
                          />
                        </label>
                      </div>
                    </>
                  )}

                  <button
                    type="submit"
                    disabled={
                      !walletAddress ||
                      txState === "busy" ||
                      (borrowMode !== "reserve" && !borrowVaultId)
                    }
                    className="truss-btn-primary w-full inline-flex items-center justify-center gap-2 bg-[#090A0D] px-5 py-3 text-[13.5px] font-semibold text-white hover:bg-[#1E2028] disabled:opacity-45"
                  >
                    <span>
                      {borrowMode === "borrow"
                        ? "Lock Collateral & Borrow TRSS"
                        : borrowMode === "repay"
                          ? "Repay & Release Shares"
                          : `Redeem TRSS for ${reserveOutAsset}`}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* ================================================================
              TAB 4: SWAP + LIVE LIQUIDITY POOLS
             ================================================================ */}
          {activeTab === "swap" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
              <div className="lg:col-span-6">
                <div className="truss-card-light rounded-[24px] p-7 sm:p-8 space-y-6">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <ArrowLeftRight className="w-4 h-4 text-[#090A0D]" />
                      <h2 className="text-[18px] font-bold text-[#090A0D]">Swap Assets</h2>
                    </div>
                    <div className="flex items-center gap-2 text-[12px] text-[#646875]">
                      <ProtocolLogo protocol="soroswap" size={22} />
                      <span>Live Soroswap Routing</span>
                    </div>
                  </div>

                  {/* Input Asset with Max button */}
                  <div className="rounded-2xl bg-[#F8F9FB] border border-black/[0.07] p-5 space-y-2.5">
                    <div className="flex justify-between items-center text-[12px] text-[#646875]">
                      <span>You pay</span>
                      {walletAddress && (
                        <div className="flex items-center gap-2.5 font-mono">
                          <span>
                            Balance:{" "}
                            {swapInKey === "XLM"
                              ? portfolio?.balances.xlm
                              : swapInKey === "USDC"
                                ? portfolio?.balances.usdc
                                : portfolio?.balances.trss}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const rawBal =
                                swapInKey === "XLM"
                                  ? Math.max(0, Number(portfolio?.balances.xlm ?? 0) - 2)
                                  : Number(
                                      swapInKey === "USDC"
                                        ? portfolio?.balances.usdc ?? 0
                                        : portfolio?.balances.trss ?? 0
                                    );
                              setSwapAmount(rawBal.toFixed(2));
                            }}
                            className="text-[10.5px] font-bold uppercase text-[#090A0D] truss-underline"
                          >
                            Max
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={swapAmount}
                        onChange={(e) => setSwapAmount(e.target.value)}
                        className="w-full bg-transparent text-[26px] font-bold font-mono text-[#090A0D] focus:outline-none"
                      />
                      <select
                        value={swapInKey}
                        onChange={(e) => setSwapInKey(e.target.value as "XLM" | "USDC" | "TRSS")}
                        className="rounded-[10px] border border-black/[0.12] bg-white px-3.5 py-2 text-[13px] font-bold text-[#090A0D]"
                      >
                        {SWAP_ASSETS.map((a) => (
                          <option key={a.key} value={a.key}>
                            {a.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Flip Button */}
                  <div className="flex justify-center -my-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSwapInKey(swapOutKey);
                        setSwapOutKey(swapInKey);
                      }}
                      aria-label="Flip swap direction"
                      className="h-9 w-9 rounded-[10px] border border-black/[0.12] bg-white flex items-center justify-center text-[#090A0D] hover:border-[#090A0D] transition-colors"
                    >
                      <ArrowDownUp className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Output Asset */}
                  <div className="rounded-2xl bg-[#F8F9FB] border border-black/[0.07] p-5 space-y-2.5">
                    <div className="text-[12px] text-[#646875]">Estimated receive</div>
                    <div className="flex items-center justify-between gap-3">
                      {quotingSwap ? (
                        <div className="h-8 w-32 rounded-lg bg-black/[0.09] animate-pulse" />
                      ) : (
                        <div className="text-[26px] font-bold font-mono text-[#090A0D]">
                          {swapQuote
                            ? (Number(swapQuote.expectedAmountOut) / 1e7).toFixed(4)
                            : "0.0000"}
                        </div>
                      )}
                      <select
                        value={swapOutKey}
                        onChange={(e) => setSwapOutKey(e.target.value as "XLM" | "USDC" | "TRSS")}
                        className="rounded-[10px] border border-black/[0.12] bg-white px-3.5 py-2 text-[13px] font-bold text-[#090A0D]"
                      >
                        {SWAP_ASSETS.map((a) => (
                          <option key={a.key} value={a.key}>
                            {a.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {swapQuote && (
                    <div className="rounded-xl bg-[#FAFAFC] border border-black/[0.06] p-4 space-y-2 text-[12.5px]">
                      <div className="flex justify-between">
                        <span className="text-[#646875]">Best Route</span>
                        <span className="font-medium text-[#090A0D]">
                          {swapQuote.hopCount === 1
                            ? "Direct Pool"
                            : `${swapQuote.hopCount}-Hop Route`}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#646875]">Minimum Received</span>
                        <span className="font-mono font-semibold text-[#090A0D]">
                          {(Number(swapQuote.minAmountOut) / 1e7).toFixed(4)} {swapOutKey}
                        </span>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={walletAddress ? handleDirectSwap : handleConnectWallet}
                    disabled={
                      walletAddress
                        ? !swapQuote || quotingSwap || txState === "busy" || swapInKey === swapOutKey
                        : false
                    }
                    className="truss-btn-primary w-full inline-flex items-center justify-center gap-2 bg-[#090A0D] px-5 py-3 text-[13.5px] font-semibold text-white hover:bg-[#1E2028] disabled:opacity-45"
                  >
                    <ArrowLeftRight className="w-4 h-4" />
                    <span>
                      {!walletAddress
                        ? "Connect Wallet to Swap"
                        : swapInKey === swapOutKey
                          ? "Select two different assets"
                          : !swapQuote
                            ? "Enter amount to quote"
                            : `Swap ${swapAmount} ${swapInKey} for ${swapOutKey}`}
                    </span>
                  </button>
                </div>
              </div>

              {/* Right: Live Soroswap Liquidity Pools */}
              <div className="lg:col-span-6 truss-card-light rounded-[24px] p-7 space-y-5">
                <div className="flex items-center gap-2.5">
                  <TrendingUp className="w-4 h-4 text-[#090A0D]" />
                  <h3 className="text-[16px] font-bold text-[#090A0D]">Live Liquidity Pools</h3>
                </div>
                <div className="space-y-3">
                  {!marketData &&
                    [0, 1, 2, 3].map((idx) => (
                      <div
                        key={idx}
                        className="rounded-xl bg-[#F8F9FB] border border-black/[0.06] p-4 flex items-center justify-between"
                      >
                        <div className="space-y-2">
                          <div className="h-4 w-28 rounded bg-black/[0.08] animate-pulse" />
                          <div className="h-3 w-40 rounded bg-black/[0.06] animate-pulse" />
                        </div>
                        <div className="h-5 w-16 rounded bg-black/[0.08] animate-pulse" />
                      </div>
                    ))}
                  {(marketData?.trssProtocol?.pegMarkets ?? []).map((mkt) => (
                    <div
                      key={mkt.pairContractId}
                      className="rounded-xl bg-[#F8F9FB] border border-black/[0.06] p-4 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3">
                        <ProtocolLogo protocol="soroswap" size={28} />
                        <div>
                          <div className="text-[14px] font-bold text-[#090A0D]">
                            TRSS / {mkt.quoteSymbol}
                          </div>
                          <div className="text-[12px] text-[#646875] font-mono">
                            {formatStroops(mkt.trssReserve, 1)} TRSS ·{" "}
                            {formatStroops(mkt.quoteReserve, 1)} {mkt.quoteSymbol}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] text-[#767A87]">Spot Price</div>
                        <div className="text-[16px] font-bold font-mono text-[#090A0D]">
                          ${mkt.spotPriceUsd}
                        </div>
                      </div>
                    </div>
                  ))}
                  {(marketData?.soroswapPairs ?? []).map((pair) => (
                    <div
                      key={pair.pairContractId}
                      className="rounded-xl bg-[#F8F9FB] border border-black/[0.06] p-4 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3">
                        <ProtocolLogo protocol="soroswap" size={28} />
                        <div>
                          <div className="text-[14px] font-bold text-[#090A0D]">{pair.label}</div>
                          <div className="text-[12px] text-[#646875]">
                            Soroswap AMM liquidity pool
                          </div>
                        </div>
                      </div>
                      <div className="text-right text-[12px] font-mono text-[#525560]">
                        {formatStroops(pair.reserve0, 0)} / {formatStroops(pair.reserve1, 0)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              TAB 5: ACTIVITY (STRICTLY CONNECTED USER'S OWN HISTORY ONLY!)
             ================================================================ */}
          {activeTab === "activity" && (
            <section className="space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-[20px] font-bold text-[#090A0D]">Your Activity</h2>
                {walletAddress && (
                  <button
                    type="button"
                    onClick={() => loadUserPortfolio(walletAddress)}
                    className="truss-btn-secondary py-1 text-[12.5px] font-medium text-[#525560] hover:text-[#090A0D]"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh</span>
                  </button>
                )}
              </div>

              {!walletAddress ? (
                <div className="truss-card-light rounded-[22px] p-12 text-center flex flex-col items-center space-y-4">
                  <TrussMascot state="curious" tone="obsidian" size={124} />
                  <div className="space-y-1.5">
                    <h3 className="text-[18px] font-bold text-[#090A0D]">
                      Connect your wallet to view activity
                    </h3>
                    <p className="text-[13.5px] text-[#646875] max-w-sm">
                      Activity is private to your account. Only transactions signed by your wallet
                      appear here.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleConnectWallet}
                    className="truss-btn-primary inline-flex items-center gap-2 bg-[#090A0D] px-6 py-2.5 text-[13px] font-semibold text-white"
                  >
                    <Wallet className="w-4 h-4" />
                    <span>Connect Freighter</span>
                  </button>
                </div>
              ) : loadingPortfolio && !portfolio ? (
                <div className="truss-card-light rounded-[22px] divide-y divide-black/[0.06] overflow-hidden">
                  {[0, 1, 2, 3].map((idx) => (
                    <div key={idx} className="px-6 py-4 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5">
                        <div className="h-9 w-9 rounded-xl bg-black/[0.08] animate-pulse" />
                        <div className="space-y-2">
                          <div className="h-4 w-36 rounded bg-black/[0.08] animate-pulse" />
                          <div className="h-3 w-24 rounded bg-black/[0.06] animate-pulse" />
                        </div>
                      </div>
                      <div className="h-4 w-20 rounded bg-black/[0.07] animate-pulse" />
                    </div>
                  ))}
                </div>
              ) : (portfolio?.activities.length ?? 0) === 0 ? (
                <div className="truss-card-light rounded-[22px] p-12 text-center flex flex-col items-center space-y-4">
                  <TrussMascot state="sleeping" tone="titanium" size={124} />
                  <div className="space-y-1.5">
                    <h3 className="text-[18px] font-bold text-[#090A0D]">No activity yet</h3>
                    <p className="text-[13.5px] text-[#646875] max-w-sm">
                      Once you fund your wallet, deploy a vault, or borrow TRSS, your personal
                      transaction history will appear right here.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="truss-card-light rounded-[22px] divide-y divide-black/[0.06] overflow-hidden">
                  {portfolio!.activities.map((item) => (
                    <div
                      key={item.id}
                      className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-[#FAFAFC] transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="h-9 w-9 shrink-0 rounded-xl bg-[#F4F5F8] flex items-center justify-center text-[#090A0D]">
                          {item.successful ? (
                            <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-[#DC2626]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[14px] font-bold text-[#090A0D] truncate">
                            {item.title}
                          </div>
                          <div className="text-[12.5px] text-[#646875] truncate">{item.detail}</div>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <span className="text-[12px] text-[#767A87]">
                          {formatRelativeTime(item.timestamp)}
                        </span>
                        <a
                          href={item.explorerUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="truss-underline text-[12.5px] font-medium text-[#090A0D]"
                        >
                          <span>Receipt</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
