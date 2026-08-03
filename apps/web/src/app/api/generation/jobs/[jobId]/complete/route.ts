import { NextResponse } from "next/server";

import {
  FigmaDesignGenerationArtifactSchema,
  getFigmaGenerationJobService
} from "../../../../../../lib/figma-generation-jobs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ jobId: string }> }
): Promise<NextResponse> {
  const { jobId } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    pluginSessionId?: string;
    artifact?: unknown;
  };

  if (!body.pluginSessionId || !body.artifact) {
    return NextResponse.json(
      {
        error: "A plugin session and generation artifact are required."
      },
      { status: 400 }
    );
  }

  const parsedArtifact = FigmaDesignGenerationArtifactSchema.safeParse(body.artifact);

  if (!parsedArtifact.success) {
    return NextResponse.json(
      {
        error: "The generation artifact payload is invalid."
      },
      { status: 400 }
    );
  }

  const service = getFigmaGenerationJobService();
  const result = await service.completeJob(
    jobId,
    body.pluginSessionId,
    parsedArtifact.data
  );

  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.error.message
      },
      { status: 400 }
    );
  }

  return NextResponse.json(result.value);
}
