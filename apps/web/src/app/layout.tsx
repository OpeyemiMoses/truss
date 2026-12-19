import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { buildOgImage, SITE_URL } from "@/lib/metadata";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
});

const HOME_OG_IMAGE = buildOgImage("home", "TRUSS - Your strategy. Your liquidity. Built on Stellar.");

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "TRUSS | Your Strategy. Your Liquidity.",
  description:
    "Personal multi-venue yield vaults and collateralized TRSS liquidity on Stellar Soroban without pausing your returns.",
  icons: {
    icon: "/brand/favicon.svg",
  },
  openGraph: {
    title: "TRUSS | Your Strategy. Your Liquidity.",
    description:
      "Personal multi-venue yield vaults and collateralized TRSS liquidity on Stellar Soroban without pausing your returns.",
    url: "/",
    siteName: "TRUSS",
    type: "website",
    images: [HOME_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "TRUSS | Your Strategy. Your Liquidity.",
    description:
      "Personal multi-venue yield vaults and collateralized TRSS liquidity on Stellar Soroban without pausing your returns.",
    images: [HOME_OG_IMAGE.url],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${jetbrainsMono.variable} scroll-smooth`}>
      <body className="min-h-screen font-sans bg-[#F4F5F8] text-[#090A0D] antialiased selection:bg-[#090A0D] selection:text-white">
        {children}
      </body>
    </html>
  );
}
