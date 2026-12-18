"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  DEPLOYED_TRUSS_TESTNET_CONTRACTS,
  VERIFIED_TESTNET_PROTOCOLS,
  buildTestnetExplorerContractUrl,
  type LiveTestnetOverview,
} from "@truss/stellar";
import { TrussLockup, TrussMark } from "@/components/brand/TrussLogo";
import {
  TrussMascot,
  type MascotState,
  type MascotTone,
} from "@/components/brand/TrussMascot";

const REACTION_STATES: Array<{
  id: MascotState;
  tone: MascotTone;
  label: string;
  trigger: string;
  caption: string;
}> = [
  {
    id: "idle",
    tone: "obsidian",
    label: "Idle",
    trigger: "Portfolio ready",
    caption: "Default attentive posture when your Stellar Testnet vaults are funded and healthy.",
  },
  {
    id: "celebrate",
    tone: "titanium",
    label: "Confirmed",
    trigger: "Ledger finalized",
    caption: "Celebrates confirmed Soroban deposits, rebalances, and TRSS mint transactions.",
  },
  {
    id: "curious",
    tone: "silver",
    label: "Simulating",
    trigger: "Quoting & signing",
    caption: "Appears while building unsigned XDR, routing Soroswap paths, or awaiting Freighter.",
  },
  {
    id: "sleeping",
    tone: "obsidian",
    label: "Sleeping",
    trigger: "Empty or paused",
    caption: "Soft resting state for empty portfolios, unallocated balances, or paused vaults.",
  },
  {
    id: "locked",
    tone: "titanium",
    label: "Locked",
    trigger: "CDP collateral active",
    caption: "Guards your vault shares with the Isometric Truss shield while backing active TRSS debt.",
  },
  {
    id: "alert",
    tone: "obsidian",
    label: "Alert",
    trigger: "Risk or oracle guard",
    caption: "Flags low CDP health factor thresholds, stale Reflector oracle quotes, or failed txs.",
  },
];

