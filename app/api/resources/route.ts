import { emergencyResources } from "@/lib/safety";
import { ok } from "@/lib/api";
import { NextRequest } from "next/server";
export async function GET(_req: NextRequest) { return ok(emergencyResources()); }
