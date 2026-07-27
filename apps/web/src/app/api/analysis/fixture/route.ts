import { NextResponse } from "next/server";

import { getFixtureDashboardSnapshot } from "../../../../lib/analysis-dashboard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(): Promise<NextResponse> {
  try {
    const snapshot = await getFixtureDashboardSnapshot();
    return NextResponse.json(snapshot);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Fixture analysis failed."
      },
      { status: 500 }
    );
  }
}
