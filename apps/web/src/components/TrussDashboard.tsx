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
import { TrussMascot, type MascotState } from "@/components/brand/TrussMascot";
import { formatFriendlyError } from "@/lib/format-error";

type AppTab = "overview" | "vaults" | "borrow" | "swap" | "activity";

interface UserVaultItem {
  vaultId: string;
  name: string;
  symbol: string;
  navUsd: string;
  sharePriceUsd: string;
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
    protocol: string;
    asset: string;
    weightPct: number;
    deployed: string;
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
  { name: "Balanced Multi-Venue", symbol: "tBAL", blendUsdc: 50, blendXlm: 30 },
  { name: "Collateral Yield", symbol: "tCOL", blendUsdc: 0, blendXlm: 60 },
  { name: "Pure Blend Lending", symbol: "tLND", blendUsdc: 60, blendXlm: 40 },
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

  // Vault builder state
  const [vaultName, setVaultName] = useState("Balanced Multi-Venue");
  const [vaultSymbol, setVaultSymbol] = useState("tBAL");
  const [blendUsdcPct, setBlendUsdcPct] = useState(50);
  const [blendXlmPct, setBlendXlmPct] = useState(30);
  const defindexXlmPct = Math.max(0, 100 - blendUsdcPct - blendXlmPct);

