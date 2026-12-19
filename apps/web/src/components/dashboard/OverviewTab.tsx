"use client";

import React from "react";
import { ArrowRight, Coins, Layers, Plus, TrendingUp } from "lucide-react";
import { ProtocolLogo } from "@/components/brand/ProtocolIcons";
import { AnimatedNumber, RiseIn } from "@/components/ui/MotionPrimitives";
import { InfoTip } from "@/components/ui/InfoTip";
import {
  assessVenueRisk,
  type LiveVenueMetric,
  type VenueKey,
} from "@/lib/strategy-optimizer";
import {
  formatCompactUsd,
  formatRatePct,
  type AppTab,
  type LiveMarketSnapshot,
} from "./types";

interface OverviewTabProps {
  marketData: LiveMarketSnapshot | null;
  venueMetrics: Record<VenueKey, LiveVenueMetric>;
  liveDefindexXlmApy: number | null;
  liveDefindexXlmApr: number | null;
  liveDefindexUsdcApy: number | null;
  liveDefindexUsdcApr: number | null;
  onAddVenueToBuilder: (key: VenueKey) => void;
  onOpenBuilder: () => void;
  onNavigateTab: (tab: AppTab) => void;
}

function riskTextClass(tier: "Low" | "Moderate" | "Elevated"): string {
  if (tier === "Low") return "text-[#15803D]";
  if (tier === "Moderate") return "text-[#B45309]";
  return "text-[#DC2626]";
}

