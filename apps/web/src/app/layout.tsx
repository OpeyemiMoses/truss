import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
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

export const metadata: Metadata = {
  title: "TRUSS | Your Strategy. Your Liquidity. (Stellar Testnet)",
  description:
    "Stellar-native personal yield strategy vaults and overcollateralized TRSS liquidity on Soroban Testnet.",
  icons: {
    icon: "/brand/favicon.svg",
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
