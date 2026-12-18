"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Menu,
  Search,
  X,
} from "lucide-react";
import { TrussLockup } from "@/components/brand/TrussLogo";
import { GitHubIcon } from "@/components/ui/GitHubIcon";

export interface TocItem {
  id: string;
  label: string;
}

export interface PageNavLink {
  href: string;
  label: string;
  title: string;
}

interface DocsShellProps {
  eyebrow: string;
  title: string;
  description: string;
  updatedLabel?: string;
  toc: TocItem[];
  prev?: PageNavLink;
  next?: PageNavLink;
  children: React.ReactNode;
}

const TOP_TABS = [
  { href: "/docs", label: "Documentation" },
  { href: "/guide", label: "User Guide" },
  { href: "/privacy", label: "Privacy" },
  { href: "/policy", label: "Policy" },
  { href: "/disclaimer", label: "Disclaimer" },
] as const;

const SIDEBAR_GROUPS = [
  {
    title: "Documentation",
    items: [
      { href: "/docs", label: "Overview" },
      { href: "/docs#architecture", label: "Architecture" },
      { href: "/docs#venues", label: "Live Yield Venues" },
      { href: "/docs#trss", label: "TRUSS Dollar (TRSS)" },
      { href: "/docs#oracle-guards", label: "Oracle & Risk Guards" },
      { href: "/docs#testnet-pools", label: "Testnet Liquidity" },
      { href: "/docs#contracts", label: "Deployed Contracts" },
    ],
  },
  {
    title: "User Guide",
    items: [
      { href: "/guide", label: "Quickstart" },
      { href: "/guide#create-strategy", label: "Build a Strategy" },
      { href: "/guide#deposit-deploy", label: "Deposit & Deploy" },
      { href: "/guide#rebalance-exit", label: "Rebalance & Withdraw" },
      { href: "/guide#borrow-trss", label: "Borrow & Repay TRSS" },
      { href: "/guide#swap-reserve", label: "Swap & Stability Reserve" },
    ],
  },
  {
    title: "Legal & Policies",
    items: [
      { href: "/privacy", label: "Privacy Policy" },
      { href: "/policy", label: "Protocol Policy" },
      { href: "/disclaimer", label: "Risk Disclaimer" },
    ],
  },
] as const;

const SEARCH_ENTRIES = [
  {
    title: "What is TRUSS?",
    section: "Documentation",
    href: "/docs#introduction",
    keywords: "overview truss stellar soroban yield vaults trss protocol",
  },
  {
    title: "Smart Contract Architecture",
    section: "Documentation",
    href: "/docs#architecture",
    keywords: "truss_core truss_factory strategy vault trss_cdp adapters sep-41",
  },
  {
    title: "Live Stellar Yield Venues",
    section: "Documentation",
    href: "/docs#venues",
    keywords: "blend xlm usdc weth wbtc defindex auto compound apy tvl",
  },
  {
    title: "TRUSS Dollar (TRSS) & Stability",
    section: "Documentation",
    href: "/docs#trss",
    keywords: "stablecoin borrow mint burn cdp stability reserve liquidation",
  },
  {
    title: "Reflector Oracle & Risk Guards",
    section: "Documentation",
    href: "/docs#oracle-guards",
    keywords: "reflector sep-40 staleness 900s haircut 5% max ltv 65% liquidation 75%",
  },
  {
    title: "Testnet Liquidity & Pool Provenance",
    section: "Documentation",
    href: "/docs#testnet-pools",
    keywords: "soroswap pairs seeded official mainnet weth wbtc trss",
  },
  {
    title: "Verified Stellar Testnet Contracts",
    section: "Documentation",
    href: "/docs#contracts",
    keywords: "contract id address explorer testnet manifest",
  },
  {
    title: "Quickstart with Freighter",
    section: "User Guide",
    href: "/guide#quickstart",
    keywords: "wallet freighter connect friendbot fund xlm testnet",
  },
  {
    title: "Build a Multi-Venue Strategy",
    section: "User Guide",
    href: "/guide#create-strategy",
    keywords: "strategy builder presets weights blend defindex modal",
  },
  {
    title: "One-Tap Convert, Deposit & Deploy",
    section: "User Guide",
    href: "/guide#deposit-deploy",
    keywords: "deposit auto convert soroswap deploy idle trustline",
  },
  {
    title: "Rebalance, Manage & Withdraw",
    section: "User Guide",
    href: "/guide#rebalance-exit",
    keywords: "drift rebalance manage weights unwind withdraw redeem xlm usdc",
  },
  {
    title: "Borrow & Repay TRSS Collateral",
    section: "User Guide",
    href: "/guide#borrow-trss",
    keywords: "lock shares borrow health factor net carry repay unlock",
  },
  {
    title: "Swap Assets & Stability Reserve",
    section: "User Guide",
    href: "/guide#swap-reserve",
    keywords: "soroswap swap quote redeem reserve peg",
  },
  {
    title: "Privacy Policy",
    section: "Legal",
    href: "/privacy",
    keywords: "privacy data collection non-custodial wallet cookies rpc public ledger",
  },
  {
    title: "Protocol & Usage Policy",
    section: "Legal",
    href: "/policy",
    keywords: "policy terms acceptable use testnet governance pause open source",
  },
  {
    title: "Risk Disclaimer",
    section: "Legal",
    href: "/disclaimer",
    keywords: "disclaimer financial advice smart contract risk liquidation oracle testnet",
  },
] as const;

