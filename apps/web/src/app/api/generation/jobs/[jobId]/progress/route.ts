import { NextResponse } from "next/server";

import {
  FigmaGenerationJobProgressSchema,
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
    progress?: unknown;
  };

  if (!body.pluginSessionId || !body.progress) {
    return NextResponse.json(
      {
        error: "A plugin session and progress payload are required."
      },
      { status: 400 }
    );
  }

  const parsedProgress = FigmaGenerationJobProgressSchema.safeParse(body.progress);

  if (!parsedProgress.success) {
    return NextResponse.json(
      {
        error: "The progress payload is invalid."
      },
      { status: 400 }
    );
  }

  const service = getFigmaGenerationJobService();
  const result = await service.updateProgress(
    jobId,
    body.pluginSessionId,
    parsedProgress.data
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
