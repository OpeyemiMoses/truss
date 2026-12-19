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
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  Layers,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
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
import { ProtocolLogo } from "@/components/brand/ProtocolIcons";
import { TrussMascot, type MascotState } from "@/components/brand/TrussMascot";
import { AnimatedNumber, WriteOnText } from "@/components/ui/MotionPrimitives";
import { InfoTip } from "@/components/ui/InfoTip";
import { formatFriendlyError } from "@/lib/format-error";
import {
  buildShareableStrategyUrl,
  computeOptimalAllocation,
  parseSharedStrategyParams,
  type LiveVenueMetric,
  type OptimizerProfile,
  type VenueKey,
} from "@/lib/strategy-optimizer";
import {
  APP_TABS,
  SWAP_ASSETS,
  formatRatePct,
  shortAddr,
  type AppTab,
  type SwapQuoteData,
  type UserVaultItem,
  type WalletPortfolioResponse,
} from "./dashboard/types";
import { OverviewTab } from "./dashboard/OverviewTab";
import { StrategyBuilderModal } from "./dashboard/StrategyBuilderModal";
import { LiquidationPanel } from "./dashboard/LiquidationPanel";
import { SwapTab } from "./dashboard/SwapTab";
import { ActivityTab } from "./dashboard/ActivityTab";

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

  // Vault builder state (collapsed by default, direct percentage number inputs across all 6 live venues)
  const [builderOpen, setBuilderOpen] = useState(false);
  const [showUnpickedVenues, setShowUnpickedVenues] = useState(false);
  const [vaultName, setVaultName] = useState("Balanced Multi-Venue");
  const [vaultSymbol, setVaultSymbol] = useState("tBAL");
  const [blendUsdcInput, setBlendUsdcInput] = useState("50");
  const [blendXlmInput, setBlendXlmInput] = useState("30");
  const [blendWethInput, setBlendWethInput] = useState("0");
  const [blendWbtcInput, setBlendWbtcInput] = useState("0");
  const [defindexXlmInput, setDefindexXlmInput] = useState("20");
  const [defindexUsdcInput, setDefindexUsdcInput] = useState("0");

  const blendUsdcPct = Math.max(0, Math.min(100, Number(blendUsdcInput) || 0));
  const blendXlmPct = Math.max(0, Math.min(100, Number(blendXlmInput) || 0));
  const blendWethPct = Math.max(0, Math.min(100, Number(blendWethInput) || 0));
  const blendWbtcPct = Math.max(0, Math.min(100, Number(blendWbtcInput) || 0));
  const defindexXlmPct = Math.max(0, Math.min(100, Number(defindexXlmInput) || 0));
  const defindexUsdcPct = Math.max(0, Math.min(100, Number(defindexUsdcInput) || 0));
  const totalAllocationPct =
    blendUsdcPct + blendXlmPct + blendWethPct + blendWbtcPct + defindexXlmPct + defindexUsdcPct;

  // Deposit / Redeem quick inputs & per-vault Deposit/Withdraw tab state
  const [selectedVaultId, setSelectedVaultId] = useState("");
  const [depositVaultId, setDepositVaultId] = useState("");
  const [depositAmountXlm, setDepositAmountXlm] = useState("50");
  const [redeemSharesInput, setRedeemSharesInput] = useState("10");
  const [vaultActionTab, setVaultActionTab] = useState<Record<string, "deposit" | "withdraw">>({});
  const [vaultAssetChoice, setVaultAssetChoice] = useState<Record<string, "XLM" | "USDC">>({});
  const [convertedVaultIds, setConvertedVaultIds] = useState<Record<string, boolean>>({});
  const [exitPreparedVaultIds, setExitPreparedVaultIds] = useState<Record<string, boolean>>({});
  const [depositSwapPreview, setDepositSwapPreview] = useState<
    Array<{
      inAmt: string;
      inSym: string;
      outAmt: string;
      outSym: string;
    }>
  >([]);
  const [loadingDepositPreview, setLoadingDepositPreview] = useState(false);

  // Deployed Strategy Management editor state
  const [editingVaultId, setEditingVaultId] = useState<string | null>(null);
  const [editBlendUsdcInput, setEditBlendUsdcInput] = useState("50");
  const [editBlendXlmInput, setEditBlendXlmInput] = useState("30");
  const [editBlendWethInput, setEditBlendWethInput] = useState("0");
  const [editBlendWbtcInput, setEditBlendWbtcInput] = useState("0");
  const [editDefindexXlmInput, setEditDefindexXlmInput] = useState("20");
  const [editDefindexUsdcInput, setEditDefindexUsdcInput] = useState("0");

  const editBlendUsdcPct = Math.max(0, Math.min(100, Number(editBlendUsdcInput) || 0));
  const editBlendXlmPct = Math.max(0, Math.min(100, Number(editBlendXlmInput) || 0));
  const editBlendWethPct = Math.max(0, Math.min(100, Number(editBlendWethInput) || 0));
  const editBlendWbtcPct = Math.max(0, Math.min(100, Number(editBlendWbtcInput) || 0));
  const editDefindexXlmPct = Math.max(0, Math.min(100, Number(editDefindexXlmInput) || 0));
  const editDefindexUsdcPct = Math.max(0, Math.min(100, Number(editDefindexUsdcInput) || 0));
  const editTotalPct =
    editBlendUsdcPct +
    editBlendXlmPct +
    editBlendWethPct +
    editBlendWbtcPct +
    editDefindexXlmPct +
    editDefindexUsdcPct;

  // Live on-chain venue yield rates derived directly from Blend V2 & DeFindex Stellar Testnet pools
  const liveBlendUsdcReserve = marketData?.blendReserves.find((r) => r.tokenKey === "BLEND_USDC");
  const liveBlendXlmReserve = marketData?.blendReserves.find((r) => r.tokenKey === "XLM");
  const liveBlendWethReserve = marketData?.blendReserves.find((r) => r.tokenKey === "BLEND_WETH");
  const liveBlendWbtcReserve = marketData?.blendReserves.find((r) => r.tokenKey === "BLEND_WBTC");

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

  const liveBlendWethApy = liveBlendWethReserve?.supplyApyPct ?? null;
  const liveBlendWethApr = liveBlendWethReserve?.supplyAprPct ?? null;
  const liveBlendWethUtil = liveBlendWethReserve
    ? Number((liveBlendWethReserve.utilizationBps / 100).toFixed(1))
    : null;

  const liveBlendWbtcApy = liveBlendWbtcReserve?.supplyApyPct ?? null;
  const liveBlendWbtcApr = liveBlendWbtcReserve?.supplyAprPct ?? null;
  const liveBlendWbtcUtil = liveBlendWbtcReserve
    ? Number((liveBlendWbtcReserve.utilizationBps / 100).toFixed(1))
    : null;

  const liveDefindexXlmApy =
    liveBlendXlmApr !== null
      ? Number(((Math.pow(1 + liveBlendXlmApr / 100 / 365, 365) - 1) * 100).toFixed(2))
      : null;
  const liveDefindexXlmApr = liveBlendXlmApr;

  const liveDefindexUsdcApy =
    liveBlendUsdcApr !== null
      ? Number(((Math.pow(1 + liveBlendUsdcApr / 100 / 365, 365) - 1) * 100).toFixed(2))
      : null;
  const liveDefindexUsdcApr = liveBlendUsdcApr;

  const computeBlendedRate = (
    weights: Record<VenueKey, number>,
    kind: "apy" | "apr"
  ): number | null => {
    const rates: Record<VenueKey, number | null> = {
      blendUsdc: kind === "apy" ? liveBlendUsdcApy : liveBlendUsdcApr,
      blendXlm: kind === "apy" ? liveBlendXlmApy : liveBlendXlmApr,
      blendWeth: kind === "apy" ? liveBlendWethApy : liveBlendWethApr,
      blendWbtc: kind === "apy" ? liveBlendWbtcApy : liveBlendWbtcApr,
      defindexXlm: kind === "apy" ? liveDefindexXlmApy : liveDefindexXlmApr,
      defindexUsdc: kind === "apy" ? liveDefindexUsdcApy : liveDefindexUsdcApr,
    };
    const entries = (Object.keys(weights) as VenueKey[]).filter((k) => weights[k] > 0);
    if (entries.length === 0) return 0;
    let weighted = 0;
    let totalW = 0;
    for (const k of entries) {
      const r = rates[k];
      if (r === null) return null;
      weighted += weights[k] * r;
      totalW += weights[k];
    }
    return totalW > 0 ? Number((weighted / totalW).toFixed(2)) : 0;
  };

  const builderWeights: Record<VenueKey, number> = {
    blendUsdc: blendUsdcPct,
    blendXlm: blendXlmPct,
    blendWeth: blendWethPct,
    blendWbtc: blendWbtcPct,
    defindexXlm: defindexXlmPct,
    defindexUsdc: defindexUsdcPct,
  };
  const editWeights: Record<VenueKey, number> = {
    blendUsdc: editBlendUsdcPct,
    blendXlm: editBlendXlmPct,
    blendWeth: editBlendWethPct,
    blendWbtc: editBlendWbtcPct,
    defindexXlm: editDefindexXlmPct,
    defindexUsdc: editDefindexUsdcPct,
  };

  const composerProjectedApy = computeBlendedRate(builderWeights, "apy");
  const composerProjectedApr = computeBlendedRate(builderWeights, "apr");
  const editProjectedApy = computeBlendedRate(editWeights, "apy");

  const venueMetrics: Record<VenueKey, LiveVenueMetric> = {
    blendUsdc: {
      key: "blendUsdc",
      apyPct: liveBlendUsdcApy,
      aprPct: liveBlendUsdcApr,
      utilizationPct: liveBlendUsdcUtil,
      isStableAsset: true,
      isLayeredVault: false,
    },
    blendXlm: {
      key: "blendXlm",
      apyPct: liveBlendXlmApy,
      aprPct: liveBlendXlmApr,
      utilizationPct: liveBlendXlmUtil,
      isStableAsset: false,
      isLayeredVault: false,
    },
    blendWeth: {
      key: "blendWeth",
      apyPct: liveBlendWethApy,
      aprPct: liveBlendWethApr,
      utilizationPct: liveBlendWethUtil,
      isStableAsset: false,
      isLayeredVault: false,
    },
    blendWbtc: {
      key: "blendWbtc",
      apyPct: liveBlendWbtcApy,
      aprPct: liveBlendWbtcApr,
      utilizationPct: liveBlendWbtcUtil,
      isStableAsset: false,
      isLayeredVault: false,
    },
    defindexXlm: {
      key: "defindexXlm",
      apyPct: liveDefindexXlmApy,
      aprPct: liveDefindexXlmApr,
      utilizationPct: liveBlendXlmUtil,
      isStableAsset: false,
      isLayeredVault: true,
    },
    defindexUsdc: {
      key: "defindexUsdc",
      apyPct: liveDefindexUsdcApy,
      aprPct: liveDefindexUsdcApr,
      utilizationPct: liveBlendUsdcUtil,
      isStableAsset: true,
      isLayeredVault: true,
    },
  };

  const [copiedVaultId, setCopiedVaultId] = useState<string | null>(null);

  function setBuilderInputByKey(key: VenueKey, value: string) {
    if (key === "blendUsdc") setBlendUsdcInput(value);
    else if (key === "blendXlm") setBlendXlmInput(value);
    else if (key === "blendWeth") setBlendWethInput(value);
    else if (key === "blendWbtc") setBlendWbtcInput(value);
    else if (key === "defindexXlm") setDefindexXlmInput(value);
    else setDefindexUsdcInput(value);
  }

  function applyBuilderBlueprint(name: string, symbol: string, weights: Record<VenueKey, number>) {
    setVaultName(name);
    setVaultSymbol(symbol);
    setBlendUsdcInput(String(weights.blendUsdc));
    setBlendXlmInput(String(weights.blendXlm));
    setBlendWethInput(String(weights.blendWeth));
    setBlendWbtcInput(String(weights.blendWbtc));
    setDefindexXlmInput(String(weights.defindexXlm));
    setDefindexUsdcInput(String(weights.defindexUsdc));
  }

  function applyEditOptimize(profile: OptimizerProfile) {
    const opt = computeOptimalAllocation(profile, venueMetrics);
    setEditBlendUsdcInput(String(opt.weights.blendUsdc));
    setEditBlendXlmInput(String(opt.weights.blendXlm));
    setEditBlendWethInput(String(opt.weights.blendWeth));
    setEditBlendWbtcInput(String(opt.weights.blendWbtc));
    setEditDefindexXlmInput(String(opt.weights.defindexXlm));
    setEditDefindexUsdcInput(String(opt.weights.defindexUsdc));
  }

  async function handleCopyVaultShare(vault: UserVaultItem) {
    if (typeof window === "undefined") return;
    const weights: Record<VenueKey, number> = {
      blendUsdc: 0,
      blendXlm: 0,
      blendWeth: 0,
      blendWbtc: 0,
      defindexXlm: 0,
      defindexUsdc: 0,
    };
    for (const p of vault.positions) {
      if (p.adapter === DEPLOYED_TRUSS_TESTNET_CONTRACTS.blendAdapter) {
        if (p.assetId === VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId) weights.blendUsdc += p.weightPct;
        else if (p.assetId === VERIFIED_TESTNET_TOKENS.XLM.contractId) weights.blendXlm += p.weightPct;
        else if (p.assetId === VERIFIED_TESTNET_TOKENS.BLEND_WETH.contractId) weights.blendWeth += p.weightPct;
        else if (p.assetId === VERIFIED_TESTNET_TOKENS.BLEND_WBTC.contractId) weights.blendWbtc += p.weightPct;
      } else if (p.adapter === DEPLOYED_TRUSS_TESTNET_CONTRACTS.defindexAdapter) {
        if (p.assetId === VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId) weights.defindexUsdc += p.weightPct;
        else weights.defindexXlm += p.weightPct;
      }
    }
    const url = buildShareableStrategyUrl({
      origin: window.location.origin,
      name: vault.name,
      symbol: vault.symbol,
      weights,
    });
    try {
      await navigator.clipboard.writeText(url);
      setCopiedVaultId(vault.vaultId);
      setTimeout(() => setCopiedVaultId((prev) => (prev === vault.vaultId ? null : prev)), 2000);
    } catch {
      // Clipboard blocked cleanly ignored
    }
  }

  // Portfolio-wide weighted blended APY across funded vaults
  const portfolioBlendedApyPct = (() => {
    const vaults = portfolio?.vaults ?? [];
    let weightedSum = 0;
    let totalWeightUsd = 0;
    for (const v of vaults) {
      const nav = Number(v.navUsd) || 0;
      if (nav > 0.01 && v.estimatedApyPct !== null) {
        weightedSum += nav * v.estimatedApyPct;
        totalWeightUsd += nav;
      }
    }
    return totalWeightUsd > 0 ? Number((weightedSum / totalWeightUsd).toFixed(2)) : null;
  })();

  const activeStrategyVault =
    selectedVaultId
      ? portfolio?.vaults.find((v) => v.vaultId === selectedVaultId) ?? null
      : null;

  // Toggle a venue with + / - in the Strategy Builder and auto-rebalance weights to 100%
  function toggleBuilderVenue(key: VenueKey) {
    const next: Record<VenueKey, boolean> = {
      blendUsdc: blendUsdcPct > 0,
      blendXlm: blendXlmPct > 0,
      blendWeth: blendWethPct > 0,
      blendWbtc: blendWbtcPct > 0,
      defindexXlm: defindexXlmPct > 0,
      defindexUsdc: defindexUsdcPct > 0,
    };
    next[key] = !next[key];
    const activeKeys = (Object.keys(next) as VenueKey[]).filter((k) => next[k]);
    if (activeKeys.length === 0) return; // keep at least 1 active venue
    const base = Math.floor(100 / activeKeys.length);
    let rem = 100 - base * activeKeys.length;
    const weights: Record<VenueKey, number> = {
      blendUsdc: 0,
      blendXlm: 0,
      blendWeth: 0,
      blendWbtc: 0,
      defindexXlm: 0,
      defindexUsdc: 0,
    };
    for (const k of activeKeys) {
      weights[k] = base + (rem > 0 ? 1 : 0);
      if (rem > 0) rem -= 1;
    }
    setBlendUsdcInput(String(weights.blendUsdc));
    setBlendXlmInput(String(weights.blendXlm));
    setBlendWethInput(String(weights.blendWeth));
    setBlendWbtcInput(String(weights.blendWbtc));
    setDefindexXlmInput(String(weights.defindexXlm));
    setDefindexUsdcInput(String(weights.defindexUsdc));
  }

  // Borrow / Repay / Reserve Redeem / Liquidations state
  const [borrowVaultId, setBorrowVaultId] = useState("");
  const [borrowMode, setBorrowMode] = useState<"borrow" | "repay" | "reserve" | "liquidate">(
    "borrow"
  );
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

  // Import shared strategy blueprint from /app?strategy=...&name=...&w=...
  useEffect(() => {
    if (typeof window === "undefined") return;
    const shared = parseSharedStrategyParams(window.location.search);
    if (!shared) return;
    setVaultName(shared.name);
    setVaultSymbol(shared.symbol);
    setBlendUsdcInput(String(shared.weights.blendUsdc));
    setBlendXlmInput(String(shared.weights.blendXlm));
    setBlendWethInput(String(shared.weights.blendWeth));
    setBlendWbtcInput(String(shared.weights.blendWbtc));
    setDefindexXlmInput(String(shared.weights.defindexXlm));
    setDefindexUsdcInput(String(shared.weights.defindexUsdc));
    setActiveTab("vaults");
    setBuilderOpen(true);
  }, []);

  useEffect(() => {
    if (!builderOpen) {
      setShowUnpickedVenues(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setBuilderOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [builderOpen]);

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
        setSelectedVaultId((prev) =>
          prev && data.vaults.some((v) => v.vaultId === prev) ? prev : ""
        );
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

  // Live Soroswap conversion preview inside the active Strategy Vault's Deposit panel
  useEffect(() => {
    if (activeTab !== "vaults" || !activeStrategyVault) {
      setDepositSwapPreview([]);
      return;
    }
    const mode = vaultActionTab[activeStrategyVault.vaultId] ?? "deposit";
    if (mode !== "deposit") {
      setDepositSwapPreview([]);
      return;
    }
    const inSym = vaultAssetChoice[activeStrategyVault.vaultId] === "USDC" ? "USDC" : "XLM";
    const inAssetId =
      inSym === "USDC"
        ? VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId
        : VERIFIED_TESTNET_TOKENS.XLM.contractId;
    const otherLegs = activeStrategyVault.positions.filter(
      (p) => p.assetId !== inAssetId && p.weightPct > 0
    );
    if (otherLegs.length === 0) {
      setDepositSwapPreview([]);
      return;
    }
    const amt = Number(
      depositVaultId === activeStrategyVault.vaultId ? depositAmountXlm : "50"
    );
    if (!Number.isFinite(amt) || amt <= 0) {
      setDepositSwapPreview([]);
      return;
    }

    // Group non-matching slices by distinct target assetId
    const byTarget = new Map<string, { sym: string; weightPct: number }>();
    for (const leg of otherLegs) {
      const prev = byTarget.get(leg.assetId);
      byTarget.set(leg.assetId, {
        sym: leg.asset,
        weightPct: (prev?.weightPct ?? 0) + leg.weightPct,
      });
    }
    const targets = Array.from(byTarget.entries())
      .map(([assetId, info]) => ({
        assetId,
        sym: info.sym,
        swapInNum: (amt * info.weightPct) / 100,
      }))
      .filter((t) => t.swapInNum > 0);

    if (targets.length === 0) {
      setDepositSwapPreview([]);
      return;
    }

    const timer = setTimeout(async () => {
      setLoadingDepositPreview(true);
      try {
        const rows = await Promise.all(
          targets.map(async (t) => {
            const rawIn = BigInt(Math.round(t.swapInNum * 1e7)).toString();
            const res = await fetch(
              `/api/swap-quote?tokenIn=${inAssetId}&tokenOut=${t.assetId}&amountIn=${rawIn}`,
              { cache: "no-store" }
            );
            if (!res.ok) return null;
            const q = (await res.json()) as SwapQuoteData;
            const outDecimals = t.sym === "wBTC" ? 6 : t.sym === "wETH" ? 5 : 2;
            return {
              inAmt: t.swapInNum.toFixed(2),
              inSym,
              outAmt: (Number(q.expectedAmountOut) / 1e7).toFixed(outDecimals),
              outSym: t.sym,
            };
          })
        );
        setDepositSwapPreview(
          rows.filter(
            (r): r is { inAmt: string; inSym: string; outAmt: string; outSym: string } => r !== null
          )
        );
      } catch {
        setDepositSwapPreview([]);
      } finally {
        setLoadingDepositPreview(false);
      }
    }, 320);

    return () => clearTimeout(timer);
  }, [
    activeTab,
    activeStrategyVault,
    vaultActionTab,
    vaultAssetChoice,
    depositVaultId,
    depositAmountXlm,
  ]);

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

  async function buildSignSubmitStep(
    payload: Record<string, unknown>,
    stepPrefix: string
  ): Promise<{ explorerUrl: string | null }> {
    if (!walletAddress) {
      throw new Error("Connect your Freighter wallet first.");
    }
    setTxMessage(`${stepPrefix}Preparing...`);
    const buildRes = await fetch("/api/tx/build", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const built = await buildRes.json();
    if (!buildRes.ok) {
      throw new Error(built.message || "Unable to prepare transaction.");
    }

    setTxMessage(`${stepPrefix}Approve in Freighter...`);
    const signed = await signTransaction(built.unsignedXdr, {
      networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
      address: walletAddress,
    });
    if (signed.error || !signed.signedTxXdr) {
      throw new Error(signed.error || "Signature was cancelled in Freighter.");
    }

    setTxMessage(`${stepPrefix}Confirming on Stellar...`);
    const submitRes = await fetch("/api/tx/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ signedXdr: signed.signedTxXdr }),
    });
    const submitted = await submitRes.json();
    if (!submitRes.ok || submitted.status !== "SUCCESS") {
      throw new Error(submitted.message || "Transaction did not confirm.");
    }
    return { explorerUrl: submitted.explorerUrl ?? null };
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
      const res = await buildSignSubmitStep(payload, "");
      setTxState("confirmed");
      setTxMessage(successLabel);
      setTxExplorerUrl(res.explorerUrl);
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
    if (blendWethPct > 0) {
      allocations.push({
        adapter: DEPLOYED_TRUSS_TESTNET_CONTRACTS.blendAdapter,
        venue: VERIFIED_TESTNET_PROTOCOLS.blend.testnetV2Pool,
        asset: VERIFIED_TESTNET_TOKENS.BLEND_WETH.contractId,
        targetBps: blendWethPct * 100,
      });
    }
    if (blendWbtcPct > 0) {
      allocations.push({
        adapter: DEPLOYED_TRUSS_TESTNET_CONTRACTS.blendAdapter,
        venue: VERIFIED_TESTNET_PROTOCOLS.blend.testnetV2Pool,
        asset: VERIFIED_TESTNET_TOKENS.BLEND_WBTC.contractId,
        targetBps: blendWbtcPct * 100,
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
    if (defindexUsdcPct > 0) {
      allocations.push({
        adapter: DEPLOYED_TRUSS_TESTNET_CONTRACTS.defindexAdapter,
        venue: VERIFIED_TESTNET_PROTOCOLS.defindex.usdcVault,
        asset: VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId,
        targetBps: defindexUsdcPct * 100,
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
    setBuilderOpen(false);
  }

  async function handleDepositStep1(vault: UserVaultItem) {
    if (!walletAddress) return;
    const rawInput = depositVaultId === vault.vaultId ? depositAmountXlm : "50";
    const amt = Number(rawInput);
    if (!Number.isFinite(amt) || amt <= 0) {
      setTxState("error");
      setTxMessage("Enter a valid deposit amount.");
      return;
    }

    const assetSymbol = vaultAssetChoice[vault.vaultId] ?? "XLM";
    const assetContract =
      assetSymbol === "USDC"
        ? VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId
        : VERIFIED_TESTNET_TOKENS.XLM.contractId;
    const amountStroops = BigInt(Math.round(amt * 1e7));
    const otherAssetPositions = vault.positions.filter(
      (p) => p.assetId !== assetContract && p.weightPct > 0
    );
    const needsConversion = otherAssetPositions.length > 0;

    setTxState("busy");
    setTxExplorerUrl(null);
    setWalletError(null);

    try {
      if (!needsConversion) {
        // Single-asset strategy matching deposit asset: 1-shot deposit + deploy
        try {
          const res = await buildSignSubmitStep(
            {
              type: "vault_deposit_and_deploy_all",
              sourceAddress: walletAddress,
              vaultId: vault.vaultId,
              asset: assetContract,
              amount: amountStroops.toString(),
              minSharesOut: "1",
              minOutBps: 9000,
            },
            "Deposit & Deploy: "
          );
          setTxState("confirmed");
          setTxMessage(`Deposited ${amt} ${assetSymbol} and deployed across all venues.`);
          setTxExplorerUrl(res.explorerUrl);
          await Promise.all([loadUserPortfolio(walletAddress), loadMarkets()]);
          return;
        } catch (v2Err) {
          if (/cancelled|canceled|declined|rejected/i.test(String(v2Err))) throw v2Err;
          await buildSignSubmitStep(
            {
              type: "vault_deposit",
              sourceAddress: walletAddress,
              vaultId: vault.vaultId,
              asset: assetContract,
              amount: amountStroops.toString(),
              minSharesOut: "1",
            },
            "Step 1/2 (Deposit): "
          );
          const deployRes = await buildSignSubmitStep(
            {
              type: "vault_allocate_idle",
              sourceAddress: walletAddress,
              vaultId: vault.vaultId,
              asset: assetContract,
              minOutBps: 9000,
            },
            "Step 2/2 (Deploy): "
          );
          setTxState("confirmed");
          setTxMessage(`Deposited ${amt} ${assetSymbol} and deployed across all venues.`);
          setTxExplorerUrl(deployRes.explorerUrl);
          await Promise.all([loadUserPortfolio(walletAddress), loadMarkets()]);
          return;
        }
      }

      // Mixed-asset vault Step 1: Deposit asset + auto-convert non-matching slices via Soroswap
      try {
        const res = await buildSignSubmitStep(
          {
            type: "vault_deposit_and_convert",
            sourceAddress: walletAddress,
            vaultId: vault.vaultId,
            asset: assetContract,
            amount: amountStroops.toString(),
            minSharesOut: "1",
            swapMinOuts: otherAssetPositions.map(() => "1"),
          },
          "Step 1 (Convert & Deposit): "
        );
        setConvertedVaultIds((prev) => ({ ...prev, [vault.vaultId]: true }));
        setTxState("confirmed");
        setTxMessage("Step 1 complete. Click 2. Deploy to Venues to route into all pools.");
        setTxExplorerUrl(res.explorerUrl);
        await Promise.all([loadUserPortfolio(walletAddress), loadMarkets()]);
      } catch (v2Err) {
        if (/cancelled|canceled|declined|rejected/i.test(String(v2Err))) throw v2Err;
        // Legacy v1 vault fallback: deposit -> swap non-matching slice inside vault
        await buildSignSubmitStep(
          {
            type: "vault_deposit",
            sourceAddress: walletAddress,
            vaultId: vault.vaultId,
            asset: assetContract,
            amount: amountStroops.toString(),
            minSharesOut: "1",
          },
          "Step 1a (Deposit): "
        );
        const otherPct = otherAssetPositions.reduce((s, p) => s + p.weightPct, 0);
        const swapIn = (amountStroops * BigInt(otherPct)) / 100n;
        let lastUrl: string | null = null;
        if (swapIn > 0n) {
          const swapRes = await buildSignSubmitStep(
            {
              type: "vault_swap_idle",
              sourceAddress: walletAddress,
              vaultId: vault.vaultId,
              path: [assetContract, otherAssetPositions[0].assetId],
              amountIn: swapIn.toString(),
              amountOutMin: "1",
            },
            "Step 1b (Convert): "
          );
          lastUrl = swapRes.explorerUrl;
        }
        setConvertedVaultIds((prev) => ({ ...prev, [vault.vaultId]: true }));
        setTxState("confirmed");
        setTxMessage("Step 1 complete. Click 2. Deploy to Venues to finish.");
        setTxExplorerUrl(lastUrl);
        await Promise.all([loadUserPortfolio(walletAddress), loadMarkets()]);
      }
    } catch (err) {
      setTxState("error");
      setTxMessage(formatFriendlyError(err, "vault_deposit"));
    }
  }

  async function handleDepositStep2(vault: UserVaultItem) {
    if (!walletAddress) return;
    setTxState("busy");
    setTxExplorerUrl(null);
    setWalletError(null);

    const nonXlmPositions = vault.positions.filter(
      (p) => p.assetId !== VERIFIED_TESTNET_TOKENS.XLM.contractId && p.weightPct > 0
    );
    const xlmPositions = vault.positions.filter(
      (p) => p.assetId === VERIFIED_TESTNET_TOKENS.XLM.contractId && p.weightPct > 0
    );

    try {
      try {
        const res = await buildSignSubmitStep(
          {
            type: "vault_deploy_all_idle",
            sourceAddress: walletAddress,
            vaultId: vault.vaultId,
            minOutBps: 9000,
          },
          "Step 2 (Deploy to Venues): "
        );
        setConvertedVaultIds((prev) => ({ ...prev, [vault.vaultId]: false }));
        setTxState("confirmed");
        setTxMessage(`Deployed across all venues in ${vault.name}.`);
        setTxExplorerUrl(res.explorerUrl);
        await Promise.all([loadUserPortfolio(walletAddress), loadMarkets()]);
      } catch (v2Err) {
        if (/cancelled|canceled|declined|rejected/i.test(String(v2Err))) throw v2Err;
        // Legacy v1 vault fallback: allocate idle USDC then idle XLM
        let lastUrl: string | null = null;
        if (nonXlmPositions.length > 0) {
          const r1 = await buildSignSubmitStep(
            {
              type: "vault_allocate_idle",
              sourceAddress: walletAddress,
              vaultId: vault.vaultId,
              asset: nonXlmPositions[0].assetId,
              minOutBps: 9000,
            },
            "Deploying USDC: "
          );
          lastUrl = r1.explorerUrl;
        }
        if (xlmPositions.length > 0) {
          const r2 = await buildSignSubmitStep(
            {
              type: "vault_allocate_idle",
              sourceAddress: walletAddress,
              vaultId: vault.vaultId,
              asset: VERIFIED_TESTNET_TOKENS.XLM.contractId,
              minOutBps: 9000,
            },
            "Deploying XLM: "
          );
          lastUrl = r2.explorerUrl;
        }
        setConvertedVaultIds((prev) => ({ ...prev, [vault.vaultId]: false }));
        setTxState("confirmed");
        setTxMessage(`Deployed across all venues in ${vault.name}.`);
        setTxExplorerUrl(lastUrl);
        await Promise.all([loadUserPortfolio(walletAddress), loadMarkets()]);
      }
    } catch (err) {
      setTxState("error");
      setTxMessage(formatFriendlyError(err, "vault_deploy_all_idle"));
    }
  }

  async function handleWithdrawStep1(vault: UserVaultItem) {
    if (!walletAddress) return;
    const shares = Number(redeemSharesInput);
    const available = Number(vault.unlockedShares);
    if (!Number.isFinite(shares) || shares <= 0) {
      setTxState("error");
      setTxMessage("Enter a valid share amount to withdraw.");
      return;
    }
    if (available <= 0 || shares > available) {
      setTxState("error");
      setTxMessage(`You can withdraw up to ${vault.unlockedShares} free shares.`);
      return;
    }

    const outSymbol = vaultAssetChoice[vault.vaultId] ?? "XLM";
    const outAsset =
      outSymbol === "USDC"
        ? VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId
        : VERIFIED_TESTNET_TOKENS.XLM.contractId;
    const sharesRaw = BigInt(Math.round(shares * 1e7)).toString();

    setTxState("busy");
    setTxExplorerUrl(null);
    setWalletError(null);
    try {
      try {
        const res = await buildSignSubmitStep(
          {
            type: "vault_prepare_exit",
            sourceAddress: walletAddress,
            vaultId: vault.vaultId,
            outAsset,
            shares: sharesRaw,
            minOut: "1",
          },
          `Step 1 (Unwind & Convert to ${outSymbol}): `
        );
        setExitPreparedVaultIds((prev) => ({ ...prev, [vault.vaultId]: true }));
        setTxState("confirmed");
        setTxMessage(`Converted non-${outSymbol} positions. Click 2. Withdraw ${outSymbol}.`);
        setTxExplorerUrl(res.explorerUrl);
        await Promise.all([loadUserPortfolio(walletAddress), loadMarkets()]);
      } catch (v3Err) {
        if (/cancelled|canceled|declined|rejected/i.test(String(v3Err))) throw v3Err;
        // Legacy vault fallback: unwind non-matching venues then swap to outAsset
        const totalShares =
          (Number(vault.unlockedShares) || 0) + (Number(vault.lockedShares) || 0);
        const ratioBps =
          totalShares > 0 ? Math.min(10000, Math.max(1, Math.round((shares / totalShares) * 10000))) : 10000;
        const otherLegs = vault.positions.filter(
          (p) => p.assetId !== outAsset && BigInt(p.deployedRaw || "0") > 0n
        );
        let swapAssetId: string | null = null;
        let swapAmountRaw = 0n;
        let lastUrl: string | null = null;

        for (const leg of otherLegs) {
          const rawDep = BigInt(leg.deployedRaw);
          const safeFull = rawDep > 100n ? (rawDep * 9995n) / 10000n : rawDep;
          const pullRaw =
            ratioBps >= 9990
              ? safeFull
              : (rawDep * BigInt(ratioBps)) / 10000n;
          if (pullRaw <= 0n) continue;
          const r = await buildSignSubmitStep(
            {
              type: "vault_withdraw_from_venue",
              sourceAddress: walletAddress,
              vaultId: vault.vaultId,
              allocIndex: leg.index,
              amount: pullRaw.toString(),
            },
            `Unwinding ${leg.protocol} ${leg.asset}: `
          );
          lastUrl = r.explorerUrl;
          swapAssetId = leg.assetId;
          swapAmountRaw += pullRaw;
        }

        if (swapAssetId && swapAmountRaw > 0n) {
          const swapRes = await buildSignSubmitStep(
            {
              type: "vault_swap_idle",
              sourceAddress: walletAddress,
              vaultId: vault.vaultId,
              path: [swapAssetId, outAsset],
              amountIn: swapAmountRaw.toString(),
              amountOutMin: "1",
            },
            `Converting to ${outSymbol}: `
          );
          lastUrl = swapRes.explorerUrl;
        }

        setExitPreparedVaultIds((prev) => ({ ...prev, [vault.vaultId]: true }));
        setTxState("confirmed");
        setTxMessage(`Converted non-${outSymbol} positions. Click 2. Withdraw ${outSymbol}.`);
        setTxExplorerUrl(lastUrl);
        await Promise.all([loadUserPortfolio(walletAddress), loadMarkets()]);
      }
    } catch (err) {
      setTxState("error");
      setTxMessage(formatFriendlyError(err, "vault_prepare_exit"));
    }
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
      setTxMessage("This vault has no free shares to withdraw yet.");
      return;
    }
    if (shares > available) {
      setTxState("error");
      setTxMessage(
        `You can withdraw up to ${vault.unlockedShares} free shares from ${vault.name}.`
      );
      return;
    }
    const outSymbol = vaultAssetChoice[vault.vaultId] ?? "XLM";
    const outAsset =
      outSymbol === "USDC"
        ? VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId
        : VERIFIED_TESTNET_TOKENS.XLM.contractId;

    await executeWalletAction(
      {
        type: "vault_redeem",
        sourceAddress: walletAddress,
        vaultId: vault.vaultId,
        shares: BigInt(Math.round(shares * 1e7)).toString(),
        outAsset,
        minAmountOut: "1",
      },
      `Withdrawing to ${outSymbol}...`,
      `Withdrew ${shares} shares to ${outSymbol}.`
    );
    setExitPreparedVaultIds((prev) => ({ ...prev, [vault.vaultId]: false }));
  }

  async function handleRebalance(vault: UserVaultItem) {
    if (!walletAddress) return;
    if (BigInt(vault.lockedSharesRaw) > 0n) {
      setTxState("error");
      setTxMessage("Unlock collateral shares before rebalancing.");
      return;
    }
    setTxState("busy");
    setTxExplorerUrl(null);
    setWalletError(null);
    try {
      try {
        await buildSignSubmitStep(
          {
            type: "vault_rebalance_prepare",
            sourceAddress: walletAddress,
            vaultId: vault.vaultId,
          },
          "Step 1/2 (Rebalance & Convert): "
        );
        const step2 = await buildSignSubmitStep(
          {
            type: "vault_deploy_all_idle",
            sourceAddress: walletAddress,
            vaultId: vault.vaultId,
            minOutBps: 9000,
          },
          "Step 2/2 (Deploy to Targets): "
        );
        setTxState("confirmed");
        setTxMessage(`Rebalanced ${vault.name} to target strategy weights.`);
        setTxExplorerUrl(step2.explorerUrl);
        await Promise.all([loadUserPortfolio(walletAddress), loadMarkets()]);
      } catch (v3Err) {
        if (/cancelled|canceled|declined|rejected/i.test(String(v3Err))) throw v3Err;
        // Legacy vault fallback: unwind deployed venues -> swap excess asset -> deploy idle per asset
        const xlmId = VERIFIED_TESTNET_TOKENS.XLM.contractId;
        const usdcId = VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId;
        const xlmUsd = liveXlmPriceUsd || 0.12;
        const usdcUsd = portfolio?.prices?.usdcUsd || 1.0;

        let totalXlmRaw = BigInt(Math.round((Number(vault.idleXlm) || 0) * 1e7));
        let totalUsdcRaw = BigInt(Math.round((Number(vault.idleUsdc) || 0) * 1e7));

        for (const leg of vault.positions) {
          const dep = BigInt(leg.deployedRaw || "0");
          if (dep <= 0n) continue;
          const safePull = dep > 100n ? (dep * 9995n) / 10000n : dep;
          await buildSignSubmitStep(
            {
              type: "vault_withdraw_from_venue",
              sourceAddress: walletAddress,
              vaultId: vault.vaultId,
              allocIndex: leg.index,
              amount: safePull.toString(),
              minOut: "1",
            },
            `Unwinding ${leg.protocol} ${leg.asset}: `
          );
          if (leg.assetId === usdcId) totalUsdcRaw += safePull;
          else totalXlmRaw += safePull;
        }

        const xlmValUsd = (Number(totalXlmRaw) / 1e7) * xlmUsd;
        const usdcValUsd = (Number(totalUsdcRaw) / 1e7) * usdcUsd;
        const totalUsd = xlmValUsd + usdcValUsd;
        const targetUsdcPct = vault.positions
          .filter((p) => p.assetId === usdcId)
          .reduce((s, p) => s + p.weightPct, 0);
        const targetXlmPct = vault.positions
          .filter((p) => p.assetId === xlmId)
          .reduce((s, p) => s + p.weightPct, 0);

        const targetUsdcUsd = totalUsd * (targetUsdcPct / 100);
        const diffUsdcUsd = targetUsdcUsd - usdcValUsd;

        let lastUrl: string | null = null;
        if (diffUsdcUsd > 0.1 && totalXlmRaw > 0n) {
          // Need more USDC: swap excess XLM -> USDC
          const swapXlmRaw = BigInt(
            Math.min(Number(totalXlmRaw), Math.floor((diffUsdcUsd / xlmUsd) * 1e7))
          );
          if (swapXlmRaw > 0n) {
            const r = await buildSignSubmitStep(
              {
                type: "vault_swap_idle",
                sourceAddress: walletAddress,
                vaultId: vault.vaultId,
                path: [xlmId, usdcId],
                amountIn: swapXlmRaw.toString(),
                amountOutMin: "1",
              },
              "Converting excess XLM to USDC: "
            );
            lastUrl = r.explorerUrl;
          }
        } else if (diffUsdcUsd < -0.1 && totalUsdcRaw > 0n) {
          // Need more XLM: swap excess USDC -> XLM
          const swapUsdcRaw = BigInt(
            Math.min(Number(totalUsdcRaw), Math.floor((Math.abs(diffUsdcUsd) / usdcUsd) * 1e7))
          );
          if (swapUsdcRaw > 0n) {
            const r = await buildSignSubmitStep(
              {
                type: "vault_swap_idle",
                sourceAddress: walletAddress,
                vaultId: vault.vaultId,
                path: [usdcId, xlmId],
                amountIn: swapUsdcRaw.toString(),
                amountOutMin: "1",
              },
              "Converting excess USDC to XLM: "
            );
            lastUrl = r.explorerUrl;
          }
        }

        if (targetUsdcPct > 0) {
          const r = await buildSignSubmitStep(
            {
              type: "vault_allocate_idle",
              sourceAddress: walletAddress,
              vaultId: vault.vaultId,
              asset: usdcId,
              minOutBps: 9000,
            },
            "Deploying USDC to venues: "
          );
          lastUrl = r.explorerUrl;
        }
        if (targetXlmPct > 0) {
          const r = await buildSignSubmitStep(
            {
              type: "vault_allocate_idle",
              sourceAddress: walletAddress,
              vaultId: vault.vaultId,
              asset: xlmId,
              minOutBps: 9000,
            },
            "Deploying XLM to venues: "
          );
          lastUrl = r.explorerUrl;
        }

        setTxState("confirmed");
        setTxMessage(`Rebalanced ${vault.name} to target strategy weights.`);
        setTxExplorerUrl(lastUrl);
        await Promise.all([loadUserPortfolio(walletAddress), loadMarkets()]);
      }
    } catch (err) {
      setTxState("error");
      setTxMessage(formatFriendlyError(err, "vault_rebalance_prepare"));
    }
  }

  function openVaultEditor(vault: UserVaultItem) {
    if (editingVaultId === vault.vaultId) {
      setEditingVaultId(null);
      return;
    }
    let bUsdc = 0;
    let bXlm = 0;
    let bWeth = 0;
    let bWbtc = 0;
    let dXlm = 0;
    let dUsdc = 0;
    for (const p of vault.positions) {
      if (p.adapter === DEPLOYED_TRUSS_TESTNET_CONTRACTS.blendAdapter) {
        if (p.assetId === VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId) bUsdc += p.weightPct;
        else if (p.assetId === VERIFIED_TESTNET_TOKENS.XLM.contractId) bXlm += p.weightPct;
        else if (p.assetId === VERIFIED_TESTNET_TOKENS.BLEND_WETH.contractId) bWeth += p.weightPct;
        else if (p.assetId === VERIFIED_TESTNET_TOKENS.BLEND_WBTC.contractId) bWbtc += p.weightPct;
      } else if (p.adapter === DEPLOYED_TRUSS_TESTNET_CONTRACTS.defindexAdapter) {
        if (p.assetId === VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId) dUsdc += p.weightPct;
        else dXlm += p.weightPct;
      }
    }
    if (bUsdc + bXlm + bWeth + bWbtc + dXlm + dUsdc === 0) {
      bUsdc = 50;
      bXlm = 30;
      dXlm = 20;
    }
    setEditBlendUsdcInput(String(bUsdc));
    setEditBlendXlmInput(String(bXlm));
    setEditBlendWethInput(String(bWeth));
    setEditBlendWbtcInput(String(bWbtc));
    setEditDefindexXlmInput(String(dXlm));
    setEditDefindexUsdcInput(String(dUsdc));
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
    if (editBlendWethPct > 0) {
      allocations.push({
        adapter: DEPLOYED_TRUSS_TESTNET_CONTRACTS.blendAdapter,
        venue: VERIFIED_TESTNET_PROTOCOLS.blend.testnetV2Pool,
        asset: VERIFIED_TESTNET_TOKENS.BLEND_WETH.contractId,
        targetBps: editBlendWethPct * 100,
      });
    }
    if (editBlendWbtcPct > 0) {
      allocations.push({
        adapter: DEPLOYED_TRUSS_TESTNET_CONTRACTS.blendAdapter,
        venue: VERIFIED_TESTNET_PROTOCOLS.blend.testnetV2Pool,
        asset: VERIFIED_TESTNET_TOKENS.BLEND_WBTC.contractId,
        targetBps: editBlendWbtcPct * 100,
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
    if (editDefindexUsdcPct > 0) {
      allocations.push({
        adapter: DEPLOYED_TRUSS_TESTNET_CONTRACTS.defindexAdapter,
        venue: VERIFIED_TESTNET_PROTOCOLS.defindex.usdcVault,
        asset: VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId,
        targetBps: editDefindexUsdcPct * 100,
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

  async function handleUnwindVenue(vault: UserVaultItem, allocIndex: number, deployedRaw: string) {
    if (!walletAddress) return;
    const raw = BigInt(deployedRaw || "0");
    if (raw <= 0n) return;
    const safePull = raw > 100n ? (raw * 9995n) / 10000n : raw;
    await executeWalletAction(
      {
        type: "vault_withdraw_from_venue",
        sourceAddress: walletAddress,
        vaultId: vault.vaultId,
        allocIndex,
        amount: safePull.toString(),
        minOut: "1",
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
    const selectedVault = portfolio?.vaults.find((v) => v.vaultId === borrowVaultId);

    if (borrowMode === "borrow") {
      if (sharesAmt <= 0 || trssAmt <= 0) {
        setTxState("error");
        setTxMessage("Enter both shares to lock and TRSS amount to borrow.");
        return;
      }
      const maxUnlockedRaw = BigInt(selectedVault?.unlockedSharesRaw ?? "0");
      let sharesRaw = BigInt(Math.floor(sharesAmt * 1e7));
      if (
        maxUnlockedRaw > 0n &&
        (lockSharesInput.trim() === selectedVault?.unlockedShares || sharesRaw > maxUnlockedRaw)
      ) {
        sharesRaw = maxUnlockedRaw;
      }
      if (sharesRaw <= 0n) {
        setTxState("error");
        setTxMessage("You do not have free shares to lock in this strategy.");
        return;
      }
      await executeWalletAction(
        {
          type: "cdp_lock_and_borrow",
          sourceAddress: walletAddress,
          vaultId: borrowVaultId,
          shares: sharesRaw.toString(),
          trssAmount: BigInt(Math.round(trssAmt * 1e7)).toString(),
        },
        "Preparing collateral lock and TRSS borrow...",
        `Borrowed ${trssAmt} TRSS against your vault shares.`
      );
    } else {
      if (sharesAmt <= 0 || trssAmt <= 0) {
        setTxState("error");
        setTxMessage("Enter both TRSS to repay and shares to unlock.");
        return;
      }
      const maxLockedRaw = BigInt(selectedVault?.lockedSharesRaw ?? "0");
      const debtRaw = BigInt(selectedVault?.debtTrssRaw ?? "0");
      const walletTrssRaw = BigInt(portfolio?.balances.trssRaw ?? "0");

      let releaseRaw = BigInt(Math.floor(sharesAmt * 1e7));
      if (
        maxLockedRaw > 0n &&
        (lockSharesInput.trim() === selectedVault?.lockedShares || releaseRaw > maxLockedRaw)
      ) {
        releaseRaw = maxLockedRaw;
      }

      let repayRaw = BigInt(Math.round(trssAmt * 1e7));
      // If repaying >= 99.5% of debt, add tiny interest cushion (trss_cdp caps burn to exact debt)
      if (debtRaw > 0n && repayRaw * 1000n >= debtRaw * 995n) {
        const buffered = debtRaw + 50_000n;
        repayRaw = walletTrssRaw > 0n && buffered > walletTrssRaw ? walletTrssRaw : buffered;
      } else if (walletTrssRaw > 0n && repayRaw > walletTrssRaw) {
        repayRaw = walletTrssRaw;
      }

      await executeWalletAction(
        {
          type: "cdp_repay_and_release",
          sourceAddress: walletAddress,
          vaultId: borrowVaultId,
          trssAmount: repayRaw.toString(),
          releaseShares: releaseRaw.toString(),
        },
        "Preparing TRSS repayment and collateral unlock...",
        `Repaid TRSS and unlocked your collateral shares.`
      );
    }
  }

  // Live Borrow Position Simulator calculations matching on-chain trss_cdp risk_class=1
  const selectedBorrowVault =
    portfolio?.vaults.find((v) => v.vaultId === borrowVaultId) ?? portfolio?.vaults[0] ?? null;
  const borrowRisk = portfolio?.riskParams ?? {
    borrowRatePct: 4.0,
    haircutPct: 5,
    maxLtvPct: 65,
    liquidationThresholdPct: 75,
  };
  const liveXlmPriceUsd =
    portfolio?.prices?.xlmUsd ??
    Number(marketData?.oracles.find((o) => o.symbol === "XLM")?.priceUsd ?? 0.12);

  const borrowSim = (() => {
    if (!selectedBorrowVault || borrowMode === "reserve" || borrowMode === "liquidate") return null;
    const curLocked = Number(selectedBorrowVault.lockedShares) || 0;
    const curDebt = Number(selectedBorrowVault.debtTrss) || 0;
    const sharePrice = Number(selectedBorrowVault.sharePriceUsd) || 0;
    const deltaShares = Math.max(0, Number(lockSharesInput) || 0);
    const deltaTrss = Math.max(0, Number(trssAmountInput) || 0);

    const nextLocked =
      borrowMode === "borrow" ? curLocked + deltaShares : Math.max(0, curLocked - deltaShares);
    const nextDebt =
      borrowMode === "borrow" ? curDebt + deltaTrss : Math.max(0, curDebt - deltaTrss);

    const effCollateralUsd = nextLocked * sharePrice * (1 - borrowRisk.haircutPct / 100);
    const maxBorrowTrss = effCollateralUsd * (borrowRisk.maxLtvPct / 100);
    const ltvPct = effCollateralUsd > 0 ? (nextDebt / effCollateralUsd) * 100 : nextDebt > 0 ? 999 : 0;
    const healthFactor =
      nextDebt > 0 ? (effCollateralUsd * (borrowRisk.liquidationThresholdPct / 100)) / nextDebt : null;
    const exceedsMaxLtv = nextDebt > maxBorrowTrss + 0.0001;
    const dropToLiqPct = healthFactor !== null && healthFactor > 1 ? (1 - 1 / healthFactor) * 100 : 0;
    const estLiqXlmPrice =
      healthFactor !== null && healthFactor > 1
        ? liveXlmPriceUsd * (1 - dropToLiqPct / 100)
        : null;
    const netCarryPct =
      selectedBorrowVault.estimatedApyPct !== null
        ? Number((selectedBorrowVault.estimatedApyPct - borrowRisk.borrowRatePct).toFixed(2))
        : null;

    return {
      effCollateralUsd,
      maxBorrowTrss,
      ltvPct,
      healthFactor,
      exceedsMaxLtv,
      dropToLiqPct,
      estLiqXlmPrice,
      netCarryPct,
    };
  })();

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
    if (!walletAddress) return "Connect Freighter to view your account.";
    if (portfolio && !portfolio.funded) return "Fund your Testnet wallet with XLM to start.";
    if (portfolio && portfolio.summary.hasLowHealth)
      return "Collateral health is low. Consider repaying TRSS.";
    if (portfolio && portfolio.summary.activeVaultCount === 0)
      return "Connected. Create your first strategy vault.";
    if (portfolio?.summary.hasLockedCollateral)
      return "Locked shares are earning yield while backing TRSS.";
    return "Synced with live Stellar balances.";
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
                      sub:
                        walletAddress && portfolioBlendedApyPct !== null
                          ? `${formatRatePct(portfolioBlendedApyPct)} APY · +$${portfolio?.summary.totalEstMonthlyUsd ?? "0.00"}/mo`
                          : walletAddress && Number(portfolio?.summary.totalEstMonthlyUsd ?? 0) > 0
                            ? `+$${portfolio?.summary.totalEstMonthlyUsd}/mo`
                            : null,
                      tip:
                        walletAddress && portfolio
                          ? `Earning: $${portfolio.summary.totalEarningUsd ?? "0.00"} · Idle: $${portfolio.summary.totalIdleUsd ?? "0.00"}`
                          : null,
                    },
                    {
                      label: "Wallet XLM",
                      num: walletAddress ? Number(portfolio?.balances.xlm ?? 0) : 0,
                      prefix: "",
                      sub:
                        walletAddress && Number(portfolio?.balances.usdc ?? 0) > 0
                          ? `${portfolio?.balances.usdc} USDC`
                          : null,
                      tip: null,
                    },
                    {
                      label: "TRUSS Dollar",
                      num: walletAddress ? Number(portfolio?.balances.trss ?? 0) : 0,
                      prefix: "",
                      sub: "TRSS wallet",
                      tip: "TRUSS Dollar (TRSS): borrow against your earning vaults while keeping your yield active.",
                    },
                    {
                      label: "Borrowed TRSS",
                      num: walletAddress ? Number(portfolio?.summary.totalDebtTrss ?? 0) : 0,
                      prefix: "",
                      sub: null,
                      tip: null,
                    },
                  ].map((m) => (
                    <div key={m.label}>
                      <div className="inline-flex items-center gap-1 text-[12px] text-[#8E93A2]">
                        <span>{m.label}</span>
                        {m.tip && <InfoTip surface="dark" align="left" text={m.tip} />}
                      </div>
                      {walletAddress && loadingPortfolio && !portfolio ? (
                        <div className="mt-2 h-8 w-28 rounded-lg bg-white/15 animate-pulse" />
                      ) : (
                        <>
                          <div className="mt-1 text-[26px] sm:text-[30px] font-extrabold font-mono tracking-tight">
                            <AnimatedNumber value={m.num} decimals={2} prefix={m.prefix} />
                          </div>
                          {m.sub && (
                            <div className="mt-0.5 text-[11.5px] font-mono text-[#9CA1B0]">
                              {m.sub}
                            </div>
                          )}
                        </>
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
              TAB 1: OVERVIEW (LIVE MARKETS + RISK SCORES + TRSS PROTOCOL)
             ================================================================ */}
          {activeTab === "overview" && (
            <OverviewTab
              marketData={marketData}
              venueMetrics={venueMetrics}
              liveDefindexXlmApy={liveDefindexXlmApy}
              liveDefindexXlmApr={liveDefindexXlmApr}
              liveDefindexUsdcApy={liveDefindexUsdcApy}
              liveDefindexUsdcApr={liveDefindexUsdcApr}
              onAddVenueToBuilder={(vKey) => {
                if (builderWeights[vKey] === 0) toggleBuilderVenue(vKey);
                setBuilderOpen(true);
                setActiveTab("vaults");
              }}
              onOpenBuilder={() => {
                setBuilderOpen(true);
                setActiveTab("vaults");
              }}
              onNavigateTab={(tab) => setActiveTab(tab)}
            />
          )}

          {/* ================================================================
              TAB 2: VAULTS (YOUR OWNED VAULTS + STRATEGY BUILDER)
             ================================================================ */}
          {activeTab === "vaults" && (
            <div className="space-y-5">
              {/* Full-Width My Strategies */}
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-[20px] font-bold text-[#090A0D]">My Strategies</h2>
                  <div className="flex items-center gap-4">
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
                    <button
                      type="button"
                      onClick={() => setBuilderOpen(true)}
                      className="truss-btn-primary inline-flex items-center gap-1.5 bg-[#090A0D] px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-[#1E2028]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Strategy</span>
                    </button>
                  </div>
                </div>

                {!walletAddress ? (
                  <div className="truss-card-light rounded-[22px] p-10 text-center flex flex-col items-center space-y-4">
                    <TrussMascot state="curious" tone="obsidian" size={116} />
                    <div className="space-y-1.5">
                      <h3 className="text-[17px] font-bold text-[#090A0D]">Wallet not connected</h3>
                      <p className="text-[13px] text-[#646875]">
                        Connect Freighter to view or create vaults.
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
                      <h3 className="text-[17px] font-bold text-[#090A0D]">No strategies yet</h3>
                      <p className="text-[13px] text-[#646875]">
                        Build your first multi-venue Stellar yield strategy.
                      </p>
                    </div>
                    {!builderOpen && (
                      <button
                        type="button"
                        onClick={() => setBuilderOpen(true)}
                        className="truss-btn-primary inline-flex items-center gap-2 bg-[#090A0D] px-5 py-2.5 text-[13px] font-semibold text-white"
                      >
                        <Plus className="w-4 h-4" />
                        <span>New Strategy</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Compact Scannable My Strategies List (Collapsed by Default) */}
                    <div className="truss-card-light rounded-[20px] overflow-hidden">
                      <div className="grid grid-cols-[1fr_auto_auto_auto_20px] gap-4 px-5 py-3 border-b border-black/[0.06] text-[11px] uppercase tracking-wider text-[#767A87]">
                        <span>Strategy</span>
                        <span className="text-right">APY</span>
                        <span className="text-right">Position</span>
                        <span className="text-right">Debt</span>
                        <span />
                      </div>
                      <div className="divide-y divide-black/[0.05]">
                        {portfolio!.vaults.map((item) => {
                          const isSelected = activeStrategyVault?.vaultId === item.vaultId;
                          const isNotDeployed =
                            Number(item.earningUsd) <= 0.01 && !item.hasIdleAssets;
                          const isPendingDeploy = item.hasIdleAssets;
                          const isUndeployedState = isNotDeployed || isPendingDeploy;
                          return (
                            <button
                              key={item.vaultId}
                              type="button"
                              onClick={() => {
                                const nextId = isSelected ? "" : item.vaultId;
                                setSelectedVaultId(nextId);
                                if (nextId) setDepositVaultId(nextId);
                                setEditingVaultId(null);
                              }}
                              className={`w-full text-left grid grid-cols-[1fr_auto_auto_auto_20px] items-center gap-4 px-5 py-3.5 transition-colors ${
                                isSelected
                                  ? isUndeployedState
                                    ? "bg-[#FEFCE8]"
                                    : "bg-[#F4F5F8]"
                                  : isUndeployedState
                                    ? "bg-[#FEFCE8]/55 hover:bg-[#FEFCE8]"
                                    : "bg-white hover:bg-[#FAFAFC]"
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`h-2 w-2 rounded-[3px] shrink-0 ${
                                    isUndeployedState
                                      ? "bg-[#EAB308]"
                                      : isSelected
                                        ? "bg-[#090A0D]"
                                        : "bg-black/15"
                                  }`}
                                />
                                <div className="min-w-0">
                                  <div className="text-[13.5px] font-bold text-[#090A0D] truncate">
                                    {item.name}
                                  </div>
                                  <div className="text-[11px] font-mono text-[#767A87]">
                                    <span>{item.symbol}</span>
                                    {isNotDeployed && (
                                      <span className="font-semibold text-[#A16207]">
                                        {" "}
                                        · Not deployed
                                      </span>
                                    )}
                                    {isPendingDeploy && (
                                      <span className="font-semibold text-[#A16207]">
                                        {" "}
                                        · Ready to deploy
                                      </span>
                                    )}
                                    {!isUndeployedState && item.needsRebalance && (
                                      <span className="font-semibold text-[#B45309]">
                                        {" "}
                                        · Rebalance
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <div className="text-right font-mono text-[13px] font-bold text-[#090A0D] whitespace-nowrap">
                                {formatRatePct(item.estimatedApyPct)}
                              </div>
                              <div
                                className={`text-right font-mono text-[13px] font-bold whitespace-nowrap ${
                                  isUndeployedState ? "text-[#A16207]" : "text-[#090A0D]"
                                }`}
                              >
                                ${item.navUsd}
                              </div>
                              <div className="text-right font-mono text-[12px] text-[#646875] whitespace-nowrap">
                                {item.debtTrss} TRSS
                              </div>
                              <div className="flex justify-end text-[#767A87]">
                                {isSelected ? (
                                  <ChevronUp className="w-4 h-4 text-[#090A0D]" />
                                ) : (
                                  <ChevronDown className="w-4 h-4" />
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Selected Strategy Detail Manager */}
                    {(() => {
                      const v = activeStrategyVault;
                      if (!v) return null;
                      const mode = vaultActionTab[v.vaultId] ?? "deposit";
                      const supportsUsdc = true;
                      const selectedAsset =
                        vaultAssetChoice[v.vaultId] === "USDC" ? "USDC" : "XLM";
                      const selectedAssetId =
                        selectedAsset === "USDC"
                          ? VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId
                          : VERIFIED_TESTNET_TOKENS.XLM.contractId;
                      const needsDepositConversion = v.positions.some(
                        (p) => p.assetId !== selectedAssetId && p.weightPct > 0
                      );
                      const needsWithdrawConversion = v.positions.some(
                        (p) => p.assetId !== selectedAssetId && BigInt(p.deployedRaw || "0") > 0n
                      );
                      const step2DepositReady =
                        Boolean(convertedVaultIds[v.vaultId]) || v.hasIdleAssets;
                      const step2WithdrawReady = Boolean(exitPreparedVaultIds[v.vaultId]);
                      const walletAssetBalance =
                        selectedAsset === "USDC"
                          ? Number(portfolio?.balances.usdc ?? 0)
                          : Number(portfolio?.balances.xlm ?? 0);

                      return (
                        <div key={v.vaultId} className="truss-card-light rounded-[22px] p-6 space-y-5">
                          {/* Vault Header with Pixel-Aligned Est. APY and Value */}
                          <div className="flex flex-wrap items-center justify-between gap-4">
                            <div>
                              <div className="flex items-center gap-3">
                                <div className="text-[16px] font-bold text-[#090A0D] leading-snug">
                                  {v.name}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBorrowVaultId(v.vaultId);
                                    setActiveTab("borrow");
                                  }}
                                  className="truss-underline text-[11.5px] font-semibold text-[#525560] hover:text-[#090A0D]"
                                >
                                  <span>Borrow TRSS</span>
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopyVaultShare(v)}
                                  title="Copy shareable strategy blueprint URL"
                                  className="truss-underline text-[11.5px] font-semibold text-[#525560] hover:text-[#090A0D]"
                                >
                                  {copiedVaultId === v.vaultId ? (
                                    <>
                                      <Check className="w-3 h-3 text-[#16A34A]" />
                                      <span className="text-[#16A34A]">Copied</span>
                                    </>
                                  ) : (
                                    <>
                                      <Share2 className="w-3 h-3" />
                                      <span>Share</span>
                                    </>
                                  )}
                                </button>
                              </div>
                              <div className="text-[12.5px] text-[#646875] mt-0.5">
                                {v.symbol} · ${v.sharePriceUsd}
                              </div>
                            </div>
                            <div className="flex items-start gap-7 text-right">
                              <div>
                                <div className="h-4 flex items-center justify-end gap-1 text-[11px] uppercase tracking-wider text-[#767A87] leading-none">
                                  <span>Est. APY</span>
                                  <InfoTip
                                    align="right"
                                    text={`Live weighted APY${v.estimatedAprPct !== null ? ` (${formatRatePct(v.estimatedAprPct)} base APR)` : ""}. Est. earnings: $${v.estDailyUsd}/day · $${v.estMonthlyUsd}/mo · $${v.estYearlyUsd}/yr.`}
                                  />
                                </div>
                                <div className="mt-1.5 text-[22px] leading-none font-extrabold font-mono text-[#090A0D]">
                                  {formatRatePct(v.estimatedApyPct)}
                                </div>
                              </div>
                              <div>
                                <div className="h-4 flex items-center justify-end gap-1 text-[11px] uppercase tracking-wider text-[#767A87] leading-none">
                                  <span>Value</span>
                                  <InfoTip
                                    align="right"
                                    text={`Earning in venues: $${v.earningUsd} · Idle in vault: $${v.idleUsd}`}
                                  />
                                </div>
                                <div className="mt-1.5 text-[22px] leading-none font-extrabold font-mono text-[#090A0D]">
                                  <AnimatedNumber
                                    value={Number(v.navUsd)}
                                    decimals={2}
                                    prefix="$"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Separate Deposit / Withdraw Tabs + XLM/USDC Asset Switch */}
                          <div className="border-b border-black/[0.07] flex items-center justify-between gap-4">
                            <div className="flex items-center gap-6">
                              <button
                                type="button"
                                data-active={mode === "deposit" ? "true" : "false"}
                                onClick={() =>
                                  setVaultActionTab((prev) => ({ ...prev, [v.vaultId]: "deposit" }))
                                }
                                className={`truss-underline pb-2.5 text-[13px] font-semibold ${
                                  mode === "deposit"
                                    ? "text-[#090A0D]"
                                    : "text-[#646875] hover:text-[#090A0D]"
                                }`}
                              >
                                <ArrowDownToLine className="w-3.5 h-3.5" />
                                <span>Deposit {selectedAsset}</span>
                              </button>
                              <button
                                type="button"
                                data-active={mode === "withdraw" ? "true" : "false"}
                                onClick={() =>
                                  setVaultActionTab((prev) => ({ ...prev, [v.vaultId]: "withdraw" }))
                                }
                                className={`truss-underline pb-2.5 text-[13px] font-semibold ${
                                  mode === "withdraw"
                                    ? "text-[#090A0D]"
                                    : "text-[#646875] hover:text-[#090A0D]"
                                }`}
                              >
                                <ArrowUpFromLine className="w-3.5 h-3.5" />
                                <span>Withdraw {selectedAsset}</span>
                              </button>
                            </div>

                            {supportsUsdc && (
                              <div className="flex items-center gap-3 pb-2.5 text-[11.5px] font-mono">
                                {(["XLM", "USDC"] as const).map((sym) => (
                                  <button
                                    key={sym}
                                    type="button"
                                    data-active={selectedAsset === sym ? "true" : "false"}
                                    onClick={() =>
                                      setVaultAssetChoice((prev) => ({ ...prev, [v.vaultId]: sym }))
                                    }
                                    className={`truss-underline font-bold ${
                                      selectedAsset === sym
                                        ? "text-[#090A0D]"
                                        : "text-[#8E93A2] hover:text-[#090A0D]"
                                    }`}
                                  >
                                    {sym}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Amount Input Row (Matches Reference Layout) */}
                          {mode === "deposit" ? (
                            <div className="space-y-4">
                              <div className="space-y-2">
                                <div className="flex items-center justify-between text-[12.5px]">
                                  <span className="font-medium text-[#525560]">
                                    Deposit Amount ({selectedAsset})
                                  </span>
                                  <span className="font-mono text-[#646875]">
                                    Wallet:{" "}
                                    {walletAssetBalance.toLocaleString("en-US", {
                                      minimumFractionDigits: 2,
                                      maximumFractionDigits: 2,
                                    })}{" "}
                                    {selectedAsset}
                                  </span>
                                </div>
                                <div className="flex items-center gap-3">
                                  <input
                                    type="number"
                                    min="1"
                                    step="1"
                                    value={depositVaultId === v.vaultId ? depositAmountXlm : "50"}
                                    onChange={(e) => {
                                      setDepositVaultId(v.vaultId);
                                      setDepositAmountXlm(e.target.value);
                                    }}
                                    className="flex-1 rounded-[10px] border border-black/[0.12] bg-[#F4F5F8] px-4 py-3 text-[15px] font-mono text-[#090A0D] focus:border-[#090A0D] focus:bg-white focus:outline-none"
                                    placeholder="0.00"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const maxAmt =
                                        selectedAsset === "XLM"
                                          ? Math.max(0, walletAssetBalance - 2)
                                          : Math.max(0, walletAssetBalance);
                                      setDepositVaultId(v.vaultId);
                                      setDepositAmountXlm(maxAmt.toFixed(2));
                                    }}
                                    className="px-3 py-2 text-[13px] font-bold text-[#090A0D] truss-underline shrink-0"
                                  >
                                    Max
                                  </button>
                                </div>
                              </div>

                              {/* Clean Key-Value Position Summary */}
                              <div className="border-t border-black/[0.06] pt-3.5 space-y-2 text-[12.5px]">
                                <div className="flex items-center justify-between">
                                  <span className="text-[#646875]">Free Shares</span>
                                  <span className="font-mono font-semibold text-[#090A0D]">
                                    {v.unlockedShares}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between">
                                  <span className="text-[#646875]">Earning / Idle</span>
                                  <span className="font-mono font-semibold text-[#090A0D]">
                                    ${v.earningUsd} / ${v.idleUsd}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between">
                                  <span className="text-[#646875]">Est. Monthly Yield</span>
                                  <span className="font-mono font-semibold text-[#090A0D]">
                                    +${v.estMonthlyUsd}
                                  </span>
                                </div>
                              </div>

                              {/* Live Auto-Conversion Preview inside Step 1 */}
                              {needsDepositConversion && (
                                <div className="rounded-xl bg-[#F8F9FB] border border-black/[0.06] px-3.5 py-2.5 flex items-start justify-between gap-3 text-[12px]">
                                  <div className="flex items-center gap-2 text-[#525560] shrink-0 pt-0.5">
                                    <ProtocolLogo protocol="soroswap" size={20} />
                                    <span>Auto-convert</span>
                                  </div>
                                  {loadingDepositPreview ? (
                                    <div className="h-3.5 w-32 rounded bg-black/[0.08] animate-pulse mt-1" />
                                  ) : depositSwapPreview.length > 0 ? (
                                    <div className="flex flex-col items-end gap-0.5 font-mono font-semibold text-[#090A0D]">
                                      {depositSwapPreview.map((row) => (
                                        <span key={`${row.inSym}-${row.outSym}`}>
                                          {row.inAmt} {row.inSym} -&gt; {row.outAmt} {row.outSym}
                                        </span>
                                      ))}
                                    </div>
                                  ) : (
                                    <span className="font-mono text-[#767A87] pt-0.5">
                                      Live quote ready
                                    </span>
                                  )}
                                </div>
                              )}

                              {/* 2-Step Convert & Deposit | Deploy to Venues Action Bar */}
                              {needsDepositConversion ? (
                                <div className="grid grid-cols-2 gap-3 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => handleDepositStep1(v)}
                                    disabled={txState === "busy"}
                                    className={`truss-btn-primary inline-flex items-center justify-center gap-2 px-4 py-3 text-[13px] font-semibold transition-all disabled:opacity-45 ${
                                      step2DepositReady
                                        ? "bg-[#F4F5F8] text-[#646875] border border-black/[0.08] hover:text-[#090A0D]"
                                        : "bg-[#090A0D] text-white hover:bg-[#1E2028]"
                                    }`}
                                  >
                                    {step2DepositReady && (
                                      <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                                    )}
                                    <span>1. Convert &amp; Deposit</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDepositStep2(v)}
                                    disabled={!step2DepositReady || txState === "busy"}
                                    className={`truss-btn-primary inline-flex items-center justify-center gap-2 px-4 py-3 text-[13px] font-semibold transition-all ${
                                      step2DepositReady
                                        ? "bg-[#090A0D] text-white hover:bg-[#1E2028]"
                                        : "bg-[#E6E8EE] text-[#8E93A2] cursor-not-allowed"
                                    }`}
                                  >
                                    <Layers className="w-3.5 h-3.5" />
                                    <span>2. Deploy to Venues</span>
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleDepositStep1(v)}
                                  disabled={txState === "busy"}
                                  className="truss-btn-primary w-full inline-flex items-center justify-center gap-2 bg-[#090A0D] px-4 py-3 text-[13px] font-semibold text-white hover:bg-[#1E2028] disabled:opacity-45"
                                >
                                  <Plus className="w-4 h-4" />
                                  <span>Deposit &amp; Deploy {selectedAsset}</span>
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-4">
                              <div className="space-y-2">
                                <div className="flex items-center justify-between text-[12.5px]">
                                  <span className="font-medium text-[#525560]">
                                    Withdraw Shares
                                  </span>
                                  <span className="font-mono text-[#646875]">
                                    Free: {v.unlockedShares} shares
                                  </span>
                                </div>
                                <div className="flex items-center gap-3">
                                  <input
                                    type="number"
                                    min="0.1"
                                    step="0.5"
                                    value={redeemSharesInput}
                                    onChange={(e) => setRedeemSharesInput(e.target.value)}
                                    className="flex-1 rounded-[10px] border border-black/[0.12] bg-[#F4F5F8] px-4 py-3 text-[15px] font-mono text-[#090A0D] focus:border-[#090A0D] focus:bg-white focus:outline-none"
                                    placeholder="0.0000"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setRedeemSharesInput(v.unlockedShares)}
                                    disabled={Number(v.unlockedShares) <= 0}
                                    className="px-3 py-2 text-[13px] font-bold text-[#090A0D] truss-underline disabled:opacity-35 shrink-0"
                                  >
                                    Max
                                  </button>
                                </div>
                              </div>

                              <div className="border-t border-black/[0.06] pt-3.5 space-y-2 text-[12.5px]">
                                <div className="flex items-center justify-between">
                                  <span className="text-[#646875]">Free Shares</span>
                                  <span className="font-mono font-semibold text-[#090A0D]">
                                    {v.unlockedShares}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between">
                                  <span className="text-[#646875]">Locked Collateral</span>
                                  <span className="font-mono font-semibold text-[#090A0D]">
                                    {v.lockedShares}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between">
                                  <span className="text-[#646875]">Est. Value</span>
                                  <span className="font-mono font-semibold text-[#090A0D]">
                                    $
                                    {(
                                      Math.min(
                                        Number(redeemSharesInput) || 0,
                                        Number(v.unlockedShares)
                                      ) * Number(v.sharePriceUsd)
                                    ).toFixed(2)}
                                  </span>
                                </div>
                              </div>

                              {needsWithdrawConversion ? (
                                <div className="grid grid-cols-2 gap-3 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => handleWithdrawStep1(v)}
                                    disabled={Number(v.unlockedShares) <= 0 || txState === "busy"}
                                    className={`truss-btn-primary inline-flex items-center justify-center gap-2 px-4 py-3 text-[13px] font-semibold transition-all disabled:opacity-40 ${
                                      step2WithdrawReady
                                        ? "bg-[#F4F5F8] text-[#646875] border border-black/[0.08] hover:text-[#090A0D]"
                                        : "bg-[#090A0D] text-white hover:bg-[#1E2028]"
                                    }`}
                                  >
                                    {step2WithdrawReady && (
                                      <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                                    )}
                                    <span>1. Unwind &amp; Convert</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRedeem(v)}
                                    disabled={
                                      !step2WithdrawReady ||
                                      Number(v.unlockedShares) <= 0 ||
                                      txState === "busy"
                                    }
                                    className={`truss-btn-primary inline-flex items-center justify-center gap-2 px-4 py-3 text-[13px] font-semibold transition-all ${
                                      step2WithdrawReady
                                        ? "bg-[#090A0D] text-white hover:bg-[#1E2028]"
                                        : "bg-[#E6E8EE] text-[#8E93A2] cursor-not-allowed"
                                    }`}
                                  >
                                    <span>2. Withdraw {selectedAsset}</span>
                                    <ArrowRight className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleRedeem(v)}
                                  disabled={Number(v.unlockedShares) <= 0 || txState === "busy"}
                                  className="truss-btn-primary w-full inline-flex items-center justify-center gap-2 bg-[#090A0D] px-4 py-3 text-[13px] font-semibold text-white hover:bg-[#1E2028] disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                  <span>Withdraw to {selectedAsset}</span>
                                  <ArrowRight className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          )}

                          {/* Current Venue Allocations + Drift Rebalance + Manage Strategy */}
                          <div className="pt-4 border-t border-black/[0.06] space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="inline-flex items-center gap-2">
                                <span className="text-[11.5px] uppercase tracking-wider text-[#767A87]">
                                  Allocations
                                </span>
                                {v.needsRebalance && (
                                  <span className="text-[11px] font-mono font-semibold text-[#B45309]">
                                    · {v.maxDriftPct}% drift
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-4">
                                {v.needsRebalance && (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleRebalance(v)}
                                      disabled={
                                        BigInt(v.lockedSharesRaw) > 0n || txState === "busy"
                                      }
                                      className="truss-underline text-[12px] font-semibold text-[#090A0D] disabled:opacity-40"
                                    >
                                      <RefreshCw className="w-3.5 h-3.5" />
                                      <span>Rebalance</span>
                                    </button>
                                    <InfoTip
                                      align="right"
                                      text="Unwinds positions, converts excess assets via Soroswap, and redeploys to match your target percentages."
                                    />
                                  </div>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openVaultEditor(v)}
                                  className="truss-underline text-[12px] font-semibold text-[#090A0D]"
                                >
                                  <SlidersHorizontal className="w-3.5 h-3.5" />
                                  <span>{editingVaultId === v.vaultId ? "Close" : "Manage"}</span>
                                </button>
                              </div>
                            </div>

                          <div className="space-y-2">
                            {v.positions.map((p) => {
                              const isVenueUndeployed = BigInt(p.deployedRaw || "0") === 0n;
                              return (
                                <div
                                  key={`${v.vaultId}-${p.index}`}
                                  className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[12px] transition-colors ${
                                    isVenueUndeployed
                                      ? "bg-[#FEFCE8]/70 border-[#EAB308]/45"
                                      : "bg-[#FAFAFC] border-black/[0.05]"
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <ProtocolLogo protocol={p.protocolKey} size={26} />
                                    <span className="font-semibold text-[#090A0D]">
                                      {p.protocol} · {p.asset}
                                    </span>
                                    <InfoTip
                                      align="left"
                                      text={`${p.yieldSource}${p.utilizationPct !== null ? ` Pool utilization: ${p.utilizationPct}%.` : ""}${p.aprPct !== null ? ` Base APR: ${formatRatePct(p.aprPct)}.` : ""}`}
                                    />
                                  </div>
                                  <div className="flex items-center gap-3.5 shrink-0 font-mono">
                                    <span className="font-bold text-[#090A0D]">
                                      {formatRatePct(p.apyPct)}
                                    </span>
                                    {isVenueUndeployed ? (
                                      <span className="text-[#A16207] font-semibold">
                                        {p.weightPct}% · Not deployed
                                      </span>
                                    ) : (
                                      <span className="text-[#646875]">
                                        {p.weightPct}%
                                        {Math.abs(p.driftPct) >= 3 && Number(v.earningUsd) > 0.05
                                          ? ` (now ${p.actualPct}%)`
                                          : ""}{" "}
                                        · {p.deployed}
                                      </span>
                                    )}
                                    {!isVenueUndeployed && (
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
                              );
                            })}
                          </div>

                          {/* Inline Deployed Strategy Weight Editor */}
                          {editingVaultId === v.vaultId && (
                            <div className="mt-3 rounded-xl bg-[#F4F5F8] border border-black/[0.08] p-4 space-y-4">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-[#090A0D]">Edit Weights</span>
                                  {editProjectedApy !== null && (
                                    <span className="font-mono text-[11.5px] text-[#525560]">
                                      · {formatRatePct(editProjectedApy)} APY
                                    </span>
                                  )}
                                </div>
                                <span
                                  className={`font-mono font-bold ${
                                    editTotalPct === 100 ? "text-[#090A0D]" : "text-[#DC2626]"
                                  }`}
                                >
                                  {editTotalPct}% / 100%
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] border-b border-black/[0.06] pb-2.5">
                                <span className="text-[#646875]">Auto-Optimize:</span>
                                <div className="flex items-center gap-3.5">
                                  {(
                                    [
                                      { id: "conservative", label: "Conservative" },
                                      { id: "balanced", label: "Balanced" },
                                      { id: "max_yield", label: "Max Yield" },
                                    ] as const
                                  ).map((opt) => (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      disabled={BigInt(v.lockedSharesRaw) > 0n}
                                      onClick={() => applyEditOptimize(opt.id)}
                                      className="truss-underline font-semibold text-[#090A0D] disabled:opacity-40"
                                    >
                                      {opt.label}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              {BigInt(v.lockedSharesRaw) > 0n && (
                                <p className="text-[12px] text-[#B45309]">
                                  Unlock collateral shares before editing weights.
                                </p>
                              )}

                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                {[
                                  {
                                    label: "Blend USDC %",
                                    val: editBlendUsdcInput,
                                    set: setEditBlendUsdcInput,
                                    fill: () =>
                                      setEditBlendUsdcInput(
                                        String(Math.max(0, 100 - (editTotalPct - editBlendUsdcPct)))
                                      ),
                                  },
                                  {
                                    label: "Blend XLM %",
                                    val: editBlendXlmInput,
                                    set: setEditBlendXlmInput,
                                    fill: () =>
                                      setEditBlendXlmInput(
                                        String(Math.max(0, 100 - (editTotalPct - editBlendXlmPct)))
                                      ),
                                  },
                                  {
                                    label: "Blend wETH %",
                                    val: editBlendWethInput,
                                    set: setEditBlendWethInput,
                                    fill: () =>
                                      setEditBlendWethInput(
                                        String(Math.max(0, 100 - (editTotalPct - editBlendWethPct)))
                                      ),
                                  },
                                  {
                                    label: "Blend wBTC %",
                                    val: editBlendWbtcInput,
                                    set: setEditBlendWbtcInput,
                                    fill: () =>
                                      setEditBlendWbtcInput(
                                        String(Math.max(0, 100 - (editTotalPct - editBlendWbtcPct)))
                                      ),
                                  },
                                  {
                                    label: "DeFindex XLM %",
                                    val: editDefindexXlmInput,
                                    set: setEditDefindexXlmInput,
                                    fill: () =>
                                      setEditDefindexXlmInput(
                                        String(
                                          Math.max(0, 100 - (editTotalPct - editDefindexXlmPct))
                                        )
                                      ),
                                  },
                                  {
                                    label: "DeFindex USDC %",
                                    val: editDefindexUsdcInput,
                                    set: setEditDefindexUsdcInput,
                                    fill: () =>
                                      setEditDefindexUsdcInput(
                                        String(
                                          Math.max(0, 100 - (editTotalPct - editDefindexUsdcPct))
                                        )
                                      ),
                                  },
                                ].map((f) => (
                                  <div key={f.label} className="space-y-1 text-[11.5px]">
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
                                  </div>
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
                      );
                    })()}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================
              TAB 3: BORROW TRSS / REPAY / STABILITY RESERVE REDEEM
             ================================================================ */}
          {activeTab === "borrow" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
              <div className="lg:col-span-6 space-y-5">
                <div className="flex items-center gap-2">
                  <h2 className="text-[20px] font-bold text-[#090A0D]">TRUSS Dollar (TRSS)</h2>
                  <InfoTip
                    align="left"
                    text="Lock your earning strategy shares to borrow TRUSS Dollar (TRSS) without pausing your yield."
                  />
                </div>
                {!walletAddress || (portfolio?.vaults.length ?? 0) === 0 ? (
                  <div className="truss-card-light rounded-[22px] p-10 text-center flex flex-col items-center space-y-4">
                    <TrussMascot
                      state={walletAddress ? "sleeping" : "curious"}
                      tone="obsidian"
                      size={118}
                    />
                    <div className="space-y-1.5">
                      <h3 className="text-[17px] font-bold text-[#090A0D]">
                        {walletAddress ? "No vaults yet" : "Connect wallet to borrow"}
                      </h3>
                      <p className="text-[13px] text-[#646875]">
                        {walletAddress
                          ? "Fund a strategy vault first to lock shares for TRSS."
                          : "Connect Freighter to manage collateral and debt."}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    {portfolio!.vaults.map((v) => {
                      const isPicked = selectedBorrowVault?.vaultId === v.vaultId;
                      return (
                        <button
                          key={v.vaultId}
                          type="button"
                          onClick={() => setBorrowVaultId(v.vaultId)}
                          className={`w-full text-left truss-card-light rounded-[22px] p-5 space-y-3.5 transition-all ${
                            isPicked
                              ? "ring-1 ring-[#090A0D] bg-white"
                              : "hover:border-black/[0.16]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-[15px] font-bold text-[#090A0D] truncate">
                                {v.name}
                              </div>
                              <div className="text-[12px] font-mono text-[#646875] mt-0.5">
                                {v.unlockedShares} free · {v.lockedShares} locked
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="text-[11px] text-[#767A87]">Health</div>
                              <div
                                className={`text-[17px] font-bold font-mono ${
                                  v.healthFactor === null
                                    ? "text-[#090A0D]"
                                    : Number(v.healthFactor) < 1.2
                                      ? "text-[#DC2626]"
                                      : Number(v.healthFactor) < 1.5
                                        ? "text-[#B45309]"
                                        : "text-[#16A34A]"
                                }`}
                              >
                                {v.healthFactor ? `${v.healthFactor}x` : "No Debt"}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center justify-between pt-3 border-t border-black/[0.06] text-[12.5px]">
                            <span className="text-[#646875]">Active Debt</span>
                            <span className="font-mono font-bold text-[#090A0D]">
                              {v.debtTrss} TRSS
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Compact Live On-Chain Oracle & Risk Guard Status */}
                {(() => {
                  const oracleAges = (marketData?.oracles ?? []).map((o) => o.ageSeconds);
                  const maxAge = oracleAges.length > 0 ? Math.max(...oracleAges) : null;
                  const oracleFresh = maxAge !== null && maxAge <= 900;
                  return (
                    <div className="truss-card-light rounded-[20px] p-5 space-y-3.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-[12.5px] font-bold text-[#090A0D]">
                          <ShieldCheck className="w-4 h-4 text-[#090A0D]" />
                          <span>Oracle &amp; Risk Guards</span>
                          <InfoTip
                            align="left"
                            text="On-chain Reflector SEP-40 oracle freshness guard blocks stale pricing (>900s). Borrowing, unlocking, and liquidations enforce these parameters directly in Soroban."
                          />
                        </div>
                        <div className="inline-flex items-center gap-1.5 text-[11.5px] font-mono">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              maxAge === null
                                ? "bg-black/20"
                                : oracleFresh
                                  ? "bg-[#16A34A]"
                                  : "bg-[#DC2626]"
                            }`}
                          />
                          <span className="text-[#525560]">
                            {maxAge === null
                              ? "Checking..."
                              : oracleFresh
                                ? `Fresh · ${maxAge}s ago`
                                : `Stale · ${maxAge}s`}
                          </span>
                        </div>
                      </div>
                      <div className="grid grid-cols-4 gap-2 pt-2 border-t border-black/[0.06] text-[11.5px]">
                        <div>
                          <div className="text-[#767A87]">Max LTV</div>
                          <div className="font-mono font-bold text-[#090A0D]">
                            {borrowRisk.maxLtvPct}%
                          </div>
                        </div>
                        <div>
                          <div className="text-[#767A87]">Liq. Threshold</div>
                          <div className="font-mono font-bold text-[#090A0D]">
                            {borrowRisk.liquidationThresholdPct}%
                          </div>
                        </div>
                        <div>
                          <div className="text-[#767A87]">Haircut</div>
                          <div className="font-mono font-bold text-[#090A0D]">
                            {borrowRisk.haircutPct}%
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[#767A87]">Borrow Rate</div>
                          <div className="font-mono font-bold text-[#090A0D]">
                            {borrowRisk.borrowRatePct.toFixed(1)}%
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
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
                    <div className="inline-flex items-center gap-1">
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
                      <InfoTip
                        align="right"
                        text="Burn TRSS directly against the stability reserve for XLM or USDC at live market rates."
                      />
                    </div>
                    <button
                      type="button"
                      data-active={borrowMode === "liquidate" ? "true" : "false"}
                      onClick={() => setBorrowMode("liquidate")}
                      className={`truss-underline pb-1 text-[13.5px] font-bold ${
                        borrowMode === "liquidate" ? "text-[#090A0D]" : "text-[#767A87]"
                      }`}
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>Liquidations</span>
                    </button>
                  </div>

                  {borrowMode === "liquidate" ? (
                    <LiquidationPanel
                      walletAddress={walletAddress}
                      activeVaultId={borrowVaultId}
                      busy={txState === "busy"}
                      onLiquidate={async ({ borrower, vaultId, repayAmountRaw }) => {
                        await executeWalletAction(
                          {
                            type: "cdp_liquidate",
                            sourceAddress: walletAddress!,
                            borrower,
                            vaultId,
                            repayAmount: repayAmountRaw,
                          },
                          "Preparing permissionless liquidation...",
                          "Liquidation executed on Stellar Testnet."
                        );
                      }}
                    />
                  ) : borrowMode === "reserve" ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5 text-[12.5px] font-medium text-[#525560]">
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
                        </div>
                        <div className="space-y-1.5 text-[12.5px] font-medium text-[#525560]">
                          <div>Receive Asset</div>
                          <select
                            value={reserveOutAsset}
                            onChange={(e) => setReserveOutAsset(e.target.value as "XLM" | "USDC")}
                            className="w-full rounded-[10px] border border-black/[0.12] bg-[#FAFAFC] px-3.5 py-2.5 text-[13.5px] font-semibold text-[#090A0D] focus:border-[#090A0D] focus:bg-white focus:outline-none"
                          >
                            <option value="XLM">XLM</option>
                            <option value="USDC">USDC</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-1.5 text-[12.5px] font-medium text-[#525560]">
                        <div>Select Vault</div>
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
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5 text-[12.5px] font-medium text-[#525560]">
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
                        </div>
                        <div className="space-y-1.5 text-[12.5px] font-medium text-[#525560]">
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
                                  const effCol =
                                    sharesTotal *
                                    Number(selected.sharePriceUsd) *
                                    (1 - borrowRisk.haircutPct / 100);
                                  const safeTrss = Math.max(
                                    0,
                                    effCol * ((borrowRisk.maxLtvPct - 5) / 100) -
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
                        </div>
                      </div>
                      {/* Live Borrow Position Simulator & Net Carry Preview */}
                      {borrowSim && (
                        <div className="rounded-xl bg-[#F8F9FB] border border-black/[0.06] p-4 space-y-3 text-[12.5px]">
                          <div className="flex items-center justify-between">
                            <div className="inline-flex items-center gap-1 text-[#646875]">
                              <span>Projected Health</span>
                              <InfoTip
                                align="left"
                                text={`Liquidation begins below 1.00x (at ${borrowRisk.liquidationThresholdPct}% of haircutted collateral). Keep above 1.50x for a safe buffer.`}
                              />
                            </div>
                            <span
                              className={`font-mono font-bold ${
                                borrowSim.healthFactor === null
                                  ? "text-[#090A0D]"
                                  : borrowSim.healthFactor < 1.2
                                    ? "text-[#DC2626]"
                                    : borrowSim.healthFactor < 1.5
                                      ? "text-[#B45309]"
                                      : "text-[#16A34A]"
                              }`}
                            >
                              {borrowSim.healthFactor !== null
                                ? `${borrowSim.healthFactor.toFixed(2)}x`
                                : "No Debt"}
                            </span>
                          </div>

                          {/* LTV Utilization Bar */}
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11.5px] font-mono">
                              <span className="text-[#767A87]">
                                LTV {Math.min(999, borrowSim.ltvPct).toFixed(1)}% /{" "}
                                {borrowRisk.maxLtvPct}% max
                              </span>
                              <span className="text-[#525560]">
                                Max {borrowSim.maxBorrowTrss.toFixed(2)} TRSS
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded bg-[#E6E8EE] overflow-hidden">
                              <div
                                style={{
                                  width: `${Math.min(
                                    100,
                                    (borrowSim.ltvPct / borrowRisk.maxLtvPct) * 100
                                  )}%`,
                                }}
                                className={`h-full transition-all ${
                                  borrowSim.exceedsMaxLtv ? "bg-[#DC2626]" : "bg-[#090A0D]"
                                }`}
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-3 pt-1 border-t border-black/[0.05]">
                            <div>
                              <div className="inline-flex items-center gap-1 text-[11px] text-[#767A87]">
                                <span>Liq. Buffer</span>
                                <InfoTip
                                  align="left"
                                  text="Estimated collateral drop and equivalent XLM price where health reaches 1.00x."
                                />
                              </div>
                              <div className="mt-0.5 font-mono font-semibold text-[#090A0D]">
                                {borrowSim.estLiqXlmPrice !== null
                                  ? `-${borrowSim.dropToLiqPct.toFixed(0)}% ($${borrowSim.estLiqXlmPrice.toFixed(4)})`
                                  : "--"}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="inline-flex items-center justify-end gap-1 text-[11px] text-[#767A87]">
                                <span>Net Carry</span>
                                <InfoTip
                                  align="right"
                                  text={`Vault Est. APY minus ${borrowRisk.borrowRatePct.toFixed(1)}% annual TRSS borrow fee.`}
                                />
                              </div>
                                <div className="mt-0.5 font-mono font-semibold text-[#090A0D]">
                                  {borrowSim.netCarryPct !== null
                                    ? `${borrowSim.netCarryPct >= 0 ? "+" : ""}${formatRatePct(borrowSim.netCarryPct)}`
                                    : "--"}
                                </div>
                                {selectedBorrowVault && (
                                  <div className="text-[10.5px] font-mono text-[#646875]">
                                    {(() => {
                                      const monthlyYield = Number(selectedBorrowVault.estMonthlyUsd) || 0;
                                      const nextDebt =
                                        borrowMode === "borrow"
                                          ? (Number(selectedBorrowVault.debtTrss) || 0) +
                                            Math.max(0, Number(trssAmountInput) || 0)
                                          : Math.max(
                                              0,
                                              (Number(selectedBorrowVault.debtTrss) || 0) -
                                                Math.max(0, Number(trssAmountInput) || 0)
                                            );
                                      const monthlyFee =
                                        (nextDebt * (borrowRisk.borrowRatePct / 100)) / 12;
                                      const netMo = monthlyYield - monthlyFee;
                                      return `${netMo >= 0 ? "+" : "-"}$${Math.abs(netMo).toFixed(2)}/mo net`;
                                    })()}
                                  </div>
                                )}
                              </div>
                            </div>

                            {borrowSim.exceedsMaxLtv && (
                              <div className="text-[11.5px] font-medium text-[#DC2626]">
                                Exceeds {borrowRisk.maxLtvPct}% borrow limit. Lock more shares or
                                lower TRSS amount.
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}

                  {borrowMode !== "liquidate" && (
                    <button
                      type="submit"
                      disabled={
                        !walletAddress ||
                        txState === "busy" ||
                        (borrowMode !== "reserve" && !borrowVaultId) ||
                        (borrowMode === "borrow" && Boolean(borrowSim?.exceedsMaxLtv))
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
                  )}
                </form>
              </div>
            </div>
          )}

          {/* ================================================================
              TAB 4: SWAP + LIVE LIQUIDITY POOLS
             ================================================================ */}
          {activeTab === "swap" && (
            <SwapTab
              walletAddress={walletAddress}
              portfolio={portfolio}
              marketData={marketData}
              swapInKey={swapInKey}
              swapOutKey={swapOutKey}
              swapAmount={swapAmount}
              swapQuote={swapQuote}
              quotingSwap={quotingSwap}
              busy={txState === "busy"}
              onChangeSwapIn={(k) => setSwapInKey(k)}
              onChangeSwapOut={(k) => setSwapOutKey(k)}
              onChangeSwapAmount={(v) => setSwapAmount(v)}
              onFlipDirection={() => {
                setSwapInKey(swapOutKey);
                setSwapOutKey(swapInKey);
              }}
              onDirectSwap={handleDirectSwap}
              onConnectWallet={handleConnectWallet}
            />
          )}

          {/* ================================================================
              TAB 5: ACTIVITY (STRICTLY CONNECTED USER'S OWN HISTORY ONLY)
             ================================================================ */}
          {activeTab === "activity" && (
            <ActivityTab
              walletAddress={walletAddress}
              portfolio={portfolio}
              loadingPortfolio={loadingPortfolio}
              onRefresh={() => walletAddress && loadUserPortfolio(walletAddress)}
              onConnectWallet={handleConnectWallet}
            />
          )}
        </main>
      </div>

      {/* ====================================================================
          CENTERED STRATEGY BUILDER MODAL (WITH RISK SCORE, OPTIMIZER & SHARE)
         ==================================================================== */}
      <StrategyBuilderModal
        open={builderOpen}
        marketData={marketData}
        walletAddress={walletAddress}
        busy={txState === "busy"}
        vaultName={vaultName}
        vaultSymbol={vaultSymbol}
        inputs={{
          blendUsdc: blendUsdcInput,
          blendXlm: blendXlmInput,
          blendWeth: blendWethInput,
          blendWbtc: blendWbtcInput,
          defindexXlm: defindexXlmInput,
          defindexUsdc: defindexUsdcInput,
        }}
        weights={builderWeights}
        totalAllocationPct={totalAllocationPct}
        projectedApy={composerProjectedApy}
        projectedApr={composerProjectedApr}
        venueMetrics={venueMetrics}
        showUnpickedVenues={showUnpickedVenues}
        onToggleUnpickedVenues={() => setShowUnpickedVenues((prev) => !prev)}
        onClose={() => setBuilderOpen(false)}
        onSubmit={handleCreateVault}
        onChangeName={setVaultName}
        onChangeSymbol={setVaultSymbol}
        onChangeInput={setBuilderInputByKey}
        onApplyWeights={applyBuilderBlueprint}
        onToggleVenue={toggleBuilderVenue}
      />
    </div>
  );
}
