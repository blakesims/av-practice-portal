// SQLite storage (node:sqlite, built into Node 24: no native build step). One file: app/data/avpp.sqlite.
// Stores results and summaries, never transcripts (PRD §6.4, §8).
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS sessions (
  id            INTEGER PRIMARY KEY,
  code          TEXT NOT NULL,
  config        TEXT NOT NULL,          -- JSON SessionConfig
  origin        TEXT NOT NULL,          -- page | chat
  status        TEXT NOT NULL,          -- waiting | live | done | expired
  practice_code TEXT,                   -- M2
  created_at    TEXT NOT NULL,
  started_at    TEXT,
  ended_at      TEXT,
  brief_tokens  INTEGER,
  client        TEXT,                   -- user agent of the start_session call
  results       TEXT                    -- JSON end_session results
);
CREATE UNIQUE INDEX IF NOT EXISTS sessions_active_code ON sessions(code) WHERE status IN ('waiting','live');
CREATE INDEX IF NOT EXISTS sessions_code ON sessions(code, created_at);

CREATE TABLE IF NOT EXISTS reps (
  id INTEGER PRIMARY KEY, session_id INTEGER NOT NULL REFERENCES sessions(id),
  rep INTEGER NOT NULL, objection TEXT, section TEXT, move TEXT NOT NULL, verdict TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL
);

-- Per-session breakdowns, for progress stats (M2).
CREATE TABLE IF NOT EXISTS session_steps (
  session_id INTEGER NOT NULL REFERENCES sessions(id), step_id TEXT NOT NULL, step_n INTEGER NOT NULL,
  status TEXT NOT NULL, note TEXT
);
CREATE TABLE IF NOT EXISTS session_principles (
  session_id INTEGER NOT NULL REFERENCES sessions(id), principle TEXT NOT NULL, example TEXT
);
CREATE TABLE IF NOT EXISTS session_objections (
  session_id INTEGER NOT NULL REFERENCES sessions(id), objection TEXT NOT NULL, move TEXT, verdict TEXT
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY, t TEXT NOT NULL, type TEXT NOT NULL, session_id INTEGER, data TEXT
);
CREATE INDEX IF NOT EXISTS events_t ON events(t);

-- Volunteer feedback. Write-only from the web; read with npm run feedback:export.
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY, t TEXT NOT NULL, category TEXT NOT NULL, text TEXT NOT NULL, contact TEXT,
  session_code TEXT, page TEXT, ua TEXT, ip_hash TEXT, triaged INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

export type DB = DatabaseSync;

export function openDb(file: string): DB {
  if (file !== ":memory:") {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const existed = fs.existsSync(file);
    const db = new DatabaseSync(file);
    if (!existed) fs.chmodSync(file, 0o600);
    return init(db);
  }
  return init(new DatabaseSync(":memory:"));
}

function init(db: DB): DB {
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;");
  db.exec(SCHEMA);
  // Migrations for databases created by an earlier version.
  const repCols = (db.prepare("PRAGMA table_info(reps)").all() as { name: string }[]).map((c) => c.name);
  if (!repCols.includes("objection")) db.exec("ALTER TABLE reps ADD COLUMN objection TEXT");
  if (!repCols.includes("section")) db.exec("ALTER TABLE reps ADD COLUMN section TEXT");
  return db;
}

export function metaGet(db: DB, key: string): string | undefined {
  return (db.prepare("SELECT value FROM meta WHERE key = ?").get(key) as { value: string } | undefined)?.value;
}
export function metaSet(db: DB, key: string, value: string) {
  db.prepare("INSERT INTO meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
}
