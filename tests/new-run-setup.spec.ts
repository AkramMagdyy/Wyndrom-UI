import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import AnalysisWorkspace from "../apps/web/src/app/analysis/analysis-workspace";
import HomePage from "../apps/web/src/app/page";
import NewRunSetup from "../apps/web/src/app/new-run-setup";
import {
  RUN_SETUP_DRAFT_STORAGE_KEY,
  buildAnalysisSetupUrl,
  createRunSetupDraft,
  parseFigmaDesignLink,
  readRunSetupDraft,
  validateProductionUrl,
  writeRunSetupDraft,
  type RunSetupDraft
} from "../apps/web/src/lib/run-setup";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn()
  })
}));

const createStorage = () => {
  const values = new Map<string, string>();

  return {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      values.set(key, value);
    }),
    removeItem: vi.fn((key: string) => {
      values.delete(key);
    })
  };
};

const createDraft = (): RunSetupDraft => {
  const result = createRunSetupDraft({
    action: "ANALYZE",
    productionUrl: "https://app.example.com/login?next=%2Fdashboard",
    figmaLink:
      "https://www.figma.com/design/AbC123xyz987654/Product-Design-System?node-id=3-5590"
  });

  if (!result.ok) {
    throw new Error(result.error);
  }

  return result.value;
};

describe("new run setup helpers", () => {
  it("accepts valid HTTP and HTTPS Production URLs", () => {
    expect(validateProductionUrl("https://app.example.com/login").ok).toBe(true);
    expect(validateProductionUrl("http://example.com/dashboard").ok).toBe(true);
  });

  it("rejects malformed, unsupported, credentialed, localhost, and private Production URLs", () => {
    expect(validateProductionUrl("notaurl").ok).toBe(false);
    expect(validateProductionUrl("ftp://example.com").ok).toBe(false);
    expect(validateProductionUrl("https://user:pass@example.com").ok).toBe(false);
    expect(validateProductionUrl("http://localhost:3000").ok).toBe(false);
    expect(validateProductionUrl("http://192.168.0.10/dashboard").ok).toBe(false);
  });

  it("accepts supported Figma links and extracts the file key safely", () => {
    const designLink = parseFigmaDesignLink(
      "https://www.figma.com/design/AbC123xyz987654/Product-Design-System?node-id=3-5590"
    );
    const fileLink = parseFigmaDesignLink(
      "https://www.figma.com/file/ZyX987654321/Fleet-UI-Kit"
    );

    expect(designLink.ok).toBe(true);
    expect(fileLink.ok).toBe(true);
    if (designLink.ok) {
      expect(designLink.value.fileKey).toBe("AbC123xyz987654");
      expect(designLink.value.link).not.toContain("node-id");
    }
  });

  it("rejects non-Figma links and unsupported Figma paths", () => {
    expect(parseFigmaDesignLink("https://example.com/design/abc").ok).toBe(false);
    expect(parseFigmaDesignLink("https://www.figma.com/proto/abc/demo").ok).toBe(false);
  });

  it("stores a safe session draft without secrets and clears invalid drafts safely", () => {
    const storage = createStorage();
    const draft = createDraft();

    writeRunSetupDraft(storage, draft);
    const raw = storage.setItem.mock.calls[0]?.[1] as string;

    expect(storage.setItem).toHaveBeenCalledWith(
      RUN_SETUP_DRAFT_STORAGE_KEY,
      expect.any(String)
    );
    expect(raw).toContain('"action":"ANALYZE"');
    expect(raw).toContain(draft.productionUrl);
    expect(raw).not.toContain("FIGMA_ACCESS_TOKEN");
    expect(raw).not.toContain("authorization");
    expect(raw).not.toContain("cookie");

    storage.setItem(RUN_SETUP_DRAFT_STORAGE_KEY, "{\"invalid\":true}");
    const restored = readRunSetupDraft(storage);

    expect(restored.ok).toBe(false);
    expect(storage.removeItem).toHaveBeenCalledWith(RUN_SETUP_DRAFT_STORAGE_KEY);
  });

  it("builds the setup navigation URL for the Analysis Workspace", () => {
    expect(buildAnalysisSetupUrl()).toBe("/analysis?action=ANALYZE&source=setup");
  });
});

describe("new run setup UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the new-run interface on the root route", () => {
    const markup = renderToStaticMarkup(HomePage());

    expect(markup).toContain("Set up a new run.");
    expect(markup).toContain("Connect your sources");
    expect(markup).toContain("What would you like Wyndrom to do?");
    expect(markup).toContain("Review and start");
  });

  it("shows Analyze as available and keeps other actions visible but disabled", () => {
    const markup = renderToStaticMarkup(React.createElement(NewRunSetup));

    expect(markup).toContain("Analyze &amp; Audit");
    expect(markup).toContain("Available");
    expect(markup).toContain("Reconstruct in Figma");
    expect(markup).toContain("Coming next");
    expect(markup).toContain("Compare &amp; Sync");
    expect(markup).toContain("Planned");
    expect(markup).toContain("disabled");
  });

  it("keeps Start analysis disabled until the configuration is valid", () => {
    const invalidMarkup = renderToStaticMarkup(React.createElement(NewRunSetup));
    const validMarkup = renderToStaticMarkup(
      React.createElement(NewRunSetup, {
        initialProductionUrl: "https://app.example.com/login",
        initialFigmaLink:
          "https://www.figma.com/design/AbC123xyz987654/Product-Design-System"
      })
    );

    expect(invalidMarkup).toMatch(/Start analysis<\/button>/);
    expect(invalidMarkup).toMatch(/Start analysis<\/button>/);
    expect(invalidMarkup).toMatch(/disabled=""/);
    expect(validMarkup).toMatch(/Start analysis<\/button>/);
  });

  it("restores the setup summary in the Analysis Workspace and selects Real Beta for setup-based runs", () => {
    const draft = createDraft();
    const markup = renderToStaticMarkup(
      React.createElement(AnalysisWorkspace, {
        nodeEnv: "production",
        initialRunSetupDraft: draft
      })
    );

    expect(markup).toContain("Source summary");
    expect(markup).toContain("Run setup");
    expect(markup).toContain("Edit setup");
    expect(markup).toContain("Real Beta");
    expect(markup).toContain("Analyze &amp; Audit");
    expect(markup).toContain(draft.productionUrl);
  });
});
