import { eq, and, desc, asc, isNull, or } from "drizzle-orm";
import { getDb, getRawDb } from "./db";
import * as s from "./schema";
import { uuid, nowIso, type Category, type SupportStyle } from "../core";

/** Repository layer: application features never touch SQL directly.
 *  A Supabase adapter (adapters/supabase.ts) can satisfy the same surface in cloud mode. */

export const UserRepository = {
  byEmail(email: string) { return getDb().select().from(s.users).where(eq(s.users.email, email.toLowerCase())).get(); },
  byId(id: string) { return getDb().select().from(s.users).where(eq(s.users.id, id)).get(); },
  create(email: string, passwordHash: string) {
    const id = uuid(), now = nowIso();
    getDb().insert(s.users).values({ id, email: email.toLowerCase(), passwordHash, createdAt: now, updatedAt: now }).run();
    return { id, email: email.toLowerCase(), createdAt: now };
  },
  deleteById(id: string) { getDb().delete(s.users).where(eq(s.users.id, id)).run(); },
};

export const ProfileRepository = {
  ensure(userId: string, displayName = "") {
    const db = getDb();
    let row = db.select().from(s.profiles).where(eq(s.profiles.userId, userId)).get();
    if (!row) {
      const now = nowIso();
      db.insert(s.profiles).values({ id: uuid(), userId, displayName, category: "personal", preferredLanguage: "en", preferredSupportStyle: "listen", theme: "system", createdAt: now, updatedAt: now }).run();
      row = db.select().from(s.profiles).where(eq(s.profiles.userId, userId)).get();
    }
    return row!;
  },
  update(userId: string, patch: Partial<{ displayName: string; category: Category; preferredLanguage: string; preferredSupportStyle: SupportStyle; theme: string }>) {
    this.ensure(userId);
    getDb().update(s.profiles).set({ ...patch, updatedAt: nowIso() }).where(eq(s.profiles.userId, userId)).run();
    return this.ensure(userId);
  },
};

export const PreferencesRepository = {
  ensure(userId: string) {
    const db = getDb();
    let row = db.select().from(s.preferences).where(eq(s.preferences.userId, userId)).get();
    if (!row) {
      const now = nowIso();
      db.insert(s.preferences).values({ id: uuid(), userId, saveChatHistory: 0, voiceEnabled: 1, automaticVoicePlayback: 0, voiceSpeed: 1, theme: "system", reducedMotion: 0, dataRetentionPreference: "until_deleted", createdAt: now, updatedAt: now }).run();
      row = db.select().from(s.preferences).where(eq(s.preferences.userId, userId)).get();
    }
    return row!;
  },
  update(userId: string, patch: Record<string, unknown>) {
    this.ensure(userId);
    getDb().update(s.preferences).set({ ...patch, updatedAt: nowIso() } as never).where(eq(s.preferences.userId, userId)).run();
    return this.ensure(userId);
  },
};

export const ConversationRepository = {
  create(opts: { userId?: string | null; guestId?: string | null; title?: string; supportStyle: SupportStyle; language: string }) {
    const id = uuid(), now = nowIso();
    getDb().insert(s.conversations).values({ id, userId: opts.userId ?? null, guestId: opts.guestId ?? null, title: opts.title || "Conversation", supportStyle: opts.supportStyle, language: opts.language, createdAt: now, updatedAt: now }).run();
    return this.byId(id)!;
  },
  byId(id: string) { return getDb().select().from(s.conversations).where(eq(s.conversations.id, id)).get(); },
  ownedBy(id: string, userId: string | null, guestId: string | null) {
    const c = this.byId(id); if (!c) return undefined;
    if (userId && c.userId === userId) return c;
    if (guestId && c.guestId === guestId) return c;
    return undefined;
  },
  listFor(userId: string | null, guestId: string | null, onlySaved: boolean) {
    const db = getDb();
    let rows: (typeof s.conversations.$inferSelect)[];
    if (userId) rows = db.select().from(s.conversations).where(eq(s.conversations.userId, userId)).orderBy(desc(s.conversations.updatedAt)).all();
    else if (guestId) rows = db.select().from(s.conversations).where(eq(s.conversations.guestId, guestId)).orderBy(desc(s.conversations.updatedAt)).all();
    else return [];
    // Guest rows only exist when saved; for users, list all owned (messages gated separately).
    return onlySaved ? rows.filter((r) => r.userId || r.guestId) : rows;
  },
  update(id: string, patch: Partial<{ title: string; supportStyle: SupportStyle; language: string; endedAt: string | null }>) {
    getDb().update(s.conversations).set({ ...patch, updatedAt: nowIso() }).where(eq(s.conversations.id, id)).run();
    return this.byId(id);
  },
  deleteById(id: string) { getDb().delete(s.conversations).where(eq(s.conversations.id, id)).run(); },
  deleteAllFor(userId: string | null, guestId: string | null) {
    const db = getDb();
    if (userId) db.delete(s.conversations).where(eq(s.conversations.userId, userId)).run();
    else if (guestId) db.delete(s.conversations).where(eq(s.conversations.guestId, guestId)).run();
  },
};

