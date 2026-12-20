import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import {
  DEPLOYED_TRUSS_TESTNET_CONTRACTS,
  VERIFIED_TESTNET_PROTOCOLS,
} from "@truss/stellar";
import { DocsShell, type TocItem } from "@/components/docs/DocsShell";
import { buildPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Documentation · TRUSS",
  description:
    "Architecture, smart contracts, live Stellar yield venues, TRSS overcollateralized borrowing, scoped MCP delegation, and x402 API docs.",
  path: "/docs",
  imageSlug: "docs",
});

const TOC: TocItem[] = [
  { id: "introduction", label: "What is TRUSS?" },
  { id: "architecture", label: "Architecture" },
  { id: "venues", label: "Live Yield Venues" },
  { id: "trss", label: "TRUSS Dollar (TRSS)" },
  { id: "oracle-guards", label: "Oracle & Risk Guards" },
  { id: "agents-mcp-x402", label: "AI Agents (MCP & x402)" },
  { id: "testnet-pools", label: "Testnet Liquidity" },
  { id: "contracts", label: "Deployed Contracts" },
];

function explorerContract(id: string): string {
  return `https://stellar.expert/explorer/testnet/contract/${id}`;
}

export default function DocsPage() {
  return (
    <DocsShell
      eyebrow="Documentation"
      title="TRUSS Protocol Documentation"
      description="Personal multi-venue yield strategy vaults and overcollateralized TRUSS Dollar (TRSS) liquidity built natively on Stellar Soroban."
      toc={TOC}
      next={{ href: "/guide", label: "Next", title: "User Guide & Quickstart" }}
    >
      {/* SECTION 1: INTRODUCTION + ONE PICTURE 3-CARD FIGURE */}
      <section id="introduction" className="scroll-mt-32 space-y-5">
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          What is TRUSS?
        </h2>
        <p>
          TRUSS is a non-custodial yield router and collateralized liquidity protocol built on
          Stellar Soroban. Instead of managing separate positions across lending pools and
          auto-compounding vaults, you compose your own isolated strategy vault across live Stellar
          yield venues, deposit a single asset (<code className="rounded-[6px] bg-[#F3F4F5] px-1.5 py-0.5 text-[13.5px] font-mono">XLM</code> or{" "}
          <code className="rounded-[6px] bg-[#F3F4F5] px-1.5 py-0.5 text-[13.5px] font-mono">USDC</code>),
          and optionally lock your earning vault shares to borrow{" "}
          <strong>TRUSS Dollar (TRSS)</strong> without unwinding your underlying yield.
        </p>

        <figure className="my-8 rounded-[22px] border border-[#E4E6E9] p-2 sm:p-2.5">
          <figcaption className="px-3 pb-3 pt-2.5 sm:px-3.5">
            <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B6F76]">
              One picture
            </span>
          </figcaption>
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="flex flex-col rounded-[16px] bg-[#F3F4F5] p-5">
              <span className="text-[13px] text-[#5F636A]">Personal Vaults</span>
              <span className="mt-2.5 block text-[22px] font-light leading-tight tracking-[-0.015em] text-[#090A0D]">
                6 live venues
              </span>
              <div className="mt-4 flex flex-col gap-1 rounded-[12px] bg-white border border-[#E4E6E9]/80 px-3.5 py-3">
                <span className="text-[11.5px] text-[#6B6F76]">Blend v2 &amp; DeFindex</span>
                <span className="text-[13.5px] font-medium text-[#090A0D] tabular-nums">
                  XLM · USDC · wETH · wBTC
                </span>
              </div>
              <p className="mt-4 text-[13.5px] leading-[1.55] text-[#5F636A]">
                Each strategy deploys as an isolated Soroban vault owned strictly by your wallet.
              </p>
            </div>

            <div className="flex flex-col rounded-[16px] bg-[#F3F4F5] p-5">
              <span className="text-[13px] text-[#5F636A]">Routing &amp; Pricing</span>
              <span className="mt-2.5 block text-[22px] font-light leading-tight tracking-[-0.015em] text-[#090A0D]">
                Single-asset in
              </span>
              <div className="mt-4 flex flex-col gap-1 rounded-[12px] bg-white border border-[#E4E6E9]/80 px-3.5 py-3">
                <span className="text-[11.5px] text-[#6B6F76]">Soroswap &amp; Reflector</span>
                <span className="text-[13.5px] font-medium text-[#090A0D] tabular-nums">
                  Auto-convert · Live SEP-40 NAV
                </span>
              </div>
              <p className="mt-4 text-[13.5px] leading-[1.55] text-[#5F636A]">
                Vaults convert into target assets internally via Soroswap with no user trustlines
                required.
              </p>
            </div>

            <div className="flex flex-col rounded-[16px] bg-[#F3F4F5] p-5">
              <span className="text-[13px] text-[#5F636A]">Protocol Liquidity</span>
              <span className="mt-2.5 block text-[22px] font-light leading-tight tracking-[-0.015em] text-[#090A0D]">
                TRUSS Dollar
              </span>
              <div className="mt-4 flex flex-col gap-1 rounded-[12px] bg-white border border-[#E4E6E9]/80 px-3.5 py-3">
                <span className="text-[11.5px] text-[#6B6F76]">Risk Class 1 Parameters</span>
                <span className="text-[13.5px] font-medium text-[#090A0D] tabular-nums">
                  65% LTV · 75% Liq · 4% APR
                </span>
              </div>
              <p className="mt-4 text-[13.5px] leading-[1.55] text-[#5F636A]">
                Mint transferable TRSS against earning vault shares and repay to unlock anytime.
              </p>
            </div>
          </div>
        </figure>
      </section>

      {/* SECTION 2: ARCHITECTURE */}
      <section id="architecture" className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]">
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">Architecture</h2>
        <p>
          TRUSS separates governance registries, isolated vault accounting, protocol adapters, and
          collateralized borrowing into distinct Soroban contracts so risks stay cleanly bounded.
        </p>

        <div className="overflow-x-auto rounded-[16px] border border-[#E4E6E9]">
          <table className="w-full text-left text-[13.5px]">
            <thead className="bg-[#F8F9FB] border-b border-[#E4E6E9] text-[11.5px] uppercase tracking-[0.06em] text-[#6B6F76]">
              <tr>
                <th className="px-4 py-3 font-medium">Contract</th>
                <th className="px-4 py-3 font-medium">Responsibility</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E6E9]">
              <tr>
                <td className="px-4 py-3 font-mono text-[13px] font-semibold text-[#090A0D]">
                  truss_core
                </td>
                <td className="px-4 py-3 text-[#5F636A]">
                  Token SAC registry, adapter allowlists, pause controls, Reflector staleness limit,
                  and CDP risk class parameters.
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-mono text-[13px] font-semibold text-[#090A0D]">
                  truss_factory
                </td>
                <td className="px-4 py-3 text-[#5F636A]">
                  Deploys isolated <code className="font-mono text-[12.5px]">truss_strategy_vault</code>{" "}
                  instances and maintains authoritative <code className="font-mono text-[12.5px]">is_valid_vault</code> provenance.
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-mono text-[13px] font-semibold text-[#090A0D]">
                  truss_strategy_vault
                </td>
                <td className="px-4 py-3 text-[#5F636A]">
                  SEP-41 vault shares with virtual-share inflation protection, atomic{" "}
                  <code className="font-mono text-[12.5px]">deposit_and_convert</code>,{" "}
                  <code className="font-mono text-[12.5px]">deploy_all_idle</code>,{" "}
                  <code className="font-mono text-[12.5px]">rebalance_prepare</code>,{" "}
                  <code className="font-mono text-[12.5px]">prepare_exit</code>, and live Reflector NAV valuation.
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-mono text-[13px] font-semibold text-[#090A0D]">
                  trss_token &amp; trss_cdp
                </td>
                <td className="px-4 py-3 text-[#5F636A]">
                  SEP-41 TRSS mint/burn engine, vault share collateral custody, fixed-point interest
                  accrual, permissionless liquidations, and stability reserve redemptions.
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-mono text-[13px] font-semibold text-[#090A0D]">
                  adapters/*
                </td>
                <td className="px-4 py-3 text-[#5F636A]">
                  Stateless adapters for Blend v2 (<code className="font-mono text-[12.5px]">b_rate</code>{" "}
                  supply/withdraw), DeFindex vaults, and Soroswap router swaps.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* SECTION 3: LIVE YIELD VENUES */}
      <section id="venues" className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]">
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          Live Yield Venues
        </h2>
        <p>
          Every strategy vault can allocate across any combination of the six live Stellar Testnet
          yield markets totaling 100%. Supply rates and TVL are read directly from live Soroban
          contract state.
        </p>

        <div className="grid sm:grid-cols-2 gap-3">
          {[
            {
              title: "Blend v2 · XLM, USDC, wETH, wBTC",
              detail:
                "Direct supply into Blend TestnetV2 reserves. Supply APR follows Blend's 3-slope reactive utilization curve minus the backstop take rate.",
            },
            {
              title: "DeFindex · XLM & USDC Vaults",
              detail:
                "Auto-compounding Soroban yield vaults built on top of Blend lending reserves with instant withdrawal liquidity.",
            },
          ].map((card) => (
            <div
              key={card.title}
              className="rounded-[16px] border border-[#E4E6E9] bg-[#FAFAFC] p-5 space-y-2"
            >
              <div className="text-[14.5px] font-semibold text-[#090A0D]">{card.title}</div>
              <p className="text-[13.5px] leading-[1.6] text-[#5F636A]">{card.detail}</p>
            </div>
          ))}
        </div>

        <p className="text-[14px] text-[#5F636A]">
          Because Soroban smart contracts hold SAC tokens directly without classic Stellar account
          trustlines, depositing <code className="font-mono text-[13px] bg-[#F3F4F5] px-1.5 py-0.5 rounded-[6px]">XLM</code> or{" "}
          <code className="font-mono text-[13px] bg-[#F3F4F5] px-1.5 py-0.5 rounded-[6px]">USDC</code>{" "}
          into a vault lets the vault convert into <code className="font-mono text-[13px] bg-[#F3F4F5] px-1.5 py-0.5 rounded-[6px]">wETH</code>,{" "}
          <code className="font-mono text-[13px] bg-[#F3F4F5] px-1.5 py-0.5 rounded-[6px]">wBTC</code>, or{" "}
          <code className="font-mono text-[13px] bg-[#F3F4F5] px-1.5 py-0.5 rounded-[6px]">USDC</code>{" "}
          internally and unwind back to your chosen exit asset on withdrawal.
        </p>
      </section>

      {/* SECTION 4: TRSS PROTOCOL */}
      <section id="trss" className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]">
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          TRUSS Dollar (TRSS)
        </h2>
        <p>
          <strong>TRSS</strong> is an overcollateralized protocol dollar minted strictly by{" "}
          <code className="rounded-[6px] bg-[#F3F4F5] px-1.5 py-0.5 text-[13px] font-mono">trss_cdp</code>{" "}
          against factory-verified, instant-liquidity strategy vault shares.
        </p>
        <ul className="space-y-2.5 list-disc pl-5 text-[#353841]">
          <li>
            <strong>Continuous yield while locked:</strong> Locking vault shares into{" "}
            <code className="font-mono text-[13px]">trss_cdp</code> keeps 100% of the underlying
            Blend and DeFindex positions active and compounding.
          </li>
          <li>
            <strong>Atomic burn on repayment:</strong> Repaying TRSS burns the exact owed debt
            (capped automatically to accrued interest plus principal) and releases collateral
            shares in one transaction.
          </li>
          <li>
            <strong>Secondary liquidity &amp; stability reserve:</strong> TRSS trades on Soroswap
            Testnet (<code className="font-mono text-[13px]">TRSS/USDC</code> and{" "}
            <code className="font-mono text-[13px]">TRSS/XLM</code>) and can also be redeemed
            against the on-chain stability reserve for <code className="font-mono text-[13px]">XLM</code> or{" "}
            <code className="font-mono text-[13px]">USDC</code> at live Reflector rates.
          </li>
        </ul>
      </section>

      {/* SECTION 5: ORACLE & RISK GUARDS */}
      <section id="oracle-guards" className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]">
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          Oracle &amp; Risk Guards
        </h2>
        <p>
          All vault valuations, borrowing limits, and liquidation checks read live prices from the
          Reflector SEP-40 CEX/DEX USD oracle on Stellar Testnet with strict on-chain guards:
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Oracle Staleness", value: "<= 900s" },
            { label: "Collateral Haircut", value: "5.0%" },
            { label: "Max Borrow LTV", value: "65.0%" },
            { label: "Liquidation", value: "75.0%" },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-[14px] border border-[#E4E6E9] bg-[#F8F9FB] px-4 py-3.5"
            >
              <div className="text-[11.5px] text-[#6B6F76]">{stat.label}</div>
              <div className="mt-1 text-[18px] font-semibold font-mono text-[#090A0D]">
                {stat.value}
              </div>
            </div>
          ))}
        </div>

        <ul className="space-y-2 list-disc pl-5 text-[14.5px]">
          <li>
            <strong>Stale-price circuit breaker:</strong> Any borrow, unlock, or NAV-sensitive
            operation reverts if Reflector&apos;s timestamp exceeds the configured{" "}
            <code className="font-mono text-[13px]">900s</code> freshness window.
          </li>
          <li>
            <strong>Factory provenance verification:</strong>{" "}
            <code className="font-mono text-[13px]">trss_cdp</code> rejects any collateral contract
            not deployed by <code className="font-mono text-[13px]">truss_factory</code>.
          </li>
          <li>
            <strong>Locked-collateral safeguards:</strong> Vault owners cannot change allocation
            weights or redeem shares locked inside <code className="font-mono text-[13px]">trss_cdp</code>.
          </li>
        </ul>
      </section>

      {/* SECTION 6: AI AGENTS (MCP & x402) */}
      <section
        id="agents-mcp-x402"
        className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]"
      >
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          AI Agents: Scoped MCP Server &amp; Stellar x402 API
        </h2>
        <p>
          TRUSS natively supports the Stellar 2026 agent economy with two machine-ready interfaces:
          a hosted <strong>Model Context Protocol (MCP)</strong> server at{" "}
          <code className="font-mono text-[13px]">/api/mcp</code> for Claude Code, Codex, Cursor,
          and Antigravity, plus an <strong>HTTP 402 (x402)</strong> pay-per-call intelligence feed at{" "}
          <code className="font-mono text-[13px]">/api/x402/intel</code> settled in native Testnet{" "}
          <code className="font-mono text-[13px]">XLM</code>.
        </p>

        <div className="rounded-[16px] border border-[#E4E6E9] bg-[#FAFAFC] p-5 space-y-3 text-[14px]">
          <div className="font-semibold text-[#090A0D]">
            On-Chain Scoped Operator Delegation (Zero Wallet Custody Risk)
          </div>
          <p className="text-[#525560]">
            Vault owners can authorize a separate, expiring AI Agent public key (
            <code className="font-mono text-[12.5px]">G...</code>) via{" "}
            <code className="font-mono text-[12.5px]">set_operator(operator, allow_allocation_edits, expires_at_ledger)</code>{" "}
            from the Vaults tab, and kill access in one click via{" "}
            <code className="font-mono text-[12.5px]">revoke_operator()</code>. Enforced directly
            in Soroban: an operator can only call{" "}
            <code className="font-mono text-[12.5px]">operator_deploy_all_idle</code>,{" "}
            <code className="font-mono text-[12.5px]">operator_rebalance_prepare</code>, and
            optionally <code className="font-mono text-[12.5px]">operator_set_allocations</code>{" "}
            when collateral is unlocked. It can never withdraw, transfer shares, or borrow TRSS.
          </p>
          <ul className="space-y-1.5 list-disc pl-5 text-[13.5px] text-[#525560]">
            <li>
              <strong>What address to paste:</strong> Use a dedicated Stellar public key (
              <code className="font-mono text-[12.5px]">G...</code>) controlled by your agent,
              never your main wallet&apos;s secret key (
              <code className="font-mono text-[12.5px]">S...</code>).
            </li>
            <li>
              <strong>Gas fees only:</strong> Your main wallet pays to register the operator
              on-chain. When the agent executes rebalances later, the operator address only needs
              1 to 2 XLM for Stellar transaction fees; it never holds vault funds.
            </li>
            <li>
              <strong>Step-by-step walkthrough:</strong> See{" "}
              <Link
                href="/guide#ai-agents"
                className="text-[#090A0D] underline decoration-[#CFD2D6] underline-offset-4 hover:decoration-[#090A0D]"
              >
                How to Use TRUSS: AI Agent Access (MCP)
              </Link>
              .
            </li>
          </ul>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-[16px] border border-[#E4E6E9] bg-[#090A0D] p-5 text-[#E5E7EB] space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#9CA3AF]">
              Claude Code / Codex / Cursor MCP Config
            </div>
            <pre className="text-[12px] font-mono overflow-x-auto leading-relaxed">
{`{
  "mcpServers": {
    "truss": {
      "url": "https://truss-bice.vercel.app/api/mcp"
    }
  }
}`}
            </pre>
          </div>
          <div className="rounded-[16px] border border-[#E4E6E9] bg-[#090A0D] p-5 text-[#E5E7EB] space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#9CA3AF]">
              Stellar x402 Machine-Payable Intel
            </div>
            <pre className="text-[12px] font-mono overflow-x-auto leading-relaxed">
{`# 1. Inspect HTTP 402 payment challenge
curl -i https://truss-bice.vercel.app/api/x402/intel

# 2. Pay >= 0.01 XLM on Testnet & retry
curl -H "X-Payment: <STELLAR_TX_HASH>" \\
  https://truss-bice.vercel.app/api/x402/intel`}
            </pre>
          </div>
        </div>
      </section>

      {/* SECTION 7: TESTNET LIQUIDITY & POOL PROVENANCE */}
      <section id="testnet-pools" className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]">
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          Testnet Liquidity &amp; Pool Provenance
        </h2>
        <p>
          For full transparency on Stellar Testnet, TRUSS distinguishes between official
          third-party protocol pools and permissionless Soroswap Testnet pools initialized by the
          TRUSS deployer:
        </p>

        <div className="rounded-[16px] border border-[#E4E6E9] bg-[#FAFAFC] p-5 space-y-3 text-[14px]">
          <div>
            <strong className="text-[#090A0D]">Official third-party Testnet pools:</strong> Blend
            TestnetV2 reserves (<code className="font-mono text-[12.5px]">XLM</code>,{" "}
            <code className="font-mono text-[12.5px]">USDC</code>,{" "}
            <code className="font-mono text-[12.5px]">wETH</code>,{" "}
            <code className="font-mono text-[12.5px]">wBTC</code>), DeFindex Testnet vaults (
            <code className="font-mono text-[12.5px]">XLM</code> and{" "}
            <code className="font-mono text-[12.5px]">USDC</code>), Soroswap{" "}
            <code className="font-mono text-[12.5px]">XLM / BLEND_USDC</code>, and Reflector
            SEP-40 CEX/DEX USD feeds are operated untouched by their respective teams.
          </div>
          <div>
            <strong className="text-[#090A0D]">Deployer-initialized Testnet pools:</strong>{" "}
            Soroswap Testnet did not yet have live pairs for Blend TestnetV2&apos;s{" "}
            <code className="font-mono text-[12.5px]">wETH</code> and{" "}
            <code className="font-mono text-[12.5px]">wBTC</code> SAC tokens, and{" "}
            <code className="font-mono text-[12.5px]">TRSS</code> is TRUSS&apos;s own protocol
            dollar. The deployer permissionlessly initialized{" "}
            <code className="font-mono text-[12.5px]">TRSS/USDC</code>,{" "}
            <code className="font-mono text-[12.5px]">TRSS/XLM</code>,{" "}
            <code className="font-mono text-[12.5px]">XLM/wETH</code>,{" "}
            <code className="font-mono text-[12.5px]">XLM/wBTC</code>,{" "}
            <code className="font-mono text-[12.5px]">USDC/wETH</code>, and{" "}
            <code className="font-mono text-[12.5px]">USDC/wBTC</code> on the official Soroswap
            Factory &amp; Router using official Blend Testnet faucet assets priced at live
            Reflector spot rates. On Stellar Mainnet, TRUSS routes directly through existing
            ecosystem DEX liquidity without protocol-side pool seeding.
          </div>
        </div>
      </section>

      {/* SECTION 7: DEPLOYED CONTRACTS */}
      <section id="contracts" className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]">
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          Deployed Stellar Testnet Contracts
        </h2>
        <p>
          Every TRUSS contract and integrated third-party contract below is live and verifiable on
          Stellar Expert Testnet.
        </p>

        <div className="overflow-x-auto rounded-[16px] border border-[#E4E6E9]">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-[#F8F9FB] border-b border-[#E4E6E9] text-[11px] uppercase tracking-[0.06em] text-[#6B6F76]">
              <tr>
                <th className="px-4 py-3 font-medium">Component</th>
                <th className="px-4 py-3 font-medium">Contract ID</th>
                <th className="px-4 py-3 font-medium text-right">Explorer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E6E9]">
              {[
                { name: "truss_core", id: DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussCore },
                { name: "truss_factory", id: DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussFactory },
                { name: "trss_token", id: DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssToken },
                { name: "trss_cdp", id: DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssCdp },
                { name: "truss_cdp_router", id: DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussCdpRouter },
                { name: "blend_adapter", id: DEPLOYED_TRUSS_TESTNET_CONTRACTS.blendAdapter },
                { name: "defindex_adapter", id: DEPLOYED_TRUSS_TESTNET_CONTRACTS.defindexAdapter },
                { name: "soroswap_adapter", id: DEPLOYED_TRUSS_TESTNET_CONTRACTS.soroswapAdapter },
                { name: "Blend TestnetV2 Pool", id: VERIFIED_TESTNET_PROTOCOLS.blend.testnetV2Pool },
                { name: "DeFindex XLM Vault", id: VERIFIED_TESTNET_PROTOCOLS.defindex.xlmVault },
                { name: "DeFindex USDC Vault", id: VERIFIED_TESTNET_PROTOCOLS.defindex.usdcVault },
                { name: "Soroswap Router", id: VERIFIED_TESTNET_PROTOCOLS.soroswap.router },
                { name: "Reflector CEX/DEX Oracle", id: VERIFIED_TESTNET_PROTOCOLS.reflector.cexDexUsd },
              ].map((row) => (
                <tr key={row.name} className="hover:bg-[#FAFAFC]">
                  <td className="px-4 py-2.5 font-medium text-[#090A0D] whitespace-nowrap">
                    {row.name}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[12px] text-[#5F636A]">
                    {row.id.slice(0, 10)}...{row.id.slice(-8)}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <a
                      href={explorerContract(row.id)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#090A0D] underline decoration-[#CFD2D6] underline-offset-4 hover:decoration-[#090A0D]"
                    >
                      <span>View</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="text-[13.5px] text-[#5F636A]">
          Ready to try it yourself? Follow the{" "}
          <Link
            href="/guide"
            className="text-[#090A0D] underline decoration-[#CFD2D6] underline-offset-4 hover:decoration-[#090A0D]"
          >
            step-by-step User Guide
          </Link>{" "}
          or open the{" "}
          <Link
            href="/app"
            className="text-[#090A0D] underline decoration-[#CFD2D6] underline-offset-4 hover:decoration-[#090A0D]"
          >
            live TRUSS App
          </Link>
          .
        </p>
      </section>
    </DocsShell>
  );
}
