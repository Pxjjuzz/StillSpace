import { NextRequest } from "next/server";
import { ok } from "@/lib/api";
import { databaseMode, getRawDb } from "@/lib/database/db";
import { demoAllowed } from "@/lib/ai/providers";

export async function GET(_req: NextRequest) {
  let dbOk = false;
  try { getRawDb().prepare("SELECT 1").get(); dbOk = true; } catch { dbOk = false; }
  const providerEnv = (process.env.AI_PROVIDER || "none").toLowerCase();
  const providerConfigured =
    (providerEnv === "gemini" && !!process.env.GEMINI_API_KEY) ||
    (providerEnv === "openai" && !!process.env.OPENAI_API_KEY) ||
    providerEnv === "ollama" || providerEnv === "demo";
  return ok({
    app: "StillSpace", status: dbOk ? "ok" : "db_error",
    database: { mode: databaseMode(), ok: dbOk, kind: databaseMode() === "local" ? "sqlite" : "supabase" },
    ai: { provider: providerEnv, configured: providerConfigured, demoAllowed: demoAllowed() },
  });
}
