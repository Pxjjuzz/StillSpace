import { NextRequest } from "next/server";
import { preferencesSchema } from "@/lib/validation/schemas";
import { userIdFromRequest } from "@/lib/auth/session";
import { PreferencesRepository, ConsentRepository } from "@/lib/database/repositories";
import { ok, fail, firstZodError } from "@/lib/api";

export async function GET(req: NextRequest) {
  const userId = userIdFromRequest(req);
  if (!userId) return fail("Please log in.", 401);
  return ok({ preferences: PreferencesRepository.ensure(userId) });
}
export async function PATCH(req: NextRequest) {
  const userId = userIdFromRequest(req);
  if (!userId) return fail("Please log in to change preferences. Guest preferences are kept on this device.", 401);
  let body: unknown;
  try { body = await req.json(); } catch { return fail("Invalid body.", 400); }
  const parsed = preferencesSchema.safeParse(body);
  if (!parsed.success) return fail(firstZodError(parsed.error), 422);
  const d = parsed.data;
  const patch: Record<string, unknown> = {};
  if (d.saveChatHistory !== undefined) patch.saveChatHistory = d.saveChatHistory ? 1 : 0;
  if (d.voiceEnabled !== undefined) patch.voiceEnabled = d.voiceEnabled ? 1 : 0;
  if (d.automaticVoicePlayback !== undefined) patch.automaticVoicePlayback = d.automaticVoicePlayback ? 1 : 0;
  if (d.voiceSpeed !== undefined) patch.voiceSpeed = d.voiceSpeed;
  if (d.theme !== undefined) patch.theme = d.theme;
  if (d.reducedMotion !== undefined) patch.reducedMotion = d.reducedMotion ? 1 : 0;
  if (d.dataRetentionPreference !== undefined) patch.dataRetentionPreference = d.dataRetentionPreference;
  // Turning history on records explicit consent; turning it off revokes it.
  if (d.saveChatHistory === true) ConsentRepository.grant(userId, null, "save_conversation_history");
  if (d.saveChatHistory === false) ConsentRepository.revoke(userId, null, "save_conversation_history");
  return ok({ preferences: PreferencesRepository.update(userId, patch) });
}