export function DocsShell({
  eyebrow,
  title,
  description,
  updatedLabel = "Updated Dec 2026 · Stellar Testnet",
  toc,
  prev,
  next,
  children,
}: DocsShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeId, setActiveId] = useState<string>(toc[0]?.id ?? "");

  useEffect(() => {
    setActiveId(toc[0]?.id ?? "");
  }, [toc]);

  // Live scroll-spy for right "On this page" TOC
  useEffect(() => {
    if (toc.length === 0) return;
    const elements = toc
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target?.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: "-120px 0px -65% 0px", threshold: 0.05 }
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, [toc]);

  // Cmd+K / Ctrl+K shortcut for search modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prevOpen) => !prevOpen);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const filteredSearch = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return SEARCH_ENTRIES;
    return SEARCH_ENTRIES.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.section.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  function isSidebarActive(href: string): boolean {
    const [base, hash] = href.split("#");
    if (base !== pathname) return false;
    if (!hash) return !activeId || activeId === toc[0]?.id;
    return activeId === hash;
  }

  return (
    <div className="min-h-screen overflow-x-clip bg-white text-[#090A0D]">
      {/* ====================================================================
          STICKY 2-TIER EDITORIAL DOCS HEADER (FLOW-INSPIRED MONOCHROME)
         ==================================================================== */}
      <header className="sticky top-0 z-40 border-b border-[#E4E6E9] bg-white/90 backdrop-blur-xl supports-[backdrop-filter]:bg-white/80">
        <div className="mx-auto max-w-[1440px]">
          {/* Row 1: Brand | Centered Search | Launch App */}
          <div className="flex h-14 items-center gap-2 px-4 sm:px-6 lg:grid lg:h-16 lg:grid-cols-[1fr_minmax(0,440px)_1fr] lg:gap-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                aria-label="Open documentation menu"
                onClick={() => setMobileMenuOpen(true)}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] text-[#090A0D] hover:bg-[#F3F4F5] transition-colors lg:hidden"
              >
                <Menu className="w-[18px] h-[18px]" />
              </button>
              <Link href="/" aria-label="TRUSS Home" className="inline-flex items-center">
                <TrussLockup markSize={24} wordmarkHeight={16} surface="light" cutColor="#FFFFFF" />
              </Link>
              <span className="h-4 w-px bg-[#E4E6E9]" />
              <Link
                href="/docs"
                className="text-[13.5px] font-medium text-[#5F636A] hover:text-[#090A0D] transition-colors"
              >
                Docs
              </Link>
            </div>

            {/* Center Search Trigger */}
            <div className="hidden lg:block">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="flex h-10 w-full items-center gap-2.5 rounded-[10px] border border-transparent bg-[#F3F4F5] pl-3.5 pr-2.5 text-left text-[13.5px] text-[#6B6F76] transition-colors hover:border-[#CFD2D6] hover:bg-white cursor-pointer"
              >
                <Search className="w-[15px] h-[15px] shrink-0" />
                <span className="min-w-0 flex-1 truncate">Search docs, guides, policies</span>
                <kbd className="inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-[6px] border border-[#E4E6E9] bg-white px-1.5 font-sans text-[11px] font-medium leading-none text-[#5F636A]">
                  ⌘K
                </kbd>
              </button>
            </div>

            {/* Right Actions */}
            <div className="ml-auto flex items-center justify-end gap-2 lg:ml-0">
              <button
                type="button"
                aria-label="Search documentation"
                onClick={() => setSearchOpen(true)}
                className="grid h-9 w-9 place-items-center rounded-[10px] text-[#090A0D] hover:bg-[#F3F4F5] transition-colors lg:hidden"
              >
                <Search className="w-4 h-4" />
              </button>
              <Link
                href="/app"
                className="truss-btn-primary inline-flex h-9 items-center justify-center gap-1.5 bg-[#090A0D] px-4 text-[13px] font-semibold text-white hover:bg-[#1E2028]"
              >
                <span>Open App</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Row 2: Top Documentation Section Tabs */}
          <div className="overflow-x-auto border-t border-[#E4E6E9]/70">
            <nav
              aria-label="Documentation sections"
              className="flex h-11 w-max items-stretch gap-6 px-4 sm:px-6 lg:h-12 lg:gap-8 lg:px-8"
            >
              {TOP_TABS.map((tab) => {
                const active = pathname === tab.href;
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    className={`relative flex items-center whitespace-nowrap text-[14px] transition-colors ${
                      active
                        ? "font-medium text-[#090A0D]"
                        : "text-[#5F636A] hover:text-[#090A0D]"
                    }`}
                  >
                    {tab.label}
                    <span
                      aria-hidden="true"
                      className={`absolute inset-x-0 bottom-0 h-[2px] transition-colors ${
                        active ? "bg-[#090A0D]" : "bg-transparent"
                      }`}
                    />
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      </header>

      {/* ====================================================================
          3-COLUMN EDITORIAL SHELL: SIDEBAR | ARTICLE | RIGHT TOC
         ==================================================================== */}
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="lg:grid lg:grid-cols-[236px_minmax(0,1fr)] xl:grid-cols-[236px_minmax(0,1fr)_210px] lg:gap-10">
          {/* Left Sticky Sidebar */}
          <aside className="hidden lg:block">
            <div className="sticky top-[112px] flex h-[calc(100dvh-112px)] flex-col justify-between pb-6 pt-8">
              <nav
                aria-label="Sidebar navigation"
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-2"
              >
                {SIDEBAR_GROUPS.map((group) => (
                  <div key={group.title} className="mb-7 last:mb-0">
                    <p className="px-3 text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B6F76]">
                      {group.title}
                    </p>
                    <ul className="mt-2 space-y-0.5">
                      {group.items.map((item) => {
                        const active = isSidebarActive(item.href);
                        return (
                          <li key={item.href}>
                            <Link
                              href={item.href}
                              className={`flex items-center rounded-[10px] px-3 py-2 text-[13.5px] leading-snug transition-colors ${
                                active
                                  ? "bg-[#F3F4F5] font-medium text-[#090A0D]"
                                  : "text-[#5F636A] hover:text-[#090A0D]"
                              }`}
                            >
                              <span className="truncate">{item.label}</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </nav>
            </div>
          </aside>

          {/* Center Main Article */}
          <main id="main" className="min-w-0 pb-10 pt-7 sm:pt-9 lg:pt-10">
            <article className="mx-auto w-full max-w-[760px]">
              {/* Article Header */}
              <div className="pb-8 border-b border-[#E4E6E9]">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B6F76]">
                  <span>{eyebrow}</span>
                  <span>{updatedLabel}</span>
                </div>
                <h1 className="mt-3 text-balance text-[34px] font-light leading-[1.1] tracking-[-0.025em] text-[#090A0D] md:text-[44px] md:leading-[1.06]">
                  {title}
                </h1>
                <p className="mt-4 text-[16px] leading-[1.65] text-[#5F636A]">{description}</p>
              </div>

              {/* Article Body */}
              <div className="mt-8 space-y-10 text-[15px] leading-[1.7] text-[#353841]">
                {children}
              </div>

              {/* Bottom Prev / Next Page Pagination */}
              {(prev || next) && (
                <div className="mt-14 pt-8 border-t border-[#E4E6E9] grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {prev ? (
                    <Link
                      href={prev.href}
                      className="group rounded-[16px] border border-[#E4E6E9] p-4 transition-colors hover:border-[#090A0D]"
                    >
                      <div className="flex items-center gap-1.5 text-[11.5px] uppercase tracking-[0.06em] text-[#6B6F76]">
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>{prev.label}</span>
                      </div>
                      <div className="mt-1.5 text-[15px] font-medium text-[#090A0D]">
                        {prev.title}
                      </div>
                    </Link>
                  ) : (
                    <div />
                  )}
                  {next && (
                    <Link
                      href={next.href}
                      className="group rounded-[16px] border border-[#E4E6E9] p-4 text-right transition-colors hover:border-[#090A0D]"
                    >
                      <div className="flex items-center justify-end gap-1.5 text-[11.5px] uppercase tracking-[0.06em] text-[#6B6F76]">
                        <span>{next.label}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </div>
                      <div className="mt-1.5 text-[15px] font-medium text-[#090A0D]">
                        {next.title}
                      </div>
                    </Link>
                  )}
                </div>
              )}
            </article>
          </main>

          {/* Right Sticky "On this page" TOC */}
          <aside className="hidden xl:block">
            <div className="sticky top-[112px] max-h-[calc(100dvh-112px)] overflow-y-auto pb-12 pt-10">
              <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B6F76]">
                On this page
              </p>
              <ul className="mt-3 space-y-1.5 border-l border-[#E4E6E9]">
                {toc.map((item) => {
                  const active = activeId === item.id;
                  return (
                    <li key={item.id}>
                      <a
                        href={`#${item.id}`}
                        onClick={() => setActiveId(item.id)}
                        className={`-ml-px block border-l-2 pl-3 py-0.5 text-[13px] leading-snug transition-colors ${
                          active
                            ? "border-[#090A0D] font-medium text-[#090A0D]"
                            : "border-transparent text-[#5F636A] hover:text-[#090A0D]"
                        }`}
                      >
                        {item.label}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          </aside>
        </div>
      </div>

      {/* ====================================================================
          OBSIDIAN ROUNDED DOCS FOOTER (EXACT FLOW DOCS SIGNATURE STYLE)
         ==================================================================== */}
      <footer className="mx-auto w-full max-w-[1400px] px-4 pb-6 pt-16 sm:px-7 sm:pb-8 sm:pt-20">
        <div className="rounded-[28px] bg-[#090A0D] text-white">
          <div className="mx-auto max-w-[1240px] px-6 py-12 sm:px-12 sm:py-16">
            <div className="grid gap-12 lg:grid-cols-[1.25fr_2fr]">
              <div>
                <Link href="/" className="inline-flex items-center">
                  <TrussLockup markSize={26} wordmarkHeight={18} surface="dark" cutColor="#090A0D" />
                </Link>
                <p className="mt-5 max-w-[22ch] text-[24px] font-light leading-[1.18] tracking-[-0.02em] text-white/75">
                  Your strategy. Your liquidity.
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Link
                    href="/app"
                    className="truss-btn-primary inline-flex h-9 items-center justify-center bg-white px-4 text-[13px] font-semibold text-[#090A0D] hover:bg-[#E7E9EF]"
                  >
                    Launch App
                  </Link>
                  <a
                    href="https://github.com/OpeyemiMoses/truss"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-9 items-center justify-center gap-2 rounded-[10px] border border-white/15 px-4 text-[13px] font-medium text-white/80 hover:text-white hover:border-white/35 transition-colors"
                  >
                    <GitHubIcon size={15} />
                    <span>GitHub</span>
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-8 text-[14px]">
                <div className="space-y-3">
                  <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-white/45">
                    Documentation
                  </p>
                  <ul className="space-y-2 text-white/70">
                    <li>
                      <Link href="/docs" className="hover:text-white transition-colors">
                        Overview
                      </Link>
                    </li>
                    <li>
                      <Link href="/docs#architecture" className="hover:text-white transition-colors">
                        Architecture
                      </Link>
                    </li>
                    <li>
                      <Link href="/docs#venues" className="hover:text-white transition-colors">
                        Yield Venues
                      </Link>
                    </li>
                    <li>
                      <Link href="/docs#testnet-pools" className="hover:text-white transition-colors">
                        Testnet Liquidity
                      </Link>
                    </li>
                  </ul>
                </div>

                <div className="space-y-3">
                  <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-white/45">
                    User Guide
                  </p>
                  <ul className="space-y-2 text-white/70">
                    <li>
                      <Link href="/guide" className="hover:text-white transition-colors">
                        Quickstart
                      </Link>
                    </li>
                    <li>
                      <Link href="/guide#create-strategy" className="hover:text-white transition-colors">
                        Build a Strategy
                      </Link>
                    </li>
                    <li>
                      <Link href="/guide#borrow-trss" className="hover:text-white transition-colors">
                        Borrow TRSS
                      </Link>
                    </li>
                    <li>
                      <Link href="/guide#swap-reserve" className="hover:text-white transition-colors">
                        Swap &amp; Reserve
                      </Link>
                    </li>
                  </ul>
                </div>

                <div className="space-y-3">
                  <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-white/45">
                    Legal &amp; Risk
                  </p>
                  <ul className="space-y-2 text-white/70">
                    <li>
                      <Link href="/privacy" className="hover:text-white transition-colors">
                        Privacy Policy
                      </Link>
                    </li>
                    <li>
                      <Link href="/policy" className="hover:text-white transition-colors">
                        Protocol Policy
                      </Link>
                    </li>
                    <li>
                      <Link href="/disclaimer" className="hover:text-white transition-colors">
                        Risk Disclaimer
                      </Link>
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px] text-white/45">
              <span>&copy; 2026 TRUSS Protocol</span>
              <span>Stellar Testnet · Self-custodial · No real monetary value</span>
            </div>
          </div>
        </div>
      </footer>

      {/* ====================================================================
          MOBILE NAVIGATION DRAWER
         ==================================================================== */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#090A0D]/45 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="h-full w-[290px] max-w-[85vw] bg-white p-5 overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#E4E6E9]">
              <TrussLockup markSize={22} wordmarkHeight={15} surface="light" cutColor="#FFFFFF" />
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileMenuOpen(false)}
                className="h-8 w-8 rounded-[8px] flex items-center justify-center text-[#5F636A] hover:text-[#090A0D]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-5 space-y-6">
              {SIDEBAR_GROUPS.map((group) => (
                <div key={group.title}>
                  <p className="px-2 text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B6F76]">
                    {group.title}
                  </p>
                  <ul className="mt-2 space-y-0.5">
                    {group.items.map((item) => (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={() => setMobileMenuOpen(false)}
                          className={`block rounded-[8px] px-2.5 py-2 text-[13.5px] ${
                            pathname === item.href
                              ? "bg-[#F3F4F5] font-medium text-[#090A0D]"
                              : "text-[#5F636A] hover:text-[#090A0D]"
                          }`}
                        >
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          CMD+K SEARCH MODAL
         ==================================================================== */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-[#090A0D]/45 backdrop-blur-[3px] p-4 pt-20 sm:pt-28"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-[540px] rounded-[20px] border border-[#E4E6E9] bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-[#E4E6E9] px-4 py-3.5">
              <Search className="w-4 h-4 text-[#6B6F76] shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search TRUSS docs, guides, privacy, or disclaimer..."
                className="w-full bg-transparent text-[14px] text-[#090A0D] placeholder:text-[#8E93A2] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="rounded-[6px] border border-[#E4E6E9] px-1.5 py-0.5 text-[11px] font-mono text-[#6B6F76] hover:text-[#090A0D]"
              >
                ESC
              </button>
            </div>
            <div className="max-h-[360px] overflow-y-auto p-2">
              {filteredSearch.length === 0 ? (
                <div className="py-10 text-center text-[13px] text-[#6B6F76]">
                  No matching sections found.
                </div>
              ) : (
                filteredSearch.map((item) => (
                  <button
                    key={item.href}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQuery("");
                      router.push(item.href);
                    }}
                    className="w-full rounded-[12px] px-3.5 py-2.5 text-left flex items-center justify-between gap-3 hover:bg-[#F3F4F5] transition-colors"
                  >
                    <div>
                      <div className="text-[13.5px] font-medium text-[#090A0D]">{item.title}</div>
                      <div className="text-[11.5px] text-[#6B6F76]">{item.section}</div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-[#8E93A2] shrink-0" />
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
