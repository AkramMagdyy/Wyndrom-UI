import { NextResponse } from "next/server";

import { getGenerationStorageHealth } from "../../../../../lib/figma-generation-jobs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(): Promise<NextResponse> {
  const health = await getGenerationStorageHealth();
  return NextResponse.json(health);
}
