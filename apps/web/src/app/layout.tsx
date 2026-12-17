import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TRUSS | Personal Yield Strategies & TRSS Liquidity (Stellar Testnet)",
  description:
    "Stellar-native personal yield strategy vaults and TRSS collateral-backed liquidity protocol running live on Stellar Testnet.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased selection:bg-slate-700 selection:text-white">
        {children}
      </body>
    </html>
  );
}
