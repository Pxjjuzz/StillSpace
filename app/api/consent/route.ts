import { NextRequest } from "next/server";
import { consentSchema } from "@/lib/validation/schemas";
import { userIdFromRequest, guestIdFromRequest } from "@/lib/auth/session";
import { ConsentRepository } from "@/lib/database/repositories";
import { ok, fail, firstZodError } from "@/lib/api";

export async function GET(req: NextRequest) {
  const userId = userIdFromRequest(req);
  const guestId = userId ? null : guestIdFromRequest(req);
  return ok({ consents: ConsentRepository.listFor(userId, guestId) });
}
export async function POST(req: NextRequest) {
  const userId = userIdFromRequest(req);
  const guestId = userId ? null : guestIdFromRequest(req);
  let body: unknown;
  try { body = await req.json(); } catch { return fail("Invalid body.", 400); }
  const parsed = consentSchema.safeParse(body);
  if (!parsed.success) return fail(firstZodError(parsed.error), 422);
  if (parsed.data.granted) ConsentRepository.grant(userId, guestId, parsed.data.consentType, parsed.data.version);
  else ConsentRepository.revoke(userId, guestId, parsed.data.consentType);
  return ok({ consents: ConsentRepository.listFor(userId, guestId) });
}
