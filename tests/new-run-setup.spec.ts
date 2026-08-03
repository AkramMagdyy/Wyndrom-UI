import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import AnalysisWorkspace from "../apps/web/src/app/analysis/analysis-workspace";
import HomePage from "../apps/web/src/app/page";
import NewRunSetup from "../apps/web/src/app/new-run-setup";
import {
  APPEARANCE_STORAGE_KEY,
  readStoredAppearance,
  resolveAppearance,
  toggleAppearance,
  writeStoredAppearance
} from "../apps/web/src/lib/appearance";
import {
  RUN_SETUP_DRAFT_STORAGE_KEY,
  buildAnalysisSetupUrl,
  createRunSetupDraft,
  parseFigmaDesignLink,
  readRunSetupDraft,
  validateDistinctFigmaFiles,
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

  it("keeps the destination file optional and validates it safely when present", () => {
    const withoutDestination = createRunSetupDraft({
      action: "ANALYZE",
      productionUrl: "https://app.example.com/login",
      figmaLink: "https://www.figma.com/design/AbC123xyz987654/Product-Design-System"
    });
    const withDestination = createRunSetupDraft({
      action: "ANALYZE",
      productionUrl: "https://app.example.com/login",
      figmaLink: "https://www.figma.com/design/AbC123xyz987654/Product-Design-System",
      destinationLink: "https://www.figma.com/design/ZyX987654321/FleetOps-Generated"
    });

    expect(withoutDestination.ok).toBe(true);
    expect(withDestination.ok).toBe(true);
    if (withDestination.ok) {
      expect(withDestination.value.destinationFileKey).toBe("ZyX987654321");
    }
  });

  it("rejects destination files that reuse the design-system file key", () => {
    expect(validateDistinctFigmaFiles("AbC123xyz987654", "AbC123xyz987654").ok).toBe(
      false
    );
    expect(
      createRunSetupDraft({
        action: "ANALYZE",
        productionUrl: "https://app.example.com/login",
        figmaLink:
          "https://www.figma.com/design/AbC123xyz987654/Product-Design-System",
        destinationLink:
          "https://www.figma.com/design/AbC123xyz987654/FleetOps-Generated"
      }).ok
    ).toBe(false);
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

  it("builds the setup navigation URL for the product workspace", () => {
    expect(buildAnalysisSetupUrl()).toBe("/workspace?action=ANALYZE&source=setup");
  });
});

describe("appearance helpers", () => {
  it("defaults to dark when no explicit appearance has been stored", () => {
    expect(
      resolveAppearance({
        storedAppearance: null,
        prefersDark: true
      })
    ).toBe("dark");
    expect(
      resolveAppearance({
        storedAppearance: null,
        prefersDark: false
      })
    ).toBe("dark");
  });

  it("persists only explicit light and dark choices", () => {
    const storage = createStorage();

    writeStoredAppearance(storage, "dark");

    expect(storage.setItem).toHaveBeenCalledWith(APPEARANCE_STORAGE_KEY, "dark");
    expect(readStoredAppearance(storage)).toBe("dark");
    expect(toggleAppearance("dark")).toBe("light");
    expect(toggleAppearance("light")).toBe("dark");
  });
});

describe("new run setup UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the ultra-minimal root interface on the root route", () => {
    const markup = renderToStaticMarkup(HomePage());

    expect(markup).toContain("Turn your live interface into an editable Figma design.");
    expect(markup).toContain("Wyndrom");
    expect(markup).toContain("Production URL");
    expect(markup).toContain("Figma Design System");
    expect(markup).toContain("Analyze interface");
    expect(markup).toContain('data-brand-logo="wyndrom"');
  });

  it("renders the official Wyndrom logo and uses it as the primary brand source", () => {
    const markup = renderToStaticMarkup(React.createElement(NewRunSetup));

    expect(markup).toContain("/brand/wyndrom-mark-white.svg");
    expect(markup).toContain('aria-label="Wyndrom home"');
    expect(markup).toContain('data-brand-logo="wyndrom"');
  });

  it("removes the previous hero, workflow copy, and secondary actions from the initial screen", () => {
    const markup = renderToStaticMarkup(React.createElement(NewRunSetup));

    expect(markup).not.toContain("Source-first workflow");
    expect(markup).not.toContain("Connect your interface");
    expect(markup).not.toContain(
      "Bring your Production UI and Figma Design System into one workflow."
    );
    expect(markup).not.toContain("Open analysis workspace");
    expect(markup).not.toContain("Analyze &amp; Audit");
  });

  it("renders the decorative animated background on the root page only", () => {
    const rootMarkup = renderToStaticMarkup(React.createElement(NewRunSetup));
    const analysisMarkup = renderToStaticMarkup(
      React.createElement(AnalysisWorkspace, {
        nodeEnv: "production"
      })
    );

    expect(rootMarkup).toContain('data-design-background="animated-pattern"');
    expect(analysisMarkup).not.toContain('data-design-background="animated-pattern"');
  });

  it("renders the minimal source relationship visual on the root page", () => {
    const markup = renderToStaticMarkup(React.createElement(NewRunSetup));

    expect(markup).toContain('data-wyndrom-core="minimal"');
    expect(markup).toContain('data-source-network="minimal"');
    expect(markup).toContain('data-source-endpoint="production"');
    expect(markup).toContain('data-source-endpoint="figma"');
  });

  it("keeps helper text hidden in the default state", () => {
    const markup = renderToStaticMarkup(React.createElement(NewRunSetup));

    expect(markup).not.toContain("The implemented page you want Wyndrom to work with.");
    expect(markup).not.toContain(
      "The Design System Wyndrom should use as its source of truth."
    );
  });

  it("shows only one primary Analyze action even when both sources are valid", () => {
    const markup = renderToStaticMarkup(
      React.createElement(NewRunSetup, {
        initialProductionUrl: "https://app.example.com/login",
        initialFigmaLink:
          "https://www.figma.com/design/AbC123xyz987654/Product-Design-System"
      })
    );

    expect(markup).toContain("Analyze interface");
    expect(markup).not.toContain("Choose how to start");
    expect(markup).not.toContain("Reconstruct");
    expect(markup).not.toContain("Compare &amp; Sync");
    expect(markup).not.toContain('href="/analysis"');
    expect(markup).toContain('data-connection-state="connected"');
    expect(markup).toContain('data-production-valid="true"');
    expect(markup).toContain('data-figma-valid="true"');
  });

  it("renders the destination field without making it mandatory for the initial setup flow", () => {
    const markup = renderToStaticMarkup(
      React.createElement(NewRunSetup, {
        initialProductionUrl: "https://app.example.com/login",
        initialFigmaLink:
          "https://www.figma.com/design/AbC123xyz987654/Product-Design-System"
      })
    );

    expect(markup).toContain("Destination Figma File");
    expect(markup).toContain('id="destination-link"');
    expect(markup).toContain('data-destination-valid="false"');
    expect(markup).toContain('data-connection-state="connected"');
  });

  it("keeps Analyze interface disabled until the configuration is valid", () => {
    const invalidMarkup = renderToStaticMarkup(React.createElement(NewRunSetup));
    const validMarkup = renderToStaticMarkup(
      React.createElement(NewRunSetup, {
        initialProductionUrl: "https://app.example.com/login",
        initialFigmaLink:
          "https://www.figma.com/design/AbC123xyz987654/Product-Design-System"
      })
    );

    expect(invalidMarkup).toMatch(/Analyze interface<\/button>/);
    expect(invalidMarkup).toMatch(/disabled=""/);
    expect(validMarkup).toMatch(/Analyze interface<\/button>/);
    expect(validMarkup).not.toMatch(/disabled=""/);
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

  it("keeps the server-side setup contract unchanged and does not expose secrets", () => {
    const markup = renderToStaticMarkup(
      React.createElement(NewRunSetup, {
        initialProductionUrl: "https://app.example.com/login",
        initialFigmaLink:
          "https://www.figma.com/design/AbC123xyz987654/Product-Design-System"
      })
    );

    expect(markup).not.toContain("FIGMA_ACCESS_TOKEN");
    expect(buildAnalysisSetupUrl()).toBe("/workspace?action=ANALYZE&source=setup");
  });
});

describe("new run setup styling safeguards", () => {
  const stylesheet = readFileSync(
    resolve(
      process.cwd(),
      "apps/web/src/app/new-run-setup.module.css"
    ),
    "utf8"
  );

  it("keeps narrow viewport rules for the centered source-first layout", () => {
    expect(stylesheet).toContain("@media (max-width: 640px)");
    expect(stylesheet).toContain("width: 100%;");
    expect(stylesheet).toContain("min-height: 3.9rem;");
  });

  it("respects reduced motion preferences in the redesign", () => {
    expect(stylesheet).toContain("@media (prefers-reduced-motion: reduce)");
    expect(stylesheet).toContain("transition: none;");
  });

  it("keeps the ultra-minimal single-button layout and compact theme control", () => {
    expect(stylesheet).toContain("width: 2.75rem;");
    expect(stylesheet).toContain("width: 100%;");
    expect(stylesheet).not.toContain("@keyframes action-reveal");
  });

  it("uses the animated background as a non-interactive layer", () => {
    const backgroundStylesheet = readFileSync(
      resolve(
        process.cwd(),
        "apps/web/src/app/animated-design-pattern-background.module.css"
      ),
      "utf8"
    );

    expect(backgroundStylesheet).toContain("pointer-events: none;");
    expect(backgroundStylesheet).toContain("@media (prefers-reduced-motion: reduce)");
    expect(backgroundStylesheet).toContain("animation: none;");
  });

  it("keeps the cinematic source scene decorative and reduced-motion safe", () => {
    const sceneStylesheet = readFileSync(
      resolve(
        process.cwd(),
        "apps/web/src/app/source-connection-scene.module.css"
      ),
      "utf8"
    );

    expect(sceneStylesheet).toContain("@media (prefers-reduced-motion: reduce)");
    expect(sceneStylesheet).toContain("animation: none !important;");
    expect(sceneStylesheet).toContain("@media (max-width: 640px)");
    expect(sceneStylesheet).toContain("display: none;");
  });
});
