import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { createStableId } from "@wyndrom/shared-types";
import type { CaptureArtifact } from "@wyndrom/shared-types";

export interface ArtifactPayload {
  captureId: string;
  type: CaptureArtifact["type"];
  format: NonNullable<CaptureArtifact["format"]>;
  contentType: string;
  content: string | Uint8Array;
  width?: number;
  height?: number;
  deviceScaleFactor?: number;
}

export interface ArtifactStorage {
  saveArtifact(payload: ArtifactPayload): Promise<CaptureArtifact>;
}

export class LocalArtifactStorage implements ArtifactStorage {
  public constructor(private readonly artifactDirectory: string) {}

  public async saveArtifact(payload: ArtifactPayload): Promise<CaptureArtifact> {
    const captureDir = path.join(this.artifactDirectory, payload.captureId);
    await mkdir(captureDir, { recursive: true });

    const extension =
      payload.format === "json"
        ? "json"
        : payload.format === "html"
          ? "html"
          : payload.format === "txt"
            ? "txt"
            : payload.format;
    const fileName = `${payload.type.toLowerCase()}.${extension}`;
    const absolutePath = path.join(captureDir, fileName);
    const buffer =
      typeof payload.content === "string"
        ? Buffer.from(payload.content, "utf8")
        : Buffer.from(payload.content);

    await writeFile(absolutePath, buffer);
    const checksum = createHash("sha1").update(buffer).digest("hex");

    return {
      id: createStableId("asset"),
      kind:
        payload.type === "VIEWPORT_SCREENSHOT" ||
        payload.type === "FULL_PAGE_SCREENSHOT"
          ? "screenshot"
          : payload.type === "HTML_SNAPSHOT"
            ? "dom-snapshot"
            : payload.type === "CAPTURE_SUMMARY"
              ? "log"
              : "computed-style-snapshot",
      type: payload.type,
      path: absolutePath,
      ...(payload.width ? { width: payload.width } : {}),
      ...(payload.height ? { height: payload.height } : {}),
      ...(payload.deviceScaleFactor
        ? { deviceScaleFactor: payload.deviceScaleFactor }
        : {}),
      format: payload.format,
      byteSize: buffer.byteLength,
      storageReference: path.relative(this.artifactDirectory, absolutePath),
      checksum,
      contentType: payload.contentType,
      createdAt: new Date().toISOString()
    };
  }
}
