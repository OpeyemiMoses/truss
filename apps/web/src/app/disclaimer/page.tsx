import type { Metadata } from "next";
import Link from "next/link";
import { DocsShell, type TocItem } from "@/components/docs/DocsShell";
import { buildPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Risk Disclaimer · TRUSS",
  description:
    "Important disclaimers covering Stellar Testnet usage, non-financial-advice status, smart contract risk, oracle risk, and third-party protocol dependencies.",
  path: "/disclaimer",
  imageSlug: "disclaimer",
});

const TOC: TocItem[] = [
  { id: "testnet-notice", label: "Testnet Notice" },
  { id: "no-advice", label: "No Financial Advice" },
  { id: "smart-contract-risk", label: "Smart Contract & Audit Status" },
  { id: "market-liquidation-risk", label: "Market, APY & Liquidation Risk" },
  { id: "third-party-protocols", label: "Third-Party Protocols" },
  { id: "no-warranty", label: "As-Is Software Notice" },
];

export default function DisclaimerPage() {
  return (
    <DocsShell
      eyebrow="Risk & Legal"
      title="Risk Disclaimer"
      description="Please read these disclosures carefully before interacting with TRUSS smart contracts or web interfaces on Stellar Testnet."
      toc={TOC}
      prev={{ href: "/policy", label: "Previous", title: "Protocol Policy" }}
      next={{ href: "/docs", label: "Back to start", title: "TRUSS Documentation" }}
    >
      <section id="testnet-notice" className="scroll-mt-32 space-y-5">
        <div className="rounded-[16px] border border-[#EAB308]/45 bg-[#FEFCE8]/70 p-5 space-y-2">
          <div className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#A16207]">
            Stellar Testnet Environment
          </div>
          <p className="text-[14px] leading-[1.6] text-[#4A3B08]">
            TRUSS is currently deployed exclusively on <strong>Stellar Testnet</strong>. All tokens
            displayed (including Testnet XLM, Blend USDC, wETH, wBTC, strategy shares, and TRSS)
            have <strong>no real monetary value</strong> and cannot be redeemed for real currency.
            Stellar Testnet resets periodically, which clears Testnet ledger state.
          </p>
        </div>

        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D] pt-2">
          Testnet Notice
        </h2>
        <p>
          Testnet lending utilization rates, APYs, and AMM pool ratios often differ sharply from
          Mainnet market conditions. High displayed APYs on Testnet reflect real live Blend
          TestnetV2 reserve utilization curves (where Testnet pools frequently exceed 95%
          utilization) and must never be interpreted as projected or guaranteed future returns.
        </p>
      </section>

      <section id="no-advice" className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]">
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          No Financial, Legal, or Tax Advice
        </h2>
        <p>
          Nothing published on TRUSS (including strategy presets, projected APY estimates, net
          carry calculations, liquidation buffers, documentation, or guides) constitutes
          investment, financial, legal, or tax advice, nor an offer or solicitation to buy, sell,
          or hold any digital asset. You are solely responsible for evaluating every transaction
          you sign in your wallet.
        </p>
      </section>

      <section
        id="smart-contract-risk"
        className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]"
      >
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          Smart Contract &amp; Audit Status
        </h2>
        <p>
          TRUSS Soroban contracts are experimental open-source software built and tested against
          Stellar Testnet Protocol 30. While the codebase includes unit tests, integration tests,
          adversarial test suites, and documented threat models, it has not undergone a formal
          third-party security audit for Mainnet production use. Smart contracts can contain bugs
          or unexpected interactions with external protocols.
        </p>
      </section>

      <section
        id="market-liquidation-risk"
        className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]"
      >
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          Market, Slippage &amp; Liquidation Risk
        </h2>
        <ul className="space-y-2.5 list-disc pl-5">
          <li>
            <strong>Variable yield:</strong> Lending APYs fluctuate continuously based on pool
            supply and borrowing demand.
          </li>
          <li>
            <strong>Swap slippage &amp; divergence:</strong> Auto-converting deposits, rebalancing
            drift, or exiting cross-asset vaults routes through Soroswap AMM pools and incurs swap
            fees and price impact. On Testnet, AMM pool spot prices may diverge from real-world
            oracle prices.
          </li>
          <li>
            <strong>Liquidation risk:</strong> Borrowing TRSS against volatile vault shares exposes
            locked collateral to permissionless liquidation if collateral value declines or
            interest pushes Health Factor below 1.00x.
          </li>
          <li>
            <strong>Oracle dependency:</strong> Valuation relies on Reflector SEP-40 price feeds;
            oracle downtime or staleness beyond 900 seconds temporarily blocks borrow and unlock
            operations by design.
          </li>
        </ul>
      </section>

      <section
        id="third-party-protocols"
        className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]"
      >
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          Third-Party Protocol Dependencies
        </h2>
        <p>
          TRUSS composes independent third-party protocols on Stellar, including Blend v2,
          DeFindex, Soroswap, and Reflector. TRUSS does not control, operate, or guarantee the
          uptime, liquidity, or security of those protocols. See{" "}
          <Link
            href="/docs#testnet-pools"
            className="text-[#090A0D] underline decoration-[#CFD2D6] underline-offset-4 hover:decoration-[#090A0D]"
          >
            Testnet Liquidity &amp; Pool Provenance
          </Link>{" "}
          for exact details on official versus deployer-initialized Testnet pools.
        </p>
      </section>

      <section id="no-warranty" className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]">
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          As-Is Software Notice
        </h2>
        <p>
          The TRUSS protocol, smart contracts, SDK, and web interface are provided &ldquo;as is&rdquo;
          and &ldquo;as available&rdquo; without warranties of any kind, express or implied. To the
          fullest extent permitted by law, TRUSS contributors are not liable for any direct,
          indirect, incidental, or consequential damages arising from use of the software.
        </p>
      </section>
    </DocsShell>
  );
}
