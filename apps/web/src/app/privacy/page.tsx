import type { Metadata } from "next";
import { DocsShell, type TocItem } from "@/components/docs/DocsShell";
import { buildPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Privacy Policy · TRUSS",
  description:
    "How the TRUSS web interface handles wallet public keys, public Stellar Testnet ledger reads, and user privacy.",
  path: "/privacy",
  imageSlug: "privacy",
});

const TOC: TocItem[] = [
  { id: "summary", label: "Overview" },
  { id: "data-we-do-not-collect", label: "What We Do Not Collect" },
  { id: "public-ledger", label: "Public Blockchain Data" },
  { id: "rpc-and-requests", label: "RPC & Server Requests" },
  { id: "third-party-services", label: "Third-Party Endpoints" },
  { id: "contact", label: "Updates & Contact" },
];

export default function PrivacyPage() {
  return (
    <DocsShell
      eyebrow="Legal & Privacy"
      title="Privacy Policy"
      description="TRUSS is a non-custodial interface for Stellar Soroban smart contracts. We do not require accounts, collect personal identity information, or hold user keys."
      toc={TOC}
      prev={{ href: "/guide", label: "Previous", title: "User Guide" }}
      next={{ href: "/policy", label: "Next", title: "Protocol Policy" }}
    >
      <section id="summary" className="scroll-mt-32 space-y-5">
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">Overview</h2>
        <p>
          Your privacy is built into TRUSS&apos;s non-custodial design. You interact with TRUSS by
          connecting a browser wallet such as Freighter and signing Stellar Testnet transactions
          directly in your wallet extension. Private keys and recovery phrases never leave your
          wallet and are never transmitted to TRUSS.
        </p>

        <figure className="my-6 rounded-[22px] border border-[#E4E6E9] p-2 sm:p-2.5">
          <figcaption className="px-3 pb-3 pt-2.5 sm:px-3.5">
            <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B6F76]">
              Privacy at a glance
            </span>
          </figcaption>
          <div className="grid gap-2 sm:grid-cols-3">
            {[
              {
                label: "Personal Data",
                value: "None collected",
                note: "No sign-ups, emails, phone numbers, KYC profiles, or advertising trackers.",
              },
              {
                label: "Key Custody",
                value: "100% yours",
                note: "Transactions are simulated unsigned and signed locally inside Freighter.",
              },
              {
                label: "Analytics & Cookies",
                value: "Zero trackers",
                note: "TRUSS does not set third-party advertising cookies or behavioral analytics.",
              },
            ].map((item) => (
              <div key={item.label} className="rounded-[16px] bg-[#F3F4F5] p-5">
                <span className="text-[12.5px] text-[#5F636A]">{item.label}</span>
                <div className="mt-2 text-[20px] font-light tracking-[-0.015em] text-[#090A0D]">
                  {item.value}
                </div>
                <p className="mt-3 text-[13px] leading-[1.55] text-[#5F636A]">{item.note}</p>
              </div>
            ))}
          </div>
        </figure>
      </section>

      <section
        id="data-we-do-not-collect"
        className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]"
      >
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          What We Do Not Collect
        </h2>
        <ul className="space-y-2.5 list-disc pl-5">
          <li>We do not collect names, email addresses, government IDs, or payment card details.</li>
          <li>We never request, store, or process secret keys, seed phrases, or wallet passwords.</li>
          <li>
            We do not run cross-site advertising pixels, social tracking beacons, or commercial
            profiling tools.
          </li>
        </ul>
      </section>

      <section id="public-ledger" className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]">
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          Public Blockchain Data
        </h2>
        <p>
          When you connect your Stellar public key (<code className="font-mono text-[13px] bg-[#F3F4F5] px-1.5 py-0.5 rounded-[6px]">G...</code>)
          and submit transactions on Stellar Testnet, your public address, strategy vault contract
          IDs, deposits, swaps, borrows, and repayments are recorded permanently on the public
          Stellar Testnet ledger. Anyone can inspect public ledger history via block explorers such
          as Stellar Expert.
        </p>
      </section>

      <section
        id="rpc-and-requests"
        className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]"
      >
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          RPC &amp; Server Requests
        </h2>
        <p>
          To render your live portfolio, swap quotes, and simulated transactions, the TRUSS web
          application queries Stellar Testnet RPC and Horizon endpoints using your connected public
          key. Standard transient web server logs (such as IP address, timestamp, and HTTP status)
          may be generated by hosting infrastructure strictly for reliability and abuse prevention.
        </p>
      </section>

      <section
        id="third-party-services"
        className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]"
      >
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          Third-Party Endpoints
        </h2>
        <p>
          Using TRUSS involves interacting with independent infrastructure operated by third
          parties, each governed by its own privacy practices:
        </p>
        <ul className="space-y-2 list-disc pl-5">
          <li>Stellar Development Foundation Testnet Soroban RPC, Horizon, and Friendbot.</li>
          <li>Freighter browser wallet extension for local transaction signing.</li>
          <li>External on-chain protocols: Blend v2, DeFindex, Soroswap, and Reflector.</li>
          <li>Stellar Expert for viewing external transaction receipts.</li>
        </ul>
      </section>

      <section id="contact" className="scroll-mt-32 space-y-5 pt-8 border-t border-[#E4E6E9]">
        <h2 className="text-[24px] font-normal tracking-[-0.02em] text-[#090A0D]">
          Updates &amp; Contact
        </h2>
        <p>
          This Privacy Policy may be updated as TRUSS evolves. Material updates will be reflected in
          the open-source repository at{" "}
          <a
            href="https://github.com/OpeyemiMoses/truss"
            target="_blank"
            rel="noreferrer"
            className="text-[#090A0D] underline decoration-[#CFD2D6] underline-offset-4 hover:decoration-[#090A0D]"
          >
            github.com/OpeyemiMoses/truss
          </a>
          . Questions or security reports can be opened directly via GitHub Issues.
        </p>
      </section>
    </DocsShell>
  );
}
