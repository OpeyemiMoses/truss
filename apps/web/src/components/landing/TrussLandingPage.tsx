"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  Coins,
  Globe,
  Layers,
  Lock,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  Wallet,
  Zap,
} from "lucide-react";
import type { LiveTestnetOverview } from "@truss/stellar";
import { TrussLockup, TrussMark } from "@/components/brand/TrussLogo";
import {
  TrussMascot,
  type MascotState,
  type MascotTone,
} from "@/components/brand/TrussMascot";
import { GitHubIcon } from "@/components/ui/GitHubIcon";
import { AnimatedNumber, RiseIn, WriteOnText } from "@/components/ui/MotionPrimitives";

const LANDING_NAV_ITEMS = [
  { id: "how-it-works", label: "How it works" },
  { id: "yield", label: "Yield" },
  { id: "liquidity", label: "Liquidity" },
  { id: "security", label: "Security" },
  { id: "reactions", label: "States" },
] as const;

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
    label: "Ready",
    trigger: "Healthy balance",
    caption: "Calm attentive posture when your vaults are funded, active, and earning yield.",
  },
  {
    id: "celebrate",
    tone: "titanium",
    label: "Confirmed",
    trigger: "Action complete",
    caption: "Celebrates every completed deposit, rebalance, swap, and TRSS liquidity draw.",
  },
  {
    id: "curious",
    tone: "silver",
    label: "Preparing",
    trigger: "Waiting to sign",
    caption: "Appears while quoting routes, preparing transactions, or awaiting wallet approval.",
  },
  {
    id: "sleeping",
    tone: "obsidian",
    label: "Resting",
    trigger: "Empty state",
    caption: "Cozy resting posture when your account has no active positions or is paused.",
  },
  {
    id: "locked",
    tone: "titanium",
    label: "Protected",
    trigger: "Collateral active",
    caption: "Guards your locked strategy shares with the Isometric Truss shield while backing TRSS.",
  },
  {
    id: "alert",
    tone: "obsidian",
    label: "Alert",
    trigger: "Needs attention",
    caption: "Signals when collateral health drops near safety thresholds or a price check pauses.",
  },
];

