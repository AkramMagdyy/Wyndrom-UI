import { NextResponse } from "next/server";

import { getRealModePreflightReport } from "../../../../lib/analysis-dashboard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(): Promise<NextResponse> {
  try {
    const report = await getRealModePreflightReport();
    return NextResponse.json(report);
  } catch (error) {
    return NextResponse.json(
      {
        ready: false,
        checks: [
          {
            name: "Preflight execution",
            status: "fail",
            detail:
              error instanceof Error
                ? error.message
                : "Preflight failed unexpectedly."
          }
        ]
      },
      { status: 500 }
    );
  }
}
