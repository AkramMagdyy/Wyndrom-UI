import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { validateFigmaSourceAccess as ValidateFigmaSourceAccess } from "../apps/web/src/lib/analysis-dashboard";

vi.mock("server-only", () => ({}));

const createJsonResponse = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json"
    }
  });

let validateFigmaSourceAccess: typeof ValidateFigmaSourceAccess;

beforeAll(async () => {
  ({ validateFigmaSourceAccess } = await import("../apps/web/src/lib/analysis-dashboard"));
});

describe("web preflight Figma access", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("marks Figma source access as pass on HTTP 200", async () => {
    const fetchMock = vi.fn(async () => createJsonResponse(200, { name: "Design system" }));
    vi.stubGlobal("fetch", fetchMock);

    const check = await validateFigmaSourceAccess({
      apiBaseUrl: "https://api.figma.com",
      fileKey: "AbC123xyz",
      accessToken: "top-secret-token"
    });

    expect(check).toEqual({
      name: "Figma source access",
      status: "pass",
      detail:
        "The configured Figma source is reachable with the current credential (HTTP 200)."
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.figma.com/v1/files/AbC123xyz?depth=1",
      expect.objectContaining({
        headers: {
          "X-Figma-Token": "top-secret-token"
        }
      })
    );
  });

  it("surfaces safe structured diagnostics on access failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => createJsonResponse(404, { hidden: true })));

    const check = await validateFigmaSourceAccess({
      apiBaseUrl: "https://api.figma.com",
      fileKey: "AbC123xyz",
      accessToken: "top-secret-token"
    });

    expect(check.name).toBe("Figma source access");
    expect(check.status).toBe("fail");
    expect(check.detail).toContain("The configured Figma file was not found.");
    expect(check.detail).toContain("HTTP 404");
    expect(check.detail).toContain("category: figma_source_access");
    expect(check.detail).toContain("retryable: no");
    expect(check.detail).not.toContain("top-secret-token");
  });
});
