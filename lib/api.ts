import { NextResponse } from "next/server";

export function ok(data: unknown, status = 200) { return NextResponse.json({ ok: true, data }, { status }); }
export function fail(message: string, status = 400, code?: string) {
  return NextResponse.json({ ok: false, error: message, code }, { status });
}
/** Log without ever logging message contents, passwords, tokens, or emails. */
export function safeLog(event: string, meta: Record<string, unknown> = {}) {
  const allowed: Record<string, unknown> = {};
  for (const k of ["route", "status", "provider", "hasUser", "hasGuest", "level"]) if (k in meta) allowed[k] = meta[k];
  console.error(`[stillspace] ${event}`, allowed);
}
export function firstZodError(e: { issues: { message: string; path: (string | number)[] }[] }): string {
  const issue = e.issues[0];
  if (!issue) return "Invalid input.";
  return issue.message;
}
