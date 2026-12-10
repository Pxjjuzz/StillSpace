import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import fs from "fs";
import os from "os";
import path from "path";
import * as schema from "./schema";

declare global { var __ssDb: Database.Database | undefined; var __ssDrizzle: BetterSQLite3Database<typeof schema> | undefined; }

function resolveDbPath(): string {
  const url = process.env.DATABASE_URL || "file:./data/wellness.db";
  const cleaned = url.replace(/^file:/, "").replace(/^\.\//, "");
  if (path.isAbsolute(cleaned)) return cleaned;
  // Vercel/serverless filesystems are read-only except /tmp. Use the OS temp
  // dir there so the app runs; note SQLite data on Vercel is EPHEMERAL
  // (per-instance /tmp) — use Supabase mode for persistent hosted data.
  if (process.env.VERCEL || process.env.VERCEL_ENV) {
    return path.join(os.tmpdir(), "stillspace", path.basename(cleaned) || "wellness.db");
  }
  return path.join(process.cwd(), cleaned);
}

function initSql(): string {
  // Prefer the reviewed migration file; fall back to embedded copy if bundling drops it.
  try {
    const p = path.join(process.cwd(), "lib/database/migrations/001_init.sql");
    if (fs.existsSync(p)) return fs.readFileSync(p, "utf8");
  } catch { /* fall through */ }
  return EMBEDDED;
}

const EMBEDDED = `
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS profiles (id TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE, display_name TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT 'personal', preferred_language TEXT NOT NULL DEFAULT 'en', preferred_support_style TEXT NOT NULL DEFAULT 'listen', theme TEXT NOT NULL DEFAULT 'system', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS conversations (id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id) ON DELETE CASCADE, guest_id TEXT, title TEXT NOT NULL DEFAULT 'Conversation', support_style TEXT NOT NULL DEFAULT 'listen', language TEXT NOT NULL DEFAULT 'en', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, ended_at TEXT);
CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE, role TEXT NOT NULL, content TEXT NOT NULL, support_style TEXT NOT NULL DEFAULT 'listen', language TEXT NOT NULL DEFAULT 'en', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS checkins (id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id) ON DELETE CASCADE, conversation_id TEXT REFERENCES conversations(id) ON DELETE SET NULL, stage TEXT NOT NULL, feeling TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS feedback (id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id) ON DELETE CASCADE, conversation_id TEXT REFERENCES conversations(id) ON DELETE SET NULL, helpfulness TEXT, optional_comment TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS preferences (id TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE, save_chat_history INTEGER NOT NULL DEFAULT 0, voice_enabled INTEGER NOT NULL DEFAULT 1, automatic_voice_playback INTEGER NOT NULL DEFAULT 0, voice_speed REAL NOT NULL DEFAULT 1, theme TEXT NOT NULL DEFAULT 'system', reduced_motion INTEGER NOT NULL DEFAULT 0, data_retention_preference TEXT NOT NULL DEFAULT 'until_deleted', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS consents (id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id) ON DELETE CASCADE, guest_id TEXT, consent_type TEXT NOT NULL, consent_version TEXT NOT NULL DEFAULT '1.0', granted_at TEXT NOT NULL, revoked_at TEXT);
CREATE INDEX IF NOT EXISTS conv_user_idx ON conversations(user_id);
CREATE INDEX IF NOT EXISTS conv_guest_idx ON conversations(guest_id);
CREATE INDEX IF NOT EXISTS msg_conv_idx ON messages(conversation_id);
CREATE INDEX IF NOT EXISTS consents_user_idx ON consents(user_id);
`;

export function getRawDb(): Database.Database {
  if (globalThis.__ssDb) return globalThis.__ssDb;
  const file = resolveDbPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(initSql());
  globalThis.__ssDb = db;
  return db;
}

export function getDb(): BetterSQLite3Database<typeof schema> {
  if (globalThis.__ssDrizzle) return globalThis.__ssDrizzle;
  const drizzleDb = drizzle(getRawDb(), { schema });
  globalThis.__ssDrizzle = drizzleDb;
  return drizzleDb;
}

export function databaseMode(): "local" | "supabase" {
  return process.env.DATABASE_MODE === "supabase" ? "supabase" : "local";
}
