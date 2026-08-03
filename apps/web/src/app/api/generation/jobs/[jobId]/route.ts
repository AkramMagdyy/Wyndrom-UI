import { NextResponse } from "next/server";

import { getRealGenerationSessionSnapshot } from "../../../../../lib/analysis-dashboard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ jobId: string }> }
): Promise<NextResponse> {
  const { jobId } = await context.params;
  const session = await getRealGenerationSessionSnapshot(jobId);

  if (!session) {
    return NextResponse.json(
      {
        error: "Generation job not found."
      },
      { status: 404 }
    );
  }

  return NextResponse.json(session);
}
