import { NextRequest } from "next/server";
import { userIdFromRequest } from "@/lib/auth/session";
import { UserRepository, ProfileRepository, PreferencesRepository } from "@/lib/database/repositories";
import { ok } from "@/lib/api";

export async function GET(req: NextRequest) {
  const userId = userIdFromRequest(req);
  if (!userId) return ok({ user: null });
  const user = UserRepository.byId(userId);
  if (!user) return ok({ user: null });
  return ok({ user: { id: user.id, email: user.email }, profile: ProfileRepository.ensure(userId), preferences: PreferencesRepository.ensure(userId) });
}
