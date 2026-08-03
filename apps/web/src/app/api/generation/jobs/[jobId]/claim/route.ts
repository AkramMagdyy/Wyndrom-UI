import { NextResponse } from "next/server";

import { getFigmaGenerationJobService } from "../../../../../../lib/figma-generation-jobs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ jobId: string }> }
): Promise<NextResponse> {
  const { jobId } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    pairingCode?: string;
    currentFileKey?: string;
    currentFileName?: string;
    pluginSessionId?: string;
  };

  if (!body.pairingCode) {
    return NextResponse.json(
      {
        error: "A pairing code is required to claim the generation job."
      },
      { status: 400 }
    );
  }

  const service = getFigmaGenerationJobService();
  const result = service.claimJob({
    jobId,
    pairingCode: body.pairingCode,
    ...(body.currentFileKey ? { currentFileKey: body.currentFileKey } : {}),
    ...(body.currentFileName ? { currentFileName: body.currentFileName } : {}),
    ...(body.pluginSessionId ? { pluginSessionId: body.pluginSessionId } : {})
  });

  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.error.message
      },
      {
        status:
          result.error.code === "FIGMA_PLUGIN_WRONG_DESTINATION_FILE" ? 409 : 400
      }
    );
  }

  return NextResponse.json(result.value);
}
