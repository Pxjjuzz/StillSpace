import { NextRequest } from "next/server";
import { z } from "zod";
import { userIdFromRequest } from "@/lib/auth/session";
import { ConversationRepository } from "@/lib/database/repositories";
import { ConsentRepository } from "@/lib/database/repositories";
import { getDb } from "@/lib/database/db";
import * as s from "@/lib/database/schema";
import { eq, and } from "drizzle-orm";
import { ok, fail, firstZodError } from "@/lib/api";

const schema = z.object({
  guestId: z.string().min(1).max(100),
  conversationIds: z.array(z.string().uuid()).max(50),
  explicitConsent: z.literal(true),
});

/** Transfer guest conversations to a signed-in account — only with explicit, recorded consent. Never automatic. */
export async function POST(req: NextRequest) {
  const userId = userIdFromRequest(req);
  if (!userId) return fail("Please log in first.", 401);
  let body: unknown;
  try { body = await req.json(); } catch { return fail("Invalid body.", 400); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return fail(firstZodError(parsed.error), 422);
  const { guestId, conversationIds } = parsed.data;
  ConsentRepository.grant(userId, guestId, "guest_transfer");
  let transferred = 0;
  for (const id of conversationIds) {
    const conv = ConversationRepository.ownedBy(id, null, guestId);
    if (!conv) continue;
    getDb().update(s.conversations).set({ userId, guestId: null }).where(and(eq(s.conversations.id, id), eq(s.conversations.guestId, guestId))).run();
    transferred++;
  }
  return ok({ transferred });
}
