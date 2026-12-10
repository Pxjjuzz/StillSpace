import { createHmac, timingSafeEqual, randomUUID } from "crypto";
import type { NextRequest } from "next/server";

export const SESSION_COOKIE = "ss_session";
const MAX_AGE_S = 60 * 60 * 24 * 30;

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be set (min 16 chars) in production.");
  return "stillspace-dev-secret-change-me-in-production";
}
function sign(payload: string): string { return createHmac("sha256", secret()).update(payload).digest("base64url"); }

export function createSessionToken(userId: string): string {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE_S;
  const payload = Buffer.from(`${userId}.${exp}`).toString("base64url");
  return `${payload}.${sign(payload)}`;
}
export function verifySessionToken(token: string | undefined | null): string | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload);
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  let decoded: string;
  try { decoded = Buffer.from(payload, "base64url").toString("utf8"); } catch { return null; }
  const [userId, expStr] = decoded.split(".");
  if (!userId || !expStr) return null;
  if (parseInt(expStr, 10) < Math.floor(Date.now() / 1000)) return null;
  return userId;
}
export function sessionCookieOptions(req?: Request) {
  // Secure cookies are refused by clients over plain http://localhost in
  // local production runs; browsers treat localhost as trustworthy, but
  // other clients may not. Keep Secure everywhere except loopback hosts.
  let secure = process.env.NODE_ENV === "production";
  if (process.env.COOKIE_SECURE === "true") secure = true;
  if (process.env.COOKIE_SECURE === "false") secure = false;
  else if (req) {
    const host = (req.headers.get("host") || "").toLowerCase();
    const proto = req.headers.get("x-forwarded-proto") || "";
    if (proto === "http" && !/^(localhost|127\.0\.0\.1|\[::1\])[:/]/i.test(host)) secure = true;
    if (/^(localhost|127\.0\.0\.1|\[::1\])([:/]|$)/i.test(host)) secure = false;
  }
  return { httpOnly: true, sameSite: "lax" as const, path: "/", maxAge: MAX_AGE_S, secure };
}
export function userIdFromRequest(req: NextRequest): string | null {
  return verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
}
/** Guest identity: a client-generated UUID stored in localStorage, sent as x-guest-id (validated as UUID). */
export function guestIdFromRequest(req: NextRequest): string | null {
  const g = req.headers.get("x-guest-id") || req.nextUrl.searchParams.get("guestId");
  if (!g) return null;
  // Accept UUID shape only.
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(g) ? g : null;
}
export function newGuestId(): string { return randomUUID(); }
