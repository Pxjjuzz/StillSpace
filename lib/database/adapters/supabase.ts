import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * OPTIONAL Supabase adapter. Only constructed when DATABASE_MODE=supabase.
 * Local mode never imports this into a request-serving path that connects,
 * and never uses service-role keys for ordinary user operations.
 * Full setup: see supabasesetup.txt. Schema: supabase/schema.sql.
 */
let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  if (!client) client = createClient(url, key, { auth: { persistSession: false } });
  return client;
}

export const SupabaseAdapter = {
  mode: "supabase" as const,
  /** Profiles are RLS-protected: a user can only read/update their own row. */
  async getProfile(userId: string) {
    const sb = getSupabaseClient(); if (!sb) throw new Error("Supabase is not configured (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).");
    const { data, error } = await sb.from("profiles").select("*").eq("user_id", userId).single();
    if (error) throw new Error("Could not load profile from Supabase.");
    return data;
  },
  async listConversations(userId: string) {
    const sb = getSupabaseClient(); if (!sb) throw new Error("Supabase is not configured.");
    const { data, error } = await sb.from("conversations").select("*").eq("user_id", userId).order("updated_at", { ascending: false });
    if (error) throw new Error("Could not load conversations from Supabase.");
    return data;
  },
  async listMessages(conversationId: string) {
    const sb = getSupabaseClient(); if (!sb) throw new Error("Supabase is not configured.");
    const { data, error } = await sb.from("messages").select("*").eq("conversation_id", conversationId).order("created_at", { ascending: true });
    if (error) throw new Error("Could not load messages from Supabase.");
    return data;
  },
};
