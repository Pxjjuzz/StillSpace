import { NextRequest } from "next/server";
import { checkinSchema } from "@/lib/validation/schemas";
import { userIdFromRequest, guestIdFromRequest } from "@/lib/auth/session";
import { CheckinRepository, ConversationRepository } from "@/lib/database/repositories";
import { ok, fail, firstZodError } from "@/lib/api";

export async function POST(req: NextRequest) {
  const userId = userIdFromRequest(req);
  const guestId = userId ? null : guestIdFromRequest(req);
  let body: unknown;
  try { body = await req.json(); } catch { return fail("Invalid body.", 400); }
  const parsed = checkinSchema.safeParse(body);
  if (!parsed.success) return fail(firstZodError(parsed.error), 422);
  if (parsed.data.conversationId) {
    const conv = ConversationRepository.ownedBy(parsed.data.conversationId, userId, guestId);
    if (!conv && parsed.data.stage === "end") return fail("Conversation not found for this session.", 404);
    if (!conv) return fail("Conversation not found for this session.", 404);
  }
  // A check-in is an explicit user action; it is stored as its own record.
  const id = CheckinRepository.add(userId, parsed.data.conversationId ?? null, parsed.data.stage, parsed.data.feeling);
  return ok({ id }, 201);
}
