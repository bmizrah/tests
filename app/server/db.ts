import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export const DATA_DIR = resolve(process.env.DATA_DIR ?? join(process.cwd(), 'data'))
mkdirSync(DATA_DIR, { recursive: true })

export const db = new DatabaseSync(join(DATA_DIR, 'family.db'))

db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS products (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    manufacturer TEXT NOT NULL DEFAULT '',
    price REAL NOT NULL,
    unit TEXT NOT NULL DEFAULT '',
    weighted INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS promos (
    code TEXT NOT NULL,
    promo_id TEXT NOT NULL,
    description TEXT NOT NULL,
    min_qty REAL NOT NULL,
    total REAL NOT NULL,
    ends TEXT NOT NULL,
    PRIMARY KEY (code, promo_id)
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    created INTEGER NOT NULL,
    last_seen INTEGER NOT NULL,
    parent_id TEXT,
    parent_until INTEGER
  );
`)

// Added later: which child this device signed in as (children with a code).
try { db.exec('ALTER TABLE sessions ADD COLUMN member_id TEXT') } catch { /* already there */ }

const getStmt = db.prepare('SELECT value FROM kv WHERE key = ?')
const setStmt = db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')

export function kvGet<T>(key: string): T | undefined {
  const row = getStmt.get(key) as { value: string } | undefined
  return row ? (JSON.parse(row.value) as T) : undefined
}

export function kvSet(key: string, value: unknown) {
  setStmt.run(key, JSON.stringify(value))
}
