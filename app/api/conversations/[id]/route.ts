import { NextRequest } from "next/server";
import { updateConversationSchema } from "@/lib/validation/schemas";
import { userIdFromRequest, guestIdFromRequest } from "@/lib/auth/session";
import { ConversationRepository, MessageRepository } from "@/lib/database/repositories";
import { ok, fail, firstZodError } from "@/lib/api";

type Ctx = { params: { id: string } };

export async function GET(req: NextRequest, { params }: Ctx) {
  const userId = userIdFromRequest(req);
  const guestId = userId ? null : guestIdFromRequest(req);
  const conv = ConversationRepository.ownedBy(params.id, userId, guestId);
  if (!conv) return fail("Conversation not found.", 404);
  return ok({ conversation: conv, messages: MessageRepository.list(params.id) });
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const userId = userIdFromRequest(req);
  const guestId = userId ? null : guestIdFromRequest(req);
  const conv = ConversationRepository.ownedBy(params.id, userId, guestId);
  if (!conv) return fail("Conversation not found.", 404);
  let body: unknown;
  try { body = await req.json(); } catch { return fail("Invalid request body.", 400); }
  const parsed = updateConversationSchema.safeParse(body);
  if (!parsed.success) return fail(firstZodError(parsed.error), 422);
  const d = parsed.data;
  const row = ConversationRepository.update(params.id, {
    title: d.title, supportStyle: d.supportStyle as never, language: d.language,
    endedAt: d.ended ? new Date().toISOString() : undefined,
  });
  return ok({ conversation: row });
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const userId = userIdFromRequest(req);
  const guestId = userId ? null : guestIdFromRequest(req);
  const conv = ConversationRepository.ownedBy(params.id, userId, guestId);
  if (!conv) return fail("Conversation not found.", 404);
  ConversationRepository.deleteById(params.id);
  return ok({ deleted: true });
}
