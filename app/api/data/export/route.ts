import { NextRequest, NextResponse } from "next/server";
import { userIdFromRequest } from "@/lib/auth/session";
import { exportUserData } from "@/lib/database/repositories";
import { fail } from "@/lib/api";

export async function GET(req: NextRequest) {
  const userId = userIdFromRequest(req);
  if (!userId) return fail("Please log in to export your data. Guest conversations live only on this device.", 401);
  const data = exportUserData(userId);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="stillspace-my-data.json"' },
  });
}
