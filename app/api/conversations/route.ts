import { NextRequest } from "next/server";
import { createConversationSchema } from "@/lib/validation/schemas";
import { userIdFromRequest, guestIdFromRequest } from "@/lib/auth/session";
import { ConversationRepository, PreferencesRepository } from "@/lib/database/repositories";
import { ConsentRepository } from "@/lib/database/repositories";
import { ok, fail, firstZodError } from "@/lib/api";

export async function GET(req: NextRequest) {
  const userId = userIdFromRequest(req);
  const guestId = userId ? null : guestIdFromRequest(req);
  const rows = ConversationRepository.listFor(userId, guestId, true);
  // For guests only saved conversations exist as rows; for users list owned rows.
  return ok({ conversations: rows });
}

export async function POST(req: NextRequest) {
  const userId = userIdFromRequest(req);
  const guestId = userId ? null : guestIdFromRequest(req);
  let body: unknown = {};
  try { body = await req.json(); } catch { /* empty ok */ }
  const parsed = createConversationSchema.safeParse(body);
  if (!parsed.success) return fail(firstZodError(parsed.error), 422);
  // Guest conversations persist only with explicit save consent (or an explicit save request here).
  const saveRequested = (body as { saveHistory?: boolean })?.saveHistory === true;
  if (!userId && !saveRequested && !ConsentRepository.hasActive(null, guestId, "save_conversation_history")) {
    return fail("Guest conversations are temporary by default. Enable saving to store this conversation.", 403, "guest_temporary");
  }
  if (userId) {
    const prefs = PreferencesRepository.ensure(userId);
    if (!prefs.saveChatHistory && !saveRequested) return fail("Conversation saving is off. Turn it on in Settings to save conversations.", 403, "saving_off");
  }
  const row = ConversationRepository.create({ userId, guestId, title: parsed.data.title, supportStyle: parsed.data.supportStyle, language: parsed.data.language });
  return ok({ conversation: row }, 201);
}

export async function DELETE(req: NextRequest) {
  const userId = userIdFromRequest(req);
  const guestId = userId ? null : guestIdFromRequest(req);
  ConversationRepository.deleteAllFor(userId, guestId);
  return ok({ deleted: true });
}
