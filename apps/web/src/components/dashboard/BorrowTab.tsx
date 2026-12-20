"use client";

import React from "react";
import { ArrowRight, Coins, Lock, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { TrussMascot } from "@/components/brand/TrussMascot";
import { InfoTip } from "@/components/ui/InfoTip";
import { LiquidationPanel } from "./LiquidationPanel";
import {
  formatRatePct,
  type LiveMarketSnapshot,
  type UserVaultItem,
  type WalletPortfolioResponse,
} from "./types";

export type BorrowMode = "borrow" | "repay" | "reserve" | "liquidate";

export interface BorrowSimPreview {
  effCollateralUsd: number;
  maxBorrowTrss: number;
  ltvPct: number;
  healthFactor: number | null;
  exceedsMaxLtv: boolean;
  dropToLiqPct: number;
  estLiqXlmPrice: number | null;
  netCarryPct: number | null;
}

interface BorrowTabProps {
  walletAddress: string | null;
  portfolio: WalletPortfolioResponse | null;
  marketData: LiveMarketSnapshot | null;
  borrowVaultId: string;
  selectedBorrowVault: UserVaultItem | null;
  borrowMode: BorrowMode;
  borrowAssetChoice: "TRSS" | "USDC";
  lockSharesInput: string;
  trssAmountInput: string;
  reserveOutAsset: "XLM" | "USDC";
  borrowRisk: {
    borrowRatePct: number;
    haircutPct: number;
    maxLtvPct: number;
    liquidationThresholdPct: number;
  };
  borrowSim: BorrowSimPreview | null;
  busy: boolean;
  onSelectBorrowVault: (vaultId: string) => void;
  onChangeBorrowMode: (mode: BorrowMode) => void;
  onChangeBorrowAssetChoice: (asset: "TRSS" | "USDC") => void;
  onChangeLockShares: (v: string) => void;
  onChangeTrssAmount: (v: string) => void;
  onChangeReserveOutAsset: (a: "XLM" | "USDC") => void;
  onSubmitBorrow: (e: React.FormEvent) => void;
  onLiquidate: (params: {
    borrower: string;
    vaultId: string;
    repayAmountRaw: string;
  }) => Promise<void>;
}

export function BorrowTab({
  walletAddress,
  portfolio,
  marketData,
  borrowVaultId,
  selectedBorrowVault,
  borrowMode,
  borrowAssetChoice,
  lockSharesInput,
  trssAmountInput,
  reserveOutAsset,
  borrowRisk,
  borrowSim,
  busy,
  onSelectBorrowVault,
  onChangeBorrowMode,
  onChangeBorrowAssetChoice,
  onChangeLockShares,
  onChangeTrssAmount,
  onChangeReserveOutAsset,
  onSubmitBorrow,
  onLiquidate,
}: BorrowTabProps) {
  const oracleAges = (marketData?.oracles ?? []).map((o) => o.ageSeconds);
  const maxAge = oracleAges.length > 0 ? Math.max(...oracleAges) : null;
  const oracleFresh = maxAge !== null && maxAge <= 900;
  const consensus = marketData?.oracleConsensus;
  const trssUsdcPeg = (marketData?.trssProtocol?.pegMarkets ?? []).find((m) =>
    m.quoteSymbol.includes("USDC")
  );
  const trssSpotUsdc = trssUsdcPeg ? Number(trssUsdcPeg.spotPriceUsd) : 1.0;
  const resTrss = Number(trssUsdcPeg?.trssReserve ?? 0) / 1e7;
  const resUsdc = Number(trssUsdcPeg?.quoteReserve ?? 0) / 1e7;
  const numericTrss = Math.max(0, Number(trssAmountInput) || 0);
  const numericShares = Math.max(0, Number(lockSharesInput) || 0);
  const estUsdcReceive =
    numericTrss > 0 && resTrss > 0 && resUsdc > 0
      ? (numericTrss * 0.997 * resUsdc) / (resTrss + numericTrss * 0.997)
      : numericTrss * (Number.isFinite(trssSpotUsdc) ? trssSpotUsdc : 1.0) * 0.995;
  const estUsdcNeeded =
    numericTrss > 0
      ? resTrss > numericTrss && resUsdc > 0
        ? ((resUsdc * numericTrss * 1000) / ((resTrss - numericTrss) * 997)) * 1.015
        : numericTrss * (Number.isFinite(trssSpotUsdc) && trssSpotUsdc > 0 ? trssSpotUsdc : 1.0) * 1.05
      : 0;

  const walletXlm = Number(portfolio?.balances.xlm ?? 0);
  const walletUsdc = Number(portfolio?.balances.usdc ?? 0);
  const walletTrss = Number(portfolio?.balances.trss ?? 0);
  const borrowBlockReason: string | null = (() => {
    if (!walletAddress || !portfolio || borrowMode === "liquidate") return null;
    if (walletXlm < 0.5) {
      return `Insufficient XLM for Stellar network fees (${walletXlm.toFixed(2)} XLM, need >= 0.50 XLM). Click Fund Testnet XLM first.`;
    }
    if (borrowMode === "reserve") {
      if (numericTrss > 0 && numericTrss > walletTrss + 0.0001) {
        return `Insufficient TRSS balance (need ${numericTrss.toFixed(2)} TRSS, wallet: ${walletTrss.toFixed(2)} TRSS).`;
      }
      return null;
    }
    if (!selectedBorrowVault) return null;
    if (borrowMode === "borrow") {
      const freeShares = Number(selectedBorrowVault.unlockedShares) || 0;
      if (numericShares > freeShares + 0.0001) {
        return `Not enough free shares to lock (need ${numericShares.toFixed(4)}, free: ${freeShares.toFixed(4)}).`;
      }
      if (borrowSim?.exceedsMaxLtv) {
        return `Exceeds ${borrowRisk.maxLtvPct}% Max LTV (max safe borrow: ${borrowSim.maxBorrowTrss.toFixed(2)} TRSS).`;
      }
      return null;
    }
    // Repay mode
    const lockedShares = Number(selectedBorrowVault.lockedShares) || 0;
    const debtTrss = Number(selectedBorrowVault.debtTrss) || 0;
    if (numericShares > lockedShares + 0.0001) {
      return `Cannot unlock ${numericShares.toFixed(4)} shares (only ${lockedShares.toFixed(4)} locked).`;
    }
    if (numericShares >= lockedShares - 0.0001 && lockedShares > 0 && numericTrss < debtTrss - 0.01) {
      return `Repay full ${debtTrss.toFixed(2)} TRSS debt to unlock all locked shares, or unlock fewer shares.`;
    }
    if (borrowAssetChoice === "TRSS" && numericTrss > walletTrss + 0.0001) {
      return `Insufficient TRSS balance (need ${numericTrss.toFixed(2)} TRSS, wallet: ${walletTrss.toFixed(2)} TRSS). Switch to Repay With: USDC or swap first.`;
    }
    if (borrowAssetChoice === "USDC" && numericTrss > 0) {
      const shortfallTrss = Math.max(0, numericTrss - walletTrss);
      const neededUsdc =
        shortfallTrss > 0 && resTrss > shortfallTrss && resUsdc > 0
          ? ((resUsdc * shortfallTrss * 1000) / ((resTrss - shortfallTrss) * 997)) * 1.015
          : shortfallTrss > 0
            ? estUsdcNeeded
            : 0;
      if (neededUsdc > 0 && walletUsdc + 0.0001 < neededUsdc) {
        return `Insufficient USDC (need ~${neededUsdc.toFixed(2)} USDC, wallet: ${walletUsdc.toFixed(2)} USDC). Swap ~${Math.max(1, Math.ceil((neededUsdc - walletUsdc) / 0.1)).toFixed(0)} XLM to USDC on Swap first.`;
      }
    }
    return null;
  })();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
      {/* Left Column: Collateral Positions + Oracle & Risk Guards */}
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
                  onClick={() => onSelectBorrowVault(v.vaultId)}
                  className={`w-full text-left truss-card-light rounded-[22px] p-5 space-y-3.5 transition-all ${
                    isPicked ? "ring-1 ring-[#090A0D] bg-white" : "hover:border-black/[0.16]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[15px] font-bold text-[#090A0D] truncate">{v.name}</div>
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
                    <span className="font-mono font-bold text-[#090A0D]">{v.debtTrss} TRSS</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Compact Live On-Chain Oracle & Risk Guard Status */}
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
                  maxAge === null ? "bg-black/20" : oracleFresh ? "bg-[#16A34A]" : "bg-[#DC2626]"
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
              <div className="font-mono font-bold text-[#090A0D]">{borrowRisk.maxLtvPct}%</div>
            </div>
            <div>
              <div className="text-[#767A87]">Liq. Threshold</div>
              <div className="font-mono font-bold text-[#090A0D]">
                {borrowRisk.liquidationThresholdPct}%
              </div>
            </div>
            <div>
              <div className="text-[#767A87]">Haircut</div>
              <div className="font-mono font-bold text-[#090A0D]">{borrowRisk.haircutPct}%</div>
            </div>
            <div className="text-right">
              <div className="text-[#767A87]">Borrow Rate</div>
              <div className="font-mono font-bold text-[#090A0D]">
                {borrowRisk.borrowRatePct.toFixed(1)}%
              </div>
            </div>
          </div>
          {consensus && (
            <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-black/[0.06] text-[11.5px]">
              <div className="inline-flex items-center gap-1.5 text-[#646875]">
                <span>Spot vs. 30m TWAP Guard</span>
                <InfoTip
                  align="left"
                  text="Cross-checks Reflector SEP-40 live spot prices against 6-round (30m) on-chain Reflector TWAP and Soroswap pool reserves to detect sudden price spikes."
                />
              </div>
              <span
                className={`font-mono font-semibold ${
                  consensus.status === "healthy"
                    ? "text-[#15803D]"
                    : consensus.status === "warning"
                      ? "text-[#B45309]"
                      : "text-[#DC2626]"
                }`}
              >
                {consensus.maxObservedTwapSpreadBps !== null
                  ? `${consensus.maxObservedTwapSpreadBps} bps · ${consensus.status === "healthy" ? "Aligned" : consensus.status === "warning" ? "Volatile" : "Stale"}`
                  : "Checking..."}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Borrow / Repay / Reserve / Liquidations Form */}
      <div className="lg:col-span-6">
        <form
          onSubmit={onSubmitBorrow}
          className="truss-card-light rounded-[22px] p-7 space-y-6"
        >
          <div className="flex flex-wrap items-center gap-6 border-b border-black/[0.07] pb-3">
            <button
              type="button"
              data-active={borrowMode === "borrow" ? "true" : "false"}
              onClick={() => onChangeBorrowMode("borrow")}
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
              onClick={() => onChangeBorrowMode("repay")}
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
                onClick={() => onChangeBorrowMode("reserve")}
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
              onClick={() => onChangeBorrowMode("liquidate")}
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
              busy={busy}
              onLiquidate={onLiquidate}
            />
          ) : borrowMode === "reserve" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 text-[12.5px] font-medium text-[#525560]">
                  <div className="flex items-center justify-between">
                    <span>TRSS Amount</span>
                    <button
                      type="button"
                      onClick={() => onChangeTrssAmount(portfolio?.balances.trss ?? "0")}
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
                    onChange={(e) => onChangeTrssAmount(e.target.value)}
                    className="w-full rounded-[10px] border border-black/[0.12] bg-[#FAFAFC] px-3.5 py-2.5 text-[13.5px] font-mono text-[#090A0D] focus:border-[#090A0D] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5 text-[12.5px] font-medium text-[#525560]">
                  <div>Receive Asset</div>
                  <select
                    value={reserveOutAsset}
                    onChange={(e) => onChangeReserveOutAsset(e.target.value as "XLM" | "USDC")}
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
              <div className="flex items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#646875]">
                  <span>{borrowMode === "borrow" ? "Receive Asset" : "Repay With"}</span>
                  <InfoTip
                    align="left"
                    text={
                      borrowMode === "borrow"
                        ? "TRSS mints directly in 1 transaction. Choosing USDC atomically borrows TRSS and swaps to USDC via Soroswap in 1 single signature."
                        : "TRSS repays 1:1 directly. Choosing USDC atomically swaps USDC to TRSS, burns your debt, and unlocks your shares in 1 single signature."
                    }
                  />
                </div>
                <div className="flex items-center gap-4 text-[12.5px] font-bold">
                  {(["TRSS", "USDC"] as const).map((choice) => (
                    <button
                      key={choice}
                      type="button"
                      data-active={borrowAssetChoice === choice ? "true" : "false"}
                      onClick={() => onChangeBorrowAssetChoice(choice)}
                      className={`truss-underline pb-0.5 ${
                        borrowAssetChoice === choice ? "text-[#090A0D]" : "text-[#767A87]"
                      }`}
                    >
                      {choice}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 text-[12.5px] font-medium text-[#525560]">
                <div>Select Vault</div>
                <select
                  value={borrowVaultId}
                  onChange={(e) => onSelectBorrowVault(e.target.value)}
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
                    <span>{borrowMode === "borrow" ? "Shares to Lock" : "Shares to Unlock"}</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (!selectedBorrowVault) return;
                        onChangeLockShares(
                          borrowMode === "borrow"
                            ? selectedBorrowVault.unlockedShares
                            : selectedBorrowVault.lockedShares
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
                    onChange={(e) => onChangeLockShares(e.target.value)}
                    className="w-full rounded-[10px] border border-black/[0.12] bg-[#FAFAFC] px-3.5 py-2.5 text-[13.5px] font-mono text-[#090A0D] focus:border-[#090A0D] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5 text-[12.5px] font-medium text-[#525560]">
                  <div className="flex items-center justify-between">
                    <span>{borrowMode === "borrow" ? "TRSS to Borrow" : "TRSS to Repay"}</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (!selectedBorrowVault) return;
                        if (borrowMode === "borrow") {
                          const sharesTotal =
                            Number(selectedBorrowVault.lockedShares) +
                            (Number(lockSharesInput) || 0);
                          const effCol =
                            sharesTotal *
                            Number(selectedBorrowVault.sharePriceUsd) *
                            (1 - borrowRisk.haircutPct / 100);
                          const safeTrss = Math.max(
                            0,
                            effCol * ((borrowRisk.maxLtvPct - 5) / 100) -
                              Number(selectedBorrowVault.debtTrss)
                          );
                          onChangeTrssAmount(safeTrss.toFixed(2));
                        } else {
                          const maxRepay =
                            borrowAssetChoice === "USDC"
                              ? Number(selectedBorrowVault.debtTrss)
                              : Math.min(
                                  Number(portfolio?.balances.trss ?? 0),
                                  Number(selectedBorrowVault.debtTrss)
                                );
                          onChangeTrssAmount(maxRepay.toFixed(2));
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
                    onChange={(e) => onChangeTrssAmount(e.target.value)}
                    className="w-full rounded-[10px] border border-black/[0.12] bg-[#FAFAFC] px-3.5 py-2.5 text-[13.5px] font-mono text-[#090A0D] focus:border-[#090A0D] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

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

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11.5px] font-mono">
                      <span className="text-[#767A87]">
                        LTV {Math.min(999, borrowSim.ltvPct).toFixed(1)}% / {borrowRisk.maxLtvPct}%
                        max
                      </span>
                      <span className="text-[#525560]">
                        Max {borrowSim.maxBorrowTrss.toFixed(2)} TRSS
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded bg-[#E6E8EE] overflow-hidden">
                      <div
                        style={{
                          width: `${Math.min(100, (borrowSim.ltvPct / borrowRisk.maxLtvPct) * 100)}%`,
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

                  {borrowAssetChoice === "USDC" && numericTrss > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/[0.06] text-[12px]">
                      <span className="text-[#646875]">
                        {borrowMode === "borrow"
                          ? "Est. USDC via Soroswap (debt tracked in TRSS)"
                          : `Est. USDC needed (Wallet: ${walletUsdc.toFixed(2)} USDC)`}
                      </span>
                      <span
                        className={`font-mono font-bold ${
                          borrowMode === "repay" && walletUsdc + 0.0001 < estUsdcNeeded
                            ? "text-[#B45309]"
                            : "text-[#090A0D]"
                        }`}
                      >
                        {borrowMode === "borrow"
                          ? `~${estUsdcReceive.toFixed(2)} USDC`
                          : `~${estUsdcNeeded.toFixed(2)} USDC`}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {borrowMode !== "liquidate" && borrowBlockReason && (
            <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3.5 py-2.5 text-[12px] font-medium text-[#B45309]">
              {borrowBlockReason}
            </div>
          )}

          {borrowMode !== "liquidate" && (
            <button
              type="submit"
              disabled={
                !walletAddress ||
                busy ||
                (borrowMode !== "reserve" && !borrowVaultId) ||
                Boolean(borrowBlockReason)
              }
              className="truss-btn-primary w-full inline-flex items-center justify-center gap-2 bg-[#090A0D] px-5 py-3 text-[13.5px] font-semibold text-white hover:bg-[#1E2028] disabled:opacity-45"
            >
              <span>
                {borrowBlockReason
                  ? walletXlm < 0.5
                    ? "Insufficient XLM for Gas"
                    : borrowMode === "borrow"
                      ? "Check Collateral & Limit"
                      : `Insufficient ${borrowMode === "repay" ? borrowAssetChoice : "TRSS"}`
                  : borrowMode === "borrow"
                    ? borrowAssetChoice === "USDC"
                      ? "Lock, Borrow & Convert to USDC"
                      : "Lock Collateral & Borrow TRSS"
                    : borrowMode === "repay"
                      ? borrowAssetChoice === "USDC"
                        ? "Swap USDC & Repay Debt"
                        : "Repay & Release Shares"
                      : `Redeem TRSS for ${reserveOutAsset}`}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
