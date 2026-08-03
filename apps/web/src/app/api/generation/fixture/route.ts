import { NextResponse } from "next/server";

import { getFixtureGenerationDashboardSnapshot } from "../../../../lib/analysis-dashboard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      dryRun?: boolean;
    };
    const snapshot = await getFixtureGenerationDashboardSnapshot(
      typeof body.dryRun === "boolean"
        ? { dryRun: body.dryRun }
        : undefined
    );
    return NextResponse.json(snapshot);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Fixture Figma generation failed."
      },
      { status: 500 }
    );
  }
}
