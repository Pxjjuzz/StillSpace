import { NextRequest } from "next/server";
import { feedbackSchema } from "@/lib/validation/schemas";
import { userIdFromRequest, guestIdFromRequest } from "@/lib/auth/session";
import { FeedbackRepository, ConversationRepository } from "@/lib/database/repositories";
import { ok, fail, firstZodError } from "@/lib/api";

export async function POST(req: NextRequest) {
  const userId = userIdFromRequest(req);
  const guestId = userId ? null : guestIdFromRequest(req);
  let body: unknown;
  try { body = await req.json(); } catch { return fail("Invalid body.", 400); }
  const parsed = feedbackSchema.safeParse(body);
  if (!parsed.success) return fail(firstZodError(parsed.error), 422);
  if (parsed.data.conversationId) {
    const conv = ConversationRepository.ownedBy(parsed.data.conversationId, userId, guestId);
    if (!conv) return fail("Conversation not found for this session.", 404);
  }
  const id = FeedbackRepository.add(userId, parsed.data.conversationId ?? null, parsed.data.helpfulness ?? null, parsed.data.comment ?? null);
  return ok({ id }, 201);
}
