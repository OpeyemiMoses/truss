import type { Metadata } from "next";
import Link from "next/link";
import { DocsShell, type TocItem } from "@/components/docs/DocsShell";
import { buildPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "User Guide · TRUSS",
  description:
    "Step-by-step guide to connecting Freighter on Stellar Testnet, creating multi-venue yield strategies, rebalancing, and borrowing TRSS or USDC.",
  path: "/guide",
  imageSlug: "guide",
});

const TOC: TocItem[] = [
  { id: "quickstart", label: "Quickstart" },
  { id: "create-strategy", label: "Build a Strategy" },
  { id: "deposit-deploy", label: "Deposit & Deploy" },
  { id: "rebalance-exit", label: "Rebalance & Withdraw" },
  { id: "ai-agents", label: "AI Agent Access (MCP)" },
  { id: "borrow-trss", label: "Borrow & Repay TRSS" },
  { id: "swap-reserve", label: "Swap & Stability Reserve" },
];

export default function UserGuidePage() {
  return (
    <DocsShell
      eyebrow="User Guide"
      title="How to Use TRUSS"
      description="Practical step-by-step instructions for creating personal multi-venue yield vaults, deploying funds across Stellar protocols, and unlocking TRSS liquidity."
      toc={TOC}
      prev={{ href: "/docs", label: "Previous", title: "TRUSS Documentation" }}
      next={{ href: "/privacy", label: "Next", title: "Privacy Policy" }}
    >
      {/* SECTION 1: QUICKSTART */}
      <section id="quickstart" className="scroll-mt-32 space-y-5">
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">Quickstart</h2>
        <p>
          You only need the Freighter browser wallet switched to <strong>Stellar Testnet</strong>{" "}
          to use TRUSS. No account registration, email, or custody transfer is required.
        </p>

        <ol className="space-y-3.5 list-decimal pl-5">
          <li>
            <strong>Install Freighter:</strong> Add the Freighter extension from{" "}
            <a
              href="https://www.freighter.app/"
              target="_blank"
              rel="noreferrer"
              className="text-[#090A0D] underline decoration-[#CFD2D6] underline-offset-4 hover:decoration-[#090A0D]"
            >
              freighter.app
            </a>{" "}
            and switch its active network to <strong>Testnet</strong>.
          </li>
          <li>
            <strong>Connect in TRUSS:</strong> Open{" "}
            <Link
              href="/app"
              className="text-[#090A0D] underline decoration-[#CFD2D6] underline-offset-4 hover:decoration-[#090A0D]"
            >
              Launch App
            </Link>{" "}
            and click <strong>Connect Wallet</strong> in the top-right corner.
          </li>
          <li>
            <strong>Fund with Testnet XLM:</strong> If your account has zero balance, click{" "}
            <strong>Fund Testnet XLM</strong> in the account summary banner to receive free Testnet
            XLM directly from Stellar Friendbot.
          </li>
          <li>
            <strong>Review live markets:</strong> On the <strong>Overview</strong> tab, compare
            real-time Reflector oracle prices, live APYs, TVL, and utilization across all 6 yield
            venues.
          </li>
        </ol>
      </section>

      {/* SECTION 2: BUILD A STRATEGY */}
      <section id="create-strategy" className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]">
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          Build a Strategy Vault
        </h2>
        <p>
          You can start from any <strong>+</strong> button in <strong>Overview</strong> or click{" "}
          <strong>+ New Strategy</strong> on the <strong>Vaults</strong> tab to open the Strategy
          Builder modal.
        </p>

        <figure className="my-6 rounded-[22px] border border-[#E4E6E9] p-2 sm:p-2.5">
          <figcaption className="px-3 pb-3 pt-2.5 sm:px-3.5">
            <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B6F76]">
              Strategy presets
            </span>
          </figcaption>
          <div className="grid gap-2 sm:grid-cols-2">
            {[
              {
                name: "Balanced Multi-Venue (tBAL)",
                split: "50% Blend USDC · 30% Blend XLM · 20% DeFindex XLM",
                note: "Blends stable USDC lending yield with native XLM auto-compounding.",
              },
              {
                name: "Blue-Chip Multi-Asset (tBLUE)",
                split: "40% Blend wETH · 30% Blend wBTC · 30% DeFindex USDC",
                note: "Routes a single XLM or USDC deposit across wrapped ETH, BTC, and USDC pools.",
              },
              {
                name: "Collateral Yield (tCOL)",
                split: "60% Blend XLM · 40% DeFindex XLM",
                note: "100% XLM exposure across two instant-withdrawal venues built for TRSS borrowing.",
              },
              {
                name: "Pure Blend Lending (tLND)",
                split: "60% Blend USDC · 40% Blend XLM",
                note: "Concentrates directly in Blend v2 lending reserves with deep liquidity.",
              },
            ].map((p) => (
              <div key={p.name} className="rounded-[14px] bg-[#F3F4F5] p-4 space-y-1.5">
                <div className="text-[13.5px] font-semibold text-[#090A0D]">{p.name}</div>
                <div className="text-[12px] font-mono text-[#5F636A]">{p.split}</div>
                <p className="text-[12.5px] leading-[1.55] text-[#5F636A] pt-1">{p.note}</p>
              </div>
            ))}
          </div>
        </figure>

        <p>
          Use <strong>-</strong> to remove a venue (unpicked venues collapse cleanly into the{" "}
          <strong>Add more venues</strong> drawer underneath), tap <strong>Add more venues</strong>{" "}
          to pick additional pools with <strong>+</strong>, type exact percentages (or click{" "}
          <strong>Max</strong> to fill remaining weight to 100%), and sign once in Freighter to
          deploy your isolated personal vault.
        </p>
      </section>

      {/* SECTION 3: DEPOSIT & DEPLOY */}
      <section id="deposit-deploy" className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]">
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          Deposit &amp; Deploy
        </h2>
        <p>
          Newly created strategies appear in <strong>My Strategies</strong> with a yellow{" "}
          <strong>Not deployed</strong> indicator until funds are deployed into their target pools.
          Click any strategy row to expand its detail panel.
        </p>

        <ol className="space-y-3 list-decimal pl-5">
          <li>
            <strong>Choose deposit asset:</strong> Select <code className="font-mono text-[13px] bg-[#F3F4F5] px-1.5 py-0.5 rounded-[6px]">XLM</code> or{" "}
            <code className="font-mono text-[13px] bg-[#F3F4F5] px-1.5 py-0.5 rounded-[6px]">USDC</code>{" "}
            and enter the amount (or click <strong>Max</strong>). If your strategy holds other
            assets like <code className="font-mono text-[13px] bg-[#F3F4F5] px-1.5 py-0.5 rounded-[6px]">wETH</code> or{" "}
            <code className="font-mono text-[13px] bg-[#F3F4F5] px-1.5 py-0.5 rounded-[6px]">wBTC</code>,
            TRUSS displays a live Soroswap <strong>Auto-convert</strong> quote before you sign.
          </li>
          <li>
            <strong>Step 1 · Convert &amp; Deposit:</strong> Deposits your asset, mints your SEP-41
            vault shares, and atomically swaps non-matching slices inside the vault in one
            transaction.
          </li>
          <li>
            <strong>Step 2 · Deploy to Venues:</strong> Routes all converted balances across every
            Blend and DeFindex venue in one transaction. Single-asset vaults matching your deposit
            asset complete both steps in a single <strong>Deposit &amp; Deploy</strong> click.
          </li>
        </ol>
      </section>

      {/* SECTION 4: REBALANCE & WITHDRAW */}
      <section id="rebalance-exit" className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]">
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          Rebalance, Manage &amp; Withdraw
        </h2>
        <ul className="space-y-3 list-disc pl-5">
          <li>
            <strong>Edit weights:</strong> Click <strong>Manage</strong> inside an unlocked
            strategy to update target percentages across any of the 6 venues.
          </li>
          <li>
            <strong>Rebalance drift:</strong> When live position weights drift by 5% or more from
            your targets, a <strong>Rebalance</strong> button appears. Clicking it unwinds
            positions, converts excess assets via Soroswap, and redeploys to match your exact
            target weights.
          </li>
          <li>
            <strong>Withdraw cleanly to XLM or USDC:</strong> Switch to the{" "}
            <strong>Withdraw</strong> tab, enter your free shares (or click <strong>Max</strong>),
            run <strong>1. Unwind &amp; Convert</strong> if your vault holds other assets, then
            click <strong>2. Withdraw</strong> to receive 100% of your exit value in your chosen
            asset.
          </li>
        </ul>
      </section>

      {/* SECTION 5: AI AGENT ACCESS (MCP) */}
      <section id="ai-agents" className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]">
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          Delegate Maintenance to an AI Agent (MCP)
        </h2>
        <p>
          You can delegate routine vault upkeep to an AI coding or trading agent (such as Claude
          Code, Codex, Cursor, or Antigravity) using TRUSS&apos;s scoped on-chain{" "}
          <strong>Operator</strong> role and live MCP endpoint at{" "}
          <code className="font-mono text-[13px] bg-[#F3F4F5] px-1.5 py-0.5 rounded-[6px]">
            /api/mcp
          </code>
          .
        </p>

        <ol className="space-y-3 list-decimal pl-5">
          <li>
            <strong>Prepare a separate agent address:</strong> Generate or copy a dedicated Stellar
            public key (<code className="font-mono text-[13px]">G...</code>) for your agent (for
            example, a second Freighter account or a CLI keypair). Never paste your main wallet&apos;s
            secret key (<code className="font-mono text-[13px]">S...</code>).
          </li>
          <li>
            <strong>Delegate from your vault:</strong> Expand your strategy on the{" "}
            <strong>Vaults</strong> tab, click <strong>Configure</strong> next to{" "}
            <strong>AI Agent Access (MCP)</strong>, paste the agent&apos;s{" "}
            <code className="font-mono text-[13px]">G...</code> public key, pick an{" "}
            <strong>Auto-Expiry</strong> (1, 7, or 30 days), and click{" "}
            <strong>Delegate Scoped Operator</strong>. Your main wallet signs and pays the fee, so
            the agent address does not need XLM just to be registered.
          </li>
          <li>
            <strong>Fund a small gas balance when running the agent:</strong> When your agent later
            submits deploy or rebalance transactions on your behalf, its{" "}
            <code className="font-mono text-[13px]">G...</code> address only needs a tiny amount of
            XLM (1 to 2 XLM, or free Testnet XLM via Friendbot) to pay Stellar network fees. Your
            strategy funds stay inside your vault contract.
          </li>
          <li>
            <strong>Connect your MCP client:</strong> Point Claude Code, Codex, Cursor, or
            Antigravity to{" "}
            <code className="font-mono text-[13px] bg-[#F3F4F5] px-1.5 py-0.5 rounded-[6px]">
              https://truss-bice.vercel.app/api/mcp
            </code>{" "}
            to inspect live markets, read vault portfolios, optimize splits, and build scoped
            operator transactions.
          </li>
          <li>
            <strong>Revoke anytime:</strong> Click <strong>Revoke</strong> next to{" "}
            <strong>AI Agent Access (MCP)</strong> at any time to immediately cut off access
            on-chain, or let the auto-expiry ledger deadline lapse automatically.
          </li>
        </ol>

        <div className="rounded-[16px] border border-[#E4E6E9] bg-[#FAFAFC] p-4 text-[13.5px] text-[#525560]">
          <strong className="text-[#090A0D]">Enforced in Soroban:</strong> A delegated operator can
          only deploy idle vault balances, prepare rebalances, and (if checked) adjust allowlisted
          venue weights while collateral is unlocked. It can never withdraw or redeem shares,
          transfer tokens out, lock collateral, or borrow TRSS.
        </div>
      </section>

      {/* SECTION 6: BORROW & REPAY TRSS */}
      <section id="borrow-trss" className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]">
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          Borrow &amp; Repay TRSS (or USDC)
        </h2>
        <p>
          Open the <strong>Borrow</strong> tab (or click <strong>Borrow TRSS</strong> directly from
          any strategy card) to unlock dollar liquidity in either{" "}
          <code className="font-mono text-[13px] bg-[#F3F4F5] px-1.5 py-0.5 rounded-[6px]">TRSS</code>{" "}
          or{" "}
          <code className="font-mono text-[13px] bg-[#F3F4F5] px-1.5 py-0.5 rounded-[6px]">USDC</code>{" "}
          without selling your yielding vault shares.
        </p>

        <ol className="space-y-3 list-decimal pl-5">
          <li>
            <strong>Select your vault:</strong> Click a vault card on the left or pick it from the
            dropdown. Review the live <strong>Oracle &amp; Risk Guards</strong> card confirming
            Reflector Spot vs. 30-minute TWAP consensus and Risk Class 1 parameters (65% Max LTV,
            75% Liquidation, 5% Haircut, 4.0% annual rate).
          </li>
          <li>
            <strong>Choose receive asset &amp; simulate:</strong> Pick whether you want to receive{" "}
            <strong>TRSS</strong> directly or auto-convert into <strong>USDC</strong> via
            Soroswap. Enter shares to lock and amount to borrow to preview your{" "}
            <strong>Projected Health Factor</strong>, LTV bar, liquidation buffer, and{" "}
            <strong>Net Carry</strong> (vault APY minus 4.0% borrow fee).
          </li>
          <li>
            <strong>Lock &amp; Borrow:</strong> Click <strong>Lock Collateral &amp; Borrow</strong>{" "}
            and sign in Freighter. Your vault shares move into{" "}
            <code className="font-mono text-[13px]">trss_cdp</code> custody while continuing to
            earn yield, and minted TRSS (or converted USDC) arrives immediately in your wallet.
          </li>
          <li>
            <strong>Repay &amp; Unlock:</strong> Switch to <strong>Repay &amp; Unlock</strong>,
            choose whether to repay with <strong>TRSS</strong> or <strong>USDC</strong>, click{" "}
            <strong>Max</strong> on shares and debt to close cleanly, and confirm to burn debt and
            unlock 100% of your shares.
          </li>
        </ol>
      </section>

      {/* SECTION 6: SWAP & STABILITY RESERVE */}
      <section id="swap-reserve" className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]">
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          Swap &amp; Stability Reserve
        </h2>
        <p>
          Use the <strong>Swap</strong> tab to trade between{" "}
          <code className="font-mono text-[13px] bg-[#F3F4F5] px-1.5 py-0.5 rounded-[6px]">XLM</code>,{" "}
          <code className="font-mono text-[13px] bg-[#F3F4F5] px-1.5 py-0.5 rounded-[6px]">USDC</code>,
          and{" "}
          <code className="font-mono text-[13px] bg-[#F3F4F5] px-1.5 py-0.5 rounded-[6px]">TRSS</code>{" "}
          with live 1-hop and 2-hop Soroswap quotes and slippage protection. You can also use{" "}
          <strong>Borrow &rarr; Redeem Reserve</strong> to burn TRSS directly against the on-chain
          stability reserve for <code className="font-mono text-[13px]">XLM</code> or{" "}
          <code className="font-mono text-[13px]">USDC</code>.
        </p>
      </section>
    </DocsShell>
  );
}