  // Deposit / Redeem quick inputs
  const [depositVaultId, setDepositVaultId] = useState("");
  const [depositAmountXlm, setDepositAmountXlm] = useState("50");
  const [redeemSharesInput, setRedeemSharesInput] = useState("10");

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
    if (blendUsdcPct + blendXlmPct + defindexXlmPct !== 100) {
      setTxState("error");
      setTxMessage("Allocations must total 100%.");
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

                {/* User Metrics Grid (Strictly User-Owned Data with Skeleton Loading!) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
                  {[
                    {
                      label: "Your Vault Value",
                      val: walletAddress
                        ? `$${portfolio?.summary.totalVaultNavUsd ?? "0.00"}`
                        : "$0.00",
                    },
                    {
                      label: "Wallet XLM",
                      val: walletAddress ? portfolio?.balances.xlm ?? "0.00" : "0.00",
                    },
                    {
                      label: "Wallet TRSS",
                      val: walletAddress ? portfolio?.balances.trss ?? "0.00" : "0.00",
                    },
                    {
                      label: "Borrowed TRSS",
                      val: walletAddress ? portfolio?.summary.totalDebtTrss ?? "0.00" : "0.00",
                    },
                  ].map((m) => (
                    <div key={m.label}>
                      <div className="text-[12px] text-[#8E93A2]">{m.label}</div>
                      {walletAddress && loadingPortfolio && !portfolio ? (
                        <div className="mt-2 h-8 w-28 rounded-lg bg-white/15 animate-pulse" />
                      ) : (
                        <div className="mt-1 text-[26px] sm:text-[30px] font-extrabold font-mono tracking-tight">
                          {m.val}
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
                    <span>{companionCaption}</span>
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
                {(marketData?.oracles ?? []).map((q) => (
                  <div key={q.symbol} className="truss-card-light rounded-[20px] p-5 space-y-2">
                    <div className="flex items-center justify-between text-[12px] text-[#646875]">
                      <span className="font-medium">{q.symbol} / USD</span>
                      <TrendingUp className="w-3.5 h-3.5 text-[#090A0D]" />
                    </div>
                    <div className="text-[24px] font-extrabold font-mono tracking-tight text-[#090A0D]">
                      ${Number(q.priceUsd).toFixed(q.symbol === "XLM" ? 4 : 2)}
                    </div>
                    <div className="text-[11.5px] text-[#767A87]">Live market rate</div>
                  </div>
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
                        <tr className="border-b border-black/[0.07] text-[11.5px] uppercase tracking-wider text-[#767A87]">
                          <th className="pb-3 font-medium">Asset</th>
                          <th className="pb-3 font-medium">Venue</th>
                          <th className="pb-3 font-medium text-right">Utilization</th>
                          <th className="pb-3 font-medium text-right">Collateral Factor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/[0.05]">
                        {!marketData &&
                          [0, 1, 2, 3].map((idx) => (
                            <tr key={idx}>
                              <td className="py-3.5">
                                <div className="h-4 w-12 rounded bg-black/[0.08] animate-pulse" />
                              </td>
                              <td className="py-3.5">
                                <div className="h-4 w-28 rounded bg-black/[0.06] animate-pulse" />
                              </td>
                              <td className="py-3.5 text-right">
                                <div className="ml-auto h-4 w-14 rounded bg-black/[0.08] animate-pulse" />
                              </td>
                              <td className="py-3.5 text-right">
                                <div className="ml-auto h-4 w-12 rounded bg-black/[0.06] animate-pulse" />
                              </td>
                            </tr>
                          ))}
                        {(marketData?.blendReserves ?? []).map((r) => (
                          <tr key={r.tokenKey} className="hover:bg-[#FAFAFC]">
                            <td className="py-3.5 font-bold text-[#090A0D]">{r.symbol}</td>
                            <td className="py-3.5 text-[#525560]">Blend Lending</td>
                            <td className="py-3.5 text-right font-mono font-semibold text-[#090A0D]">
                              {(r.utilizationBps / 100).toFixed(2)}%
                            </td>
                            <td className="py-3.5 text-right font-mono text-[#525560]">
                              {(r.collateralFactorBps / 100).toFixed(0)}%
                            </td>
                          </tr>
                        ))}
                        {marketData && (
                          <tr className="hover:bg-[#FAFAFC]">
                            <td className="py-3.5 font-bold text-[#090A0D]">XLM</td>
                            <td className="py-3.5 text-[#525560]">DeFindex Auto-Compound</td>
                            <td className="py-3.5 text-right font-mono font-semibold text-[#090A0D]">
                              Active
                            </td>
                            <td className="py-3.5 text-right font-mono text-[#525560]">Instant</td>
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
                        val: formatStroops(marketData?.trssProtocol?.trssTotalSupply),
                      },
                      {
                        label: "Total Debt",
                        val: formatStroops(marketData?.trssProtocol?.totalDebt),
                      },
                      {
                        label: "Reserve XLM",
                        val: formatStroops(marketData?.trssProtocol?.reserveXlmBalance),
                      },
                      {
                        label: "Reserve USDC",
                        val: formatStroops(marketData?.trssProtocol?.reserveBlendUsdcBalance),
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
                            {tile.val}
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
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <div className="text-[16px] font-bold text-[#090A0D]">{v.name}</div>
                            <div className="text-[12.5px] text-[#646875]">
                              {v.symbol} · Share price ${v.sharePriceUsd}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-[11px] uppercase tracking-wider text-[#767A87]">
                              Vault Value
                            </div>
                            <div className="text-[22px] font-extrabold font-mono text-[#090A0D]">
                              ${v.navUsd}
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

                        {/* Deposit & Withdraw Controls */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min="1"
                              step="1"
                              value={depositVaultId === v.vaultId ? depositAmountXlm : "50"}
                              onChange={(e) => {
                                setDepositVaultId(v.vaultId);
                                setDepositAmountXlm(e.target.value);
                              }}
                              className="w-28 rounded-[10px] border border-black/[0.12] bg-white px-3 py-2 text-[13px] font-mono text-[#090A0D] focus:border-[#090A0D] focus:outline-none"
                              placeholder="XLM"
                            />
                            <button
                              type="button"
                              onClick={() => handleDeposit(v.vaultId)}
                              className="truss-btn-primary inline-flex items-center gap-1.5 bg-[#090A0D] px-4 py-2 text-[12.5px] font-semibold text-white"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Deposit XLM</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min="0.1"
                              step="0.5"
                              value={redeemSharesInput}
                              onChange={(e) => setRedeemSharesInput(e.target.value)}
                              className="w-28 rounded-[10px] border border-black/[0.12] bg-white px-3 py-2 text-[13px] font-mono text-[#090A0D] focus:border-[#090A0D] focus:outline-none"
                              placeholder="Shares"
                            />
                            <button
                              type="button"
                              onClick={() => handleRedeem(v)}
                              disabled={Number(v.unlockedShares) <= 0 || txState === "busy"}
                              className="truss-btn-secondary py-1.5 px-2 text-[12.5px] font-semibold text-[#090A0D] disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <span>Withdraw</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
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
                  <div className="flex items-center gap-2.5">
                    <SlidersHorizontal className="w-4 h-4 text-[#090A0D]" />
                    <h3 className="text-[17px] font-bold text-[#090A0D]">Create Strategy Vault</h3>
                  </div>

                  {/* Quick Strategy Presets */}
                  <div className="flex flex-wrap items-center gap-4 border-b border-black/[0.06] pb-3 text-[12px]">
                    {STRATEGY_PRESETS.map((preset) => (
                      <button
                        key={preset.symbol}
                        type="button"
                        onClick={() => {
                          setVaultName(preset.name);
                          setVaultSymbol(preset.symbol);
                          setBlendUsdcPct(preset.blendUsdc);
                          setBlendXlmPct(preset.blendXlm);
                        }}
                        className="truss-underline py-0.5 font-semibold text-[#525560] hover:text-[#090A0D]"
                      >
                        {preset.name}
                      </button>
                    ))}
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
                  <div className="h-2.5 w-full rounded-md bg-[#E8EBF2] overflow-hidden flex">
                    <div
                      style={{ width: `${blendUsdcPct}%` }}
                      className="bg-[#090A0D] transition-all"
                    />
                    <div
                      style={{ width: `${blendXlmPct}%` }}
                      className="bg-[#525560] transition-all"
                    />
                    <div
                      style={{ width: `${defindexXlmPct}%` }}
                      className="bg-[#A0A4B0] transition-all"
                    />
                  </div>

                  {/* Allocation Sliders */}
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-[12.5px]">
                        <span className="font-medium text-[#090A0D]">Blend USDC Lending</span>
                        <span className="font-mono font-bold">{blendUsdcPct}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={blendUsdcPct}
                        onChange={(e) => {
                          const next = Number(e.target.value);
                          setBlendUsdcPct(next);
                          if (next + blendXlmPct > 100) {
                            setBlendXlmPct(100 - next);
                          }
                        }}
                        className="w-full accent-[#090A0D]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-[12.5px]">
                        <span className="font-medium text-[#090A0D]">Blend XLM Lending</span>
                        <span className="font-mono font-bold">{blendXlmPct}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100 - blendUsdcPct}
                        step={5}
                        value={blendXlmPct}
                        onChange={(e) => setBlendXlmPct(Number(e.target.value))}
                        className="w-full accent-[#090A0D]"
                      />
                    </div>

                    <div className="flex justify-between items-center rounded-xl bg-[#F8F9FB] border border-black/[0.06] px-4 py-3 text-[12.5px]">
                      <span className="font-medium text-[#525560]">DeFindex Auto-Compound XLM</span>
                      <span className="font-mono font-bold text-[#090A0D]">{defindexXlmPct}%</span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={!walletAddress || txState === "busy"}
                    className="truss-btn-primary w-full inline-flex items-center justify-center gap-2 bg-[#090A0D] px-5 py-3 text-[13.5px] font-semibold text-white hover:bg-[#1E2028] disabled:opacity-45"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{walletAddress ? "Create Strategy Vault" : "Connect Wallet First"}</span>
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
                          <span>TRSS Amount</span>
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
                          <span>
                            {borrowMode === "borrow" ? "Shares to Lock" : "Shares to Unlock"}
                          </span>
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
                          <span>
                            {borrowMode === "borrow" ? "TRSS to Borrow" : "TRSS to Repay"}
                          </span>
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
                    <span className="text-[12px] text-[#767A87]">Live Soroswap Routing</span>
                  </div>

                  {/* Input Asset */}
                  <div className="rounded-2xl bg-[#F8F9FB] border border-black/[0.07] p-5 space-y-2.5">
                    <div className="flex justify-between text-[12px] text-[#646875]">
                      <span>You pay</span>
                      {walletAddress && (
                        <span className="font-mono">
                          Balance:{" "}
                          {swapInKey === "XLM"
                            ? portfolio?.balances.xlm
                            : swapInKey === "USDC"
                              ? portfolio?.balances.usdc
                              : portfolio?.balances.trss}
                        </span>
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
                    onClick={walletAddress ? () => setActiveTab("vaults") : handleConnectWallet}
                    className="truss-btn-primary w-full inline-flex items-center justify-center gap-2 bg-[#090A0D] px-5 py-3 text-[13.5px] font-semibold text-white hover:bg-[#1E2028]"
                  >
                    <Wallet className="w-4 h-4" />
                    <span>
                      {walletAddress
                        ? "Execute swap via your Strategy Vault"
                        : "Connect Wallet to Swap"}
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
                      <div>
                        <div className="text-[14px] font-bold text-[#090A0D]">
                          TRSS / {mkt.quoteSymbol}
                        </div>
                        <div className="text-[12px] text-[#646875] font-mono">
                          {formatStroops(mkt.trssReserve, 1)} TRSS ·{" "}
                          {formatStroops(mkt.quoteReserve, 1)} {mkt.quoteSymbol}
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
                      <div>
                        <div className="text-[14px] font-bold text-[#090A0D]">{pair.label}</div>
                        <div className="text-[12px] text-[#646875]">Active Soroswap pool</div>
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
