"use client";

import { useEffect, useState } from "react";
import {
  getAddress,
  getNetworkDetails,
  isConnected,
  requestAccess,
} from "@stellar/freighter-api";
import {
  DEFAULT_TESTNET_EXPLORER_BASE_URL,
  DEFAULT_TESTNET_FRIENDBOT_URL,
  STELLAR_TESTNET_PASSPHRASE,
  VERIFIED_TESTNET_PROTOCOLS,
  VERIFIED_TESTNET_TOKENS,
  assertTestnetWalletNetwork,
  buildTestnetExplorerContractUrl,
  type LiveTestnetOverview,
} from "@truss/stellar";
import { formatBaseUnits } from "@truss/schemas";

type NavSection =
  | "Overview"
  | "Strategies"
  | "Transactions"
  | "Borrow"
  | "Analytics"
  | "Settings"
  | "Admin";

const NAV_ITEMS: NavSection[] = [
  "Overview",
  "Strategies",
  "Transactions",
  "Borrow",
  "Analytics",
  "Settings",
  "Admin",
];

function shortAddr(addr: string): string {
  if (addr.length <= 14) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-6)}`;
}

export function TrussDashboard() {
  const [activeNav, setActiveNav] = useState<NavSection>("Overview");
  const [liveData, setLiveData] = useState<LiveTestnetOverview | null>(null);
  const [rpcError, setRpcError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [walletNetwork, setWalletNetwork] = useState<string | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState<boolean>(false);

  async function refreshLiveState() {
    setLoading(true);
    setRpcError(null);
    try {
      const res = await fetch("/api/live-testnet", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Stellar Testnet RPC query failed");
      }
      setLiveData(data as LiveTestnetOverview);
    } catch (err) {
      setRpcError(err instanceof Error ? err.message : "Failed to load Stellar Testnet data");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshLiveState();
  }, []);

  async function handleConnectWallet() {
    setConnecting(true);
    setWalletError(null);
    try {
      const conn = await isConnected();
      if (!conn.isConnected) {
        throw new Error(
          "Freighter browser extension not detected. Install Freighter and switch it to Stellar Testnet."
        );
      }

      const access = await requestAccess();
      if (access.error) {
        throw new Error(access.error);
      }

      const net = await getNetworkDetails();
      if (net.error) {
        throw new Error(net.error);
      }

      // Fail-closed guard: hard-block any wallet not on Stellar Testnet.
      assertTestnetWalletNetwork({
        network: net.network,
        networkPassphrase: net.networkPassphrase,
      });

      const addr = await getAddress();
      if (addr.error || !addr.address) {
        throw new Error(addr.error || "Unable to read wallet address");
      }

      setWalletAddress(addr.address);
      setWalletNetwork(net.network);
    } catch (err) {
      setWalletAddress(null);
      setWalletNetwork(null);
      setWalletError(err instanceof Error ? err.message : "Wallet connection failed");
    } finally {
      setConnecting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Persistent Stellar Testnet Warning Bar */}
      <div className="border-b border-amber-500/30 bg-amber-950/40 px-6 py-2 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center rounded bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 font-mono font-semibold text-amber-300 tracking-wide">
            STELLAR TESTNET ONLY
          </span>
          <span>
            Live on-chain Testnet environment. Zero mocked data. Testnet TRSS has no real monetary
            value and is not redeemable for real USD.
          </span>
        </div>
        <span className="font-mono text-[11px] text-amber-300/80">
          Passphrase: {STELLAR_TESTNET_PASSPHRASE}
        </span>
      </div>

      {/* Main Header */}
      <header className="border-b border-slate-800/80 bg-[#0c0f15] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-semibold tracking-tight text-white">TRUSS</span>
              <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 border border-slate-700 rounded px-1.5 py-0.5">
                Soroban Protocol v{liveData?.protocolVersion ?? 30}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Personal Yield Strategies &amp; TRSS Collateral Liquidity
            </p>
          </div>

          <nav className="hidden lg:flex items-center gap-1">
            {NAV_ITEMS.map((item) => (
              <button
                key={item}
                onClick={() => setActiveNav(item)}
                className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                  activeNav === item
                    ? "bg-slate-800 text-white border border-slate-700"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
                }`}
              >
                {item}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => void refreshLiveState()}
            className="px-3 py-1.5 rounded border border-slate-700 bg-slate-900 text-xs text-slate-300 hover:bg-slate-800 transition-colors"
          >
            {loading ? "Syncing RPC..." : "Refresh Live RPC"}
          </button>

          {walletAddress ? (
            <div className="flex items-center gap-2 rounded border border-emerald-500/40 bg-emerald-950/30 px-3 py-1.5 text-xs">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span className="font-mono text-emerald-200">{shortAddr(walletAddress)}</span>
              <span className="text-[10px] font-mono uppercase text-emerald-400">
                {walletNetwork}
              </span>
            </div>
          ) : (
            <button
              onClick={() => void handleConnectWallet()}
              disabled={connecting}
              className="px-4 py-1.5 rounded bg-slate-100 text-slate-950 text-xs font-semibold hover:bg-white transition-colors disabled:opacity-60"
            >
              {connecting ? "Verifying Testnet..." : "Connect Testnet Wallet"}
            </button>
          )}
        </div>
      </header>

      {/* Wallet Guard Alert */}
      {walletError && (
        <div className="mx-6 mt-4 rounded border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
          <strong className="font-semibold">Fail-Closed Network Guard:</strong> {walletError}
        </div>
      )}

      {/* RPC Error Alert */}
      {rpcError && (
        <div className="mx-6 mt-4 rounded border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
          <strong className="font-semibold">Stellar Testnet RPC Error:</strong> {rpcError}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 px-6 py-6 max-w-7xl w-full mx-auto space-y-6">
        {/* Live Chain Telemetry Strip */}
        <section className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="rounded-lg border border-slate-800 bg-[#0e121a] p-4">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">
              Stellar Testnet Ledger
            </div>
            <div className="mt-1 text-xl font-mono font-semibold text-white">
              {liveData ? liveData.latestLedger.toLocaleString() : "..."}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 font-mono">
              {liveData ? `Updated ${new Date(liveData.fetchedAt).toLocaleTimeString()}` : "Reading live RPC"}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0e121a] p-4">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">
              Reflector XLM / USD (Live)
            </div>
            <div className="mt-1 text-xl font-mono font-semibold text-white">
              {liveData
                ? `$${liveData.oracles.find((o) => o.symbol === "XLM")?.priceUsd ?? "N/A"}`
                : "..."}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 font-mono">
              {liveData
                ? `Age: ${liveData.oracles.find((o) => o.symbol === "XLM")?.ageSeconds ?? 0}s (SEP-40)`
                : "Querying Reflector"}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0e121a] p-4">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">
              Reflector USDC / USD (Live)
            </div>
            <div className="mt-1 text-xl font-mono font-semibold text-white">
              {liveData
                ? `$${liveData.oracles.find((o) => o.symbol === "USDC")?.priceUsd ?? "N/A"}`
                : "..."}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 font-mono">
              {liveData
                ? `Age: ${liveData.oracles.find((o) => o.symbol === "USDC")?.ageSeconds ?? 0}s (SEP-40)`
                : "Querying Reflector"}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0e121a] p-4">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">
              Active Section
            </div>
            <div className="mt-1 text-xl font-semibold text-white">{activeNav}</div>
            <div className="mt-1 text-[11px] text-emerald-400 font-mono">
              Zero Mocks | 100% Live RPC
            </div>
          </div>
        </section>

        {/* Live TRSS Liquidity & CDP Protocol State */}
        {liveData?.trssProtocol && (
          <section className="rounded-lg border border-sky-500/30 bg-[#0d121a] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-white">
                    Live TRSS Collateralized Debt &amp; Stability Protocol (Stellar Testnet)
                  </h2>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    Testnet Asset | No Real USD Value
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400 font-mono">
                  TRSS Token:{" "}
                  <a
                    href={buildTestnetExplorerContractUrl(liveData.trssProtocol.trssTokenContractId)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-400 hover:underline"
                  >
                    {shortAddr(liveData.trssProtocol.trssTokenContractId)}
                  </a>{" "}
                  | CDP Engine:{" "}
                  <a
                    href={buildTestnetExplorerContractUrl(liveData.trssProtocol.trssCdpContractId)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-400 hover:underline"
                  >
                    {shortAddr(liveData.trssProtocol.trssCdpContractId)}
                  </a>
                </p>
              </div>
              <span className="text-[11px] font-mono text-emerald-300">
                Permissionless Liquidation &amp; Reserve Redemption Live
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="rounded border border-slate-800 bg-slate-950/60 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  TRSS Circulating Supply
                </div>
                <div className="mt-1 text-lg font-mono font-semibold text-white">
                  {formatBaseUnits(liveData.trssProtocol.trssTotalSupply, 7, 4)} TRSS
                </div>
              </div>
              <div className="rounded border border-slate-800 bg-slate-950/60 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  Total Protocol Debt
                </div>
                <div className="mt-1 text-lg font-mono font-semibold text-white">
                  {formatBaseUnits(liveData.trssProtocol.totalDebt, 7, 4)} TRSS
                </div>
              </div>
              <div className="rounded border border-slate-800 bg-slate-950/60 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  On-Chain Stability Reserves
                </div>
                <div className="mt-1 text-sm font-mono font-semibold text-white">
                  {formatBaseUnits(liveData.trssProtocol.reserveXlmBalance, 7, 2)} XLM /{" "}
                  {formatBaseUnits(liveData.trssProtocol.reserveBlendUsdcBalance, 7, 2)} USDC
                </div>
              </div>
              <div className="rounded border border-slate-800 bg-slate-950/60 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  Recognized Bad Debt
                </div>
                <div className="mt-1 text-lg font-mono font-semibold text-emerald-400">
                  {formatBaseUnits(liveData.trssProtocol.badDebt, 7, 4)} TRSS
                </div>
              </div>
            </div>

            {liveData.trssProtocol.pegMarkets.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {liveData.trssProtocol.pegMarkets.map((mkt) => (
                  <div
                    key={mkt.pairContractId}
                    className="rounded border border-slate-800 bg-slate-950/60 px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-medium text-slate-200">{mkt.label}</div>
                      <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                        Reserves: {formatBaseUnits(mkt.trssReserve, 7, 2)} TRSS /{" "}
                        {formatBaseUnits(mkt.quoteReserve, 7, 2)} {mkt.quoteSymbol}
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="text-sm font-semibold text-white">${mkt.spotPriceUsd}</div>
                      <div
                        className={`text-[11px] ${
                          Math.abs(mkt.deviationBps) <= 500
                            ? "text-emerald-400"
                            : "text-amber-300"
                        }`}
                      >
                        {mkt.deviationBps >= 0 ? `+${mkt.deviationBps}` : mkt.deviationBps} bps vs $1.00
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Live Deployed TRUSS Phase 2 Strategy Vault */}
        {liveData?.deployedVault && (
          <section className="rounded-lg border border-emerald-500/30 bg-[#0d1418] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-white">
                    Live Deployed TRUSS Strategy Vault: {liveData.deployedVault.name} (
                    {liveData.deployedVault.symbol})
                  </h2>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                    Factory Provenance: {liveData.deployedVault.isValidVaultProvenance ? "VERIFIED" : "UNVERIFIED"}
                  </span>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                    Collateral: {liveData.deployedVault.isCollateralEligible ? "ELIGIBLE" : "INELIGIBLE"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400 font-mono">
                  Vault:{" "}
                  <a
                    href={buildTestnetExplorerContractUrl(liveData.deployedVault.vaultContractId)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-400 hover:underline"
                  >
                    {liveData.deployedVault.vaultContractId}
                  </a>{" "}
                  | Factory:{" "}
                  <a
                    href={buildTestnetExplorerContractUrl(liveData.deployedVault.factoryContractId)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-400 hover:underline"
                  >
                    {shortAddr(liveData.deployedVault.factoryContractId)}
                  </a>
                </p>
              </div>
              <span className="text-xs font-mono text-slate-400">
                Strategies Deployed: {liveData.deployedVault.strategyCount}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded border border-slate-800 bg-slate-950/60 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  Live On-Chain NAV (Testnet Reflector USD)
                </div>
                <div className="mt-1 text-lg font-mono font-semibold text-white">
                  ${liveData.deployedVault.navUsdFormatted}
                </div>
              </div>
              <div className="rounded border border-slate-800 bg-slate-950/60 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  Live Share Price (SEP-41 / Virtual Offset)
                </div>
                <div className="mt-1 text-lg font-mono font-semibold text-white">
                  ${liveData.deployedVault.sharePriceUsdFormatted}
                </div>
              </div>
              <div className="rounded border border-slate-800 bg-slate-950/60 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  Outstanding Strategy Shares
                </div>
                <div className="mt-1 text-lg font-mono font-semibold text-white">
                  {formatBaseUnits(liveData.deployedVault.totalSupplyShares, 7, 4)}{" "}
                  {liveData.deployedVault.symbol}
                </div>
              </div>
            </div>

            {liveData.deployedVault.positions.length > 0 && (
              <div className="rounded border border-slate-800/80 bg-slate-950/50 overflow-hidden">
                <div className="px-3 py-2 border-b border-slate-800/80 text-[11px] uppercase tracking-wider text-slate-400">
                  Live Per-Venue Deployed Underlying Positions (On-Chain Adapter Reads)
                </div>
                <div className="divide-y divide-slate-800/60 text-xs">
                  {liveData.deployedVault.positions.map((pos, idx) => (
                    <div
                      key={`${pos.venue}-${pos.asset}-${idx}`}
                      className="px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-slate-200">{pos.protocolLabel}</span>
                        <span className="text-slate-400">{pos.assetLabel}</span>
                        <span className="font-mono text-[11px] text-slate-500">
                          Target {(pos.targetBps / 100).toFixed(0)}%
                        </span>
                      </div>
                      <span className="font-mono text-emerald-300">
                        {formatBaseUnits(pos.deployedAmount, 7, 6)} deployed
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Live Blend TestnetV2 Reserves Table */}
        <section className="rounded-lg border border-slate-800 bg-[#0e121a] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Verified Yield Venue: Blend TestnetV2 Pool (Live On-Chain Reserves)
              </h2>
              <p className="text-xs text-slate-400">
                Direct simulation reads from{" "}
                <a
                  href={buildTestnetExplorerContractUrl(
                    VERIFIED_TESTNET_PROTOCOLS.blend.testnetV2Pool,
                    DEFAULT_TESTNET_EXPLORER_BASE_URL
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-sky-400 hover:underline"
                >
                  {VERIFIED_TESTNET_PROTOCOLS.blend.testnetV2Pool}
                </a>
              </p>
            </div>
            <span className="text-[11px] font-mono text-emerald-300 bg-emerald-950/60 border border-emerald-500/30 rounded px-2 py-0.5">
              Instant Withdrawal | Collateral Eligible
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-slate-900/50 text-slate-400 uppercase text-[11px]">
                <tr>
                  <th className="px-5 py-3">Asset SAC</th>
                  <th className="px-5 py-3">Contract ID</th>
                  <th className="px-5 py-3 text-right">Utilization</th>
                  <th className="px-5 py-3 text-right">b_rate (1e12)</th>
                  <th className="px-5 py-3 text-right">Pool CF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {liveData ? (
                  liveData.blendReserves.map((r) => (
                    <tr key={r.assetContractId} className="hover:bg-slate-900/40">
                      <td className="px-5 py-3 font-medium text-slate-100">{r.displayLabel}</td>
                      <td className="px-5 py-3 font-mono text-slate-400">
                        <a
                          href={buildTestnetExplorerContractUrl(r.assetContractId)}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:text-sky-400 hover:underline"
                        >
                          {shortAddr(r.assetContractId)}
                        </a>
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-white">
                        {(r.utilizationBps / 100).toFixed(2)}%
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-slate-300">{r.bRate}</td>
                      <td className="px-5 py-3 text-right font-mono text-slate-300">
                        {(r.collateralFactorBps / 100).toFixed(0)}%
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="px-5 py-6 text-center text-slate-500">
                      Loading live Blend TestnetV2 reserves from Stellar Testnet RPC...
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Live Soroswap Testnet Liquidity & Testnet Faucet Guidance */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-lg border border-slate-800 bg-[#0e121a] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">
                Verified Swap Venue: Soroswap Testnet Liquidity
              </h2>
              <a
                href={buildTestnetExplorerContractUrl(VERIFIED_TESTNET_PROTOCOLS.soroswap.router)}
                target="_blank"
                rel="noreferrer"
                className="text-[11px] font-mono text-sky-400 hover:underline"
              >
                Router {shortAddr(VERIFIED_TESTNET_PROTOCOLS.soroswap.router)}
              </a>
            </div>
            <div className="space-y-2.5">
              {liveData ? (
                liveData.soroswapPairs.map((pair) => (
                  <div
                    key={pair.pairContractId}
                    className="rounded border border-slate-800 bg-slate-950/60 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-200">{pair.label}</span>
                      <a
                        href={buildTestnetExplorerContractUrl(pair.pairContractId)}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono text-[11px] text-sky-400 hover:underline"
                      >
                        {shortAddr(pair.pairContractId)}
                      </a>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[11px] text-slate-400">
                      <div>Reserve 0: {formatBaseUnits(pair.reserve0, 7, 2)}</div>
                      <div>Reserve 1: {formatBaseUnits(pair.reserve1, 7, 2)}</div>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-500">Reading live Soroswap Testnet pools...</p>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0e121a] p-5 space-y-3">
            <h2 className="text-sm font-semibold text-white">
              Testnet Faucet &amp; Token SAC Alignment Guide
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Stellar Testnet separates Circle Testnet USDC from Blend Testnet USDC. TRUSS keys
              every asset strictly by its Soroban SAC contract ID and swaps automatically via live
              Soroswap pools when depositing into Blend or DeFindex venues.
            </p>
            <div className="space-y-2 text-xs font-mono">
              {Object.values(VERIFIED_TESTNET_TOKENS)
                .slice(0, 4)
                .map((tok) => (
                  <div
                    key={tok.contractId}
                    className="flex items-center justify-between rounded border border-slate-800/80 bg-slate-950/50 px-3 py-2"
                  >
                    <span className="text-slate-200">{tok.displayLabel}</span>
                    <span className="text-slate-400">{shortAddr(tok.contractId)}</span>
                  </div>
                ))}
            </div>
            <div className="pt-2 flex flex-wrap gap-3 text-xs">
              <a
                href={DEFAULT_TESTNET_FRIENDBOT_URL}
                target="_blank"
                rel="noreferrer"
                className="text-sky-400 hover:underline"
              >
                Stellar Testnet Friendbot (XLM)
              </a>
              <a
                href="https://faucet.circle.com/"
                target="_blank"
                rel="noreferrer"
                className="text-sky-400 hover:underline"
              >
                Circle Testnet USDC Faucet
              </a>
              <a
                href={DEFAULT_TESTNET_EXPLORER_BASE_URL}
                target="_blank"
                rel="noreferrer"
                className="text-sky-400 hover:underline"
              >
                Stellar Expert (Testnet)
              </a>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