export function OverviewTab({
  marketData,
  venueMetrics,
  liveDefindexXlmApy,
  liveDefindexXlmApr,
  liveDefindexUsdcApy,
  liveDefindexUsdcApr,
  onAddVenueToBuilder,
  onOpenBuilder,
  onNavigateTab,
}: OverviewTabProps) {
  const blendVenueKeyMap: Record<string, VenueKey> = {
    XLM: "blendXlm",
    BLEND_USDC: "blendUsdc",
    BLEND_WETH: "blendWeth",
    BLEND_WBTC: "blendWbtc",
  };

  const defindexXlmRisk = assessVenueRisk(venueMetrics.defindexXlm);
  const defindexUsdcRisk = assessVenueRisk(venueMetrics.defindexUsdc);

  return (
    <div className="space-y-8">
      {/* Live Asset Prices with On-Chain 30m TWAP Spread */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-5">
        {(marketData?.oracles ?? []).map((q, idx) => {
          const consensusPair =
            marketData?.oracleConsensus?.pairs?.[q.symbol as "XLM" | "USDC" | "BTC" | "ETH"];
          return (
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
                {consensusPair?.twapSpreadBps !== null &&
                  consensusPair?.twapSpreadBps !== undefined && (
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#767A87]">
                      <span>30m TWAP</span>
                      <span
                        className={
                          consensusPair.status === "aligned" ? "text-[#15803D]" : "text-[#B45309]"
                        }
                      >
                        {consensusPair.twapSpreadBps} bps
                      </span>
                    </div>
                  )}
              </div>
            </RiseIn>
          );
        })}
        {!marketData &&
          ["XLM", "USDC", "BTC", "ETH"].map((sym) => (
            <div key={sym} className="truss-card-light rounded-[20px] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="h-3.5 w-16 rounded bg-black/[0.08] animate-pulse" />
                <div className="h-3.5 w-3.5 rounded bg-black/[0.08] animate-pulse" />
              </div>
              <div className="h-7 w-24 rounded-md bg-black/[0.1] animate-pulse" />
            </div>
          ))}
      </section>

      {/* Two-Column Live Yield Markets (with Live Risk Scores) + TRSS Overview */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Live Stellar Yield Markets */}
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
              onClick={onOpenBuilder}
              className="truss-btn-secondary py-0.5 text-[12.5px] font-semibold text-[#090A0D]"
            >
              <span>Create Vault</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto sm:overflow-visible">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-black/[0.07] text-[11px] uppercase tracking-wider text-[#767A87]">
                  <th className="pb-3 pr-2 font-medium">Venue</th>
                  <th className="pb-3 pl-3 font-medium text-right whitespace-nowrap">APY</th>
                  <th className="pb-3 pl-3 font-medium text-right whitespace-nowrap">TVL</th>
                  <th className="pb-3 pl-3 font-medium text-right whitespace-nowrap">Risk</th>
                  <th className="pb-3 pl-3 font-medium text-right whitespace-nowrap" />
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {!marketData &&
                  [0, 1, 2, 3].map((idx) => (
                    <tr key={idx}>
                      <td className="py-3.5 pr-2">
                        <div className="flex items-center gap-3">
                          <div className="h-7 w-7 rounded-[8px] bg-black/[0.08] animate-pulse" />
                          <div className="h-3.5 w-28 rounded bg-black/[0.08] animate-pulse" />
                        </div>
                      </td>
                      <td className="py-3.5 pl-3 text-right">
                        <div className="ml-auto h-4 w-16 rounded bg-black/[0.08] animate-pulse" />
                      </td>
                      <td className="py-3.5 pl-3 text-right">
                        <div className="ml-auto h-4 w-14 rounded bg-black/[0.06] animate-pulse" />
                      </td>
                      <td className="py-3.5 pl-3 text-right">
                        <div className="ml-auto h-4 w-12 rounded bg-black/[0.06] animate-pulse" />
                      </td>
                      <td className="py-3.5 pl-3 text-right" />
                    </tr>
                  ))}
                {(marketData?.blendReserves ?? []).map((r) => {
                  const vKey = blendVenueKeyMap[r.tokenKey];
                  const risk = vKey ? assessVenueRisk(venueMetrics[vKey]) : null;
                  return (
                    <tr key={r.tokenKey} className="hover:bg-[#FAFAFC]">
                      <td className="py-3.5 pr-2">
                        <div className="flex items-center gap-2.5">
                          <ProtocolLogo protocol="blend" size={26} />
                          <span className="font-bold text-[#090A0D] whitespace-nowrap">
                            Blend · {r.symbol}
                          </span>
                          <InfoTip
                            align="left"
                            text={`Borrower interest on Blend V2 ${r.symbol} pool (${formatRatePct(r.supplyAprPct)} base APR · ${(r.utilizationBps / 100).toFixed(1)}% utilized · ${(r.collateralFactorBps / 100).toFixed(0)}% collateral factor).`}
                          />
                        </div>
                      </td>
                      <td className="py-3.5 pl-3 text-right font-mono font-bold text-[#090A0D] whitespace-nowrap">
                        {formatRatePct(r.supplyApyPct)}
                      </td>
                      <td className="py-3.5 pl-3 text-right font-mono text-[#525560] whitespace-nowrap">
                        {formatCompactUsd(r.tvlUsd)}
                      </td>
                      <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                        {risk && (
                          <div className="inline-flex items-center justify-end gap-1">
                            <span
                              className={`text-[12px] font-semibold ${riskTextClass(risk.tier)}`}
                            >
                              {risk.tier === "Moderate" ? "Mod" : risk.tier}
                            </span>
                            <InfoTip align="right" text={risk.reason} />
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 pl-3 text-right">
                        {vKey && (
                          <button
                            type="button"
                            onClick={() => onAddVenueToBuilder(vKey)}
                            title={`Add Blend ${r.symbol} to strategy`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] border border-black/[0.12] bg-white text-[#090A0D] hover:bg-[#090A0D] hover:text-white transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {marketData && (
                  <>
                    <tr className="hover:bg-[#FAFAFC]">
                      <td className="py-3.5 pr-2">
                        <div className="flex items-center gap-2.5">
                          <ProtocolLogo protocol="defindex" size={26} />
                          <span className="font-bold text-[#090A0D] whitespace-nowrap">
                            DeFindex · XLM
                          </span>
                          <InfoTip
                            align="left"
                            text={`Auto-compounded Blend XLM lending via DeFindex (${formatRatePct(liveDefindexXlmApr)} base APR · instant withdrawals).`}
                          />
                        </div>
                      </td>
                      <td className="py-3.5 pl-3 text-right font-mono font-bold text-[#090A0D] whitespace-nowrap">
                        {formatRatePct(liveDefindexXlmApy)}
                      </td>
                      <td className="py-3.5 pl-3 text-right font-mono text-[#525560] whitespace-nowrap">
                        Auto
                      </td>
                      <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <span
                            className={`text-[12px] font-semibold ${riskTextClass(defindexXlmRisk.tier)}`}
                          >
                            {defindexXlmRisk.tier === "Moderate" ? "Mod" : defindexXlmRisk.tier}
                          </span>
                          <InfoTip align="right" text={defindexXlmRisk.reason} />
                        </div>
                      </td>
                      <td className="py-3.5 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => onAddVenueToBuilder("defindexXlm")}
                          title="Add DeFindex XLM to strategy"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] border border-black/[0.12] bg-white text-[#090A0D] hover:bg-[#090A0D] hover:text-white transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                    <tr className="hover:bg-[#FAFAFC]">
                      <td className="py-3.5 pr-2">
                        <div className="flex items-center gap-2.5">
                          <ProtocolLogo protocol="defindex" size={26} />
                          <span className="font-bold text-[#090A0D] whitespace-nowrap">
                            DeFindex · USDC
                          </span>
                          <InfoTip
                            align="left"
                            text={`Auto-compounded Blend USDC lending via DeFindex (${formatRatePct(liveDefindexUsdcApr)} base APR · instant withdrawals).`}
                          />
                        </div>
                      </td>
                      <td className="py-3.5 pl-3 text-right font-mono font-bold text-[#090A0D] whitespace-nowrap">
                        {formatRatePct(liveDefindexUsdcApy)}
                      </td>
                      <td className="py-3.5 pl-3 text-right font-mono text-[#525560] whitespace-nowrap">
                        Auto
                      </td>
                      <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <span
                            className={`text-[12px] font-semibold ${riskTextClass(defindexUsdcRisk.tier)}`}
                          >
                            {defindexUsdcRisk.tier === "Moderate" ? "Mod" : defindexUsdcRisk.tier}
                          </span>
                          <InfoTip align="right" text={defindexUsdcRisk.reason} />
                        </div>
                      </td>
                      <td className="py-3.5 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => onAddVenueToBuilder("defindexUsdc")}
                          title="Add DeFindex USDC to strategy"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] border border-black/[0.12] bg-white text-[#090A0D] hover:bg-[#090A0D] hover:text-white transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Live TRSS Liquidity & Stability Reserves */}
        <div className="lg:col-span-5 truss-card-light rounded-[22px] p-7 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Coins className="w-4 h-4 text-[#090A0D]" />
              <h2 className="text-[16px] font-bold text-[#090A0D]">TRUSS Dollar (TRSS)</h2>
              <InfoTip
                align="left"
                text="Overcollateralized protocol dollar backed by your earning strategy vaults and stability reserves."
              />
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("borrow")}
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
                  <span className="font-medium text-[#525560]">TRSS / {mkt.quoteSymbol}</span>
                  <span className="font-mono font-bold text-[#090A0D]">${mkt.spotPriceUsd}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
