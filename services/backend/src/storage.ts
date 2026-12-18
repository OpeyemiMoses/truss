import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import type { IndexedTrussEvent } from "./indexer.js";

export type TxLifecycleState =
  | "CREATED"
  | "SIMULATED"
  | "AWAITING_SIGNATURE"
  | "SUBMITTED"
  | "CONFIRMED"
  | "FAILED";

export interface TxLifecycleRecord {
  id: string;
  actionType: string;
  ownerAddress: string;
  vaultContractId: string | null;
  state: TxLifecycleState;
  estimatedFeeStroops: string | null;
  txHash: string | null;
  explorerUrl: string | null;
  ledgerSequence: number | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PersistedNavSnapshot {
  vaultContractId: string;
  ledgerSequence: number;
  ledgerCloseTime: number;
  navUsd1e14: string;
  navUsdFormatted: string;
  sharePriceUsd1e14: string;
  sharePriceUsdFormatted: string;
  totalShares: string;
  capturedAt: string;
}

export interface PersistedOracleSnapshot {
  oracleContractId: string;
  symbol: string;
  oracleTimestamp: number;
  ledgerSequence: number;
  priceRaw: string;
  priceUsd: string;
  decimals: number;
  capturedAt: string;
}

interface LocalStoreFile {
  lastIndexedLedger: number;
  events: Record<string, IndexedTrussEvent>;
  transactions: Record<string, TxLifecycleRecord>;
  navSnapshots: PersistedNavSnapshot[];
  oracleSnapshots: PersistedOracleSnapshot[];
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SQL_DIR = path.resolve(__dirname, "../sql");
const LOCAL_DATA_DIR = path.resolve(__dirname, "../.data");
const LOCAL_STORE_PATH = path.join(LOCAL_DATA_DIR, "truss-testnet-store.json");

/**
 * Dual-mode durable persistence for TRUSS backend:
 *  - Primary: PostgreSQL when DATABASE_URL is reachable (runs idempotent SQL migrations).
 *  - Local fallback: atomic disk JSON store so real Testnet snapshots and tx states survive restarts.
 */
export class TrussStorage {
  private pool: Pool | null = null;
  private mode: "postgres" | "local_durable_json" = "local_durable_json";
  private localData: LocalStoreFile = {
    lastIndexedLedger: 0,
    events: {},
    transactions: {},
    navSnapshots: [],
    oracleSnapshots: [],
  };

  public getMode(): "postgres" | "local_durable_json" {
    return this.mode;
  }

  public async init(databaseUrl?: string): Promise<void> {
    if (databaseUrl && databaseUrl.trim().length > 0) {
      const candidate = new Pool({
        connectionString: databaseUrl,
        connectionTimeoutMillis: 3_000,
      });
      try {
        await candidate.query("SELECT 1");
        const sql1 = fs.readFileSync(path.join(SQL_DIR, "001_init.sql"), "utf8");
        const sql2 = fs.readFileSync(path.join(SQL_DIR, "002_events_and_snapshots.sql"), "utf8");
        await candidate.query(sql1);
        await candidate.query(sql2);
        this.pool = candidate;
        this.mode = "postgres";
        return;
      } catch {
        await candidate.end().catch(() => {});
      }
    }

    // Durable local JSON store fallback
    fs.mkdirSync(LOCAL_DATA_DIR, { recursive: true });
    if (fs.existsSync(LOCAL_STORE_PATH)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(LOCAL_STORE_PATH, "utf8")) as LocalStoreFile;
        this.localData = {
          lastIndexedLedger: parsed.lastIndexedLedger ?? 0,
          events: parsed.events ?? {},
          transactions: parsed.transactions ?? {},
          navSnapshots: parsed.navSnapshots ?? [],
          oracleSnapshots: parsed.oracleSnapshots ?? [],
        };
      } catch {
        // Start clean if local file was corrupted
      }
    }
    this.mode = "local_durable_json";
  }

