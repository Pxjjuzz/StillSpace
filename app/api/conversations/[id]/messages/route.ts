import { NextRequest } from "next/server";
import { userIdFromRequest, guestIdFromRequest } from "@/lib/auth/session";
import { ConversationRepository, MessageRepository } from "@/lib/database/repositories";
import { ok, fail } from "@/lib/api";
import { z } from "zod";
import { firstZodError } from "@/lib/api";

type Ctx = { params: { id: string } };
const addSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(8000),
  supportStyle: z.string().max(30).optional(),
  language: z.string().max(10).optional(),
});

export async function GET(req: NextRequest, { params }: Ctx) {
  const userId = userIdFromRequest(req);
  const guestId = userId ? null : guestIdFromRequest(req);
  const conv = ConversationRepository.ownedBy(params.id, userId, guestId);
  if (!conv) return fail("Conversation not found.", 404);
  return ok({ messages: MessageRepository.list(params.id) });
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const userId = userIdFromRequest(req);
  const guestId = userId ? null : guestIdFromRequest(req);
  const conv = ConversationRepository.ownedBy(params.id, userId, guestId);
  if (!conv) return fail("Conversation not found.", 404);
  let body: unknown;
  try { body = await req.json(); } catch { return fail("Invalid body.", 400); }
  const parsed = addSchema.safeParse(body);
  if (!parsed.success) return fail(firstZodError(parsed.error), 422);
  const id = MessageRepository.add(params.id, parsed.data.role, parsed.data.content, (parsed.data.supportStyle as never) || ("listen" as never), parsed.data.language || conv.language);
  return ok({ id }, 201);
}
