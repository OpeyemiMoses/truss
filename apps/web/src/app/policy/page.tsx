import type { Metadata } from "next";
import Link from "next/link";
import { DocsShell, type TocItem } from "@/components/docs/DocsShell";
import { buildPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Protocol Policy · TRUSS",
  description:
    "Operational policies for TRUSS on Stellar Testnet, including fail-closed network guards, non-custodial ownership, governance controls, and responsible disclosure.",
  path: "/policy",
  imageSlug: "policy",
});

const TOC: TocItem[] = [
  { id: "testnet-scope", label: "Testnet-Only Policy" },
  { id: "non-custodial", label: "Non-Custodial Ownership" },
  { id: "risk-parameters", label: "Risk & Collateral Policy" },
  { id: "admin-controls", label: "Emergency Pause & Registry" },
  { id: "acceptable-use", label: "Acceptable Use" },
  { id: "security-disclosure", label: "Responsible Disclosure" },
];

export default function PolicyPage() {
  return (
    <DocsShell
      eyebrow="Governance & Operations"
      title="Protocol Policy"
      description="Operating principles, network boundaries, collateral rules, and security disclosure standards governing the TRUSS Stellar Testnet deployment."
      toc={TOC}
      prev={{ href: "/privacy", label: "Previous", title: "Privacy Policy" }}
      next={{ href: "/disclaimer", label: "Next", title: "Risk Disclaimer" }}
    >
      <section id="testnet-scope" className="scroll-mt-32 space-y-5">
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          Testnet-Only Policy
        </h2>
        <p>
          TRUSS currently operates strictly on <strong>Stellar Testnet</strong> (
          <code className="font-mono text-[13px] bg-[#F3F4F5] px-1.5 py-0.5 rounded-[6px]">
            Test SDF Network ; September 2015
          </code>
          ). Fail-closed configuration guards across the SDK, backend APIs, and wallet connector
          actively reject Stellar Mainnet passphrases, Mainnet RPC URLs, and Mainnet wallet
          sessions.
        </p>
        <p>
          All Testnet tokens, strategy shares, and <strong>TRSS</strong> balances exist solely for
          protocol testing and demonstration. They carry zero real-world monetary value and are not
          redeemable for real US dollars or real-world assets.
        </p>
      </section>

      <section id="non-custodial" className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]">
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          Non-Custodial Ownership
        </h2>
        <p>
          Every strategy vault deployed through <code className="font-mono text-[13px]">truss_factory</code>{" "}
          is an isolated Soroban smart contract owned by the creator&apos;s Stellar wallet. Only
          the vault owner can authorize deposits, allocation changes, rebalances, unwinds, or
          withdrawals on their unlocked shares.
        </p>
        <p>
          TRUSS operators cannot move funds out of user strategy vaults or override wallet
          authorization checks enforced by Soroban&apos;s{" "}
          <code className="font-mono text-[13px]">require_auth()</code> runtime.
        </p>
      </section>

      <section
        id="risk-parameters"
        className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]"
      >
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          Risk &amp; Collateral Policy
        </h2>
        <ul className="space-y-2.5 list-disc pl-5">
          <li>
            <strong>Factory provenance:</strong> Only vaults registered by{" "}
            <code className="font-mono text-[13px]">truss_factory</code> and backed by
            instant-liquidity adapters qualify as <code className="font-mono text-[13px]">trss_cdp</code>{" "}
            collateral.
          </li>
          <li>
            <strong>Overcollateralization &amp; liquidation:</strong> Positions must remain within
            the 65% max borrow LTV (after a 5% collateral haircut) and become eligible for
            permissionless liquidation if debt reaches the 75% liquidation threshold (Health Factor
            below 1.00x).
          </li>
          <li>
            <strong>Oracle freshness:</strong> Borrowing, collateral release, and liquidation
            valuation require fresh Reflector SEP-40 prices within the configured 900-second window.
          </li>
        </ul>
      </section>

      <section
        id="admin-controls"
        className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]"
      >
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          Emergency Pause &amp; Registry Controls
        </h2>
        <p>
          The <code className="font-mono text-[13px]">truss_core</code> contract exposes narrowly
          scoped administrative switches (<code className="font-mono text-[13px]">global_paused</code>{" "}
          and <code className="font-mono text-[13px]">borrow_paused</code>) plus allowlists for
          supported token SACs and protocol adapters. Even if borrowing is paused during an
          incident, users retain full visibility over on-chain state and may repay TRSS debt to
          reduce risk.
        </p>
      </section>

      <section
        id="acceptable-use"
        className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]"
      >
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          Acceptable Use
        </h2>
        <p>
          Users agree not to attempt denial-of-service attacks against public TRUSS web endpoints
          or Stellar Testnet RPC infrastructure, and not to misrepresent Testnet TRSS or Testnet
          vault shares as real Mainnet financial instruments.
        </p>
      </section>

      <section
        id="security-disclosure"
        className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]"
      >
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          Responsible Disclosure
        </h2>
        <p>
          All TRUSS smart contracts, threat models, and architecture decisions are open-source and
          auditable on{" "}
          <a
            href="https://github.com/OpeyemiMoses/truss"
            target="_blank"
            rel="noreferrer"
            className="text-[#090A0D] underline decoration-[#CFD2D6] underline-offset-4 hover:decoration-[#090A0D]"
          >
            GitHub
          </a>
          . If you discover a smart contract vulnerability, oracle edge case, or UI signing bug,
          please report it responsibly via GitHub before public exploitation so it can be patched
          and verified. See the{" "}
          <Link
            href="/disclaimer"
            className="text-[#090A0D] underline decoration-[#CFD2D6] underline-offset-4 hover:decoration-[#090A0D]"
          >
            Risk Disclaimer
          </Link>{" "}
          for complete risk terms.
        </p>
      </section>
    </DocsShell>
  );
}
