import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { registerSchema, rateLimit, clientIp } from "@/lib/validation/schemas";
import { UserRepository, ProfileRepository, PreferencesRepository } from "@/lib/database/repositories";
import { createSessionToken, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth/session";
import { ok, fail, firstZodError, safeLog } from "@/lib/api";

export async function POST(req: NextRequest) {
  if (!rateLimit(`register:${clientIp(req)}`, 10, 60_000)) return fail("Too many attempts. Please wait a moment and try again.", 429);
  let body: unknown;
  try { body = await req.json(); } catch { return fail("Invalid request body.", 400); }
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) return fail(firstZodError(parsed.error), 422);
  const { name, email, password } = parsed.data;
  if (UserRepository.byEmail(email)) return fail("An account with this email already exists.", 409, "email_taken");
  try {
    const hash = await bcrypt.hash(password, 12);
    const user = UserRepository.create(email, hash);
    ProfileRepository.ensure(user.id, name);
    PreferencesRepository.ensure(user.id);
    const res = ok({ user: { id: user.id, email: user.email }, profile: ProfileRepository.ensure(user.id, name) }, 201);
    res.cookies.set(SESSION_COOKIE, createSessionToken(user.id), sessionCookieOptions(req));
    return res;
  } catch (e) {
    safeLog("register_failed", { route: "auth/register" });
    return fail("Could not create your account right now.", 500);
  }
}
