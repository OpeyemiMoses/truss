"use client";

import React from "react";
import { ArrowDownUp, ArrowLeftRight } from "lucide-react";
import type { LiveTestnetOverview } from "@truss/stellar";
import { ProtocolLogo } from "@/components/brand/ProtocolIcons";
import { InfoTip } from "@/components/ui/InfoTip";
import {
  SWAP_ASSETS,
  formatStroops,
  type SwapQuoteData,
  type WalletPortfolioResponse,
} from "./types";

type SwapAssetKey = "XLM" | "USDC" | "TRSS";

interface SwapTabProps {
  walletAddress: string | null;
  portfolio: WalletPortfolioResponse | null;
  marketData: LiveTestnetOverview | null;
  swapInKey: SwapAssetKey;
  swapOutKey: SwapAssetKey;
  swapAmount: string;
  swapQuote: SwapQuoteData | null;
  quotingSwap: boolean;
  busy: boolean;
  onChangeSwapIn: (k: SwapAssetKey) => void;
  onChangeSwapOut: (k: SwapAssetKey) => void;
  onChangeSwapAmount: (v: string) => void;
  onFlipDirection: () => void;
  onDirectSwap: () => void;
  onConnectWallet: () => void;
}

export function SwapTab({
  walletAddress,
  portfolio,
  marketData,
  swapInKey,
  swapOutKey,
  swapAmount,
  swapQuote,
  quotingSwap,
  busy,
  onChangeSwapIn,
  onChangeSwapOut,
  onChangeSwapAmount,
  onFlipDirection,
  onDirectSwap,
  onConnectWallet,
}: SwapTabProps) {
  const walletXlm = Number(portfolio?.balances.xlm ?? 0);
  const walletUsdc = Number(portfolio?.balances.usdc ?? 0);
  const walletTrss = Number(portfolio?.balances.trss ?? 0);
  const swapNum = Number(swapAmount) || 0;
  const swapBlockReason: string | null = (() => {
    if (!walletAddress || !portfolio) return null;
    if (walletXlm < 0.5) {
      return `Insufficient XLM for gas fees (${walletXlm.toFixed(2)} XLM, need >= 0.50 XLM).`;
    }
    if (swapNum <= 0) return null;
    if (swapInKey === "XLM") {
      if (swapNum > walletXlm) {
        return `Insufficient XLM balance (have ${walletXlm.toFixed(2)} XLM).`;
      }
      if (walletXlm - swapNum < 0.5) {
        return `Keep at least 0.50 XLM for Stellar network fees.`;
      }
    } else if (swapInKey === "USDC" && swapNum > walletUsdc + 0.0001) {
      return `Insufficient USDC balance (have ${walletUsdc.toFixed(2)} USDC).`;
    } else if (swapInKey === "TRSS" && swapNum > walletTrss + 0.0001) {
      return `Insufficient TRSS balance (have ${walletTrss.toFixed(2)} TRSS).`;
    }
    return null;
  })();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
      <div className="lg:col-span-6">
        <div className="truss-card-light rounded-[24px] p-7 sm:p-8 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <ArrowLeftRight className="w-4 h-4 text-[#090A0D]" />
              <h2 className="text-[18px] font-bold text-[#090A0D]">Swap Assets</h2>
            </div>
            <div className="flex items-center gap-1.5 text-[12px] text-[#646875]">
              <ProtocolLogo protocol="soroswap" size={22} />
              <span>Soroswap</span>
              <InfoTip
                align="right"
                text="Quotes and executes swaps directly through live Soroswap liquidity pools on Stellar."
              />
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
                      onChangeSwapAmount(rawBal.toFixed(2));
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
                onChange={(e) => onChangeSwapAmount(e.target.value)}
                className="w-full bg-transparent text-[26px] font-bold font-mono text-[#090A0D] focus:outline-none"
              />
              <select
                value={swapInKey}
                onChange={(e) => onChangeSwapIn(e.target.value as SwapAssetKey)}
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
              onClick={onFlipDirection}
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
                onChange={(e) => onChangeSwapOut(e.target.value as SwapAssetKey)}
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
                  {swapQuote.hopCount === 1 ? "Direct Pool" : `${swapQuote.hopCount}-Hop Route`}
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

          {swapBlockReason && (
            <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3.5 py-2.5 text-[12px] font-medium text-[#B45309]">
              {swapBlockReason}
            </div>
          )}

          <button
            type="button"
            onClick={walletAddress ? onDirectSwap : onConnectWallet}
            disabled={
              walletAddress
                ? !swapQuote || quotingSwap || busy || swapInKey === swapOutKey || Boolean(swapBlockReason)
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
                  : swapBlockReason
                    ? swapInKey === "XLM" && walletXlm < 0.5
                      ? "Insufficient XLM for Gas"
                      : `Insufficient ${swapInKey} Balance`
                    : !swapQuote
                      ? "Enter amount to quote"
                      : `Swap ${swapAmount} ${swapInKey} for ${swapOutKey}`}
            </span>
          </button>
        </div>
      </div>

      {/* Live Liquidity Pools Overview */}
      <div className="lg:col-span-6 space-y-5">
        <div className="truss-card-light rounded-[22px] p-7 space-y-5">
          <div className="flex items-center gap-2.5">
            <ProtocolLogo protocol="soroswap" size={24} />
            <h3 className="text-[16px] font-bold text-[#090A0D]">Live Liquidity Pools</h3>
            <InfoTip
              align="left"
              text="Active Soroswap pools on Stellar Testnet powering direct swaps and automatic strategy vault conversions."
            />
          </div>
          <div className="space-y-3">
            {!marketData &&
              [0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="rounded-xl bg-[#FAFAFC] border border-black/[0.06] p-4 flex items-center justify-between"
                >
                  <div className="h-4 w-36 rounded bg-black/[0.08] animate-pulse" />
                  <div className="h-4 w-28 rounded bg-black/[0.06] animate-pulse" />
                </div>
              ))}
            {(marketData?.soroswapPairs ?? []).map((p) => (
              <div
                key={p.pairContractId}
                className="rounded-xl bg-[#FAFAFC] border border-black/[0.06] p-4 flex flex-wrap items-center justify-between gap-3 text-[13px]"
              >
                <span className="font-semibold text-[#090A0D]">{p.label}</span>
                <span className="font-mono text-[#525560]">
                  {formatStroops(p.reserve0, 2)} / {formatStroops(p.reserve1, 2)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