export function TrussLandingPage() {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [live, setLive] = useState<LiveTestnetOverview | null>(null);
  const [selectedVenue, setSelectedVenue] = useState<"blend" | "defindex">("blend");
  const [selectedReaction, setSelectedReaction] = useState<MascotState>("celebrate");
  const [navTheme, setNavTheme] = useState<{ dark: boolean; bg: string }>({
    dark: false,
    bg: "#F4F5F9",
  });
  const [activeSection, setActiveSection] = useState<string>("");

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
        // Keep clean fallback display if RPC is temporarily unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  // Track which band sits under the fixed transparent navbar so text contrast and backdrop blend seamlessly
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;

    const updateTopBand = () => {
      const bands = scroller.querySelectorAll<HTMLElement>("[data-band-bg]");
      let currentBg = "#F4F5F9";
      let currentDark = false;
      let currentSection = "";

      for (const band of bands) {
        const rect = band.getBoundingClientRect();
        if (rect.top <= 76 && rect.bottom > 76) {
          currentBg = band.dataset.bandBg || "#FFFFFF";
          currentDark = band.dataset.bandTheme === "dark";
          if (band.id) currentSection = band.id;
          break;
        }
      }

      setNavTheme((prev) =>
        prev.bg === currentBg && prev.dark === currentDark
          ? prev
          : { dark: currentDark, bg: currentBg }
      );
      if (currentSection) {
        setActiveSection(currentSection);
      }
    };

    updateTopBand();
    scroller.addEventListener("scroll", updateTopBand, { passive: true });
    window.addEventListener("resize", updateTopBand, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", updateTopBand);
      window.removeEventListener("resize", updateTopBand);
    };
  }, []);

  const scrollToSection = (id: string) => {
    const scroller = scrollRef.current;
    const target = document.getElementById(id);
    if (!scroller || !target) return;
    const top = target.offsetTop - 92;
    scroller.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  };

  const xlmOracle = live?.oracles.find((o) => o.symbol === "XLM");
  const blendXlm = live?.blendReserves.find((r) => r.tokenKey === "XLM");
  const blendUsdc = live?.blendReserves.find((r) => r.tokenKey === "BLEND_USDC");
  const activeReactionObj =
    REACTION_STATES.find((r) => r.id === selectedReaction) ?? REACTION_STATES[1];

  return (
    <div
      className="relative h-screen w-full overflow-hidden transition-colors duration-300"
      style={{ backgroundColor: navTheme.bg }}
    >
      {/* ====================================================================
          TRANSPARENT FIXED STICKY NAVBAR (BLENDS DIRECTLY WITH BACKGROUND)
         ==================================================================== */}
      <header className="fixed top-0 inset-x-0 z-50 bg-transparent pointer-events-none">
        <div className="max-w-6xl mx-auto px-6 sm:px-8 h-[82px] grid grid-cols-[1fr_auto_1fr] items-center">
          {/* Left: Official TRUSS Isometric + Tension Slash Lockup */}
          <div className="flex items-center pointer-events-auto">
            <button
              type="button"
              onClick={() => scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" })}
              className="inline-flex items-center text-left focus:outline-none"
              aria-label="TRUSS Home"
            >
              <TrussLockup
                markSize={25}
                wordmarkHeight={17}
                surface={navTheme.dark ? "dark" : "light"}
                cutColor={navTheme.bg}
              />
            </button>
          </div>

          {/* Center: Clean Section-Jump Navigation (Left-to-Right Underline on Hover) */}
          <nav
            aria-label="Landing sections"
            className="hidden md:flex items-center justify-center gap-8 pointer-events-auto"
          >
            {LANDING_NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                data-active={activeSection === item.id ? "true" : "false"}
                onClick={() => scrollToSection(item.id)}
                className={`truss-underline text-[13.5px] font-medium py-1 transition-colors ${
                  navTheme.dark
                    ? "text-white/80 hover:text-white"
                    : "text-[#4A4E59] hover:text-[#090A0D]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Right: Softly Squared Launch App Button */}
          <div className="flex items-center justify-end pointer-events-auto">
            <Link
              href="/app"
              className={`truss-btn-primary inline-flex items-center gap-2 px-4 py-2 text-[13px] font-semibold ${
                navTheme.dark
                  ? "bg-white text-[#090A0D] hover:bg-[#E7E9EF]"
                  : "bg-[#090A0D] text-white hover:bg-[#1E2028]"
              }`}
            >
              <span>Launch App</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* ====================================================================
          MASKED SCROLL VIEWPORT (ELEMENTS SCROLLING UP FADE TO 0 OPACITY)
         ==================================================================== */}
      <div ref={scrollRef} className="truss-scroll-viewport">
        {/* ==================================================================
            BAND 1: SOFT MIST SPLIT HERO (LEFT HEADER + OPPOSITE MASCOTS)
           ================================================================== */}
        <section
          data-band-bg="#F4F5F9"
          data-band-theme="light"
          className="bg-gradient-to-b from-[#F4F5F9] via-[#F1F3F8] to-[#EAECEF] pt-[128px] sm:pt-[152px] pb-16 sm:pb-24"
        >
          <div className="max-w-6xl mx-auto px-6 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            {/* Left: Editorial Headline, Copy & CTAs */}
            <div className="lg:col-span-7 text-left">
              <div className="text-[12px] font-medium uppercase tracking-[0.18em] text-[#646875] mb-5 min-h-[18px]">
                <WriteOnText text="STELLAR YIELD & LIQUIDITY" speedMs={32} startDelayMs={60} />
              </div>

              <RiseIn delayMs={60} distancePx={26}>
                <h1 className="text-[46px] sm:text-[62px] lg:text-[72px] font-extrabold tracking-[-0.04em] leading-[1.02] text-[#090A0D]">
                  Your strategy.
                  <br />
                  Your liquidity.
                </h1>
              </RiseIn>

              <RiseIn delayMs={150} distancePx={22}>
                <p className="mt-6 max-w-lg text-[16px] sm:text-[18px] leading-[1.65] text-[#525560]">
                  Combine Stellar yield vaults into one personal strategy manager, then farm your
                  best yield and stay liquid with TRUSS Dollar (TRSS).
                </p>
              </RiseIn>

              <RiseIn delayMs={230} distancePx={20}>
                <div className="mt-9 flex flex-wrap items-center gap-6">
                  <Link
                    href="/app"
                    className="truss-btn-primary inline-flex items-center gap-2.5 bg-[#090A0D] px-7 py-3.5 text-[14px] font-semibold text-white shadow-[0_14px_30px_-12px_rgba(9,10,13,0.42)] hover:bg-[#1E2028]"
                  >
                    <Wallet className="w-4 h-4" />
                    <span>Launch TRUSS App</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>

                  <button
                    type="button"
                    onClick={() => scrollToSection("how-it-works")}
                    className="truss-btn-secondary px-2 py-2.5 text-[14px] font-semibold text-[#090A0D]"
                  >
                    <span>See how it works</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

                <p className="mt-5 text-[12px] text-[#767A87]">
                  Self-custodial on Stellar · Instant withdrawals · Live market pricing
                </p>
              </RiseIn>
            </div>

            {/* Right: Hero Trio of Monochrome Companion Mascots Opposite the Header */}
            <div className="lg:col-span-5 flex items-center justify-center lg:justify-end">
              <RiseIn delayMs={260} distancePx={28}>
                <div className="relative flex items-end justify-center -space-x-7 sm:-space-x-8 py-4">
                  <div
                    className="pointer-events-none absolute -bottom-2 inset-x-4 h-12 rounded-full opacity-60 blur-2xl"
                    style={{
                      background:
                        "radial-gradient(ellipse at center, rgba(9,10,13,0.22) 0%, rgba(9,10,13,0) 72%)",
                    }}
                  />
                  <div className="transform -rotate-6 translate-y-2 transition-transform duration-300 hover:-translate-y-1.5">
                    <TrussMascot state="curious" tone="obsidian" size={150} />
                  </div>
                  <div className="relative z-10 transform transition-transform duration-300 hover:-translate-y-2">
                    <TrussMascot state="idle" tone="silver" size={184} />
                  </div>
                  <div className="transform rotate-6 translate-y-2 transition-transform duration-300 hover:-translate-y-1.5">
                    <TrussMascot state="celebrate" tone="titanium" size={150} />
                  </div>
                </div>
              </RiseIn>
            </div>
          </div>
        </section>

        {/* ==================================================================
            BAND 2: FULL-BLEED OBSIDIAN 4-METRIC STRIP
           ================================================================== */}
        <section
          data-band-bg="#090A0D"
          data-band-theme="dark"
          className="bg-[#090A0D] text-white border-y border-white/[0.08]"
        >
          <div className="max-w-6xl mx-auto px-6 sm:px-8 py-10 sm:py-12 grid grid-cols-2 lg:grid-cols-4 gap-y-8">
            <RiseIn delayMs={0} className="pr-6 lg:border-r border-white/15 space-y-2">
              <Layers className="w-4 h-4 text-white/60" />
              <div className="text-[28px] sm:text-[34px] font-bold tracking-tight font-mono">
                <AnimatedNumber value={4} decimals={0} durationMs={700} />
              </div>
              <p className="text-[12.5px] text-[#A0A4B0] leading-snug">
                Verified Stellar yield, swap, and pricing venues connected
              </p>
            </RiseIn>
            <RiseIn delayMs={90} className="lg:px-6 lg:border-r border-white/15 space-y-2">
              <TrendingUp className="w-4 h-4 text-white/60" />
              <div className="text-[28px] sm:text-[34px] font-bold tracking-tight font-mono">
                <AnimatedNumber
                  value={xlmOracle ? Number(xlmOracle.priceUsd) : 0.12}
                  decimals={4}
                  prefix="$"
                />
              </div>
              <p className="text-[12.5px] text-[#A0A4B0] leading-snug">
                Live XLM market rate synced continuously across every vault
              </p>
            </RiseIn>
            <RiseIn delayMs={180} className="pr-6 lg:px-6 lg:border-r border-white/15 space-y-2">
              <Zap className="w-4 h-4 text-white/60" />
              <div className="text-[28px] sm:text-[34px] font-bold tracking-tight font-mono">
                <AnimatedNumber value={5} decimals={0} suffix="s" durationMs={750} />
              </div>
              <p className="text-[12.5px] text-[#A0A4B0] leading-snug">
                Fast Stellar settlement with atomic one-click withdrawals
              </p>
            </RiseIn>
            <RiseIn delayMs={270} className="lg:pl-6 space-y-2">
              <ShieldCheck className="w-4 h-4 text-white/60" />
              <div className="text-[28px] sm:text-[34px] font-bold tracking-tight font-mono">
                Self-Custody
              </div>
              <p className="text-[12.5px] text-[#A0A4B0] leading-snug">
                You keep full control of your keys and sign every action directly
              </p>
            </RiseIn>
          </div>
        </section>

        {/* ==================================================================
            BAND 3: PURE WHITE 2-COL EDITORIAL + ELEVATED INTERACTIVE VAULT CARD
           ================================================================== */}
        <section
          id="how-it-works"
          data-band-bg="#FFFFFF"
          data-band-theme="light"
          className="bg-[#FFFFFF] py-24 sm:py-32"
        >
          <RiseIn className="max-w-6xl mx-auto px-6 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-14 items-center">
            {/* Left Narrative Column */}
            <div className="lg:col-span-5 space-y-7">
              <div className="inline-flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.16em] text-[#767A87]">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#090A0D]" />
                <span>Clear Strategy Control</span>
              </div>

              <h2 className="text-[38px] sm:text-[48px] font-extrabold tracking-[-0.035em] leading-[1.06] text-[#090A0D]">
                Know what
                <br />
                you&apos;re
                <br />
                allocating to.
              </h2>

              <p className="text-[15.5px] leading-[1.7] text-[#525560]">
                Every personal vault shows its exact allocation split, real-time value, and
                instant withdrawal status before you commit a single token.
              </p>

              <div className="space-y-5 pt-1">
                {[
                  {
                    icon: SlidersHorizontal,
                    title: "Custom allocation weights",
                    desc: "Choose how much goes into lending pools versus auto-compounding vaults.",
                  },
                  {
                    icon: TrendingUp,
                    title: "Live market valuation",
                    desc: "Portfolio value and share price stay updated with fresh market feeds.",
                  },
                  {
                    icon: RefreshCw,
                    title: "One-step unwind",
                    desc: "Withdraw whenever you want in a single transaction, even while fully deployed.",
                  },
                  {
                    icon: ShieldCheck,
                    title: "Protected collateral rules",
                    desc: "Locked vaults stay steady and cannot be altered while backing TRSS liquidity.",
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.title} className="flex items-start gap-3.5">
                      <div className="mt-0.5 h-8 w-8 shrink-0 rounded-lg bg-[#F4F5F8] flex items-center justify-center text-[#090A0D]">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-[14px] font-bold text-[#090A0D]">{item.title}</div>
                        <p className="text-[13px] leading-relaxed text-[#646875]">{item.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-2">
                <Link
                  href="/app"
                  className="truss-btn-primary inline-flex items-center gap-2 bg-[#090A0D] px-6 py-3 text-[13.5px] font-semibold text-white hover:bg-[#1E2028]"
                >
                  <span>Build your vault</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* Right Elevated Interactive Strategy Card */}
            <div className="lg:col-span-7">
              <div className="truss-card-light relative rounded-[24px] p-7 sm:p-9 overflow-hidden">
                <div
                  className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full opacity-80"
                  style={{
                    background:
                      "radial-gradient(circle, rgba(226,230,239,0.9) 0%, rgba(244,245,248,0) 70%)",
                  }}
                />

                {/* Card Top Header */}
                <div className="relative flex items-start justify-between gap-4 pb-6 border-b border-black/[0.06]">
                  <div className="flex items-center gap-3.5">
                    <div className="h-12 w-12 rounded-xl bg-[#090A0D] flex items-center justify-center shadow-sm">
                      <TrussMark size={26} surface="dark" />
                    </div>
                    <div>
                      <div className="text-[16px] font-bold text-[#090A0D]">
                        Balanced Yield Strategy
                      </div>
                      <div className="text-[12.5px] text-[#646875]">
                        Multi-venue Stellar allocation
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] uppercase tracking-wider text-[#767A87]">
                      Share Price
                    </div>
                    <div className="text-[24px] font-extrabold font-mono tracking-tight text-[#090A0D]">
                      <AnimatedNumber
                        value={
                          live?.deployedVault
                            ? Number(live.deployedVault.sharePriceUsdFormatted)
                            : 1.0
                        }
                        decimals={4}
                        prefix="$"
                      />
                    </div>
                  </div>
                </div>

                {/* Selectable Twin Venue Cards */}
                <div className="relative grid grid-cols-1 sm:grid-cols-2 gap-4 my-7">
                  <button
                    type="button"
                    onClick={() => setSelectedVenue("blend")}
                    className={`text-left rounded-2xl p-5 transition-all ${
                      selectedVenue === "blend"
                        ? "bg-[#F4F5F9] border-2 border-[#090A0D]"
                        : "bg-[#FAFAFC] border border-black/[0.08] hover:border-black/25"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Coins className="w-4 h-4 text-[#090A0D]" />
                        <span className="text-[14px] font-bold text-[#090A0D]">Blend Lending</span>
                      </div>
                      <span
                        className={`h-5 w-5 rounded-md flex items-center justify-center ${
                          selectedVenue === "blend"
                            ? "bg-[#090A0D] text-white"
                            : "border border-black/20"
                        }`}
                      >
                        {selectedVenue === "blend" && <Check className="w-3 h-3" />}
                      </span>
                    </div>
                    <div className="mt-1.5 text-[12px] text-[#646875]">
                      80% allocation across USDC &amp; XLM
                    </div>
                    <div className="mt-5 pt-3.5 border-t border-black/[0.06] flex items-center justify-between text-[12px]">
                      <span className="text-[#767A87]">Pool utilization</span>
                      <span className="font-mono font-semibold text-[#090A0D]">
                        {blendXlm ? (
                          <AnimatedNumber
                            value={blendXlm.utilizationBps / 100}
                            decimals={1}
                            suffix="%"
                          />
                        ) : (
                          "Active"
                        )}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedVenue("defindex")}
                    className={`text-left rounded-2xl p-5 transition-all ${
                      selectedVenue === "defindex"
                        ? "bg-[#F4F5F9] border-2 border-[#090A0D]"
                        : "bg-[#FAFAFC] border border-black/[0.08] hover:border-black/25"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <RefreshCw className="w-4 h-4 text-[#090A0D]" />
                        <span className="text-[14px] font-bold text-[#090A0D]">DeFindex Vault</span>
                      </div>
                      <span
                        className={`h-5 w-5 rounded-md flex items-center justify-center ${
                          selectedVenue === "defindex"
                            ? "bg-[#090A0D] text-white"
                            : "border border-black/20"
                        }`}
                      >
                        {selectedVenue === "defindex" && <Check className="w-3 h-3" />}
                      </span>
                    </div>
                    <div className="mt-1.5 text-[12px] text-[#646875]">
                      20% auto-compounding XLM yield
                    </div>
                    <div className="mt-5 pt-3.5 border-t border-black/[0.06] flex items-center justify-between text-[12px]">
                      <span className="text-[#767A87]">Liquidity access</span>
                      <span className="font-semibold text-[#090A0D]">Instant</span>
                    </div>
                  </button>
                </div>

                {/* Clean User-Friendly Summary Rows */}
                <div className="rounded-2xl bg-[#F8F9FB] border border-black/[0.06] p-5 space-y-3 text-[13px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#646875]">Selected Venue Role</span>
                    <span className="font-semibold text-[#090A0D]">
                      {selectedVenue === "blend"
                        ? "Core lending yield supply"
                        : "Automated compounding engine"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#646875]">Redemption Mode</span>
                    <span className="font-semibold text-[#090A0D]">Atomic auto-unwind</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#646875]">Collateral Status</span>
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#090A0D]">
                      <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
                      <span>Eligible for TRSS borrowing</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </RiseIn>
        </section>

        {/* ==================================================================
            BAND 4: SOFT MIST SECTION WITH 3 WHITE COMPANION FEATURE CARDS
           ================================================================== */}
        <section
          id="yield"
          data-band-bg="#F4F5F8"
          data-band-theme="light"
          className="bg-[#F4F5F8] py-24 sm:py-28 border-t border-black/[0.04]"
        >
          <RiseIn className="max-w-6xl mx-auto px-6 sm:px-8 space-y-12">
            <div className="max-w-xl space-y-4">
              <h2 className="text-[34px] sm:text-[44px] font-extrabold tracking-[-0.03em] leading-[1.08] text-[#090A0D]">
                Start with the strategy.
                <br />
                Choose the venues.
              </h2>
              <p className="text-[15px] leading-relaxed text-[#525560]">
                Blend lending supply, automated compounding vaults, and direct swaps come together
                inside one personal vault you control.
              </p>
              <div className="pt-1">
                <Link
                  href="/app"
                  className="truss-btn-secondary py-1 text-[14px] font-semibold text-[#090A0D]"
                >
                  <span>Open strategy composer</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  state: "curious" as MascotState,
                  tone: "obsidian" as MascotTone,
                  icon: SlidersHorizontal,
                  title: "Set Your Split",
                  body: "Pick exact percentages across trusted Stellar yield venues in seconds.",
                },
                {
                  state: "celebrate" as MascotState,
                  tone: "titanium" as MascotTone,
                  icon: ArrowLeftRight,
                  title: "Smart Swap Routing",
                  body: "Find the strongest multi-hop price across Soroswap pools automatically.",
                },
                {
                  state: "locked" as MascotState,
                  tone: "silver" as MascotTone,
                  icon: Lock,
                  title: "Unlock TRSS Liquidity",
                  body: "Use your earning vault shares as collateral without interrupting your yield.",
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.title}
                    className="truss-card-light rounded-[22px] p-7 flex flex-col justify-between hover:-translate-y-1"
                  >
                    <div className="h-36 flex items-center justify-center mb-5">
                      <TrussMascot state={card.state} tone={card.tone} size={126} />
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-[#090A0D]">
                        <Icon className="w-4 h-4" />
                        <h3 className="text-[17px] font-bold tracking-tight">{card.title}</h3>
                      </div>
                      <p className="text-[13.5px] leading-relaxed text-[#646875]">{card.body}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </RiseIn>
        </section>

        {/* ==================================================================
            BAND 5: PALE PAPER 2-COL SPLIT + EDITORIAL THESIS CARD
           ================================================================== */}
        <section
          id="liquidity"
          data-band-bg="#F9FAFC"
          data-band-theme="light"
          className="bg-[#F9FAFC] py-24 sm:py-32 border-t border-black/[0.04]"
        >
          <RiseIn className="max-w-6xl mx-auto px-6 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
            <div className="lg:col-span-5 space-y-6">
              <div className="inline-flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.16em] text-[#767A87]">
                <Coins className="w-3.5 h-3.5 text-[#090A0D]" />
                <span>TRUSS Dollar (TRSS)</span>
              </div>

              <h2 className="text-[36px] sm:text-[46px] font-extrabold tracking-[-0.03em] leading-[1.08] text-[#090A0D]">
                Farm your best yield.
                <br />
                Stay liquid in TRSS.
              </h2>

              <p className="text-[15px] leading-relaxed text-[#525560]">
                Stop choosing between earning yield and holding spendable balance. Lock your
                earning strategy shares and borrow TRUSS Dollar (TRSS) backed by overcollateralized
                reserves.
              </p>

              <div className="pt-2 space-y-3">
                <Link
                  href="/app"
                  className="truss-btn-primary inline-flex items-center gap-2 bg-[#090A0D] px-6 py-3 text-[13.5px] font-semibold text-white hover:bg-[#1E2028]"
                >
                  <span>Borrow TRUSS Dollar</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <p className="text-[12px] text-[#767A87]">
                  Backed by earning vault shares and XLM/USDC stability reserves.
                </p>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="truss-card-light rounded-[26px] p-8 sm:p-10 space-y-6">
                <div className="flex items-center justify-between">
                  <div className="inline-flex items-center gap-2.5">
                    <TrussMark size={22} surface="light" />
                    <span className="text-[13px] font-bold text-[#090A0D]">
                      TRUSS Dollar (TRSS)
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#525560]">
                    <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
                    <span>Overcollateralized</span>
                  </div>
                </div>

                <p className="text-[24px] sm:text-[31px] font-bold tracking-[-0.025em] leading-[1.24] text-[#090A0D] min-h-[112px]">
                  <WriteOnText
                    text="Your strategy shares keep compounding across Stellar while backing flexible TRUSS Dollar liquidity."
                    speedMs={18}
                    startDelayMs={120}
                  />
                </p>

                <p className="text-[14px] leading-relaxed text-[#646875]">
                  Repay anytime to unlock your shares, redeem against the stability reserve, or
                  trade directly on Soroswap markets.
                </p>

                <div className="pt-5 border-t border-black/[0.06] grid grid-cols-2 gap-4 text-[13px]">
                  <div>
                    <div className="text-[11.5px] text-[#767A87]">Stability Reserve (XLM)</div>
                    <div className="mt-1 font-mono font-bold text-[#090A0D]">
                      {live?.trssProtocol ? (
                        <AnimatedNumber
                          value={Number(live.trssProtocol.reserveXlmBalance) / 1e7}
                          decimals={2}
                          suffix=" XLM"
                        />
                      ) : (
                        "Active"
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11.5px] text-[#767A87]">Stability Reserve (USDC)</div>
                    <div className="mt-1 font-mono font-bold text-[#090A0D]">
                      {live?.trssProtocol ? (
                        <AnimatedNumber
                          value={Number(live.trssProtocol.reserveBlendUsdcBalance) / 1e7}
                          decimals={2}
                          suffix=" USDC"
                        />
                      ) : (
                        "Active"
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </RiseIn>
        </section>

        {/* ==================================================================
            BAND 6: FULL-BLEED OBSIDIAN SPLIT WITH 3 WHITE PROTOCOL CARDS
           ================================================================== */}
        <section
          data-band-bg="#090A0D"
          data-band-theme="dark"
          className="bg-[#090A0D] text-white py-24 sm:py-28"
        >
          <RiseIn className="max-w-6xl mx-auto px-6 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-5 space-y-6">
              <h2 className="text-[36px] sm:text-[44px] font-extrabold tracking-[-0.03em] leading-[1.08]">
                One protocol.
                <br />
                Every verified venue.
              </h2>
              <p className="text-[15px] leading-relaxed text-[#A0A4B0]">
                TRUSS routes capital directly across Stellar&apos;s strongest yield and liquidity
                primitives with complete transparency and zero custody handoffs.
              </p>
              <div className="pt-2">
                <Link
                  href="/app"
                  className="truss-btn-primary inline-flex items-center gap-2 bg-white px-6 py-3 text-[13.5px] font-semibold text-[#090A0D] hover:bg-[#E7E9EF]"
                >
                  <span>Explore Markets</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-4">
              {[
                {
                  icon: Coins,
                  title: "Blend Lending Pools",
                  meta: blendUsdc
                    ? `USDC pool ${(blendUsdc.utilizationBps / 100).toFixed(1)}% utilized · Instant liquidity`
                    : "Supply XLM and USDC for live lending yield",
                  tones: ["obsidian", "titanium", "silver"] as MascotTone[],
                },
                {
                  icon: RefreshCw,
                  title: "DeFindex Automated Vaults",
                  meta: "Continuous auto-compounding yield strategies on Stellar",
                  tones: ["titanium", "silver", "obsidian"] as MascotTone[],
                },
                {
                  icon: ArrowLeftRight,
                  title: "Soroswap TRSS Pools",
                  meta: live?.trssProtocol?.pegMarkets?.[0]
                    ? `Live TRSS / USDC & TRSS / XLM liquidity pools`
                    : "Seamless secondary swaps between TRSS, USDC, and XLM",
                  tones: ["silver", "obsidian", "titanium"] as MascotTone[],
                },
              ].map((row) => {
                const Icon = row.icon;
                return (
                  <div
                    key={row.title}
                    className="rounded-2xl bg-white text-[#090A0D] px-6 py-4 flex items-center justify-between gap-4 shadow-[0_16px_36px_-18px_rgba(0,0,0,0.65)] transition-transform duration-200 hover:-translate-y-0.5"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <span className="h-10 w-10 shrink-0 rounded-xl bg-[#090A0D] text-white flex items-center justify-center">
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[14.5px] font-bold truncate">{row.title}</div>
                        <div className="text-[12.5px] text-[#646875] truncate">{row.meta}</div>
                      </div>
                    </div>
                    <div className="hidden sm:flex items-center -space-x-2 shrink-0">
                      {row.tones.map((tone, i) => (
                        <div
                          key={`${row.title}-${i}`}
                          className="h-9 w-9 rounded-xl bg-[#F4F5F8] border border-white flex items-center justify-center overflow-hidden"
                        >
                          <TrussMascot state="idle" tone={tone} size={30} animated={false} />
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </RiseIn>
        </section>

        {/* ==================================================================
            BAND 7: PURE WHITE 3-CARD VAULT TEMPLATES SHOWCASE
           ================================================================== */}
        <section
          data-band-bg="#FFFFFF"
          data-band-theme="light"
          className="bg-[#FFFFFF] py-24 sm:py-28"
        >
          <RiseIn className="max-w-6xl mx-auto px-6 sm:px-8 space-y-12">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-2.5 max-w-xl">
                <div className="inline-flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.16em] text-[#767A87]">
                  <Layers className="w-3.5 h-3.5 text-[#090A0D]" />
                  <span>Ready-To-Deploy Strategies</span>
                </div>
                <h2 className="text-[34px] sm:text-[42px] font-extrabold tracking-[-0.03em] leading-[1.08] text-[#090A0D]">
                  Build vaults that hold their structure.
                </h2>
                <p className="text-[14.5px] text-[#525560]">
                  Start with a balanced preset or tailor every venue weight to match your own goal.
                </p>
              </div>
              <Link
                href="/app"
                className="truss-btn-secondary py-1 text-[13.5px] font-semibold text-[#090A0D] shrink-0"
              >
                <span>Open Vault Studio</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  name: "Balanced Multi-Venue",
                  tag: "50% Blend USDC · 30% Blend XLM · 20% DeFindex",
                  sub: "Diversified yield blend",
                  state: "celebrate" as MascotState,
                  tone: "obsidian" as MascotTone,
                  cta: "Use Balanced Template",
                },
                {
                  name: "Collateral Yield Vault",
                  tag: "60% Blend XLM · 40% DeFindex XLM",
                  sub: "Built for TRSS borrowing",
                  state: "locked" as MascotState,
                  tone: "titanium" as MascotTone,
                  cta: "Use Collateral Template",
                },
                {
                  name: "Custom Personal Vault",
                  tag: "Set any venue weights · Instant liquidity access",
                  sub: "Tailored to your targets",
                  state: "curious" as MascotState,
                  tone: "silver" as MascotTone,
                  cta: "Create From Scratch",
                },
              ].map((vault) => (
                <div
                  key={vault.name}
                  className="truss-card-light rounded-[22px] overflow-hidden flex flex-col justify-between hover:-translate-y-1"
                >
                  <div className="bg-gradient-to-b from-[#F2F4F8] to-[#E8EBF2] px-6 py-8 flex items-center justify-center border-b border-black/[0.05]">
                    <TrussMascot state={vault.state} tone={vault.tone} size={92} animated={false} />
                  </div>

                  <div className="p-7 flex-1 flex flex-col justify-between space-y-6">
                    <div className="space-y-1.5">
                      <div className="text-[12px] text-[#767A87]">{vault.sub}</div>
                      <h3 className="text-[17px] font-bold text-[#090A0D]">{vault.name}</h3>
                      <p className="text-[13px] text-[#646875] leading-relaxed">{vault.tag}</p>
                    </div>

                    <div>
                      <Link
                        href="/app"
                        className="truss-btn-secondary py-1.5 text-[13px] font-semibold text-[#090A0D]"
                      >
                        <span>{vault.cta}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </RiseIn>
        </section>

        {/* ==================================================================
            BAND 8: SOFT MIST 2-COL + CIRCULAR DOTTED STELLAR ORB
           ================================================================== */}
        <section
          data-band-bg="#F6F7FA"
          data-band-theme="light"
          className="bg-[#F6F7FA] py-24 sm:py-32 border-t border-black/[0.04]"
        >
          <RiseIn className="max-w-6xl mx-auto px-6 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-14 items-center">
            <div className="lg:col-span-5 space-y-6">
              <div className="inline-flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.16em] text-[#767A87]">
                <Globe className="w-3.5 h-3.5 text-[#090A0D]" />
                <span>Borderless Settlement</span>
              </div>
              <h2 className="text-[38px] sm:text-[48px] font-extrabold tracking-[-0.035em] leading-[1.05] text-[#090A0D]">
                Your capital.
                <br />
                Everywhere on Stellar.
              </h2>
              <p className="text-[15px] leading-relaxed text-[#525560]">
                Deposit, rebalance, swap, and borrow with 5-second finality and minimal network
                fees from anywhere in the world.
              </p>
              <div className="pt-2">
                <Link
                  href="/app"
                  className="truss-btn-primary inline-flex items-center gap-2 bg-[#090A0D] px-6 py-3 text-[13.5px] font-semibold text-white hover:bg-[#1E2028]"
                >
                  <span>Open App</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col items-center">
              <div className="relative h-[300px] w-[300px] sm:h-[348px] sm:w-[348px] flex items-center justify-center">
                <div className="absolute inset-0 rounded-full bg-white shadow-[0_24px_64px_-24px_rgba(9,10,13,0.18),inset_0_2px_12px_rgba(9,10,13,0.05)] border border-black/[0.06]" />

                <svg
                  viewBox="0 0 320 320"
                  className="relative z-10 h-[274px] w-[274px] sm:h-[308px] sm:w-[308px]"
                  fill="none"
                  aria-label="Global Stellar Settlement Orb"
                >
                  <defs>
                    <radialGradient id="orbFade" cx="45%" cy="40%" r="58%">
                      <stop offset="0%" stopColor="#FFFFFF" />
                      <stop offset="78%" stopColor="#F5F6FA" />
                      <stop offset="100%" stopColor="#E6E8EF" />
                    </radialGradient>
                  </defs>
                  <circle cx="160" cy="160" r="142" fill="url(#orbFade)" stroke="rgba(9,10,13,0.08)" />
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

              <div className="mt-5 text-[12px] text-[#767A87]">
                Always-on Stellar settlement · Fast finality
              </div>
            </div>
          </RiseIn>
        </section>

        {/* ==================================================================
            BAND 9: FULL-BLEED OBSIDIAN 3-CARD SECURITY BENTO
           ================================================================== */}
        <section
          id="security"
          data-band-bg="#090A0D"
          data-band-theme="dark"
          className="bg-[#090A0D] text-white py-24 sm:py-32"
        >
          <RiseIn className="max-w-6xl mx-auto px-6 sm:px-8 space-y-12">
            <div className="max-w-xl space-y-3">
              <div className="inline-flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.16em] text-[#8E93A2]">
                <ShieldCheck className="w-3.5 h-3.5 text-white" />
                <span>Built-In Safeguards</span>
              </div>
              <h2 className="text-[36px] sm:text-[46px] font-extrabold tracking-[-0.03em] leading-[1.06]">
                Vaults. Liquidity.
                <br />
                And built-in protection.
              </h2>
              <p className="text-[15px] leading-relaxed text-[#A0A4B0]">
                Every safeguard runs directly inside Stellar smart contracts so your balance and
                collateral rules stay predictable.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
              {/* Card 1 */}
              <div className="space-y-5">
                <div className="truss-card-obsidian rounded-[22px] h-64 p-6 flex flex-col items-center justify-center relative overflow-hidden">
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
                <div className="space-y-2.5 px-1">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-white/80" />
                    <h3 className="text-[17px] font-bold">Verified vault integrity.</h3>
                  </div>
                  <p className="text-[13.5px] leading-relaxed text-[#9EA2B0]">
                    Locked collateral cannot have its underlying strategy altered, and stale price
                    checks pause risky actions automatically.
                  </p>
                  <a
                    href="https://github.com/OpeyemiMoses/truss/blob/main/docs/security/THREAT_MODEL.md"
                    target="_blank"
                    rel="noreferrer"
                    className="truss-btn-secondary py-1 text-[13px] font-medium text-white"
                  >
                    <span>Read security overview</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              {/* Card 2 (Clean Light Inset Visual Stage) */}
              <div className="space-y-5">
                <div className="rounded-[22px] h-64 bg-gradient-to-b from-[#F8F9FC] to-[#E9ECF2] text-[#090A0D] p-5 flex flex-col justify-between overflow-hidden border border-white/15">
                  <div className="space-y-2.5">
                    {[
                      { icon: SlidersHorizontal, label: "Preview allocation & fees" },
                      { icon: Wallet, label: "Approve directly in Freighter" },
                      { icon: Check, label: "Settled in 5 seconds on Stellar" },
                    ].map((step) => {
                      const Icon = step.icon;
                      return (
                        <div
                          key={step.label}
                          className="rounded-xl bg-white border border-black/[0.06] px-3.5 py-2.5 flex items-center gap-2.5 text-[12px] shadow-sm"
                        >
                          <Icon className="w-3.5 h-3.5 text-[#090A0D] shrink-0" />
                          <span className="font-semibold">{step.label}</span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex items-end justify-center -space-x-3 -mb-3">
                    <TrussMascot state="curious" tone="obsidian" size={76} />
                    <TrussMascot state="celebrate" tone="titanium" size={76} />
                  </div>
                </div>
                <div className="space-y-2.5 px-1">
                  <div className="flex items-center gap-2">
                    <Wallet className="w-4 h-4 text-white/80" />
                    <h3 className="text-[17px] font-bold">Your wallet, your history.</h3>
                  </div>
                  <p className="text-[13.5px] leading-relaxed text-[#9EA2B0]">
                    Every simulation, approval, and balance update belongs strictly to your
                    connected Stellar account.
                  </p>
                  <Link
                    href="/app"
                    className="truss-btn-secondary py-1 text-[13px] font-medium text-white"
                  >
                    <span>Open your portfolio</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>

              {/* Card 3 */}
              <div className="space-y-5">
                <div className="truss-card-obsidian rounded-[22px] h-64 p-6 flex flex-col items-center justify-center relative overflow-hidden">
                  <div
                    className="absolute inset-0 opacity-50"
                    style={{
                      background:
                        "radial-gradient(circle at 50% 60%, rgba(255,255,255,0.16), transparent 65%)",
                    }}
                  />
                  <div className="relative flex items-end -space-x-3">
                    <TrussMascot state="celebrate" tone="silver" size={108} onDarkBg />
                    <TrussMascot state="locked" tone="obsidian" size={108} onDarkBg />
                  </div>
                </div>
                <div className="space-y-2.5 px-1">
                  <div className="flex items-center gap-2">
                    <Coins className="w-4 h-4 text-white/80" />
                    <h3 className="text-[17px] font-bold">Liquidity without selling yield.</h3>
                  </div>
                  <p className="text-[13.5px] leading-relaxed text-[#9EA2B0]">
                    Borrow TRSS against instant-withdrawal vaults, redeem from the reserve, or
                    swap anytime across Stellar pools.
                  </p>
                  <Link
                    href="/app"
                    className="truss-btn-secondary py-1 text-[13px] font-medium text-white"
                  >
                    <span>Borrow TRSS</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </RiseIn>
        </section>

        {/* ==================================================================
            BAND 10: SOFT MIST 6-COMPANION REACTION STATE STRIP
           ================================================================== */}
        <section
          id="reactions"
          data-band-bg="#F4F5F8"
          data-band-theme="light"
          className="bg-[#F4F5F8] py-24 sm:py-28"
        >
          <RiseIn className="max-w-6xl mx-auto px-6 sm:px-8 space-y-10">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-2">
                <div className="text-[12px] font-medium uppercase tracking-[0.16em] text-[#767A87]">
                  Live App Companion
                </div>
                <h2 className="text-[34px] sm:text-[42px] font-extrabold tracking-[-0.03em] text-[#090A0D]">
                  A reaction for every state.
                </h2>
              </div>
              <Link
                href="/app"
                className="truss-btn-primary inline-flex items-center gap-2 bg-[#090A0D] px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-[#1E2028] self-start sm:self-auto"
              >
                <span>See it in the App</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
              {REACTION_STATES.map((item) => {
                const active = item.id === selectedReaction;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedReaction(item.id)}
                    className={`rounded-2xl p-5 flex flex-col items-center text-center transition-all duration-200 ${
                      active
                        ? "bg-white border-2 border-[#090A0D] shadow-md -translate-y-1"
                        : "bg-white/75 border border-black/[0.06] hover:bg-white hover:border-black/20"
                    }`}
                  >
                    <TrussMascot
                      state={item.id}
                      tone={item.tone}
                      size={88}
                      animated={active}
                    />
                    <div className="mt-2.5 text-[13px] font-bold text-[#090A0D]">{item.label}</div>
                    <div className="text-[11px] text-[#767A87]">{item.trigger}</div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-black/[0.07] text-[13.5px] text-[#525560]">
              <p className="max-w-2xl">
                <strong className="text-[#090A0D]">{activeReactionObj.label}:</strong>{" "}
                {activeReactionObj.caption}
              </p>
              <span className="text-[12px] text-[#767A87]">
                Select any state above to preview its animation
              </span>
            </div>
          </RiseIn>
        </section>

        {/* ==================================================================
            BAND 11: FULL-BLEED OBSIDIAN FINAL CTA BANNER
           ================================================================== */}
        <section
          data-band-bg="#090A0D"
          data-band-theme="dark"
          className="bg-[#090A0D] text-white py-16 sm:py-20"
        >
          <div className="max-w-6xl mx-auto px-6 sm:px-8 flex flex-col md:flex-row md:items-center justify-between gap-8">
            <div className="space-y-2">
              <div className="text-[12px] uppercase tracking-[0.16em] text-[#8E93A2]">
                Ready On Stellar Testnet
              </div>
              <h2 className="text-[30px] sm:text-[38px] font-extrabold tracking-[-0.03em] leading-tight min-h-[46px]">
                <WriteOnText text="Your next strategy starts here." speedMs={28} startDelayMs={80} />
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-6">
              <Link
                href="/app"
                className="truss-btn-primary inline-flex items-center gap-2 bg-white px-6 py-3 text-[13.5px] font-semibold text-[#090A0D] hover:bg-[#E7E9EF]"
              >
                <span>Launch TRUSS App</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="https://github.com/OpeyemiMoses/truss"
                target="_blank"
                rel="noreferrer"
                className="truss-btn-secondary py-2 text-[13.5px] font-semibold text-white"
              >
                <GitHubIcon size={16} />
                <span>View GitHub</span>
              </a>
            </div>
          </div>
        </section>

        {/* ==================================================================
            BAND 12: PURE WHITE 4-COLUMN FOOTER
           ================================================================== */}
        <footer
          data-band-bg="#FFFFFF"
          data-band-theme="light"
          className="bg-[#FFFFFF] text-[#090A0D] pt-16 pb-10"
        >
          <div className="max-w-6xl mx-auto px-6 sm:px-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 pb-14">
              {/* Brand Column */}
              <div className="lg:col-span-4 space-y-4">
                <TrussLockup markSize={26} wordmarkHeight={18} surface="light" cutColor="#FFFFFF" />
                <p className="text-[13.5px] leading-relaxed text-[#646875] max-w-xs">
                  Personal yield strategy vaults and overcollateralized TRSS liquidity built on
                  Stellar.
                </p>
                <div className="flex items-center gap-4 pt-1">
                  <a
                    href="https://github.com/OpeyemiMoses/truss"
                    target="_blank"
                    rel="noreferrer"
                    aria-label="TRUSS GitHub"
                    className="truss-underline py-1 text-[#4A4E59] hover:text-[#090A0D]"
                  >
                    <GitHubIcon size={18} />
                  </a>
                  <a
                    href="https://stellar.expert/explorer/testnet"
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Stellar Explorer"
                    className="truss-underline py-1 text-[#4A4E59] hover:text-[#090A0D]"
                  >
                    <Globe className="w-[18px] h-[18px]" />
                  </a>
                </div>
              </div>

              {/* Column 2: Product */}
              <div className="lg:col-span-2 space-y-3.5">
                <div className="text-[12.5px] font-bold text-[#090A0D]">Product</div>
                <ul className="space-y-2.5 text-[13px] text-[#646875]">
                  <li>
                    <Link href="/app" className="truss-underline hover:text-[#090A0D]">
                      Strategy Vaults
                    </Link>
                  </li>
                  <li>
                    <Link href="/app" className="truss-underline hover:text-[#090A0D]">
                      Borrow TRSS
                    </Link>
                  </li>
                  <li>
                    <Link href="/app" className="truss-underline hover:text-[#090A0D]">
                      Swap Markets
                    </Link>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => scrollToSection("security")}
                      className="truss-underline hover:text-[#090A0D]"
                    >
                      Built-In Safeguards
                    </button>
                  </li>
                </ul>
              </div>

              {/* Column 3: Resources */}
              <div className="lg:col-span-2 space-y-3.5">
                <div className="text-[12.5px] font-bold text-[#090A0D]">Resources</div>
                <ul className="space-y-2.5 text-[13px] text-[#646875]">
                  <li>
                    <Link href="/docs" className="truss-underline hover:text-[#090A0D]">
                      Documentation
                    </Link>
                  </li>
                  <li>
                    <Link href="/guide" className="truss-underline hover:text-[#090A0D]">
                      User Guide
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/docs#testnet-pools"
                      className="truss-underline hover:text-[#090A0D]"
                    >
                      Testnet Pools
                    </Link>
                  </li>
                  <li>
                    <a
                      href="https://github.com/OpeyemiMoses/truss"
                      target="_blank"
                      rel="noreferrer"
                      className="truss-underline hover:text-[#090A0D]"
                    >
                      GitHub Repository
                    </a>
                  </li>
                </ul>
              </div>

              {/* Column 4: Legal */}
              <div className="lg:col-span-2 space-y-3.5">
                <div className="text-[12.5px] font-bold text-[#090A0D]">Legal</div>
                <ul className="space-y-2.5 text-[13px] text-[#646875]">
                  <li>
                    <Link href="/privacy" className="truss-underline hover:text-[#090A0D]">
                      Privacy Policy
                    </Link>
                  </li>
                  <li>
                    <Link href="/policy" className="truss-underline hover:text-[#090A0D]">
                      Protocol Policy
                    </Link>
                  </li>
                  <li>
                    <Link href="/disclaimer" className="truss-underline hover:text-[#090A0D]">
                      Risk Disclaimer
                    </Link>
                  </li>
                </ul>
              </div>

              {/* Column 5: Ecosystem */}
              <div className="lg:col-span-2 space-y-3.5">
                <div className="text-[12.5px] font-bold text-[#090A0D]">Ecosystem</div>
                <ul className="space-y-2.5 text-[13px] text-[#646875]">
                  <li>
                    <a
                      href="https://stellar.org"
                      target="_blank"
                      rel="noreferrer"
                      className="truss-underline hover:text-[#090A0D]"
                    >
                      Stellar Network
                    </a>
                  </li>
                  <li>
                    <a
                      href="https://www.freighter.app/"
                      target="_blank"
                      rel="noreferrer"
                      className="truss-underline hover:text-[#090A0D]"
                    >
                      Freighter Wallet
                    </a>
                  </li>
                  <li>
                    <a
                      href="https://stellar.expert/explorer/testnet"
                      target="_blank"
                      rel="noreferrer"
                      className="truss-underline hover:text-[#090A0D]"
                    >
                      Testnet Explorer
                    </a>
                  </li>
                </ul>
              </div>
            </div>

            <div className="pt-6 border-t border-black/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px] text-[#767A87]">
              <span>&copy; 2026 TRUSS Protocol</span>
              <span>Stellar Testnet environment · Self-custodial · No real monetary value</span>
            </div>
          </div>
        </footer>

        {/* ==================================================================
            BAND 13: ATMOSPHERIC STELLAR HORIZON BLEED + PEEKING COMPANIONS
           ================================================================== */}
        <div
          data-band-bg="#FFFFFF"
          data-band-theme="light"
          className="relative h-[230px] sm:h-[268px] w-full overflow-hidden"
        >
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(180deg, #FFFFFF 0%, #EEF0F5 24%, #C7CCD8 50%, #4E5363 76%, #0B0C10 100%)",
            }}
          />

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

          <div className="relative z-10 max-w-4xl mx-auto h-full px-8 flex items-end justify-between">
            <div className="translate-y-7">
              <TrussMascot state="curious" tone="obsidian" size={114} onDarkBg animated={false} />
            </div>
            <div className="translate-y-5">
              <TrussMascot state="idle" tone="silver" size={120} onDarkBg animated={false} />
            </div>
            <div className="translate-y-7">
              <TrussMascot state="celebrate" tone="titanium" size={114} onDarkBg animated={false} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
