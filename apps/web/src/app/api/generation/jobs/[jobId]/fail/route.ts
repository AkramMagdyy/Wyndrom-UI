import { NextResponse } from "next/server";

import {
  FigmaDesignGenerationDiagnosticSchema,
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
    rolledBack?: boolean;
    diagnostics?: unknown;
  };

  if (!body.pluginSessionId || !Array.isArray(body.diagnostics)) {
    return NextResponse.json(
      {
        error: "A plugin session and diagnostics array are required."
      },
      { status: 400 }
    );
  }

  const parsedDiagnostics = body.diagnostics
    .map((item) => FigmaDesignGenerationDiagnosticSchema.safeParse(item))
    .filter((result) => result.success)
    .map((result) => result.data);

  const service = getFigmaGenerationJobService();
  const result = await service.failJob(
    jobId,
    body.pluginSessionId,
    parsedDiagnostics,
    Boolean(body.rolledBack)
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
