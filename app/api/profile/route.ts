import { NextRequest } from "next/server";
import { profileSchema } from "@/lib/validation/schemas";
import { userIdFromRequest } from "@/lib/auth/session";
import { ProfileRepository } from "@/lib/database/repositories";
import { ok, fail, firstZodError } from "@/lib/api";

export async function GET(req: NextRequest) {
  const userId = userIdFromRequest(req);
  if (!userId) return fail("Please log in to view your profile.", 401);
  return ok({ profile: ProfileRepository.ensure(userId) });
}
export async function PATCH(req: NextRequest) {
  const userId = userIdFromRequest(req);
  if (!userId) return fail("Please log in to update your profile.", 401);
  let body: unknown;
  try { body = await req.json(); } catch { return fail("Invalid body.", 400); }
  const parsed = profileSchema.safeParse(body);
  if (!parsed.success) return fail(firstZodError(parsed.error), 422);
  const d = parsed.data;
  return ok({ profile: ProfileRepository.update(userId, { displayName: d.displayName, category: d.category as never, preferredLanguage: d.preferredLanguage, preferredSupportStyle: d.preferredSupportStyle as never, theme: d.theme }) });
}
