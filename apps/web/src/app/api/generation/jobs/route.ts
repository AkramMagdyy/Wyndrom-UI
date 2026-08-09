import { NextResponse } from "next/server";

import {
  createRealGenerationSessionSnapshot,
  getGenerationConnectionReadinessReport,
  prepareRealModeExecution,
  type RealAnalysisInput
} from "../../../../lib/analysis-dashboard";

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
): Partial<RealAnalysisInput> => {
  const url = new URL(request.url);
  const projectId = url.searchParams.get("projectId");
  const productId = url.searchParams.get("productId");
  const productionUrl = url.searchParams.get("productionUrl");
  const figmaFileKey = url.searchParams.get("figmaFileKey");
  const destinationLink = url.searchParams.get("destinationLink");
  const destinationFileKey = url.searchParams.get("destinationFileKey");
  const viewportWidth = parseInteger(url.searchParams.get("viewportWidth"));
  const viewportHeight = parseInteger(url.searchParams.get("viewportHeight"));
  const authenticationReferenceId =
    url.searchParams.get("authenticationReferenceId");

  return {
    ...(projectId ? { projectId } : {}),
    ...(productId ? { productId } : {}),
    ...(productionUrl ? { productionUrl } : {}),
    ...(figmaFileKey ? { figmaFileKey } : {}),
    ...(destinationLink ? { destinationLink } : {}),
    ...(destinationFileKey ? { destinationFileKey } : {}),
    ...(typeof viewportWidth === "number" ? { viewportWidth } : {}),
    ...(typeof viewportHeight === "number" ? { viewportHeight } : {}),
    ...(authenticationReferenceId ? { authenticationReferenceId } : {})
  };
};

export async function POST(request: Request): Promise<NextResponse> {
  const body = (await request.json().catch(() => ({}))) as {
    dryRun?: boolean;
    analysisRunId?: string;
  };
  const preparation = await prepareRealModeExecution(
    resolveOverridesFromRequest(request)
  );

  if (!preparation.preflight.ready) {
    return NextResponse.json(
      {
        error: "Real-mode preflight failed.",
        checks: preparation.preflight.checks
      },
      { status: 412 }
    );
  }

  try {
    const origin = new URL(request.url).origin;
    const readiness = await getGenerationConnectionReadinessReport({
      realInput: preparation.input,
      ...(body.analysisRunId ? { analysisRunId: body.analysisRunId } : {})
    });

    if (!readiness.ready) {
      return NextResponse.json(
        {
          error: "Wyndrom could not prepare the Figma generation session.",
          checks: readiness.checks
        },
        { status: 412 }
      );
    }
    const session = await createRealGenerationSessionSnapshot(
      preparation.input,
      {
        ...(typeof body.dryRun === "boolean"
          ? { dryRun: body.dryRun }
          : {}),
        bridgeOrigin: origin,
        ...(body.analysisRunId ? { analysisRunId: body.analysisRunId } : {})
      }
    );

    return NextResponse.json(session);
  } catch {
    return NextResponse.json(
      {
        error: "Wyndrom could not start the Figma connection."
      },
      { status: 500 }
    );
  }
}