  private flushLocal(): void {
    fs.mkdirSync(LOCAL_DATA_DIR, { recursive: true });
    const tmp = `${LOCAL_STORE_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.localData, null, 2));
    fs.renameSync(tmp, LOCAL_STORE_PATH);
  }

  public async getLastIndexedLedger(): Promise<number> {
    if (this.pool) {
      const res = await this.pool.query(
        "SELECT last_ledger FROM indexer_checkpoints WHERE service_name = 'soroban_events'"
      );
      return res.rows[0] ? Number(res.rows[0].last_ledger) : 0;
    }
    return this.localData.lastIndexedLedger;
  }

  public async setLastIndexedLedger(ledger: number): Promise<void> {
    if (this.pool) {
      await this.pool.query(
        `INSERT INTO indexer_checkpoints (service_name, last_ledger, updated_at)
         VALUES ('soroban_events', $1, NOW())
         ON CONFLICT (service_name) DO UPDATE SET last_ledger = EXCLUDED.last_ledger, updated_at = NOW()`,
        [ledger]
      );
      return;
    }
    this.localData.lastIndexedLedger = ledger;
    this.flushLocal();
  }

  public async saveEvents(events: IndexedTrussEvent[]): Promise<number> {
    if (events.length === 0) return 0;
    if (this.pool) {
      let inserted = 0;
      for (const ev of events) {
        const res = await this.pool.query(
          `INSERT INTO indexed_events (event_id, ledger_sequence, ledger_closed_at, tx_hash, explorer_url, contract_id, contract_label, topics, payload)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           ON CONFLICT (event_id) DO NOTHING`,
          [
            ev.id,
            ev.ledger,
            ev.ledgerClosedAt,
            ev.txHash,
            ev.explorerUrl,
            ev.contractId,
            ev.contractLabel,
            JSON.stringify(ev.topics),
            JSON.stringify(ev.value),
          ]
        );
        inserted += res.rowCount ?? 0;
      }
      return inserted;
    }

    let inserted = 0;
    for (const ev of events) {
      if (!this.localData.events[ev.id]) {
        this.localData.events[ev.id] = ev;
        inserted++;
      }
    }
    if (inserted > 0) this.flushLocal();
    return inserted;
  }

  public async listEvents(limit: number = 50): Promise<IndexedTrussEvent[]> {
    const capped = Math.max(1, Math.min(200, limit));
    if (this.pool) {
      const res = await this.pool.query(
        `SELECT event_id, ledger_sequence, ledger_closed_at, tx_hash, explorer_url, contract_id, contract_label, topics, payload
         FROM indexed_events ORDER BY ledger_sequence DESC, event_id DESC LIMIT $1`,
        [capped]
      );
      return res.rows.map((r) => ({
        id: String(r.event_id),
        ledger: Number(r.ledger_sequence),
        ledgerClosedAt: String(r.ledger_closed_at),
        txHash: String(r.tx_hash),
        explorerUrl: String(r.explorer_url),
        contractId: String(r.contract_id),
        contractLabel: String(r.contract_label),
        topics: Array.isArray(r.topics) ? r.topics : [],
        value: r.payload,
      }));
    }
    return Object.values(this.localData.events)
      .sort((a, b) => (b.ledger !== a.ledger ? b.ledger - a.ledger : b.id.localeCompare(a.id)))
      .slice(0, capped);
  }

  public async countEvents(): Promise<number> {
    if (this.pool) {
      const res = await this.pool.query("SELECT COUNT(*)::int AS cnt FROM indexed_events");
      return Number(res.rows[0]?.cnt ?? 0);
    }
    return Object.keys(this.localData.events).length;
  }

  public async upsertTxRecord(record: TxLifecycleRecord): Promise<void> {
    if (this.pool) {
      await this.pool.query(
        `INSERT INTO tx_lifecycle_records (id, action_type, owner_address, vault_contract_id, state, estimated_fee_stroops, tx_hash, explorer_url, ledger_sequence, error_message, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         ON CONFLICT (id) DO UPDATE SET
           state = EXCLUDED.state,
           tx_hash = COALESCE(EXCLUDED.tx_hash, tx_lifecycle_records.tx_hash),
           explorer_url = COALESCE(EXCLUDED.explorer_url, tx_lifecycle_records.explorer_url),
           ledger_sequence = COALESCE(EXCLUDED.ledger_sequence, tx_lifecycle_records.ledger_sequence),
           error_message = EXCLUDED.error_message,
           updated_at = EXCLUDED.updated_at`,
        [
          record.id,
          record.actionType,
          record.ownerAddress,
          record.vaultContractId,
          record.state,
          record.estimatedFeeStroops,
          record.txHash,
          record.explorerUrl,
          record.ledgerSequence,
          record.errorMessage,
          record.createdAt,
          record.updatedAt,
        ]
      );
      return;
    }
    this.localData.transactions[record.id] = record;
    this.flushLocal();
  }

  public async getTxRecord(id: string): Promise<TxLifecycleRecord | null> {
    if (this.pool) {
      const res = await this.pool.query("SELECT * FROM tx_lifecycle_records WHERE id = $1", [id]);
      const r = res.rows[0];
      if (!r) return null;
      return {
        id: String(r.id),
        actionType: String(r.action_type),
        ownerAddress: String(r.owner_address),
        vaultContractId: r.vault_contract_id ? String(r.vault_contract_id) : null,
        state: r.state as TxLifecycleState,
        estimatedFeeStroops: r.estimated_fee_stroops ? String(r.estimated_fee_stroops) : null,
        txHash: r.tx_hash ? String(r.tx_hash) : null,
        explorerUrl: r.explorer_url ? String(r.explorer_url) : null,
        ledgerSequence: r.ledger_sequence != null ? Number(r.ledger_sequence) : null,
        errorMessage: r.error_message ? String(r.error_message) : null,
        createdAt: new Date(r.created_at).toISOString(),
        updatedAt: new Date(r.updated_at).toISOString(),
      };
    }
    return this.localData.transactions[id] ?? null;
  }

  public async listTxRecords(owner?: string, limit: number = 50): Promise<TxLifecycleRecord[]> {
    const capped = Math.max(1, Math.min(200, limit));
    if (this.pool) {
      const res = owner
        ? await this.pool.query(
            "SELECT * FROM tx_lifecycle_records WHERE owner_address = $1 ORDER BY created_at DESC LIMIT $2",
            [owner, capped]
          )
        : await this.pool.query(
            "SELECT * FROM tx_lifecycle_records ORDER BY created_at DESC LIMIT $1",
            [capped]
          );
      return res.rows.map((r) => ({
        id: String(r.id),
        actionType: String(r.action_type),
        ownerAddress: String(r.owner_address),
        vaultContractId: r.vault_contract_id ? String(r.vault_contract_id) : null,
        state: r.state as TxLifecycleState,
        estimatedFeeStroops: r.estimated_fee_stroops ? String(r.estimated_fee_stroops) : null,
        txHash: r.tx_hash ? String(r.tx_hash) : null,
        explorerUrl: r.explorer_url ? String(r.explorer_url) : null,
        ledgerSequence: r.ledger_sequence != null ? Number(r.ledger_sequence) : null,
        errorMessage: r.error_message ? String(r.error_message) : null,
        createdAt: new Date(r.created_at).toISOString(),
        updatedAt: new Date(r.updated_at).toISOString(),
      }));
    }
    return Object.values(this.localData.transactions)
      .filter((t) => (!owner ? true : t.ownerAddress === owner))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, capped);
  }

  public async saveNavSnapshot(snap: PersistedNavSnapshot): Promise<void> {
    if (this.pool) {
      await this.pool.query(
        `INSERT INTO live_nav_snapshots (vault_contract_id, ledger_sequence, ledger_close_time, nav_usd_1e14, nav_usd_formatted, share_price_usd_1e14, share_price_usd_formatted, total_shares, captured_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (vault_contract_id, ledger_sequence) DO NOTHING`,
        [
          snap.vaultContractId,
          snap.ledgerSequence,
          snap.ledgerCloseTime,
          snap.navUsd1e14,
          snap.navUsdFormatted,
          snap.sharePriceUsd1e14,
          snap.sharePriceUsdFormatted,
          snap.totalShares,
          snap.capturedAt,
        ]
      );
      return;
    }
    const exists = this.localData.navSnapshots.some(
      (s) =>
        s.vaultContractId === snap.vaultContractId && s.ledgerSequence === snap.ledgerSequence
    );
    if (!exists) {
      this.localData.navSnapshots.push(snap);
      if (this.localData.navSnapshots.length > 5000) {
        this.localData.navSnapshots = this.localData.navSnapshots.slice(-5000);
      }
      this.flushLocal();
    }
  }

  public async listNavSnapshots(
    vaultContractId: string,
    limit: number = 100
  ): Promise<PersistedNavSnapshot[]> {
    const capped = Math.max(1, Math.min(500, limit));
    if (this.pool) {
      const res = await this.pool.query(
        `SELECT * FROM live_nav_snapshots WHERE vault_contract_id = $1 ORDER BY ledger_sequence ASC LIMIT $2`,
        [vaultContractId, capped]
      );
      return res.rows.map((r) => ({
        vaultContractId: String(r.vault_contract_id),
        ledgerSequence: Number(r.ledger_sequence),
        ledgerCloseTime: Number(r.ledger_close_time),
        navUsd1e14: String(r.nav_usd_1e14),
        navUsdFormatted: String(r.nav_usd_formatted),
        sharePriceUsd1e14: String(r.share_price_usd_1e14),
        sharePriceUsdFormatted: String(r.share_price_usd_formatted),
        totalShares: String(r.total_shares),
        capturedAt: new Date(r.captured_at).toISOString(),
      }));
    }
    return this.localData.navSnapshots
      .filter((s) => s.vaultContractId === vaultContractId)
      .sort((a, b) => a.ledgerSequence - b.ledgerSequence)
      .slice(-capped);
  }

  public async saveOracleSnapshot(snap: PersistedOracleSnapshot): Promise<void> {
    if (this.pool) {
      await this.pool.query(
        `INSERT INTO live_oracle_snapshots (oracle_contract_id, symbol, oracle_timestamp, ledger_sequence, price_raw, price_usd, decimals, captured_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (oracle_contract_id, symbol, oracle_timestamp) DO NOTHING`,
        [
          snap.oracleContractId,
          snap.symbol,
          snap.oracleTimestamp,
          snap.ledgerSequence,
          snap.priceRaw,
          snap.priceUsd,
          snap.decimals,
          snap.capturedAt,
        ]
      );
      return;
    }
    const exists = this.localData.oracleSnapshots.some(
      (s) =>
        s.oracleContractId === snap.oracleContractId &&
        s.symbol === snap.symbol &&
        s.oracleTimestamp === snap.oracleTimestamp
    );
    if (!exists) {
      this.localData.oracleSnapshots.push(snap);
      if (this.localData.oracleSnapshots.length > 5000) {
        this.localData.oracleSnapshots = this.localData.oracleSnapshots.slice(-5000);
      }
      this.flushLocal();
    }
  }

  public async listOracleSnapshots(
    symbol: string,
    limit: number = 100
  ): Promise<PersistedOracleSnapshot[]> {
    const capped = Math.max(1, Math.min(500, limit));
    const upper = symbol.toUpperCase();
    if (this.pool) {
      const res = await this.pool.query(
        `SELECT * FROM live_oracle_snapshots WHERE symbol = $1 ORDER BY oracle_timestamp ASC LIMIT $2`,
        [upper, capped]
      );
      return res.rows.map((r) => ({
        oracleContractId: String(r.oracle_contract_id),
        symbol: String(r.symbol),
        oracleTimestamp: Number(r.oracle_timestamp),
        ledgerSequence: Number(r.ledger_sequence),
        priceRaw: String(r.price_raw),
        priceUsd: String(r.price_usd),
        decimals: Number(r.decimals),
        capturedAt: new Date(r.captured_at).toISOString(),
      }));
    }
    return this.localData.oracleSnapshots
      .filter((s) => s.symbol === upper)
      .sort((a, b) => a.oracleTimestamp - b.oracleTimestamp)
      .slice(-capped);
  }

  public async getStats(): Promise<{
    mode: "postgres" | "local_durable_json";
    eventsCount: number;
    navSnapshotsCount: number;
    oracleSnapshotsCount: number;
    txRecordsCount: number;
  }> {
    if (this.pool) {
      const [ev, nav, orc, tx] = await Promise.all([
        this.pool.query("SELECT COUNT(*)::int AS c FROM indexed_events"),
        this.pool.query("SELECT COUNT(*)::int AS c FROM live_nav_snapshots"),
        this.pool.query("SELECT COUNT(*)::int AS c FROM live_oracle_snapshots"),
        this.pool.query("SELECT COUNT(*)::int AS c FROM tx_lifecycle_records"),
      ]);
      return {
        mode: this.mode,
        eventsCount: Number(ev.rows[0]?.c ?? 0),
        navSnapshotsCount: Number(nav.rows[0]?.c ?? 0),
        oracleSnapshotsCount: Number(orc.rows[0]?.c ?? 0),
        txRecordsCount: Number(tx.rows[0]?.c ?? 0),
      };
    }
    return {
      mode: this.mode,
      eventsCount: Object.keys(this.localData.events).length,
      navSnapshotsCount: this.localData.navSnapshots.length,
      oracleSnapshotsCount: this.localData.oracleSnapshots.length,
      txRecordsCount: Object.keys(this.localData.transactions).length,
    };
  }
}
