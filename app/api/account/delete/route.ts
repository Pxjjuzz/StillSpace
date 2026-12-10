import { NextRequest } from "next/server";
import { userIdFromRequest, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth/session";
import { UserRepository } from "@/lib/database/repositories";
import { ok, fail } from "@/lib/api";

async function handle(req: NextRequest) {
  const userId = userIdFromRequest(req);
  if (!userId) return fail("Please log in.", 401);
  UserRepository.deleteById(userId); // cascades profile, conversations, messages, prefs, consents
  const res = ok({ deleted: true });
  res.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(req), maxAge: 0 });
  return res;
}
export async function POST(req: NextRequest) { return handle(req); }
export async function DELETE(req: NextRequest) { return handle(req); }
