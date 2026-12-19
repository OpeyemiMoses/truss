"use client";

import React from "react";
import { AlertTriangle, ArrowUpRight, CheckCircle2, RefreshCw, Wallet } from "lucide-react";
import { TrussMascot } from "@/components/brand/TrussMascot";
import { formatRelativeTime, type WalletPortfolioResponse } from "./types";

interface ActivityTabProps {
  walletAddress: string | null;
  portfolio: WalletPortfolioResponse | null;
  loadingPortfolio: boolean;
  onRefresh: () => void;
  onConnectWallet: () => void;
}

export function ActivityTab({
  walletAddress,
  portfolio,
  loadingPortfolio,
  onRefresh,
  onConnectWallet,
}: ActivityTabProps) {
  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-[20px] font-bold text-[#090A0D]">Your Activity</h2>
        {walletAddress && (
          <button
            type="button"
            onClick={onRefresh}
            className="truss-btn-secondary py-1 text-[12.5px] font-medium text-[#525560] hover:text-[#090A0D]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        )}
      </div>

      {!walletAddress ? (
        <div className="truss-card-light rounded-[22px] p-12 text-center flex flex-col items-center space-y-4">
          <TrussMascot state="curious" tone="silver" size={124} />
          <div className="space-y-1.5">
            <h3 className="text-[18px] font-bold text-[#090A0D]">Connect your wallet</h3>
            <p className="text-[13px] text-[#646875]">
              Activity is private to your connected Stellar account.
            </p>
          </div>
          <button
            type="button"
            onClick={onConnectWallet}
            className="truss-btn-primary inline-flex items-center gap-2 bg-[#090A0D] px-6 py-2.5 text-[13px] font-semibold text-white"
          >
            <Wallet className="w-4 h-4" />
            <span>Connect Freighter</span>
          </button>
        </div>
      ) : loadingPortfolio && !portfolio ? (
        <div className="truss-card-light rounded-[22px] divide-y divide-black/[0.06] overflow-hidden">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="px-6 py-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="h-9 w-9 rounded-xl bg-black/[0.08] animate-pulse" />
                <div className="space-y-2">
                  <div className="h-4 w-36 rounded bg-black/[0.08] animate-pulse" />
                  <div className="h-3 w-24 rounded bg-black/[0.06] animate-pulse" />
                </div>
              </div>
              <div className="h-4 w-20 rounded bg-black/[0.07] animate-pulse" />
            </div>
          ))}
        </div>
      ) : (portfolio?.activities.length ?? 0) === 0 ? (
        <div className="truss-card-light rounded-[22px] p-12 text-center flex flex-col items-center space-y-4">
          <TrussMascot state="sleeping" tone="titanium" size={124} />
          <div className="space-y-1.5">
            <h3 className="text-[18px] font-bold text-[#090A0D]">No activity yet</h3>
            <p className="text-[13px] text-[#646875]">
              Your vault and swap transactions will appear here.
            </p>
          </div>
        </div>
      ) : (
        <div className="truss-card-light rounded-[22px] divide-y divide-black/[0.06] overflow-hidden">
          {portfolio!.activities.map((item) => (
            <div
              key={item.id}
              className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-[#FAFAFC] transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-9 w-9 shrink-0 rounded-xl bg-[#F4F5F8] flex items-center justify-center text-[#090A0D]">
                  {item.successful ? (
                    <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-[#DC2626]" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[14px] font-bold text-[#090A0D] truncate">
                    {item.title}
                  </div>
                  <div className="text-[12.5px] text-[#646875] truncate">{item.detail}</div>
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0">
                <span className="text-[12px] text-[#767A87]">
                  {formatRelativeTime(item.timestamp)}
                </span>
                <a
                  href={item.explorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="truss-underline text-[12.5px] font-medium text-[#090A0D]"
                >
                  <span>Receipt</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