function formatStroops(raw: string | undefined, decimals = 2): string {
  if (!raw) return "...";
  const num = Number(raw) / 1e7;
  if (!Number.isFinite(num)) return "...";
  return num.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function shortAddress(addr: string): string {
  return `${addr.slice(0, 6)}...${addr.slice(-5)}`;
}

export function TrussLandingPage() {
  const [live, setLive] = useState<LiveTestnetOverview | null>(null);
  const [selectedVenue, setSelectedVenue] = useState<"blend" | "defindex">("blend");
  const [selectedReaction, setSelectedReaction] = useState<MascotState>("celebrate");

  useEffect(() => {
    let active = true;
    fetch("/api/live-testnet", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: LiveTestnetOverview | null) => {
        if (active && data && data.network === "TESTNET") {
          setLive(data);
        }
      })
      .catch(() => {
        // Keep clean fallback layout when RPC is temporarily unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  const xlmOracle = live?.oracles.find((o) => o.symbol === "XLM");
  const blendXlm = live?.blendReserves.find((r) => r.tokenKey === "XLM");
  const blendUsdc = live?.blendReserves.find((r) => r.tokenKey === "BLEND_USDC");
  const activeReactionObj =
    REACTION_STATES.find((r) => r.id === selectedReaction) ?? REACTION_STATES[1];

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#090A0D] overflow-x-clip">
      {/* ====================================================================
          TOP NAV + BAND 1: SOFT MIST CENTERED HERO
         ==================================================================== */}
      <div className="bg-gradient-to-b from-[#F4F5F9] via-[#F1F3F8] to-[#EAECEF] relative">
        {/* Top Navigation Bar */}
        <header className="max-w-6xl mx-auto px-5 sm:px-8 py-5 flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center shrink-0" aria-label="TRUSS Home">
            <TrussLockup
              markSize={25}
              wordmarkHeight={17}
              surface="light"
              cutColor="#F3F4F8"
            />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-[13px] font-medium text-[#525560]">
            <a href="#precision" className="hover:text-[#090A0D] transition-colors">
              Vaults
            </a>
            <a href="#venues" className="hover:text-[#090A0D] transition-colors">
              Routing
            </a>
            <a href="#liquidity" className="hover:text-[#090A0D] transition-colors">
              TRSS
            </a>
            <a href="#security" className="hover:text-[#090A0D] transition-colors">
              Security
            </a>
            <a href="#states" className="hover:text-[#090A0D] transition-colors">
              States
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-white/80 border border-black/[0.08] px-3 py-1.5 text-[11px] font-mono text-[#3F424D]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
              {live ? `Ledger ${live.latestLedger.toLocaleString()}` : "Stellar Testnet"}
            </span>
            <Link
              href="/app"
              className="inline-flex items-center gap-1.5 rounded-full bg-white border border-black/[0.12] px-4 py-1.5 text-[12px] font-semibold text-[#090A0D] shadow-sm hover:bg-[#090A0D] hover:text-white transition-colors"
            >
              Open App
              <span aria-hidden="true">&rarr;</span>
            </Link>
          </div>
        </header>

        {/* Hero Body */}
        <section className="max-w-4xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16 pb-0 text-center">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/75 border border-black/[0.07] px-3.5 py-1 text-[11px] font-mono uppercase tracking-[0.14em] text-[#525560] mb-6">
            <span className="h-1.5 w-1.5 rounded-full bg-[#090A0D]" />
            Built on Stellar Soroban Testnet
          </div>

          <h1 className="text-[44px] sm:text-[64px] md:text-[72px] font-extrabold tracking-[-0.04em] leading-[1.02] text-[#090A0D]">
            Your strategy.
            <br />
            Your liquidity.
          </h1>

          <p className="mt-5 max-w-xl mx-auto text-[15px] sm:text-[17px] leading-[1.6] text-[#525560]">
            Compose personal yield vaults across Blend, DeFindex, and Soroswap on Stellar Testnet,
            then borrow overcollateralized TRSS without unwinding your yield.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/app"
              className="inline-flex items-center gap-2 rounded-full bg-[#090A0D] px-6 py-3 text-[13px] font-semibold text-white shadow-[0_12px_28px_-10px_rgba(9,10,13,0.45)] hover:bg-[#1E2028] transition-colors"
            >
              Launch TRUSS App
              <span aria-hidden="true">&rarr;</span>
            </Link>
            <a
              href="#vaults"
              className="inline-flex items-center gap-2 rounded-full bg-white border border-black/[0.1] px-6 py-3 text-[13px] font-semibold text-[#090A0D] hover:border-black/25 transition-colors"
            >
              Explore Live Vaults
              <span aria-hidden="true">&rarr;</span>
            </a>
          </div>

          <p className="mt-4 text-[11px] font-mono text-[#767A87]">
            Stellar Testnet Only · Non-custodial Freighter signing · Testnet TRSS has no monetary value
          </p>

          {/* Hero Trio of Soft-3D Monochrome Companion Mascots */}
          <div className="mt-10 sm:mt-12 flex items-end justify-center -space-x-6 sm:-space-x-8 pb-6 sm:pb-8">
            <div className="transform -rotate-6 translate-y-2 transition-transform hover:-translate-y-1">
              <TrussMascot state="curious" tone="obsidian" size={146} />
            </div>
            <div className="relative z-10 transform transition-transform hover:-translate-y-1.5">
              <TrussMascot state="idle" tone="silver" size={172} />
            </div>
            <div className="transform rotate-6 translate-y-2 transition-transform hover:-translate-y-1">
              <TrussMascot state="celebrate" tone="titanium" size={146} />
            </div>
          </div>
        </section>
      </div>

      {/* ====================================================================
          BAND 2: FULL-BLEED OBSIDIAN 4-METRIC STRIP
         ==================================================================== */}
      <section className="bg-[#090A0D] text-white border-y border-white/[0.08]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-8 sm:py-10 grid grid-cols-2 lg:grid-cols-4 gap-y-6">
          <div className="pr-6 lg:border-r border-white/15">
            <div className="text-[26px] sm:text-[32px] font-bold tracking-tight font-mono">4</div>
            <p className="mt-1 text-[12px] text-[#A0A4B0] leading-snug">
              Verified Stellar Testnet protocols integrated on-chain
            </p>
          </div>
          <div className="lg:px-6 lg:border-r border-white/15">
            <div className="text-[26px] sm:text-[32px] font-bold tracking-tight font-mono">
              {xlmOracle ? `$${Number(xlmOracle.priceUsd).toFixed(4)}` : "SEP-40"}
            </div>
            <p className="mt-1 text-[12px] text-[#A0A4B0] leading-snug">
              Live Reflector XLM/USD oracle valuation with staleness guard
            </p>
          </div>
          <div className="pr-6 lg:px-6 lg:border-r border-white/15">
            <div className="text-[26px] sm:text-[32px] font-bold tracking-tight font-mono">
              {live?.deployedVault ? `$${live.deployedVault.navUsdFormatted}` : "10,000"}
            </div>
            <p className="mt-1 text-[12px] text-[#A0A4B0] leading-snug">
              {live?.deployedVault
                ? "Live tMULTI vault NAV queried directly from Soroban RPC"
                : "Exact basis-point allocation weights enforced on-chain"}
            </p>
          </div>
          <div className="lg:pl-6">
            <div className="text-[26px] sm:text-[32px] font-bold tracking-tight font-mono">
              {live?.trssProtocol ? `${formatStroops(live.trssProtocol.trssTotalSupply, 1)} TRSS` : "Over-Coll."}
            </div>
            <p className="mt-1 text-[12px] text-[#A0A4B0] leading-snug">
              Factory-verified vault shares backing active Testnet TRSS debt
            </p>
          </div>
        </div>
      </section>

      {/* ====================================================================
          BAND 3: PURE WHITE 2-COL EDITORIAL + ELEVATED LIVE VAULT CARD
         ==================================================================== */}
      <section id="precision" className="bg-[#FFFFFF] py-20 sm:py-28">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
          {/* Left Narrative Column */}
          <div className="lg:col-span-5 space-y-6">
            <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#767A87]">
              Vault Architecture
            </div>
            <h2 className="text-[36px] sm:text-[46px] font-extrabold tracking-[-0.035em] leading-[1.06] text-[#090A0D]">
              Know what
              <br />
              you&apos;re
              <br />
              allocating to.
            </h2>
            <p className="text-[15px] leading-[1.65] text-[#525560]">
              Every TRUSS Strategy Vault deploys through our on-chain Factory registry, values its
              underlying holdings against Reflector SEP-40 prices, and enforces strict post-lock
              allocation immutability.
            </p>

            <div className="space-y-4 pt-2">
              {[
                {
                  title: "Exact 10,000 bps weights",
                  desc: "Define target splits across Blend TestnetV2 and DeFindex Testnet with zero drift opacity.",
                },
                {
                  title: "Live Reflector pricing",
                  desc: "NAV and share price compute directly on-chain from SEP-40 feeds, failing closed on stale quotes.",
                },
                {
                  title: "Atomic auto-unwind redemption",
                  desc: "Redeem vault shares in one Soroban transaction even when 100% of capital is deployed.",
                },
                {
                  title: "Verified factory provenance",
                  desc: "Only authentic factory-deployed instant-liquidity vaults can unlock TRSS CDP borrowing.",
                },
              ].map((item) => (
                <div key={item.title} className="flex items-start gap-3">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#090A0D]" />
                  <div>
                    <div className="text-[13px] font-bold text-[#090A0D]">{item.title}</div>
                    <p className="text-[12.5px] leading-relaxed text-[#646875]">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-2">
              <Link
                href="/app"
                className="inline-flex items-center gap-2 rounded-full bg-[#090A0D] px-5 py-2.5 text-[12.5px] font-semibold text-white hover:bg-[#22252E] transition-colors"
              >
                Inspect live vaults
                <span aria-hidden="true">&rarr;</span>
              </Link>
            </div>
          </div>

          {/* Right Elevated Floating Vault Card (Exact Reference Aesthetic!) */}
          <div className="lg:col-span-7">
            <div className="truss-card-light relative rounded-[28px] p-6 sm:p-8 overflow-hidden">
              {/* Soft monochrome corner wash echoing the reference card glow */}
              <div
                className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full opacity-80"
                style={{
                  background:
                    "radial-gradient(circle, rgba(226,230,239,0.9) 0%, rgba(244,245,248,0) 70%)",
                }}
              />

              {/* Card Top Row */}
              <div className="relative flex items-start justify-between gap-4 pb-6 border-b border-black/[0.06]">
                <div className="flex items-center gap-3.5">
                  <div className="h-11 w-11 rounded-2xl bg-[#090A0D] flex items-center justify-center shadow-sm">
                    <TrussMark size={24} surface="dark" />
                  </div>
                  <div>
                    <div className="text-[15px] font-bold text-[#090A0D]">
                      {live?.deployedVault?.symbol ?? "tMULTI"}
                    </div>
                    <div className="text-[12px] text-[#646875]">
                      {live?.deployedVault?.name ?? "TRUSS Multi-Venue Vault"}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#767A87]">
                    Live On-Chain NAV
                  </div>
                  <div className="text-[24px] font-extrabold font-mono tracking-tight text-[#090A0D]">
                    {live?.deployedVault ? `$${live.deployedVault.navUsdFormatted}` : "Loading..."}
                  </div>
                </div>
              </div>

              {/* Selectable Twin Venue Cards (Interactive) */}
              <div className="relative grid grid-cols-1 sm:grid-cols-2 gap-3.5 my-6">
                <button
                  type="button"
                  onClick={() => setSelectedVenue("blend")}
                  className={`text-left rounded-2xl p-4 transition-all ${
                    selectedVenue === "blend"
                      ? "bg-[#F4F5F9] border-2 border-[#090A0D] shadow-sm"
                      : "bg-[#FAFAFC] border border-black/[0.08] hover:border-black/20"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-bold text-[#090A0D]">Blend TestnetV2</span>
                    <span
                      className={`h-4 w-4 rounded-full flex items-center justify-center text-[10px] ${
                        selectedVenue === "blend"
                          ? "bg-[#090A0D] text-white"
                          : "border border-black/20"
                      }`}
                    >
                      {selectedVenue === "blend" ? "✓" : ""}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] font-mono text-[#646875]">
                    80% Target Weight (USDC + XLM)
                  </div>
                  <div className="mt-4 pt-3 border-t border-black/[0.06] flex items-center justify-between text-[11px] font-mono">
                    <span className="text-[#767A87]">XLM Util.</span>
                    <span className="font-semibold text-[#090A0D]">
                      {blendXlm ? `${(blendXlm.utilizationBps / 100).toFixed(2)}%` : "..."}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedVenue("defindex")}
                  className={`text-left rounded-2xl p-4 transition-all ${
                    selectedVenue === "defindex"
                      ? "bg-[#F4F5F9] border-2 border-[#090A0D] shadow-sm"
                      : "bg-[#FAFAFC] border border-black/[0.08] hover:border-black/20"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-bold text-[#090A0D]">DeFindex Testnet</span>
                    <span
                      className={`h-4 w-4 rounded-full flex items-center justify-center text-[10px] ${
                        selectedVenue === "defindex"
                          ? "bg-[#090A0D] text-white"
                          : "border border-black/20"
                      }`}
                    >
                      {selectedVenue === "defindex" ? "✓" : ""}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] font-mono text-[#646875]">
                    20% Target Weight (XLM Vault)
                  </div>
                  <div className="mt-4 pt-3 border-t border-black/[0.06] flex items-center justify-between text-[11px] font-mono">
                    <span className="text-[#767A87]">Withdrawal</span>
                    <span className="font-semibold text-[#090A0D]">Instant</span>
                  </div>
                </button>
              </div>

              {/* Lower Live Spec Rows */}
              <div className="rounded-2xl bg-[#F8F9FB] border border-black/[0.06] p-4 space-y-2.5 text-[12px]">
                <div className="flex items-center justify-between">
                  <span className="text-[#646875]">Selected Venue Contract</span>
                  <span className="font-mono font-medium text-[#090A0D]">
                    {selectedVenue === "blend"
                      ? shortAddress(VERIFIED_TESTNET_PROTOCOLS.blend.testnetV2Pool)
                      : shortAddress(VERIFIED_TESTNET_PROTOCOLS.defindex.xlmVault)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#646875]">Share Price (Live Reflector NAV)</span>
                  <span className="font-mono font-semibold text-[#090A0D]">
                    {live?.deployedVault ? `$${live.deployedVault.sharePriceUsdFormatted}` : "..."}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#646875]">Collateral Provenance</span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#090A0D]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                    FACTORY VERIFIED
                  </span>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between text-[11px] font-mono text-[#767A87]">
                <span>
                  Vault: {shortAddress(DEPLOYED_TRUSS_TESTNET_CONTRACTS.demoStrategyVault)}
                </span>
                <a
                  href={buildTestnetExplorerContractUrl(
                    DEPLOYED_TRUSS_TESTNET_CONTRACTS.demoStrategyVault
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#090A0D] font-semibold hover:underline"
                >
                  Stellar Expert &rarr;
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          BAND 4: SOFT MIST SECTION WITH 3 WHITE COMPANION FEATURE CARDS
         ==================================================================== */}
      <section id="venues" className="bg-[#F4F5F8] py-20 sm:py-24 border-t border-black/[0.04]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 space-y-10">
          <div className="max-w-xl space-y-3">
            <h2 className="text-[32px] sm:text-[42px] font-extrabold tracking-[-0.03em] leading-[1.08] text-[#090A0D]">
              Start with the strategy.
              <br />
              Choose the venues.
            </h2>
            <p className="text-[14.5px] leading-relaxed text-[#525560]">
              Combine lending supply, auto-compounding vaults, and multi-hop Soroswap execution
              into a single personal Soroban contract.
            </p>
            <div className="pt-1">
              <Link
                href="/app"
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#090A0D] hover:underline"
              >
                Open strategy composer &rarr;
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                state: "curious" as MascotState,
                tone: "obsidian" as MascotTone,
                title: "Compose Your Weights",
                body: "Set exact basis-point allocations across verified Stellar Testnet adapters totaling 10,000 bps.",
              },
              {
                state: "celebrate" as MascotState,
                tone: "titanium" as MascotTone,
                title: "Route via Soroswap",
                body: "Quote 1-hop and 2-hop paths directly from live AMM pool reserves with strict slippage floors.",
              },
              {
                state: "locked" as MascotState,
                tone: "silver" as MascotTone,
                title: "Lock & Mint TRSS",
                body: "Post factory-verified vault shares into the TRSS CDP while underlying yield keeps accruing.",
              },
            ].map((card) => (
              <div
                key={card.title}
                className="truss-card-light rounded-[24px] p-6 sm:p-7 flex flex-col justify-between transition-transform hover:-translate-y-1"
              >
                <div className="h-36 flex items-center justify-center mb-4">
                  <TrussMascot state={card.state} tone={card.tone} size={126} />
                </div>
                <div>
                  <h3 className="text-[16px] font-bold tracking-tight text-[#090A0D]">
                    {card.title}
                  </h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-[#646875]">{card.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ====================================================================
          BAND 5: PALE PAPER 2-COL SPLIT + EDITORIAL THESIS CARD
         ==================================================================== */}
      <section id="liquidity" className="bg-[#F9FAFC] py-20 sm:py-28 border-t border-black/[0.04]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-5 space-y-5">
            <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#767A87]">
              TRSS Collateral Engine
            </div>
            <h2 className="text-[34px] sm:text-[44px] font-extrabold tracking-[-0.03em] leading-[1.08] text-[#090A0D]">
              Pair live yield.
              <br />
              With instant liquidity.
            </h2>
            <p className="text-[14.5px] leading-relaxed text-[#525560]">
              Never choose between earning Blend or DeFindex yield and having liquid Testnet
              purchasing power. Lock your shares on-chain and mint TRSS backed by verifiable
              protocol reserves.
            </p>
            <div className="pt-2 space-y-2.5">
              <Link
                href="/app"
                className="inline-flex items-center gap-2 rounded-full bg-[#090A0D] px-5 py-2.5 text-[12.5px] font-semibold text-white hover:bg-[#1E2028] transition-colors"
              >
                Explore TRSS CDP &rarr;
              </Link>
              <div className="text-[11px] font-mono text-[#767A87]">
                Backed by instant-withdrawal vaults + XLM &amp; BLEND_USDC stability reserve.
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="truss-card-light rounded-[28px] p-8 sm:p-10 space-y-6">
              <div className="flex items-center justify-between">
                <div className="inline-flex items-center gap-2.5">
                  <TrussMark size={22} surface="light" />
                  <span className="text-[12px] font-mono font-semibold text-[#090A0D]">
                    TRSS · Collateralized Debt Protocol
                  </span>
                </div>
                <span className="rounded-full bg-[#F4F5F8] px-2.5 py-1 text-[10.5px] font-mono text-[#525560]">
                  BAD DEBT: {live?.trssProtocol ? formatStroops(live.trssProtocol.badDebt, 2) : "0.00"}
                </span>
              </div>

              <div className="h-7 w-7 rounded-lg bg-[#F4F5F8] flex items-center justify-center font-mono text-[14px] font-bold text-[#090A0D]">
                &ldquo;
              </div>

              <p className="text-[24px] sm:text-[30px] font-bold tracking-[-0.025em] leading-[1.22] text-[#090A0D]">
                Your strategy shares keep compounding across Blend and DeFindex while backing
                overcollateralized TRSS liquidity.
              </p>

              <p className="text-[13.5px] leading-relaxed text-[#646875]">
                While debt is open, the vault contract blocks allocation mutations and enforces
                permissionless liquidation if health factor drops below 1.00x.
              </p>

              <div className="pt-4 border-t border-black/[0.06] flex flex-wrap items-center justify-between gap-3 text-[11.5px] font-mono text-[#525560]">
                <span>
                  Reserve XLM:{" "}
                  <strong className="text-[#090A0D]">
                    {live?.trssProtocol
                      ? `${formatStroops(live.trssProtocol.reserveXlmBalance, 2)} XLM`
                      : "..."}
                  </strong>
                </span>
                <span>
                  Reserve USDC:{" "}
                  <strong className="text-[#090A0D]">
                    {live?.trssProtocol
                      ? `${formatStroops(live.trssProtocol.reserveBlendUsdcBalance, 2)} USDC`
                      : "..."}
                  </strong>
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          BAND 6: FULL-BLEED OBSIDIAN SPLIT WITH 3 WHITE HORIZONTAL PROTOCOL ROWS
         ==================================================================== */}
      <section className="bg-[#090A0D] text-white py-20 sm:py-24">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-5 space-y-5">
            <h2 className="text-[34px] sm:text-[42px] font-extrabold tracking-[-0.03em] leading-[1.08]">
              One protocol.
              <br />
              Every verified venue.
            </h2>
            <p className="text-[14.5px] leading-relaxed text-[#A0A4B0]">
              TRUSS connects directly to live Stellar Testnet contracts with zero off-chain
              custody. Inspect every pool, reserve, and pair directly from Soroban RPC.
            </p>
            <div className="pt-2 space-y-2">
              <Link
                href="/app"
                className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-[12.5px] font-semibold text-[#090A0D] hover:bg-[#E6E8EE] transition-colors"
              >
                Inspect Markets &rarr;
              </Link>
              <div className="text-[11px] font-mono text-[#767A87]">
                All adapters allowlisted via truss_core on-chain registry.
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-3.5">
            {[
              {
                badge: "BL",
                title: "Blend v2 TestnetV2 Lending Pool",
                meta: blendUsdc
                  ? `BLEND_USDC util ${(blendUsdc.utilizationBps / 100).toFixed(1)}% · CF ${(blendUsdc.collateralFactorBps / 100).toFixed(0)}%`
                  : "Live Blend TestnetV2 supply & instant collateral withdrawal",
                tones: ["obsidian", "titanium", "silver"] as MascotTone[],
              },
              {
                badge: "DF",
                title: "DeFindex Auto-Compounding Vaults",
                meta: "Direct Soroban vault integration for XLM & BLEND_USDC yield",
                tones: ["titanium", "silver", "obsidian"] as MascotTone[],
              },
              {
                badge: "SS",
                title: "Soroswap TRSS Secondary Liquidity",
                meta:
                  live?.trssProtocol?.pegMarkets?.[0]
                    ? `TRSS/USDC spot $${live.trssProtocol.pegMarkets[0].spotPriceUsd} · Live dual AMM pools`
                    : "Live TRSS/BLEND_USDC and TRSS/XLM pools on Soroswap Testnet",
                tones: ["silver", "obsidian", "titanium"] as MascotTone[],
              },
            ].map((row) => (
              <div
                key={row.title}
                className="rounded-2xl bg-white text-[#090A0D] px-5 py-4 flex items-center justify-between gap-4 shadow-[0_14px_34px_-16px_rgba(0,0,0,0.65)]"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="h-9 w-9 shrink-0 rounded-full bg-[#090A0D] text-white font-mono text-[11px] font-bold flex items-center justify-center">
                    {row.badge}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-bold truncate">{row.title}</div>
                    <div className="text-[11.5px] font-mono text-[#646875] truncate">{row.meta}</div>
                  </div>
                </div>
                <div className="hidden sm:flex items-center -space-x-2 shrink-0">
                  {row.tones.map((tone, i) => (
                    <div
                      key={`${row.badge}-${i}`}
                      className="h-8 w-8 rounded-full bg-[#F4F5F8] border border-white flex items-center justify-center overflow-hidden"
                    >
                      <TrussMascot state="idle" tone={tone} size={28} animated={false} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ====================================================================
          BAND 7: PURE WHITE 3-CARD STRUCTURED VAULT SHOWCASE
         ==================================================================== */}
      <section id="vaults" className="bg-[#FFFFFF] py-20 sm:py-24">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2 max-w-xl">
              <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#767A87]">
                Deployed On Stellar Testnet
              </div>
              <h2 className="text-[32px] sm:text-[40px] font-extrabold tracking-[-0.03em] leading-[1.08] text-[#090A0D]">
                Build vaults that hold their structure.
              </h2>
              <p className="text-[14px] text-[#525560]">
                Start from live factory-deployed reference vaults or compose your own target split
                in the app.
              </p>
            </div>
            <Link
              href="/app"
              className="text-[13px] font-semibold text-[#090A0D] hover:underline shrink-0"
            >
              Open Vault Studio &rarr;
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                name: "tMULTI Strategy Vault",
                tag: "50% Blend USDC · 30% Blend XLM · 20% DeFindex",
                sub: live?.deployedVault
                  ? `Live NAV $${live.deployedVault.navUsdFormatted}`
                  : "Multi-venue auto-unwind vault",
                state: "celebrate" as MascotState,
                tone: "obsidian" as MascotTone,
                badge: "tMULTI",
                cta: "Inspect tMULTI",
              },
              {
                name: "tCDP Collateral Vault",
                tag: "60% Blend XLM · 40% DeFindex XLM",
                sub: "Actively backing Testnet TRSS debt",
                state: "locked" as MascotState,
                tone: "titanium" as MascotTone,
                badge: "tCDP",
                cta: "Manage Collateral",
              },
              {
                name: "Custom Personal Vault",
                tag: "Your weights · 10,000 bps · Instant liquidity",
                sub: "Deploy via truss_factory in one signature",
                state: "curious" as MascotState,
                tone: "silver" as MascotTone,
                badge: "NEW",
                cta: "Create Strategy Vault",
              },
            ].map((vault) => (
              <div
                key={vault.name}
                className="truss-card-light rounded-[24px] overflow-hidden flex flex-col justify-between"
              >
                {/* Soft Mist Upper Banner matching reference cards */}
                <div className="bg-gradient-to-b from-[#F1F3F7] to-[#E8EBF1] px-6 py-7 flex items-center justify-center gap-3 border-b border-black/[0.05]">
                  <TrussMascot state={vault.state} tone={vault.tone} size={84} animated={false} />
                  <span className="rounded-full bg-white border border-black/[0.08] px-3 py-1 text-[11px] font-mono font-bold text-[#090A0D] shadow-sm">
                    {vault.badge}
                  </span>
                </div>

                <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-mono text-[#767A87]">{vault.sub}</div>
                    <h3 className="text-[16px] font-bold text-[#090A0D]">{vault.name}</h3>
                    <p className="text-[12.5px] text-[#646875] leading-relaxed">{vault.tag}</p>
                  </div>

                  <Link
                    href="/app"
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-black/[0.12] bg-[#FAFAFC] py-2.5 text-[12px] font-semibold text-[#090A0D] hover:bg-[#090A0D] hover:text-white hover:border-[#090A0D] transition-colors"
                  >
                    {vault.cta} &rarr;
                  </Link>
                </div>
              </div>
            ))}
          </div>

          <p className="text-[11.5px] font-mono text-[#767A87]">
            Factory: {DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussFactory} · Core:{" "}
            {DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussCore}
          </p>
        </div>
      </section>

      {/* ====================================================================
          BAND 8: SOFT MIST 2-COL + CIRCULAR DOTTED STELLAR ORB SHOWCASE
         ==================================================================== */}
      <section className="bg-[#F6F7FA] py-20 sm:py-28 border-t border-black/[0.04]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 space-y-5">
            <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#767A87]">
              Global Settlement Layer
            </div>
            <h2 className="text-[36px] sm:text-[46px] font-extrabold tracking-[-0.035em] leading-[1.05] text-[#090A0D]">
              Your capital.
              <br />
              Everywhere on Stellar.
            </h2>
            <p className="text-[14.5px] leading-relaxed text-[#525560]">
              Settle multi-protocol allocations, Soroswap swaps, and TRSS redemptions with 5-second
              Soroban finality and sub-cent network fees.
            </p>
            <div className="pt-2 space-y-2.5">
              <Link
                href="/app"
                className="inline-flex items-center gap-2 rounded-full bg-[#090A0D] px-5 py-2.5 text-[12.5px] font-semibold text-white hover:bg-[#1E2028] transition-colors"
              >
                Explore Testnet Network &rarr;
              </Link>
              <div className="text-[11px] font-mono text-[#767A87]">
                Soroban Protocol {live?.protocolVersion ?? 30} · Fail-closed Testnet isolation
              </div>
            </div>
          </div>

          {/* Right Circular Dotted Architectural Orb + 4 Orbiting Companions */}
          <div className="lg:col-span-7 flex flex-col items-center">
            <div className="relative h-[300px] w-[300px] sm:h-[340px] sm:w-[340px] flex items-center justify-center">
              {/* Soft outer halo */}
              <div className="absolute inset-0 rounded-full bg-white shadow-[0_24px_64px_-24px_rgba(9,10,13,0.18),inset_0_2px_12px_rgba(9,10,13,0.05)] border border-black/[0.06]" />

              {/* Dotted monochrome architectural globe SVG */}
              <svg
                viewBox="0 0 320 320"
                className="relative z-10 h-[270px] w-[270px] sm:h-[300px] sm:w-[300px]"
                fill="none"
                aria-label="Stellar Global Settlement Orb"
              >
                <defs>
                  <radialGradient id="orbFade" cx="45%" cy="40%" r="58%">
                    <stop offset="0%" stopColor="#FFFFFF" />
                    <stop offset="78%" stopColor="#F5F6FA" />
                    <stop offset="100%" stopColor="#E6E8EF" />
                  </radialGradient>
                </defs>
                <circle cx="160" cy="160" r="142" fill="url(#orbFade)" stroke="rgba(9,10,13,0.08)" />
                {/* Latitude and longitude dotted arcs */}
                <ellipse
                  cx="160"
                  cy="160"
                  rx="142"
                  ry="52"
                  stroke="rgba(9,10,13,0.16)"
                  strokeWidth="1.4"
                  strokeDasharray="3 6"
                />
                <ellipse
                  cx="160"
                  cy="160"
                  rx="118"
                  ry="98"
                  stroke="rgba(9,10,13,0.12)"
                  strokeWidth="1.2"
                  strokeDasharray="2 7"
                />
                <ellipse
                  cx="160"
                  cy="160"
                  rx="58"
                  ry="142"
                  stroke="rgba(9,10,13,0.16)"
                  strokeWidth="1.4"
                  strokeDasharray="3 6"
                />
                <ellipse
                  cx="160"
                  cy="160"
                  rx="105"
                  ry="142"
                  stroke="rgba(9,10,13,0.1)"
                  strokeWidth="1.2"
                  strokeDasharray="2 7"
                />
                {/* Constellation dot clusters */}
                {[
                  [94, 96],
                  [112, 82],
                  [134, 90],
                  [156, 72],
                  [184, 84],
                  [210, 102],
                  [228, 128],
                  [102, 134],
                  [124, 148],
                  [196, 152],
                  [222, 174],
                  [118, 198],
                  [148, 212],
                  [188, 218],
                  [214, 200],
                  [92, 176],
                ].map(([cx, cy], idx) => (
                  <circle
                    key={idx}
                    cx={cx}
                    cy={cy}
                    r={idx % 3 === 0 ? 2.8 : 1.9}
                    fill="#090A0D"
                    opacity={idx % 2 === 0 ? 0.42 : 0.24}
                  />
                ))}
                {/* Center subtle Isometric Truss watermark */}
                <g transform="translate(136, 136) scale(0.5)" opacity="0.16">
                  <polygon
                    points="48,6 84,27 84,69 48,90 12,69 12,27"
                    stroke="#090A0D"
                    strokeWidth="6"
                  />
                  <line x1="15" y1="67.2" x2="48" y2="48" stroke="#090A0D" strokeWidth="6" />
                  <line x1="48" y1="48" x2="81" y2="67.2" stroke="#090A0D" strokeWidth="6" />
                  <line x1="48" y1="48" x2="48" y2="90" stroke="#090A0D" strokeWidth="5" />
                </g>
              </svg>

              {/* 4 Orbiting Companion Mascots positioned just like the reference globe */}
              <div className="absolute -top-2 left-6 z-20">
                <TrussMascot state="idle" tone="obsidian" size={62} />
              </div>
              <div className="absolute top-6 -right-1 z-20">
                <TrussMascot state="curious" tone="silver" size={56} />
              </div>
              <div className="absolute bottom-2 left-2 z-20">
                <TrussMascot state="locked" tone="titanium" size={68} />
              </div>
              <div className="absolute -bottom-1 right-6 z-20">
                <TrussMascot state="celebrate" tone="obsidian" size={58} />
              </div>
            </div>

            <div className="mt-5 text-[11px] font-mono text-[#767A87]">
              Soroban RPC · Reflector SEP-40 · Permissionless Liquidation
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          BAND 9: FULL-BLEED OBSIDIAN 3-CARD VISUAL BENTO SHOWCASE
         ==================================================================== */}
      <section id="security" className="bg-[#090A0D] text-white py-20 sm:py-28">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 space-y-12">
          <div className="max-w-xl space-y-3">
            <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#8E93A2]">
              Security &amp; Invariants
            </div>
            <h2 className="text-[34px] sm:text-[44px] font-extrabold tracking-[-0.03em] leading-[1.06]">
              Vaults. Liquidity.
              <br />
              And fail-closed safety.
            </h2>
            <p className="text-[14.5px] leading-relaxed text-[#A0A4B0]">
              Every adversarial edge case is enforced directly in Soroban Rust contracts and tested
              against live Stellar Testnet state.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Bento Card 1 */}
            <div className="space-y-4">
              <div className="truss-card-obsidian rounded-[24px] h-64 p-6 flex flex-col items-center justify-center relative overflow-hidden">
                <div
                  className="absolute inset-0 opacity-60"
                  style={{
                    background:
                      "radial-gradient(circle at 50% 35%, rgba(255,255,255,0.14), transparent 68%)",
                  }}
                />
                <div className="relative flex items-end -space-x-4">
                  <TrussMascot state="locked" tone="titanium" size={96} onDarkBg />
                  <TrussMascot state="idle" tone="silver" size={112} onDarkBg />
                  <TrussMascot state="alert" tone="obsidian" size={96} onDarkBg />
                </div>
              </div>
              <div className="space-y-2 px-1">
                <h3 className="text-[16px] font-bold">Provenance stays on-chain.</h3>
                <p className="text-[13px] leading-relaxed text-[#9EA2B0]">
                  Factory provenance verification, post-lock allocation immutability, and dead
                  shares guard against vault spoofing and share inflation.
                </p>
                <a
                  href="https://github.com/OpeyemiMoses/truss/blob/main/docs/security/THREAT_MODEL.md"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[12px] font-mono text-white hover:underline pt-1"
                >
                  Read threat model &rarr;
                </a>
              </div>
            </div>

            {/* Bento Card 2 (High-contrast light inset stage matching reference middle card!) */}
            <div className="space-y-4">
              <div className="rounded-[24px] h-64 bg-gradient-to-b from-[#F8F9FC] to-[#E9ECF2] text-[#090A0D] p-5 flex flex-col justify-between overflow-hidden border border-white/15">
                <div className="space-y-2">
                  {[
                    { label: "Simulate XDR", status: "OK" },
                    { label: "Sign in Freighter", status: "CLIENT" },
                    { label: "Confirm Soroban Ledger", status: "FINAL" },
                  ].map((step) => (
                    <div
                      key={step.label}
                      className="rounded-xl bg-white border border-black/[0.06] px-3.5 py-2 flex items-center justify-between text-[11.5px] shadow-sm"
                    >
                      <span className="font-semibold">{step.label}</span>
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#090A0D] text-white">
                        {step.status}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex items-end justify-center -space-x-3 -mb-3">
                  <TrussMascot state="curious" tone="obsidian" size={76} />
                  <TrussMascot state="celebrate" tone="titanium" size={76} />
                </div>
              </div>
              <div className="space-y-2 px-1">
                <h3 className="text-[16px] font-bold">Your positions, in real time.</h3>
                <p className="text-[13px] leading-relaxed text-[#9EA2B0]">
                  Pre-simulated unsigned XDR transactions, durable status tracking, live Soroban
                  event indexing, and rebalance drift planning.
                </p>
                <Link
                  href="/app"
                  className="inline-flex items-center gap-1 text-[12px] font-mono text-white hover:underline pt-1"
                >
                  Open portfolio &rarr;
                </Link>
              </div>
            </div>

            {/* Bento Card 3 */}
            <div className="space-y-4">
              <div className="truss-card-obsidian rounded-[24px] h-64 p-6 flex flex-col items-center justify-center relative overflow-hidden">
                <div
                  className="absolute inset-0 opacity-50"
                  style={{
                    background:
                      "radial-gradient(circle at 50% 60%, rgba(255,255,255,0.16), transparent 65%)",
                  }}
                />
                <div className="relative flex flex-col items-center gap-3">
                  <div className="rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-[11px] font-mono text-white">
                    TRSS · $1.00 TARGET
                  </div>
                  <div className="flex items-end -space-x-3">
                    <TrussMascot state="celebrate" tone="silver" size={102} onDarkBg />
                    <TrussMascot state="locked" tone="obsidian" size={102} onDarkBg />
                  </div>
                </div>
              </div>
              <div className="space-y-2 px-1">
                <h3 className="text-[16px] font-bold">Liquidity without selling yield.</h3>
                <p className="text-[13px] leading-relaxed text-[#9EA2B0]">
                  Borrow TRSS against instant-liquidity strategies, redeem directly against the
                  stability reserve, or swap across Soroswap pools.
                </p>
                <Link
                  href="/app"
                  className="inline-flex items-center gap-1 text-[12px] font-mono text-white hover:underline pt-1"
                >
                  Mint TRSS &rarr;
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          BAND 10: SOFT MIST 6-COMPANION REACTION STATE STRIP
         ==================================================================== */}
      <section id="states" className="bg-[#F4F5F8] py-20 sm:py-24">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#767A87]">
                Reactive Interface Feedback
              </div>
              <h2 className="text-[32px] sm:text-[40px] font-extrabold tracking-[-0.03em] text-[#090A0D]">
                A companion for every state.
              </h2>
            </div>
            <Link
              href="/app"
              className="inline-flex items-center gap-2 rounded-full bg-[#090A0D] px-5 py-2.5 text-[12.5px] font-semibold text-white hover:bg-[#1E2028] transition-colors self-start sm:self-auto"
            >
              Experience in App &rarr;
            </Link>
          </div>

          {/* 6 Horizontal Mascot Reaction Slots (Interactive) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {REACTION_STATES.map((item) => {
              const active = item.id === selectedReaction;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedReaction(item.id)}
                  className={`rounded-2xl p-4 flex flex-col items-center text-center transition-all ${
                    active
                      ? "bg-white border-2 border-[#090A0D] shadow-md -translate-y-1"
                      : "bg-white/70 border border-black/[0.06] hover:bg-white hover:border-black/20"
                  }`}
                >
                  <TrussMascot
                    state={item.id}
                    tone={item.tone}
                    size={88}
                    animated={active}
                  />
                  <div className="mt-2 text-[12.5px] font-bold text-[#090A0D]">{item.label}</div>
                  <div className="text-[10.5px] font-mono text-[#767A87]">{item.trigger}</div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-black/[0.06] text-[13px] text-[#525560]">
            <p className="max-w-2xl">
              <strong className="text-[#090A0D]">{activeReactionObj.label}:</strong>{" "}
              {activeReactionObj.caption}
            </p>
            <span className="text-[11px] font-mono text-[#767A87]">
              Click any reaction above to preview live state behavior
            </span>
          </div>
        </div>
      </section>

      {/* ====================================================================
          BAND 11: FULL-BLEED OBSIDIAN FINAL CTA BANNER
         ==================================================================== */}
      <section className="bg-[#090A0D] text-white py-14 sm:py-16">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#8E93A2]">
              Stellar Testnet Live
            </div>
            <h2 className="text-[28px] sm:text-[36px] font-extrabold tracking-[-0.03em] leading-tight">
              Your next strategy starts here.
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/app"
              className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-[13px] font-semibold text-[#090A0D] hover:bg-[#E6E8EE] transition-colors"
            >
              Launch TRUSS App &rarr;
            </Link>
            <a
              href="https://github.com/OpeyemiMoses/truss"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-white/25 px-6 py-3 text-[13px] font-semibold text-white hover:border-white/60 transition-colors"
            >
              View GitHub
            </a>
          </div>
        </div>
      </section>

      {/* ====================================================================
          BAND 12: PURE WHITE 4-COLUMN FOOTER
         ==================================================================== */}
      <footer className="bg-[#FFFFFF] text-[#090A0D] pt-16 pb-10">
        <div className="max-w-6xl mx-auto px-5 sm:px-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 pb-14">
            {/* Brand Column */}
            <div className="lg:col-span-4 space-y-4">
              <TrussLockup markSize={26} wordmarkHeight={18} surface="light" cutColor="#FFFFFF" />
              <p className="text-[13px] leading-relaxed text-[#646875] max-w-xs">
                Personal yield architecture and TRSS collateralized liquidity built on Stellar
                Soroban Testnet.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <a
                  href="https://github.com/OpeyemiMoses/truss"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="TRUSS GitHub"
                  className="h-9 w-9 rounded-lg border border-black/[0.1] bg-[#FAFAFC] flex items-center justify-center text-[#090A0D] hover:bg-[#090A0D] hover:text-white transition-colors"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 0.5C5.37 0.5 0 5.87 0 12.5C0 17.8 3.44 22.3 8.21 23.89C8.81 24 9.03 23.63 9.03 23.31C9.03 23.02 9.02 22.07 9.01 21.05C5.67 21.78 4.97 19.63 4.97 19.63C4.42 18.24 3.63 17.88 3.63 17.88C2.55 17.14 3.71 17.15 3.71 17.15C4.91 17.24 5.54 18.38 5.54 18.38C6.61 20.21 8.34 19.68 9.05 19.37C9.16 18.6 9.47 18.07 9.81 17.77C7.15 17.47 4.35 16.44 4.35 11.84C4.35 10.53 4.82 9.46 5.59 8.62C5.47 8.32 5.05 7.09 5.71 5.43C5.71 5.43 6.72 5.11 9.01 6.66C9.97 6.39 10.99 6.26 12.01 6.26C13.03 6.26 14.05 6.39 15.01 6.66C17.3 5.11 18.31 5.43 18.31 5.43C18.97 7.09 18.55 8.32 18.43 8.62C19.2 9.46 19.67 10.53 19.67 11.84C19.67 16.45 16.86 17.47 14.19 17.76C14.62 18.13 15 18.86 15 19.99C15 21.6 14.99 22.9 14.99 23.31C14.99 23.63 15.21 24.01 15.82 23.89C20.58 22.3 24.01 17.8 24.01 12.5C24.01 5.87 18.64 0.5 12 0.5Z" />
                  </svg>
                </a>
                <a
                  href={buildTestnetExplorerContractUrl(DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussCore)}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Stellar Expert Explorer"
                  className="h-9 w-9 rounded-lg border border-black/[0.1] bg-[#FAFAFC] flex items-center justify-center text-[#090A0D] hover:bg-[#090A0D] hover:text-white transition-colors"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" />
                  </svg>
                </a>
              </div>
            </div>

            {/* Column 2: Protocol */}
            <div className="lg:col-span-3 space-y-3">
              <div className="text-[12px] font-bold text-[#090A0D]">Protocol</div>
              <ul className="space-y-2.5 text-[12.5px] text-[#646875]">
                <li>
                  <Link href="/app" className="hover:text-[#090A0D]">
                    Strategy Vaults
                  </Link>
                </li>
                <li>
                  <Link href="/app" className="hover:text-[#090A0D]">
                    TRSS Liquidity CDP
                  </Link>
                </li>
                <li>
                  <a href="#venues" className="hover:text-[#090A0D]">
                    Multi-Venue Routing
                  </a>
                </li>
                <li>
                  <Link href="/app" className="hover:text-[#090A0D]">
                    Soroswap Markets
                  </Link>
                </li>
                <li>
                  <Link href="/app" className="hover:text-[#090A0D]">
                    Stability Reserve
                  </Link>
                </li>
                <li>
                  <a href="#security" className="hover:text-[#090A0D]">
                    Risk Parameters
                  </a>
                </li>
              </ul>
            </div>

            {/* Column 3: Developers */}
            <div className="lg:col-span-3 space-y-3">
              <div className="text-[12px] font-bold text-[#090A0D]">Architecture</div>
              <ul className="space-y-2.5 text-[12.5px] text-[#646875]">
                <li>
                  <a
                    href="https://github.com/OpeyemiMoses/truss/blob/main/docs/deployments/testnet.json"
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-[#090A0D]"
                  >
                    Deployed Contracts
                  </a>
                </li>
                <li>
                  <a
                    href="https://github.com/OpeyemiMoses/truss/blob/main/docs/security/THREAT_MODEL.md"
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-[#090A0D]"
                  >
                    Threat Model
                  </a>
                </li>
                <li>
                  <a
                    href="https://github.com/OpeyemiMoses/truss/blob/main/docs/decisions/ARCHITECTURE_DECISIONS.md"
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-[#090A0D]"
                  >
                    Architecture Decisions
                  </a>
                </li>
                <li>
                  <a
                    href="https://github.com/OpeyemiMoses/truss/blob/main/docs/integrations/TESTNET_INTEGRATIONS.md"
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-[#090A0D]"
                  >
                    Testnet Integrations
                  </a>
                </li>
              </ul>
            </div>

            {/* Column 4: Network */}
            <div className="lg:col-span-2 space-y-3">
              <div className="text-[12px] font-bold text-[#090A0D]">Network</div>
              <ul className="space-y-2.5 text-[12.5px] text-[#646875]">
                <li>
                  <a
                    href={buildTestnetExplorerContractUrl(DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussCore)}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-[#090A0D]"
                  >
                    Stellar Expert
                  </a>
                </li>
                <li>
                  <a
                    href={buildTestnetExplorerContractUrl(
                      VERIFIED_TESTNET_PROTOCOLS.reflector.cexDexUsd
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-[#090A0D]"
                  >
                    Reflector SEP-40
                  </a>
                </li>
                <li>
                  <a
                    href="https://www.freighter.app/"
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-[#090A0D]"
                  >
                    Freighter Wallet
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-black/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11.5px] font-mono text-[#767A87]">
            <span>&copy; 2026 TRUSS Protocol</span>
            <span>Stellar Testnet Only · Non-custodial · No real monetary value</span>
          </div>
        </div>
      </footer>

      {/* ====================================================================
          BAND 13: SIGNATURE ATMOSPHERIC STELLAR HORIZON BLEED + PEEKING MASCOTS
         ==================================================================== */}
      <div className="relative h-[220px] sm:h-[260px] w-full overflow-hidden">
        {/* Smooth atmospheric gradient melting from pure white footer into deep Stellar horizon */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, #FFFFFF 0%, #EEF0F5 24%, #C7CCD8 50%, #4E5363 76%, #0B0C10 100%)",
          }}
        />

        {/* Radiant Stellar Eclipse Sun + Subtle Tilted Orbital Ring on the Horizon */}
        <div
          className="pointer-events-none absolute left-1/2 top-[48%] -translate-x-1/2 -translate-y-1/2 h-[220px] w-[420px] rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(255,255,255,0.96) 0%, rgba(255,255,255,0.45) 34%, rgba(255,255,255,0) 70%)",
          }}
        />
        <svg
          viewBox="0 0 1200 260"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full pointer-events-none"
          aria-hidden="true"
        >
          {/* Subtle Stellar orbital ring arcing over the eclipse sun */}
          <ellipse
            cx="600"
            cy="142"
            rx="210"
            ry="44"
            transform="rotate(-9 600 142)"
            fill="none"
            stroke="rgba(255,255,255,0.55)"
            strokeWidth="2"
          />
          <circle cx="600" cy="138" r="36" fill="rgba(255,255,255,0.88)" />

          {/* Soft sculpted monochrome landscape waves framing the bottom */}
          <path
            d="M0 178 C210 138, 390 212, 620 174 C860 136, 1020 198, 1200 162 L1200 260 L0 260 Z"
            fill="#1D2028"
            opacity="0.72"
          />
          <path
            d="M0 202 C250 168, 460 236, 740 192 C940 160, 1080 214, 1200 190 L1200 260 L0 260 Z"
            fill="#090A0D"
          />
        </svg>

        {/* Three TRUSS Companion Mascots peeking across the monochrome horizon */}
        <div className="relative z-10 max-w-4xl mx-auto h-full px-8 flex items-end justify-between">
          <div className="translate-y-7">
            <TrussMascot state="curious" tone="obsidian" size={112} onDarkBg animated={false} />
          </div>
          <div className="translate-y-5">
            <TrussMascot state="idle" tone="silver" size={118} onDarkBg animated={false} />
          </div>
          <div className="translate-y-7">
            <TrussMascot state="celebrate" tone="titanium" size={112} onDarkBg animated={false} />
          </div>
        </div>
      </div>
    </div>
  );
}
