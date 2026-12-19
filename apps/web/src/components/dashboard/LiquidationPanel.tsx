"use client";

import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, Search, ShieldAlert } from "lucide-react";
import { DEPLOYED_TRUSS_TESTNET_CONTRACTS } from "@truss/stellar";
import { InfoTip } from "@/components/ui/InfoTip";

interface InspectedPosition {
  owner: string;
  vault: string;
  vaultName: string;
  vaultSymbol: string;
  isValidVault: boolean;
  lockedShares: string;
  collateralValueUsd: string;
  borrowCapacityTrss: string;
  principalDebt: string;
  accruedInterest: string;
  totalDebt: string;
  totalDebtRaw: string;
  healthFactor: string | null;
  liquidatable: boolean;
}

interface LiquidationPanelProps {
  walletAddress: string | null;
  activeVaultId: string;
  busy: boolean;
  onLiquidate: (params: {
    borrower: string;
    vaultId: string;
    repayAmountRaw: string;
  }) => Promise<void>;
}

const PROTOCOL_DEMO_OWNER = "GBLHLDWARSWNO3SW5TF3ZGPV64ZKGEWCZLVZB34FK43HWCGWS3SQAZR3";

export function LiquidationPanel({
  walletAddress,
  activeVaultId,
  busy,
  onLiquidate,
}: LiquidationPanelProps) {
  const [ownerInput, setOwnerInput] = useState(walletAddress ?? PROTOCOL_DEMO_OWNER);
  const [vaultInput, setVaultInput] = useState(
    activeVaultId || DEPLOYED_TRUSS_TESTNET_CONTRACTS.cdpCollateralVault
  );
  const [repayTrssInput, setRepayTrssInput] = useState("1");
  const [inspecting, setInspecting] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [inspected, setInspected] = useState<InspectedPosition | null>(null);

  async function handleInspect(customOwner?: string, customVault?: string) {
    const o = (customOwner ?? ownerInput).trim();
    const v = (customVault ?? vaultInput).trim();
    if (!o || !v) return;
    setInspecting(true);
    setInspectError(null);
    try {
      const res = await fetch(
        `/api/cdp-inspect?owner=${encodeURIComponent(o)}&vault=${encodeURIComponent(v)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) {
        setInspected(null);
        setInspectError(data.message || "Unable to inspect position.");
        return;
      }
      setInspected(data as InspectedPosition);
      if (Number(data.totalDebt) > 0) {
        setRepayTrssInput(Math.min(Number(data.totalDebt), Number(data.totalDebt) * 0.5).toFixed(2));
      }
    } catch {
      setInspectError("Network error while reading on-chain health.");
    } finally {
      setInspecting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <div className="inline-flex items-center gap-1.5 text-[#525560]">
          <span>Inspect any on-chain CDP position</span>
          <InfoTip
            align="left"
            text="Reads trss_cdp.position_health directly from Soroban using live Reflector prices. Any account can liquidate positions below 1.00x Health Factor."
          />
        </div>
        <div className="flex items-center gap-3 text-[11.5px] font-semibold">
          {walletAddress && activeVaultId && (
            <button
              type="button"
              onClick={() => {
                setOwnerInput(walletAddress);
                setVaultInput(activeVaultId);
                handleInspect(walletAddress, activeVaultId);
              }}
              className="truss-underline text-[#090A0D]"
            >
              My Vault
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setOwnerInput(PROTOCOL_DEMO_OWNER);
              setVaultInput(DEPLOYED_TRUSS_TESTNET_CONTRACTS.cdpCollateralVault);
              handleInspect(
                PROTOCOL_DEMO_OWNER,
                DEPLOYED_TRUSS_TESTNET_CONTRACTS.cdpCollateralVault
              );
            }}
            className="truss-underline text-[#525560] hover:text-[#090A0D]"
          >
            Protocol tCDP
          </button>
        </div>
      </div>

      <div className="space-y-3">
        <div className="space-y-1 text-[12px] font-medium text-[#525560]">
          <div>Borrower Account (G...)</div>
          <input
            type="text"
            value={ownerInput}
            onChange={(e) => setOwnerInput(e.target.value)}
            placeholder="G..."
            className="w-full rounded-[10px] border border-black/[0.12] bg-[#FAFAFC] px-3 py-2 text-[12.5px] font-mono text-[#090A0D] focus:border-[#090A0D] focus:bg-white focus:outline-none"
          />
        </div>
        <div className="space-y-1 text-[12px] font-medium text-[#525560]">
          <div>Collateral Vault (C...)</div>
          <input
            type="text"
            value={vaultInput}
            onChange={(e) => setVaultInput(e.target.value)}
            placeholder="C..."
            className="w-full rounded-[10px] border border-black/[0.12] bg-[#FAFAFC] px-3 py-2 text-[12.5px] font-mono text-[#090A0D] focus:border-[#090A0D] focus:bg-white focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => handleInspect()}
          disabled={inspecting || !ownerInput.trim() || !vaultInput.trim()}
          className="truss-btn-primary w-full inline-flex items-center justify-center gap-2 bg-[#090A0D] px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-[#1E2028] disabled:opacity-45"
        >
          <Search className="w-3.5 h-3.5" />
          <span>{inspecting ? "Checking On-Chain Health..." : "Check Position Health"}</span>
        </button>
      </div>

      {inspectError && (
        <div className="rounded-xl border border-[#DC2626]/25 bg-[#FEF2F2] px-3.5 py-2.5 text-[12px] text-[#B91C1C]">
          {inspectError}
        </div>
      )}

      {inspected && (
        <div className="rounded-xl bg-[#F8F9FB] border border-black/[0.08] p-4 space-y-3 text-[12.5px]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="font-bold text-[#090A0D]">{inspected.vaultName}</div>
              <div className="text-[11px] font-mono text-[#767A87]">
                {inspected.vaultSymbol} ·{" "}
                {inspected.isValidVault ? "Factory Verified" : "Unverified"}
              </div>
            </div>
            <div className="inline-flex items-center gap-1.5 font-mono font-bold">
              {inspected.liquidatable ? (
                <>
                  <AlertTriangle className="w-3.5 h-3.5 text-[#DC2626]" />
                  <span className="text-[#DC2626]">
                    Liquidatable ({inspected.healthFactor}x)
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                  <span className="text-[#16A34A]">
                    {inspected.healthFactor ? `Healthy (${inspected.healthFactor}x)` : "No Debt"}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-black/[0.06] text-[11.5px]">
            <div>
              <div className="text-[#767A87]">Locked Shares</div>
              <div className="font-mono font-semibold text-[#090A0D]">
                {inspected.lockedShares}
              </div>
            </div>
            <div>
              <div className="text-[#767A87]">Collateral</div>
              <div className="font-mono font-semibold text-[#090A0D]">
                ${inspected.collateralValueUsd}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[#767A87]">Total Debt</div>
              <div className="font-mono font-semibold text-[#090A0D]">
                {inspected.totalDebt} TRSS
              </div>
            </div>
          </div>

          {inspected.liquidatable ? (
            <div className="pt-2 border-t border-black/[0.06] space-y-2.5">
              <div className="flex items-center justify-between text-[11.5px] text-[#525560]">
                <span>Repay TRSS to Liquidate</span>
                <span className="font-mono">Max {inspected.totalDebt} TRSS</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0.1"
                  step="0.5"
                  value={repayTrssInput}
                  onChange={(e) => setRepayTrssInput(e.target.value)}
                  className="flex-1 rounded-[10px] border border-black/[0.12] bg-white px-3 py-2 text-[13px] font-mono text-[#090A0D] focus:border-[#090A0D] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!walletAddress || busy}
                  onClick={() =>
                    onLiquidate({
                      borrower: inspected.owner,
                      vaultId: inspected.vault,
                      repayAmountRaw: BigInt(
                        Math.max(1, Math.round((Number(repayTrssInput) || 0) * 1e7))
                      ).toString(),
                    })
                  }
                  className="truss-btn-primary inline-flex items-center gap-1.5 bg-[#DC2626] px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-45"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Liquidate</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="pt-1 text-[11.5px] text-[#646875]">
              Protected on-chain: liquidation is only permitted when Health Factor drops below
              1.00x.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
