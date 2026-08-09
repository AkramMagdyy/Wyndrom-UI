import { NextResponse } from "next/server";

import { getRealModePreflightReport } from "../../../../lib/analysis-dashboard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const parseInteger = (value: string | null): number | undefined => {
  if (value === null) {
    return undefined;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
};

const resolveOverridesFromRequest = (
  request: Request
) => {
  const url = new URL(request.url);
  const productionUrl = url.searchParams.get("productionUrl");
  const figmaLink = url.searchParams.get("figmaLink");
  const figmaFileKey = url.searchParams.get("figmaFileKey");
  const destinationLink = url.searchParams.get("destinationLink");
  const destinationFileKey = url.searchParams.get("destinationFileKey");
  const viewportWidth = parseInteger(url.searchParams.get("viewportWidth"));
  const viewportHeight = parseInteger(url.searchParams.get("viewportHeight"));

  return {
    ...(productionUrl ? { productionUrl } : {}),
    ...(figmaLink ? { figmaLink } : {}),
    ...(figmaFileKey ? { figmaFileKey } : {}),
    ...(destinationLink ? { destinationLink } : {}),
    ...(destinationFileKey ? { destinationFileKey } : {}),
    ...(typeof viewportWidth === "number" ? { viewportWidth } : {}),
    ...(typeof viewportHeight === "number" ? { viewportHeight } : {})
  };
};

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const report = await getRealModePreflightReport(resolveOverridesFromRequest(request));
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
