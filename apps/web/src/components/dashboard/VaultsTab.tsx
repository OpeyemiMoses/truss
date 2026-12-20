"use client";

import React, { useState } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Layers,
  Plus,
  RefreshCw,
  Share2,
  SlidersHorizontal,
  Wallet,
} from "lucide-react";
import { VERIFIED_TESTNET_TOKENS } from "@truss/stellar";
import { ProtocolLogo } from "@/components/brand/ProtocolIcons";
import { TrussMascot } from "@/components/brand/TrussMascot";
import { AnimatedNumber } from "@/components/ui/MotionPrimitives";
import { InfoTip } from "@/components/ui/InfoTip";
import type { OptimizerProfile, VenueKey } from "@/lib/strategy-optimizer";
import {
  formatRatePct,
  shortAddr,
  type UserVaultItem,
  type WalletPortfolioResponse,
} from "./types";

interface DepositSwapPreviewItem {
  inAmt: string;
  inSym: string;
  outAmt: string;
  outSym: string;
}

interface VaultsTabProps {
  walletAddress: string | null;
  portfolio: WalletPortfolioResponse | null;
  loadingPortfolio: boolean;
  builderOpen: boolean;
  busy: boolean;
  activeStrategyVault: UserVaultItem | null;
  depositVaultId: string;
  depositAmountXlm: string;
  redeemSharesInput: string;
  vaultActionTab: Record<string, "deposit" | "withdraw">;
  vaultAssetChoice: Record<string, "XLM" | "USDC">;
  convertedVaultIds: Record<string, boolean>;
  exitPreparedVaultIds: Record<string, boolean>;
  depositSwapPreview: DepositSwapPreviewItem[];
  loadingDepositPreview: boolean;
  copiedVaultId: string | null;
  editingVaultId: string | null;
  editInputs: Record<VenueKey, string>;
  editWeights: Record<VenueKey, number>;
  editTotalPct: number;
  editProjectedApy: number | null;
  onRefresh: () => void;
  onOpenBuilder: () => void;
  onConnectWallet: () => void;
  onSelectVault: (vaultId: string) => void;
  onBorrowFromVault: (vaultId: string) => void;
  onShareVault: (vault: UserVaultItem) => void;
  onSetVaultActionTab: (vaultId: string, mode: "deposit" | "withdraw") => void;
  onSetVaultAssetChoice: (vaultId: string, asset: "XLM" | "USDC") => void;
  onChangeDepositAmount: (vaultId: string, amount: string) => void;
  onChangeRedeemShares: (shares: string) => void;
  onDepositStep1: (vault: UserVaultItem) => void;
  onDepositStep2: (vault: UserVaultItem) => void;
  onWithdrawStep1: (vault: UserVaultItem) => void;
  onRedeem: (vault: UserVaultItem) => void;
  onRebalance: (vault: UserVaultItem) => void;
  onOpenVaultEditor: (vault: UserVaultItem) => void;
  onCloseVaultEditor: () => void;
  onUnwindVenue: (vault: UserVaultItem, allocIndex: number, deployedRaw: string) => void;
  onApplyEditOptimize: (profile: OptimizerProfile) => void;
  onChangeEditInput: (key: VenueKey, value: string) => void;
  onSaveVaultAllocations: (vault: UserVaultItem) => void;
  onSetOperator: (params: {
    vault: UserVaultItem;
    operator: string;
    allowAllocationEdits: boolean;
    expiresInDays: number;
  }) => Promise<void>;
  onRevokeOperator: (vault: UserVaultItem) => Promise<void>;
}

