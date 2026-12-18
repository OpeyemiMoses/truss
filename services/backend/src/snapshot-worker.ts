import { Server } from "@stellar/stellar-sdk/rpc";
import {
  DEPLOYED_TRUSS_TESTNET_CONTRACTS,
  fetchLiveDeployedVaultSnapshot,
  fetchLiveReflectorPrices,
} from "@truss/stellar";
import type { TrussStorage } from "./storage.js";

/**
 * Captures genuine live Stellar Testnet ledger snapshots of vault NAV, share price,
 * and Reflector SEP-40 prices. Never backfills or fabricates historical series.
 */
export class LiveSnapshotWorker {
  private readonly rpcUrl: string;
  private readonly server: Server;
  private readonly storage: TrussStorage;
  private readonly trackedVaults: Set<string>;
  private lastCapturedAt: string | null = null;

  constructor(rpcUrl: string, storage: TrussStorage) {
    this.rpcUrl = rpcUrl;
    this.server = new Server(rpcUrl);
    this.storage = storage;
    this.trackedVaults = new Set<string>([
      DEPLOYED_TRUSS_TESTNET_CONTRACTS.demoStrategyVault,
      DEPLOYED_TRUSS_TESTNET_CONTRACTS.cdpCollateralVault,
    ]);
  }

  public trackVault(vaultContractId: string): void {
    this.trackedVaults.add(vaultContractId);
  }

  public getStatus(): { trackedVaults: string[]; lastCapturedAt: string | null } {
    return {
      trackedVaults: Array.from(this.trackedVaults),
      lastCapturedAt: this.lastCapturedAt,
    };
  }

  public async captureOnce(): Promise<{
    ledgerSequence: number;
    vaultsCaptured: number;
    oraclesCaptured: number;
  }> {
    const health = (await this.server.getHealth()) as {
      latestLedger: number;
      latestLedgerCloseTime?: string | number;
    };
    const ledgerSeq = health.latestLedger;
    const closeTime = Number(health.latestLedgerCloseTime ?? Math.floor(Date.now() / 1000));
    const capturedAt = new Date().toISOString();

    const oracles = await fetchLiveReflectorPrices(this.rpcUrl, ["XLM", "USDC", "BTC", "ETH"]);
    for (const o of oracles) {
      await this.storage.saveOracleSnapshot({
        oracleContractId: o.oracleContractId,
        symbol: o.symbol,
        oracleTimestamp: o.timestamp,
        ledgerSequence: ledgerSeq,
        priceRaw: o.priceRaw,
        priceUsd: o.priceUsd,
        decimals: o.decimals,
        capturedAt,
      });
    }

    let vaultsCaptured = 0;
    for (const vaultId of this.trackedVaults) {
      try {
        const snap = await fetchLiveDeployedVaultSnapshot(this.rpcUrl, vaultId);
        await this.storage.saveNavSnapshot({
          vaultContractId: vaultId,
          ledgerSequence: ledgerSeq,
          ledgerCloseTime: closeTime,
          navUsd1e14: snap.navUsd1e14,
          navUsdFormatted: snap.navUsdFormatted,
          sharePriceUsd1e14: snap.sharePriceUsd1e14,
          sharePriceUsdFormatted: snap.sharePriceUsdFormatted,
          totalShares: snap.totalSupplyShares,
          capturedAt,
        });
        vaultsCaptured++;
      } catch {
        // Ignore single vault read failure so other vaults still record live state
      }
    }

    this.lastCapturedAt = capturedAt;
    return {
      ledgerSequence: ledgerSeq,
      vaultsCaptured,
      oraclesCaptured: oracles.length,
    };
  }
}
