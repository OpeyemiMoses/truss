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
  ArrowUpRight,
  CheckCircle2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import {
  DEPLOYED_TRUSS_TESTNET_CONTRACTS,
  STELLAR_TESTNET_PASSPHRASE,
  VERIFIED_TESTNET_PROTOCOLS,
  VERIFIED_TESTNET_TOKENS,
} from "@truss/stellar";
import { TrussLockup, TrussMark } from "@/components/brand/TrussLogo";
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
  type LiveMarketSnapshot,
  type SwapQuoteData,
  type UserVaultItem,
  type WalletPortfolioResponse,
} from "./dashboard/types";
import { OverviewTab } from "./dashboard/OverviewTab";
import { VaultsTab } from "./dashboard/VaultsTab";
import { BorrowTab, type BorrowMode } from "./dashboard/BorrowTab";
import { StrategyBuilderModal } from "./dashboard/StrategyBuilderModal";
import { SwapTab } from "./dashboard/SwapTab";
import { ActivityTab } from "./dashboard/ActivityTab";

export function TrussDashboard() {
  const [activeTab, setActiveTab] = useState<AppTab>("overview");
  const [marketData, setMarketData] = useState<LiveMarketSnapshot | null>(null);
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

  function setEditInputByKey(key: VenueKey, value: string) {
    if (key === "blendUsdc") setEditBlendUsdcInput(value);
    else if (key === "blendXlm") setEditBlendXlmInput(value);
    else if (key === "blendWeth") setEditBlendWethInput(value);
    else if (key === "blendWbtc") setEditBlendWbtcInput(value);
    else if (key === "defindexXlm") setEditDefindexXlmInput(value);
    else setEditDefindexUsdcInput(value);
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
  const [borrowMode, setBorrowMode] = useState<BorrowMode>("borrow");
  const [borrowAssetChoice, setBorrowAssetChoice] = useState<"TRSS" | "USDC">("TRSS");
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
        const data = (await res.json()) as LiveMarketSnapshot;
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

  const MIN_GAS_RESERVE_XLM = 0.5;

  function checkGasAndBalance(opts?: {
    asset?: "XLM" | "USDC" | "TRSS";
    amount?: number;
  }): string | null {
    if (!walletAddress) {
      return "Connect your Freighter wallet first.";
    }
    if (!portfolio) {
      return null;
    }
    const walletXlm = Number(portfolio.balances.xlm) || 0;
    const walletUsdc = Number(portfolio.balances.usdc) || 0;
    const walletTrss = Number(portfolio.balances.trss) || 0;

    if (walletXlm < MIN_GAS_RESERVE_XLM) {
      return `Insufficient XLM for Stellar network fees (you have ${walletXlm.toFixed(2)} XLM, need at least ${MIN_GAS_RESERVE_XLM.toFixed(2)} XLM). Click Fund Testnet XLM first.`;
    }
    if (opts?.asset && typeof opts.amount === "number" && opts.amount > 0) {
      if (opts.asset === "XLM") {
        if (walletXlm < opts.amount) {
          return `Insufficient XLM balance (need ${opts.amount.toFixed(2)} XLM, you have ${walletXlm.toFixed(2)} XLM).`;
        }
        if (walletXlm - opts.amount < MIN_GAS_RESERVE_XLM) {
          const maxSpendable = Math.max(0, walletXlm - MIN_GAS_RESERVE_XLM);
          return `Keep at least ${MIN_GAS_RESERVE_XLM.toFixed(2)} XLM for Stellar network fees and reserve (max available: ${maxSpendable.toFixed(2)} XLM).`;
        }
      } else if (opts.asset === "USDC") {
        if (walletUsdc + 0.0001 < opts.amount) {
          return `Insufficient USDC balance (need ${opts.amount.toFixed(2)} USDC, you have ${walletUsdc.toFixed(2)} USDC). Swap XLM to USDC on the Swap tab first.`;
        }
      } else if (opts.asset === "TRSS") {
        if (walletTrss + 0.0001 < opts.amount) {
          return `Insufficient TRSS balance (need ${opts.amount.toFixed(2)} TRSS, you have ${walletTrss.toFixed(2)} TRSS). Switch to USDC or swap on the Swap tab first.`;
        }
      }
    }
    return null;
  }

  async function buildSignSubmitStep(
    payload: Record<string, unknown>,
    stepPrefix: string
  ): Promise<{ explorerUrl: string | null }> {
    const gasErr = checkGasAndBalance();
    if (gasErr) {
      throw new Error(gasErr);
    }
    if (!walletAddress) {
      throw new Error("Connect your Freighter wallet first.");
    }
    setTxMessage(`${stepPrefix}Preparing...`);
    const buildRes = await fetch("/api/tx/build", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const buildText = await buildRes.text();
    let built: { unsignedXdr?: string; message?: string } = {};
    try {
      built = JSON.parse(buildText) as { unsignedXdr?: string; message?: string };
    } catch {
      throw new Error(
        buildRes.status === 404
          ? "Transaction builder endpoint is temporarily unavailable. Please refresh and retry."
          : `Server returned an unexpected response (${buildRes.status}). Please retry.`
      );
    }
    if (!buildRes.ok || !built.unsignedXdr) {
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
    const submitText = await submitRes.text();
    let submitted: { status?: string; message?: string; explorerUrl?: string | null } = {};
    try {
      submitted = JSON.parse(submitText) as {
        status?: string;
        message?: string;
        explorerUrl?: string | null;
      };
    } catch {
      throw new Error(
        `Transaction submit returned an unexpected response (${submitRes.status}). Please check Activity.`
      );
    }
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
    const balanceErr = checkGasAndBalance({ asset: assetSymbol, amount: amt });
    if (balanceErr) {
      setTxState("error");
      setTxMessage(balanceErr);
      return;
    }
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

    if (outSymbol === "USDC" && portfolio?.hasUsdcTrustline === false) {
      setTxState("busy");
      setTxExplorerUrl(null);
      setWalletError(null);
      try {
        await buildSignSubmitStep(
          { type: "add_usdc_trustline", sourceAddress: walletAddress },
          "Enabling USDC trustline: "
        );
        const redRes = await buildSignSubmitStep(
          {
            type: "vault_redeem",
            sourceAddress: walletAddress,
            vaultId: vault.vaultId,
            shares: BigInt(Math.round(shares * 1e7)).toString(),
            outAsset,
            minAmountOut: "1",
          },
          "Withdrawing to USDC: "
        );
        setTxState("confirmed");
        setTxMessage(`Withdrew ${shares} shares to USDC.`);
        setTxExplorerUrl(redRes.explorerUrl);
        setExitPreparedVaultIds((prev) => ({ ...prev, [vault.vaultId]: false }));
        await Promise.all([loadUserPortfolio(walletAddress), loadMarkets()]);
      } catch (err) {
        setTxState("error");
        setTxMessage(formatFriendlyError(err, "vault_redeem"));
      }
      return;
    }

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
    if (!walletAddress) {
      setTxState("error");
      setTxMessage("Connect your Freighter wallet first.");
      return;
    }
    if (!swapQuote) {
      setTxState("error");
      setTxMessage("Enter a valid amount to load a live Soroswap quote.");
      return;
    }
    const amt = Number(swapAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setTxState("error");
      setTxMessage("Enter a valid swap amount.");
      return;
    }
    const balErr = checkGasAndBalance({ asset: swapInKey, amount: amt });
    if (balErr) {
      setTxState("error");
      setTxMessage(balErr);
      return;
    }
    if (swapOutKey === "USDC" && portfolio?.hasUsdcTrustline === false) {
      setTxState("busy");
      setTxExplorerUrl(null);
      setWalletError(null);
      try {
        await buildSignSubmitStep(
          { type: "add_usdc_trustline", sourceAddress: walletAddress },
          "Step 1/2 (Enable USDC Trustline): "
        );
        const swapRes = await buildSignSubmitStep(
          {
            type: "soroswap_direct_swap",
            sourceAddress: walletAddress,
            path: swapQuote.path,
            amountIn: swapQuote.amountIn,
            amountOutMin: swapQuote.minAmountOut,
          },
          `Step 2/2 (Swap ${swapInKey} to USDC): `
        );
        setTxState("confirmed");
        setTxMessage(`Swapped ${swapAmount} ${swapInKey} to ${swapOutKey} on Stellar.`);
        setTxExplorerUrl(swapRes.explorerUrl);
        await Promise.all([loadUserPortfolio(walletAddress), loadMarkets()]);
      } catch (err) {
        setTxState("error");
        setTxMessage(formatFriendlyError(err, "soroswap_direct_swap"));
      }
      return;
    }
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
      if (!Number.isFinite(trssAmt) || trssAmt <= 0) {
        setTxState("error");
        setTxMessage("Enter a valid TRSS amount to redeem.");
        return;
      }
      const reserveBalErr = checkGasAndBalance({ asset: "TRSS", amount: trssAmt });
      if (reserveBalErr) {
        setTxState("error");
        setTxMessage(reserveBalErr);
        return;
      }
      if (reserveOutAsset === "USDC" && portfolio?.hasUsdcTrustline === false) {
        setTxState("busy");
        setTxExplorerUrl(null);
        setWalletError(null);
        try {
          await buildSignSubmitStep(
            { type: "add_usdc_trustline", sourceAddress: walletAddress },
            "Step 1/2 (Enable USDC Trustline): "
          );
          const redRes = await buildSignSubmitStep(
            {
              type: "cdp_redeem_from_reserve",
              sourceAddress: walletAddress,
              trssAmount: BigInt(Math.round(trssAmt * 1e7)).toString(),
              outAsset: VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId,
              minAmountOut: "1",
            },
            "Step 2/2 (Redeem TRSS for USDC): "
          );
          setTxState("confirmed");
          setTxMessage(`Redeemed ${trssAmt} TRSS for USDC from the stability reserve.`);
          setTxExplorerUrl(redRes.explorerUrl);
          await Promise.all([loadUserPortfolio(walletAddress), loadMarkets()]);
        } catch (err) {
          setTxState("error");
          setTxMessage(formatFriendlyError(err, "cdp_redeem_from_reserve"));
        }
        return;
      }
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

    if (!borrowVaultId) {
      setTxState("error");
      setTxMessage("Select a strategy vault first.");
      return;
    }
    if (!Number.isFinite(sharesAmt) || !Number.isFinite(trssAmt)) {
      setTxState("error");
      setTxMessage("Enter valid share and TRSS amounts.");
      return;
    }
    const gasCheckErr = checkGasAndBalance();
    if (gasCheckErr) {
      setTxState("error");
      setTxMessage(gasCheckErr);
      return;
    }
    const selectedVault = portfolio?.vaults.find((v) => v.vaultId === borrowVaultId);

    if (borrowMode === "borrow") {
      if (sharesAmt <= 0 || trssAmt <= 0) {
        setTxState("error");
        setTxMessage("Enter both shares to lock and TRSS amount to borrow.");
        return;
      }
      const availableUnlocked = Number(selectedVault?.unlockedShares ?? 0);
      if (sharesAmt > availableUnlocked + 0.0001) {
        setTxState("error");
        setTxMessage(
          `Insufficient free shares to lock (need ${sharesAmt.toFixed(4)}, you have ${availableUnlocked.toFixed(4)} free shares).`
        );
        return;
      }
      if (borrowSim?.exceedsMaxLtv) {
        setTxState("error");
        setTxMessage(
          `Requested ${trssAmt.toFixed(2)} TRSS exceeds the ${borrowRisk.maxLtvPct}% Max LTV limit (max safe borrow: ${borrowSim.maxBorrowTrss.toFixed(2)} TRSS).`
        );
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
      if (borrowAssetChoice === "USDC") {
        setTxState("busy");
        setTxExplorerUrl(null);
        setWalletError(null);
        try {
          if (portfolio?.hasUsdcTrustline === false) {
            await buildSignSubmitStep(
              { type: "add_usdc_trustline", sourceAddress: walletAddress },
              "Enabling USDC trustline: "
            );
          }
          const borrowRaw = BigInt(Math.round(trssAmt * 1e7));
          await buildSignSubmitStep(
            {
              type: "cdp_lock_and_borrow",
              sourceAddress: walletAddress,
              vaultId: borrowVaultId,
              shares: sharesRaw.toString(),
              trssAmount: borrowRaw.toString(),
            },
            "Step 1/2 (Borrow TRSS): "
          );
          const swapRes = await buildSignSubmitStep(
            {
              type: "soroswap_direct_swap",
              sourceAddress: walletAddress,
              path: [
                DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssToken,
                VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId,
              ],
              amountIn: borrowRaw.toString(),
              amountOutMin: "1",
            },
            "Step 2/2 (Convert TRSS to USDC): "
          );
          setTxState("confirmed");
          setTxMessage(`Borrowed ${trssAmt} TRSS and converted directly to USDC.`);
          setTxExplorerUrl(swapRes.explorerUrl);
          await Promise.all([loadUserPortfolio(walletAddress), loadMarkets()]);
        } catch (err) {
          setTxState("error");
          setTxMessage(formatFriendlyError(err, "cdp_lock_and_borrow"));
        }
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
      const availableLocked = Number(selectedVault?.lockedShares ?? 0);
      const currentDebt = Number(selectedVault?.debtTrss ?? 0);
      if (currentDebt <= 0 && availableLocked <= 0) {
        setTxState("error");
        setTxMessage("This strategy vault has no active TRSS debt or locked collateral.");
        return;
      }
      if (sharesAmt > availableLocked + 0.0001) {
        setTxState("error");
        setTxMessage(
          `Cannot unlock ${sharesAmt.toFixed(4)} shares (only ${availableLocked.toFixed(4)} shares are locked).`
        );
        return;
      }
      if (sharesAmt >= availableLocked - 0.0001 && trssAmt < currentDebt - 0.01) {
        setTxState("error");
        setTxMessage(
          `Repay your full ${currentDebt.toFixed(2)} TRSS debt to unlock all locked shares, or unlock fewer shares.`
        );
        return;
      }
      const maxLockedRaw = BigInt(selectedVault?.lockedSharesRaw ?? "0");
      const debtRaw = BigInt(selectedVault?.debtTrssRaw ?? "0");
      const walletTrssRaw = BigInt(portfolio?.balances.trssRaw ?? "0");

      if (borrowAssetChoice === "TRSS") {
        const trssBalErr = checkGasAndBalance({ asset: "TRSS", amount: trssAmt });
        if (trssBalErr) {
          setTxState("error");
          setTxMessage(trssBalErr);
          return;
        }
      }

      let releaseRaw = BigInt(Math.floor(sharesAmt * 1e7));
      if (
        maxLockedRaw > 0n &&
        (lockSharesInput.trim() === selectedVault?.lockedShares || releaseRaw > maxLockedRaw)
      ) {
        releaseRaw = maxLockedRaw;
      }

      let repayRaw = BigInt(Math.round(trssAmt * 1e7));

      if (borrowAssetChoice === "USDC") {
        setTxState("busy");
        setTxExplorerUrl(null);
        setWalletError(null);
        let currentStep: "soroswap_direct_swap" | "cdp_repay_and_release" = "soroswap_direct_swap";
        try {
          const targetTrssRaw =
            debtRaw > 0n && repayRaw * 1000n >= debtRaw * 995n ? debtRaw + 80_000n : repayRaw;
          const neededTrssRaw =
            targetTrssRaw > walletTrssRaw ? targetTrssRaw - walletTrssRaw : 0n;

          if (neededTrssRaw > 0n) {
            const trssUsdcPeg = (marketData?.trssProtocol?.pegMarkets ?? []).find((m) =>
              m.quoteSymbol.includes("USDC")
            );
            const reserveOut = BigInt(trssUsdcPeg?.trssReserve ?? "0");
            const reserveIn = BigInt(trssUsdcPeg?.quoteReserve ?? "0");
            const spotPrice = trssUsdcPeg ? Number(trssUsdcPeg.spotPriceUsd) : 1.0;

            let usdcInRaw: bigint;
            if (reserveOut > neededTrssRaw && reserveIn > 0n) {
              // Exact Soroswap constant-product getAmountIn (0.3% fee) + 1.5% buffer
              const exactIn =
                (reserveIn * neededTrssRaw * 1000n) / ((reserveOut - neededTrssRaw) * 997n) + 1n;
              usdcInRaw = (exactIn * 1015n) / 1000n;
            } else {
              const safeSpot = Number.isFinite(spotPrice) && spotPrice > 0 ? spotPrice : 1.0;
              usdcInRaw = BigInt(Math.max(100_000, Math.ceil((Number(neededTrssRaw) / 1e7) * safeSpot * 1.05 * 1e7)));
            }

            const walletUsdcRaw = BigInt(
              Math.floor((Number(portfolio?.balances.usdc ?? "0") || 0) * 1e7)
            );
            if (walletUsdcRaw < usdcInRaw) {
              const needStr = (Number(usdcInRaw) / 1e7).toFixed(2);
              const haveStr = (Number(walletUsdcRaw) / 1e7).toFixed(2);
              const trssStr = (Number(neededTrssRaw) / 1e7).toFixed(2);
              throw new Error(
                `Need ~${needStr} USDC to buy back ${trssStr} TRSS via Soroswap (you have ${haveStr} USDC). Swap a little XLM to USDC on the Swap tab first, or repay a smaller amount.`
              );
            }

            await buildSignSubmitStep(
              {
                type: "soroswap_direct_swap",
                sourceAddress: walletAddress,
                path: [
                  VERIFIED_TESTNET_TOKENS.BLEND_USDC.contractId,
                  DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssToken,
                ],
                amountIn: usdcInRaw.toString(),
                amountOutMin: neededTrssRaw.toString(),
              },
              "Step 1/2 (Swap USDC to TRSS): "
            );
          }

          currentStep = "cdp_repay_and_release";
          const repayRes = await buildSignSubmitStep(
            {
              type: "cdp_repay_and_release",
              sourceAddress: walletAddress,
              vaultId: borrowVaultId,
              trssAmount: targetTrssRaw.toString(),
              releaseShares: releaseRaw.toString(),
            },
            neededTrssRaw > 0n ? "Step 2/2 (Repay & Unlock Shares): " : "Repaying & Unlocking Shares: "
          );
          setTxState("confirmed");
          setTxMessage("Converted USDC to TRSS, repaid debt, and unlocked collateral shares.");
          setTxExplorerUrl(repayRes.explorerUrl);
          await Promise.all([loadUserPortfolio(walletAddress), loadMarkets()]);
        } catch (err) {
          setTxState("error");
          setTxMessage(formatFriendlyError(err, currentStep));
        }
        return;
      }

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
              TAB 2: VAULTS (YOUR OWNED VAULTS + STRATEGY MANAGER)
             ================================================================ */}
          {activeTab === "vaults" && (
            <VaultsTab
              walletAddress={walletAddress}
              portfolio={portfolio}
              loadingPortfolio={loadingPortfolio}
              builderOpen={builderOpen}
              busy={txState === "busy"}
              activeStrategyVault={activeStrategyVault}
              depositVaultId={depositVaultId}
              depositAmountXlm={depositAmountXlm}
              redeemSharesInput={redeemSharesInput}
              vaultActionTab={vaultActionTab}
              vaultAssetChoice={vaultAssetChoice}
              convertedVaultIds={convertedVaultIds}
              exitPreparedVaultIds={exitPreparedVaultIds}
              depositSwapPreview={depositSwapPreview}
              loadingDepositPreview={loadingDepositPreview}
              copiedVaultId={copiedVaultId}
              editingVaultId={editingVaultId}
              editInputs={{
                blendUsdc: editBlendUsdcInput,
                blendXlm: editBlendXlmInput,
                blendWeth: editBlendWethInput,
                blendWbtc: editBlendWbtcInput,
                defindexXlm: editDefindexXlmInput,
                defindexUsdc: editDefindexUsdcInput,
              }}
              editWeights={editWeights}
              editTotalPct={editTotalPct}
              editProjectedApy={editProjectedApy}
              onRefresh={() => walletAddress && loadUserPortfolio(walletAddress)}
              onOpenBuilder={() => setBuilderOpen(true)}
              onConnectWallet={handleConnectWallet}
              onSelectVault={(nextId) => {
                setSelectedVaultId(nextId);
                if (nextId) setDepositVaultId(nextId);
                setEditingVaultId(null);
              }}
              onBorrowFromVault={(vaultId) => {
                setBorrowVaultId(vaultId);
                setActiveTab("borrow");
              }}
              onShareVault={handleCopyVaultShare}
              onSetVaultActionTab={(vaultId, mode) =>
                setVaultActionTab((prev) => ({ ...prev, [vaultId]: mode }))
              }
              onSetVaultAssetChoice={(vaultId, asset) =>
                setVaultAssetChoice((prev) => ({ ...prev, [vaultId]: asset }))
              }
              onChangeDepositAmount={(vaultId, amount) => {
                setDepositVaultId(vaultId);
                setDepositAmountXlm(amount);
              }}
              onChangeRedeemShares={setRedeemSharesInput}
              onDepositStep1={handleDepositStep1}
              onDepositStep2={handleDepositStep2}
              onWithdrawStep1={handleWithdrawStep1}
              onRedeem={handleRedeem}
              onRebalance={handleRebalance}
              onOpenVaultEditor={openVaultEditor}
              onCloseVaultEditor={() => setEditingVaultId(null)}
              onUnwindVenue={handleUnwindVenue}
              onApplyEditOptimize={applyEditOptimize}
              onChangeEditInput={setEditInputByKey}
              onSaveVaultAllocations={handleUpdateVaultAllocations}
              onSetOperator={async ({ vault, operator, allowAllocationEdits, expiresInDays }) => {
                if (!walletAddress) return;
                await executeWalletAction(
                  {
                    type: "vault_set_operator",
                    sourceAddress: walletAddress,
                    vaultId: vault.vaultId,
                    operator,
                    allowAllocationEdits,
                    expiresInDays,
                  },
                  `Delegating scoped AI Agent operator on ${vault.name}...`,
                  `Delegated scoped operator ${shortAddr(operator)} on ${vault.name} (${expiresInDays}d expiry).`
                );
              }}
              onRevokeOperator={async (vault) => {
                if (!walletAddress) return;
                await executeWalletAction(
                  {
                    type: "vault_revoke_operator",
                    sourceAddress: walletAddress,
                    vaultId: vault.vaultId,
                  },
                  `Revoking AI Agent operator on ${vault.name}...`,
                  `Revoked AI Agent operator access on ${vault.name}.`
                );
              }}
            />
          )}

          {/* ================================================================
              TAB 3: BORROW TRSS / REPAY / STABILITY RESERVE / LIQUIDATIONS
             ================================================================ */}
          {activeTab === "borrow" && (
            <BorrowTab
              walletAddress={walletAddress}
              portfolio={portfolio}
              marketData={marketData}
              borrowVaultId={borrowVaultId}
              selectedBorrowVault={selectedBorrowVault}
              borrowMode={borrowMode}
              borrowAssetChoice={borrowAssetChoice}
              lockSharesInput={lockSharesInput}
              trssAmountInput={trssAmountInput}
              reserveOutAsset={reserveOutAsset}
              borrowRisk={borrowRisk}
              borrowSim={borrowSim}
              busy={txState === "busy"}
              onSelectBorrowVault={setBorrowVaultId}
              onChangeBorrowMode={setBorrowMode}
              onChangeBorrowAssetChoice={setBorrowAssetChoice}
              onChangeLockShares={setLockSharesInput}
              onChangeTrssAmount={setTrssAmountInput}
              onChangeReserveOutAsset={setReserveOutAsset}
              onSubmitBorrow={handleBorrowAction}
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