export function VaultsTab({
  walletAddress,
  portfolio,
  loadingPortfolio,
  builderOpen,
  busy,
  activeStrategyVault,
  depositVaultId,
  depositAmountXlm,
  redeemSharesInput,
  vaultActionTab,
  vaultAssetChoice,
  convertedVaultIds,
  exitPreparedVaultIds,
  depositSwapPreview,
  loadingDepositPreview,
  copiedVaultId,
  editingVaultId,
  editInputs,
  editWeights,
  editTotalPct,
  editProjectedApy,
  onRefresh,
  onOpenBuilder,
  onConnectWallet,
  onSelectVault,
  onBorrowFromVault,
  onShareVault,
  onSetVaultActionTab,
  onSetVaultAssetChoice,
  onChangeDepositAmount,
  onChangeRedeemShares,
  onDepositStep1,
  onDepositStep2,
  onWithdrawStep1,
  onRedeem,
  onRebalance,
  onOpenVaultEditor,
  onCloseVaultEditor,
  onUnwindVenue,
  onApplyEditOptimize,
  onChangeEditInput,
  onSaveVaultAllocations,
  onSetOperator,
  onRevokeOperator,
}: VaultsTabProps) {
  const [agentPanelVaultId, setAgentPanelVaultId] = useState<string | null>(null);
  const [operatorAddrInput, setOperatorAddrInput] = useState("");
  const [allowAllocEdits, setAllowAllocEdits] = useState(false);
  const [expiryDays, setExpiryDays] = useState<number>(7);
  const editFields: Array<{ key: VenueKey; label: string }> = [
    { key: "blendUsdc", label: "Blend USDC %" },
    { key: "blendXlm", label: "Blend XLM %" },
    { key: "blendWeth", label: "Blend wETH %" },
    { key: "blendWbtc", label: "Blend wBTC %" },
    { key: "defindexXlm", label: "DeFindex XLM %" },
    { key: "defindexUsdc", label: "DeFindex USDC %" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[20px] font-bold text-[#090A0D]">My Strategies</h2>
        <div className="flex items-center gap-4">
          {walletAddress && (
            <button
              type="button"
              onClick={onRefresh}
              className="truss-btn-secondary py-1 text-[12.5px] font-medium text-[#525560] hover:text-[#090A0D]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenBuilder}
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
            onClick={onConnectWallet}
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
              onClick={onOpenBuilder}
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
                const isNotDeployed = Number(item.earningUsd) <= 0.01 && !item.hasIdleAssets;
                const isPendingDeploy = item.hasIdleAssets;
                const isUndeployedState = isNotDeployed || isPendingDeploy;
                return (
                  <button
                    key={item.vaultId}
                    type="button"
                    onClick={() => onSelectVault(isSelected ? "" : item.vaultId)}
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
                            <span className="font-semibold text-[#A16207]"> · Not deployed</span>
                          )}
                          {isPendingDeploy && (
                            <span className="font-semibold text-[#A16207]"> · Ready to deploy</span>
                          )}
                          {!isUndeployedState && item.needsRebalance && (
                            <span className="font-semibold text-[#B45309]"> · Rebalance</span>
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
            const selectedAsset = vaultAssetChoice[v.vaultId] === "USDC" ? "USDC" : "XLM";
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
            const step2DepositReady = Boolean(convertedVaultIds[v.vaultId]) || v.hasIdleAssets;
            const step2WithdrawReady = Boolean(exitPreparedVaultIds[v.vaultId]);
            const walletAssetBalance =
              selectedAsset === "USDC"
                ? Number(portfolio?.balances.usdc ?? 0)
                : Number(portfolio?.balances.xlm ?? 0);

            return (
              <div key={v.vaultId} className="truss-card-light rounded-[22px] p-6 space-y-5">
                {/* Vault Header with Aligned Est. APY and Value */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-3">
                      <div className="text-[16px] font-bold text-[#090A0D] leading-snug">
                        {v.name}
                      </div>
                      <button
                        type="button"
                        onClick={() => onBorrowFromVault(v.vaultId)}
                        className="truss-underline text-[11.5px] font-semibold text-[#525560] hover:text-[#090A0D]"
                      >
                        <span>Borrow TRSS</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onShareVault(v)}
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
                        <AnimatedNumber value={Number(v.navUsd)} decimals={2} prefix="$" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Deposit / Withdraw Tabs + XLM/USDC Asset Switch */}
                <div className="border-b border-black/[0.07] flex items-center justify-between gap-4">
                  <div className="flex items-center gap-6">
                    <button
                      type="button"
                      data-active={mode === "deposit" ? "true" : "false"}
                      onClick={() => onSetVaultActionTab(v.vaultId, "deposit")}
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
                      onClick={() => onSetVaultActionTab(v.vaultId, "withdraw")}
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

                  <div className="flex items-center gap-3 pb-2.5 text-[11.5px] font-mono">
                    {(["XLM", "USDC"] as const).map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        data-active={selectedAsset === sym ? "true" : "false"}
                        onClick={() => onSetVaultAssetChoice(v.vaultId, sym)}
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
                </div>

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
                          onChange={(e) => onChangeDepositAmount(v.vaultId, e.target.value)}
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
                            onChangeDepositAmount(v.vaultId, maxAmt.toFixed(2));
                          }}
                          className="px-3 py-2 text-[13px] font-bold text-[#090A0D] truss-underline shrink-0"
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
                          <span className="font-mono text-[#767A87] pt-0.5">Live quote ready</span>
                        )}
                      </div>
                    )}

                    {(() => {
                      const walletXlmBal = Number(portfolio?.balances.xlm ?? 0);
                      const depAmt = Number(depositVaultId === v.vaultId ? depositAmountXlm : "50") || 0;
                      let depositWarn: string | null = null;
                      if (portfolio) {
                        if (walletXlmBal < 0.5) {
                          depositWarn = `Insufficient XLM for network fees (${walletXlmBal.toFixed(2)} XLM, need >= 0.50 XLM). Click Fund Testnet XLM first.`;
                        } else if (depAmt > 0 && selectedAsset === "XLM") {
                          if (depAmt > walletXlmBal) {
                            depositWarn = `Insufficient XLM balance (have ${walletXlmBal.toFixed(2)} XLM).`;
                          } else if (walletXlmBal - depAmt < 0.5) {
                            depositWarn = `Keep at least 0.50 XLM for Stellar network fees (max: ${Math.max(0, walletXlmBal - 0.5).toFixed(2)} XLM).`;
                          }
                        } else if (depAmt > 0 && selectedAsset === "USDC" && depAmt > walletAssetBalance + 0.0001) {
                          depositWarn = `Insufficient USDC balance (have ${walletAssetBalance.toFixed(2)} USDC). Swap XLM to USDC on the Swap tab first.`;
                        }
                      }
                      const blocked = Boolean(depositWarn);
                      return (
                        <>
                          {depositWarn && (
                            <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3.5 py-2.5 text-[12px] font-medium text-[#B45309]">
                              {depositWarn}
                            </div>
                          )}
                          {needsDepositConversion ? (
                            <div className="grid grid-cols-2 gap-3 pt-1">
                              <button
                                type="button"
                                onClick={() => onDepositStep1(v)}
                                disabled={busy || blocked}
                                className={`truss-btn-primary inline-flex items-center justify-center gap-2 px-4 py-3 text-[13px] font-semibold transition-all disabled:opacity-45 ${
                                  step2DepositReady
                                    ? "bg-[#F4F5F8] text-[#646875] border border-black/[0.08] hover:text-[#090A0D]"
                                    : "bg-[#090A0D] text-white hover:bg-[#1E2028]"
                                }`}
                              >
                                {step2DepositReady && <Check className="w-3.5 h-3.5 text-[#16A34A]" />}
                                <span>1. Convert &amp; Deposit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onDepositStep2(v)}
                                disabled={!step2DepositReady || busy || walletXlmBal < 0.5}
                                className={`truss-btn-primary inline-flex items-center justify-center gap-2 px-4 py-3 text-[13px] font-semibold transition-all ${
                                  step2DepositReady && walletXlmBal >= 0.5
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
                              onClick={() => onDepositStep1(v)}
                              disabled={busy || blocked}
                              className="truss-btn-primary w-full inline-flex items-center justify-center gap-2 bg-[#090A0D] px-4 py-3 text-[13px] font-semibold text-white hover:bg-[#1E2028] disabled:opacity-45"
                            >
                              <Plus className="w-4 h-4" />
                              <span>
                                {blocked
                                  ? walletXlmBal < 0.5
                                    ? "Insufficient XLM for Gas"
                                    : `Insufficient ${selectedAsset} Balance`
                                  : `Deposit & Deploy ${selectedAsset}`}
                              </span>
                            </button>
                          )}
                        </>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[12.5px]">
                        <span className="font-medium text-[#525560]">Withdraw Shares</span>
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
                          onChange={(e) => onChangeRedeemShares(e.target.value)}
                          className="flex-1 rounded-[10px] border border-black/[0.12] bg-[#F4F5F8] px-4 py-3 text-[15px] font-mono text-[#090A0D] focus:border-[#090A0D] focus:bg-white focus:outline-none"
                          placeholder="0.0000"
                        />
                        <button
                          type="button"
                          onClick={() => onChangeRedeemShares(v.unlockedShares)}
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
                            Math.min(Number(redeemSharesInput) || 0, Number(v.unlockedShares)) *
                            Number(v.sharePriceUsd)
                          ).toFixed(2)}
                        </span>
                      </div>
                    </div>

                    {(() => {
                      const walletXlmBal = Number(portfolio?.balances.xlm ?? 0);
                      const reqShares = Number(redeemSharesInput) || 0;
                      const freeShares = Number(v.unlockedShares) || 0;
                      let withdrawWarn: string | null = null;
                      if (portfolio && walletXlmBal < 0.5) {
                        withdrawWarn = `Insufficient XLM for network fees (${walletXlmBal.toFixed(2)} XLM, need >= 0.50 XLM).`;
                      } else if (freeShares <= 0 && Number(v.lockedShares) > 0) {
                        withdrawWarn = `All ${v.lockedShares} shares are locked as TRSS collateral. Repay debt on Borrow first.`;
                      } else if (reqShares > freeShares + 0.0001) {
                        withdrawWarn = `Exceeds your ${v.unlockedShares} free shares.`;
                      }
                      const blocked = Boolean(withdrawWarn) || freeShares <= 0;
                      return (
                        <>
                          {withdrawWarn && (
                            <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3.5 py-2.5 text-[12px] font-medium text-[#B45309]">
                              {withdrawWarn}
                            </div>
                          )}
                          {needsWithdrawConversion ? (
                            <div className="grid grid-cols-2 gap-3 pt-1">
                              <button
                                type="button"
                                onClick={() => onWithdrawStep1(v)}
                                disabled={blocked || busy}
                                className={`truss-btn-primary inline-flex items-center justify-center gap-2 px-4 py-3 text-[13px] font-semibold transition-all disabled:opacity-40 ${
                                  step2WithdrawReady
                                    ? "bg-[#F4F5F8] text-[#646875] border border-black/[0.08] hover:text-[#090A0D]"
                                    : "bg-[#090A0D] text-white hover:bg-[#1E2028]"
                                }`}
                              >
                                {step2WithdrawReady && <Check className="w-3.5 h-3.5 text-[#16A34A]" />}
                                <span>1. Unwind &amp; Convert</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onRedeem(v)}
                                disabled={!step2WithdrawReady || blocked || busy}
                                className={`truss-btn-primary inline-flex items-center justify-center gap-2 px-4 py-3 text-[13px] font-semibold transition-all ${
                                  step2WithdrawReady && !blocked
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
                              onClick={() => onRedeem(v)}
                              disabled={blocked || busy}
                              className="truss-btn-primary w-full inline-flex items-center justify-center gap-2 bg-[#090A0D] px-4 py-3 text-[13px] font-semibold text-white hover:bg-[#1E2028] disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <span>Withdraw to {selectedAsset}</span>
                              <ArrowRight className="w-4 h-4" />
                            </button>
                          )}
                        </>
                      );
                    })()}
                  </div>
                )}

                {/* Allocations + Rebalance + Inline Manage Weights */}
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
                            onClick={() => onRebalance(v)}
                            disabled={BigInt(v.lockedSharesRaw) > 0n || busy}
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
                        onClick={() => onOpenVaultEditor(v)}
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
                                $0.00 · {p.weightPct}% · Not deployed
                              </span>
                            ) : (
                              <span className="text-[#646875]">
                                <span className="font-bold text-[#090A0D]">${p.deployedUsd}</span>
                                {" · "}
                                {p.deployed} {p.asset}
                                {" · "}
                                {p.weightPct}%
                                {Math.abs(p.driftPct) >= 3 && Number(v.earningUsd) > 0.05
                                  ? ` (now ${p.actualPct}%)`
                                  : ""}
                              </span>
                            )}
                            {!isVenueUndeployed && (
                              <button
                                type="button"
                                onClick={() => onUnwindVenue(v, p.index, p.deployedRaw)}
                                disabled={busy}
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
                              onClick={() => onApplyEditOptimize(opt.id)}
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
                        {editFields.map((f) => (
                          <div key={f.key} className="space-y-1 text-[11.5px]">
                            <div className="flex justify-between text-[#525560]">
                              <span>{f.label}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  onChangeEditInput(
                                    f.key,
                                    String(Math.max(0, 100 - (editTotalPct - editWeights[f.key])))
                                  )
                                }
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
                              value={editInputs[f.key]}
                              onChange={(e) => onChangeEditInput(f.key, e.target.value)}
                              disabled={BigInt(v.lockedSharesRaw) > 0n}
                              className="w-full rounded-[10px] border border-black/[0.12] bg-white px-3 py-1.5 text-right text-[13px] font-mono font-bold text-[#090A0D] disabled:opacity-45 focus:border-[#090A0D] focus:outline-none"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-end gap-4">
                        <button
                          type="button"
                          onClick={onCloseVaultEditor}
                          className="truss-underline text-[12px] font-medium text-[#525560]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => onSaveVaultAllocations(v)}
                          disabled={BigInt(v.lockedSharesRaw) > 0n || editTotalPct !== 100 || busy}
                          className="truss-btn-primary bg-[#090A0D] text-white px-4 py-2 text-[12.5px] font-semibold disabled:opacity-40"
                        >
                          Save Strategy Weights
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Scoped On-Chain AI Agent (MCP) Delegation Row */}
                  <div className="pt-3 border-t border-black/[0.06] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                      <div className="inline-flex items-center gap-1.5 text-[#525560]">
                        <Bot className="w-3.5 h-3.5 text-[#090A0D]" />
                        <span className="font-semibold text-[#090A0D]">AI Agent Access (MCP)</span>
                        <InfoTip
                          align="left"
                          text="Delegate scoped on-chain access to a Claude, Codex, or MCP agent key. Enforced in Soroban: operators can only deploy idle balances and rebalance inside this vault, and can never withdraw, transfer shares, or borrow."
                        />
                        {v.operator?.active ? (
                          <span className="font-mono text-[11px] text-[#15803D]">
                            · {shortAddr(v.operator.address)} (
                            {v.operator.allowAllocationEdits ? "Rebalance + Weights" : "Rebalance"}
                            )
                          </span>
                        ) : (
                          <span className="font-mono text-[11px] text-[#767A87]">
                            · {v.supportsOperator ? "Not delegated" : "New vaults only"}
                          </span>
                        )}
                      </div>
                      {v.supportsOperator && (
                        <div className="flex items-center gap-3.5">
                          {v.operator?.active && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void onRevokeOperator(v)}
                              className="truss-underline text-[12px] font-semibold text-[#DC2626] disabled:opacity-40"
                            >
                              Revoke
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (agentPanelVaultId === v.vaultId) {
                                setAgentPanelVaultId(null);
                              } else {
                                setOperatorAddrInput(v.operator?.address ?? "");
                                setAllowAllocEdits(Boolean(v.operator?.allowAllocationEdits));
                                setAgentPanelVaultId(v.vaultId);
                              }
                            }}
                            className="truss-underline text-[12px] font-semibold text-[#090A0D]"
                          >
                            {agentPanelVaultId === v.vaultId ? "Close" : "Configure"}
                          </button>
                        </div>
                      )}
                    </div>

                    {v.supportsOperator && agentPanelVaultId === v.vaultId && (
                      <div className="rounded-xl bg-[#F4F5F8] border border-black/[0.08] p-4 space-y-3.5 text-[12px]">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2 space-y-1">
                            <div className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#525560]">
                              <span>Operator Public Key (Stellar G...)</span>
                              <InfoTip
                                align="left"
                                text="Paste a separate Stellar public address (G...) owned by your AI agent, never a secret key (S...). Your main wallet signs to register it; the operator only needs a small XLM balance (1 to 2 XLM) later to pay network fees when executing rebalances."
                              />
                            </div>
                            <input
                              type="text"
                              value={operatorAddrInput}
                              onChange={(e) => setOperatorAddrInput(e.target.value)}
                              placeholder="G... (separate agent public address)"
                              className="w-full rounded-[10px] border border-black/[0.12] bg-white px-3 py-2 font-mono text-[12px] text-[#090A0D] focus:border-[#090A0D] focus:outline-none"
                            />
                          </div>
                          <div className="space-y-1">
                            <div className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#525560]">
                              <span>Auto-Expiry</span>
                              <InfoTip
                                align="right"
                                text="On-chain ledger deadline after which this agent's permissions expire automatically. You can also click Revoke at any time."
                              />
                            </div>
                            <select
                              value={expiryDays}
                              onChange={(e) => setExpiryDays(Number(e.target.value))}
                              className="w-full rounded-[10px] border border-black/[0.12] bg-white px-3 py-2 font-semibold text-[12px] text-[#090A0D] focus:border-[#090A0D] focus:outline-none"
                            >
                              <option value={1}>1 day</option>
                              <option value={7}>7 days</option>
                              <option value={30}>30 days</option>
                            </select>
                          </div>
                        </div>

                        <label className="flex items-center gap-2 text-[12px] text-[#3F424D] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={allowAllocEdits}
                            onChange={(e) => setAllowAllocEdits(e.target.checked)}
                            className="h-3.5 w-3.5 accent-[#090A0D]"
                          />
                          <span>
                            Allow agent to update allowlisted venue weights (blocked when collateral
                            is locked)
                          </span>
                        </label>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <span className="text-[11px] font-mono text-[#646875]">
                            MCP Endpoint: /api/mcp · Cannot withdraw or borrow
                          </span>
                          <button
                            type="button"
                            disabled={busy || !operatorAddrInput.trim().startsWith("G")}
                            onClick={async () => {
                              await onSetOperator({
                                vault: v,
                                operator: operatorAddrInput.trim(),
                                allowAllocationEdits: allowAllocEdits,
                                expiresInDays: expiryDays,
                              });
                              setAgentPanelVaultId(null);
                            }}
                            className="truss-btn-primary bg-[#090A0D] text-white px-4 py-2 text-[12px] font-semibold disabled:opacity-40"
                          >
                            Delegate Scoped Operator
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