export const MessageRepository = {
  // Only called when conversation-history saving is enabled for that owner.
  add(conversationId: string, role: string, content: string, supportStyle: SupportStyle, language: string) {
    const id = uuid(), now = nowIso();
    getDb().insert(s.messages).values({ id, conversationId, role, content, supportStyle, language, createdAt: now }).run();
    getDb().update(s.conversations).set({ updatedAt: now }).where(eq(s.conversations.id, conversationId)).run();
    return id;
  },
  list(conversationId: string) {
    return getDb().select().from(s.messages).where(eq(s.messages.conversationId, conversationId)).orderBy(asc(s.messages.createdAt)).all();
  },
};

export const FeedbackRepository = {
  add(userId: string | null, conversationId: string | null, helpfulness: string | null, comment: string | null) {
    const id = uuid();
    getDb().insert(s.feedback).values({ id, userId, conversationId, helpfulness, optionalComment: comment, createdAt: nowIso() }).run();
    return id;
  },
  listForUser(userId: string) { return getDb().select().from(s.feedback).where(eq(s.feedback.userId, userId)).all(); },
};

export const CheckinRepository = {
  add(userId: string | null, conversationId: string | null, stage: string, feeling: string) {
    const id = uuid();
    getDb().insert(s.checkins).values({ id, userId, conversationId, stage, feeling, createdAt: nowIso() }).run();
    return id;
  },
  listForUser(userId: string) { return getDb().select().from(s.checkins).where(eq(s.checkins.userId, userId)).all(); },
};

export const ConsentRepository = {
  grant(userId: string | null, guestId: string | null, type: string, version = "1.0") {
    const id = uuid();
    getDb().insert(s.consents).values({ id, userId, guestId, consentType: type, consentVersion: version, grantedAt: nowIso() }).run();
    return id;
  },
  revoke(userId: string | null, guestId: string | null, type: string) {
    const db = getDb();
    const where = userId ? and(eq(s.consents.userId, userId), eq(s.consents.consentType, type), isNull(s.consents.revokedAt))
      : and(eq(s.consents.guestId, guestId ?? ""), eq(s.consents.consentType, type), isNull(s.consents.revokedAt));
    db.update(s.consents).set({ revokedAt: nowIso() }).where(where).run();
  },
  listFor(userId: string | null, guestId: string | null) {
    const db = getDb();
    if (userId) return db.select().from(s.consents).where(eq(s.consents.userId, userId)).orderBy(desc(s.consents.grantedAt)).all();
    if (guestId) return db.select().from(s.consents).where(eq(s.consents.guestId, guestId)).all();
    return [];
  },
  hasActive(userId: string | null, guestId: string | null, type: string) {
    const rows = this.listFor(userId, guestId);
    return rows.some((r) => r.consentType === type && !r.revokedAt);
  },
};

/** Full personal-data export / erasure helpers (used by /api/data/export and /api/account/delete). */
export function exportUserData(userId: string) {
  const raw = getRawDb();
  const profile = ProfileRepository.ensure(userId);
  const prefs = PreferencesRepository.ensure(userId);
  const convs = ConversationRepository.listFor(userId, null, false);
  const conversations = convs.map((c) => ({ ...c, messages: MessageRepository.list(c.id) }));
  const checkins = CheckinRepository.listForUser(userId);
  const feedback = FeedbackRepository.listForUser(userId);
  const consents = ConsentRepository.listFor(userId, null);
  return { exported_at: nowIso(), profile, preferences: prefs, conversations, checkins, feedback, consents, note: "Messages are included only because conversation-history saving was enabled. Inferred mental-health classifications are never stored and therefore never exported." };
}
export { and as _and, or as _or };
