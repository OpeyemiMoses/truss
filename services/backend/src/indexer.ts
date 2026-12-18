import { scValToNative } from "@stellar/stellar-sdk";
import { Server } from "@stellar/stellar-sdk/rpc";
import {
  DEFAULT_TESTNET_EXPLORER_BASE_URL,
  DEPLOYED_TRUSS_TESTNET_CONTRACTS,
  buildTestnetExplorerTxUrl,
} from "@truss/stellar";
import type { TrussStorage } from "./storage.js";

export interface IndexedTrussEvent {
  id: string;
  ledger: number;
  ledgerClosedAt: string;
  txHash: string;
  explorerUrl: string;
  contractId: string;
  contractLabel: string;
  topics: string[];
  value: unknown;
}

function serializeBigInts(val: unknown): unknown {
  if (typeof val === "bigint") return val.toString();
  if (Array.isArray(val)) return val.map(serializeBigInts);
  if (val && typeof val === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = serializeBigInts(v);
    }
    return out;
  }
  return val;
}

/**
 * Live Stellar Testnet Soroban Event Indexer backed by TrussStorage
 * (PostgreSQL or local durable store) with idempotent ledger checkpointing.
 */
export class SorobanTestnetEventIndexer {
  private readonly server: Server;
  private readonly storage: TrussStorage;
  private readonly explorerBaseUrl: string;
  private lastPollAt: string | null = null;
  private readonly contractLabels: Map<string, string>;

  constructor(
    rpcUrl: string,
    storage: TrussStorage,
    explorerBaseUrl: string = DEFAULT_TESTNET_EXPLORER_BASE_URL
  ) {
    this.server = new Server(rpcUrl);
    this.storage = storage;
    this.explorerBaseUrl = explorerBaseUrl;
    this.contractLabels = new Map<string, string>([
      [DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussCore, "truss_core"],
      [DEPLOYED_TRUSS_TESTNET_CONTRACTS.trussFactory, "truss_factory"],
      [DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssCdp, "trss_cdp"],
      [DEPLOYED_TRUSS_TESTNET_CONTRACTS.trssToken, "trss_token"],
      [DEPLOYED_TRUSS_TESTNET_CONTRACTS.demoStrategyVault, "tMULTI"],
      [DEPLOYED_TRUSS_TESTNET_CONTRACTS.cdpCollateralVault, "tCDP"],
    ]);
  }

  public async getCheckpoint(): Promise<{
    lastIndexedLedger: number;
    totalEvents: number;
    lastPollAt: string | null;
  }> {
    const [lastIndexedLedger, totalEvents] = await Promise.all([
      this.storage.getLastIndexedLedger(),
      this.storage.countEvents(),
    ]);
    return {
      lastIndexedLedger,
      totalEvents,
      lastPollAt: this.lastPollAt,
    };
  }

  public async getEvents(limit: number = 50): Promise<IndexedTrussEvent[]> {
    return this.storage.listEvents(limit);
  }

  public async pollOnce(lookbackLedgers: number = 2500): Promise<number> {
    const health = await this.server.getHealth();
    const latestLedger = health.latestLedger;
    const oldestLedger = health.oldestLedger ?? Math.max(1, latestLedger - 5000);
    const savedLedger = await this.storage.getLastIndexedLedger();

    const startLedger =
      savedLedger > 0
        ? Math.max(oldestLedger, savedLedger + 1)
        : Math.max(oldestLedger, latestLedger - lookbackLedgers);

    if (startLedger > latestLedger) {
      this.lastPollAt = new Date().toISOString();
      return 0;
    }

    const contractIds = Array.from(this.contractLabels.keys());
    const response = await this.server.getEvents({
      startLedger,
      filters: [
        {
          type: "contract",
          contractIds: contractIds.slice(0, 5),
        },
      ],
      limit: 100,
    });

    const decoded: IndexedTrussEvent[] = [];
    for (const ev of response.events ?? []) {
      const cid = ev.contractId ? ev.contractId.toString() : "unknown";
      const decodedTopics = (ev.topic ?? []).map((t) => {
        try {
          return String(scValToNative(t));
        } catch {
          return "raw_topic";
        }
      });
      let decodedValue: unknown = null;
      try {
        decodedValue = serializeBigInts(scValToNative(ev.value));
      } catch {
        decodedValue = null;
      }

      decoded.push({
        id: ev.id,
        ledger: ev.ledger,
        ledgerClosedAt: ev.ledgerClosedAt,
        txHash: ev.txHash,
        explorerUrl: buildTestnetExplorerTxUrl(ev.txHash, this.explorerBaseUrl),
        contractId: cid,
        contractLabel: this.contractLabels.get(cid) ?? cid,
        topics: decodedTopics,
        value: decodedValue,
      });
    }

    const added = await this.storage.saveEvents(decoded);
    await this.storage.setLastIndexedLedger(latestLedger);
    this.lastPollAt = new Date().toISOString();
    return added;
  }
}
