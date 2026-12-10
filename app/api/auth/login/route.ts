import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { loginSchema, rateLimit, clientIp } from "@/lib/validation/schemas";
import { UserRepository, ProfileRepository, PreferencesRepository } from "@/lib/database/repositories";
import { createSessionToken, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth/session";
import { ok, fail, firstZodError } from "@/lib/api";

export async function POST(req: NextRequest) {
  if (!rateLimit(`login:${clientIp(req)}`, 15, 60_000)) return fail("Too many attempts. Please wait a moment and try again.", 429);
  let body: unknown;
  try { body = await req.json(); } catch { return fail("Invalid request body.", 400); }
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) return fail(firstZodError(parsed.error), 422);
  const user = UserRepository.byEmail(parsed.data.email);
  const valid = user ? await bcrypt.compare(parsed.data.password, user.passwordHash) : false;
  if (!user || !valid) return fail("Email or password is incorrect.", 401, "invalid_credentials");
  const profile = ProfileRepository.ensure(user.id);
  const prefs = PreferencesRepository.ensure(user.id);
  const res = ok({ user: { id: user.id, email: user.email }, profile, preferences: prefs });
  res.cookies.set(SESSION_COOKIE, createSessionToken(user.id), sessionCookieOptions(req));
  return res;
}
