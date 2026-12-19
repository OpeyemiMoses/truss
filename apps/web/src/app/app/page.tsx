import type { Metadata } from "next";
import { TrussDashboard } from "@/components/TrussDashboard";
import { buildPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "TRUSS App · Strategy Vaults & Liquidity",
  description:
    "Compose multi-venue Blend & DeFindex yield vaults, borrow TRSS or USDC against earning shares, and delegate scoped AI Agent access on Stellar.",
  path: "/app",
  imageSlug: "app",
});

export default function AppDashboardPage() {
  return <TrussDashboard />;
}
