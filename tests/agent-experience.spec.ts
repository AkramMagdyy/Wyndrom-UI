import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn()
  }),
  useSearchParams: () => new URLSearchParams()
}));

import NewRunSetup from "../apps/web/src/app/new-run-setup";
import AgentWorkspace, {
  buildWorkspaceRunUrl
} from "../apps/web/src/app/workspace/workspace";
import { createAgentExperienceViewModel } from "../apps/web/src/lib/agent-experience";
import type {
  DashboardSnapshot,
  GenerationJobSnapshot
} from "../apps/web/src/lib/analysis-dashboard";
import { createRunSetupDraft } from "../apps/web/src/lib/run-setup";

const createDraft = () => {
  const result = createRunSetupDraft({
    action: "ANALYZE",
    productionUrl: "https://app.example.com/dashboard",
    figmaLink: "https://www.figma.com/design/AbC123xyz987654/Product-Design-System",
    destinationLink: "https://www.figma.com/design/ZyX987654321/Generated-Output"
  });

  if (!result.ok) {
    throw new Error(result.error);
  }

  return result.value;
};

const createSnapshot = (overrides: Partial<DashboardSnapshot> = {}): DashboardSnapshot => ({
  runId: "analysis_real",
  status: "REVIEW_REQUIRED",
  projectId: "project_real",
  productId: "product_real",
  productionUrl: "https://app.example.com/dashboard",
  captureOverview: {
    requestedUrl: "https://app.example.com/dashboard",
    finalUrl: "https://app.example.com/dashboard",
    pageTitle: "Fleet dashboard",
    viewport: {
      width: 1440,
      height: 900
    },
    totalNodes: 24,
    visibleNodes: 21,
    interactiveElements: 6,
    formControls: 3,
    screenshot: {
      available: false,
      message: "Preview unavailable in test mode."
    },
    captureDurationMs: 1200,
    truncated: false,
    diagnostics: []
  },
  stageStatuses: [
    { stage: "INPUT_VALIDATION", status: "COMPLETED", attempts: 1 },
    { stage: "PRODUCTION_CAPTURE", status: "COMPLETED", attempts: 1 },
    { stage: "PAGE_STRUCTURE_UNDERSTANDING", status: "COMPLETED", attempts: 1 },
    { stage: "DESIGN_SYSTEM_DISCOVERY", status: "COMPLETED", attempts: 1 },
    { stage: "COMPONENT_INSTANCE_RESOLUTION", status: "PARTIALLY_COMPLETED", attempts: 1 },
    { stage: "DESTINATION_FIGMA_READINESS", status: "COMPLETED", attempts: 1 },
    { stage: "RECONSTRUCTION_MANIFEST", status: "COMPLETED", attempts: 1 },
    { stage: "UI_NORMALIZATION", status: "COMPLETED", attempts: 1 },
    { stage: "UI_CLASSIFICATION", status: "COMPLETED", attempts: 1 },
    { stage: "FIGMA_CATALOG_LOADING", status: "COMPLETED", attempts: 1 },
    { stage: "COMPONENT_MATCHING", status: "COMPLETED", attempts: 1 },
    { stage: "REPORT_GENERATION", status: "COMPLETED", attempts: 1 }
  ],
  exports: [],
  reviewQueueItems: [
    {
      id: "review_1",
      capturedElementId: "captured_1",
      classificationId: "classification_1",
      productionElementType: "primary_button",
      classifiedType: "action_button",
      suggestedComponentName: "Button / Primary",
      reviewType: "candidate_selection",
      priority: "High",
      severity: "Medium",
      blocking: false,
      status: "PENDING",
      statusLabel: "Pending human review",
      reasonSummary: "The button label and icon combination need a quick confirmation.",
      impactSummary: "This affects the main call to action.",
      evidenceSummary: ["Shared size and color tokens were detected."],
      candidateComponents: ["Button / Primary", "Button / Icon Left"],
      recommendedComponentName: "Button / Primary",
      recommendedAction: "Confirm the primary button recommendation.",
      decisionOptions: ["Approve recommendation", "Choose another component"],
      sourceOrder: 1
    }
  ],
  summary: {
    capturedElements: 24,
    classifiedElements: 21,
    reviewItems: 1,
    blockingIssues: 0,
    exactMatchRate: 0.5,
    structuralMatchRate: 0.25,
    designSystemGapCount: 1,
    durationMs: 4200
  },
  ...overrides
});

describe("agent experience view model", () => {
  it("stays in setup when no run context exists", () => {
    const viewModel = createAgentExperienceViewModel({
      mode: "real",
      setupDraft: null,
      snapshot: null,
      preflight: null,
      generationJob: null,
      running: false,
      elapsedMs: 0,
      error: null
    });

    expect(viewModel.state).toBe("SETUP");
    expect(viewModel.title).toContain("editable Figma design");
  });

  it("surfaces review-required state with user-facing decision copy", () => {
    const viewModel = createAgentExperienceViewModel({
      mode: "real",
      setupDraft: createDraft(),
      snapshot: createSnapshot(),
      preflight: null,
      generationJob: null,
      running: false,
      elapsedMs: 0,
      error: null
    });

    expect(viewModel.state).toBe("REVIEW_REQUIRED");
    expect(viewModel.primaryActionLabel).toBe("Continue to Figma");
    expect(viewModel.reviewItems[0]?.title).toContain("requires review");
  });

  it("switches to waiting-for-figma when a pairing job exists", () => {
    const job: GenerationJobSnapshot = {
      jobId: "job_123",
      runId: "analysis_real",
      status: "PENDING_PAIRING",
      createdAt: "2026-08-03T10:00:00.000Z",
      expiresAt: "2026-08-03T10:10:00.000Z",
      bridgeOrigin: "https://bridge.example.com",
      pairingCode: "ABCD1234",
      pairingExpiresAt: "2026-08-03T10:10:00.000Z",
      connectedToPlugin: false,
      diagnostics: []
    };

    const viewModel = createAgentExperienceViewModel({
      mode: "real",
      setupDraft: createDraft(),
      snapshot: createSnapshot({
        reviewQueueItems: [],
        summary: {
          capturedElements: 24,
          classifiedElements: 21,
          reviewItems: 0,
          blockingIssues: 0,
          exactMatchRate: 0.5,
          structuralMatchRate: 0.25,
          designSystemGapCount: 1,
          durationMs: 4200
        }
      }),
      preflight: null,
      generationJob: job,
      running: false,
      elapsedMs: 0,
      error: null
    });

    expect(viewModel.state).toBe("WAITING_FOR_FIGMA");
    expect(viewModel.pairingCode).toBe("ABCD1234");
  });

  it("keeps a completed analysis available when the Figma connection cannot start", () => {
    const viewModel = createAgentExperienceViewModel({
      mode: "real",
      setupDraft: createDraft(),
      snapshot: createSnapshot({
        reviewQueueItems: [],
        summary: {
          capturedElements: 24,
          classifiedElements: 21,
          reviewItems: 0,
          blockingIssues: 0,
          exactMatchRate: 0.5,
          structuralMatchRate: 0.25,
          designSystemGapCount: 1,
          durationMs: 4200
        }
      }),
      preflight: null,
      generationJob: null,
      running: false,
      elapsedMs: 0,
      error: {
        title: "Connection failed.",
        message: "The completed analysis is still available, but the Figma connection could not be prepared."
      }
    });

    expect(viewModel.state).toBe("ACTION_REQUIRED");
    expect(viewModel.title).toBe("Wyndrom could not start the Figma connection");
    expect(viewModel.primaryActionLabel).toBe("Retry connection");
    expect(viewModel.description).toContain("completed analysis is still available");
  });

  it("switches to analyzing immediately when a real draft is running", () => {
    const viewModel = createAgentExperienceViewModel({
      mode: "real",
      setupDraft: createDraft(),
      snapshot: null,
      preflight: null,
      generationJob: null,
      running: true,
      elapsedMs: 1200,
      error: null
    });

    expect(viewModel.state).toBe("ANALYZING");
    expect(viewModel.title).toBe("Wyndrom is understanding your interface");
  });
});

describe("workspace route UI", () => {
  it("builds a safe run reference URL once a real run ID exists", () => {
    expect(buildWorkspaceRunUrl("analysis_real")).toBe(
      "/workspace?source=setup&runId=analysis_real"
    );
    expect(buildWorkspaceRunUrl()).toBe("/workspace?source=setup");
  });

  it("renders the product-facing review workflow instead of the developer tab shell", () => {
    const markup = renderToStaticMarkup(
      React.createElement(AgentWorkspace, {
        initialMode: "real",
        initialSetupDraft: createDraft(),
        initialSnapshot: createSnapshot()
      })
    );

    expect(markup).toContain("Your interface is ready for review");
    expect(markup).toContain("Important decisions");
    expect(markup).toContain("Developer details");
    expect(markup).not.toContain("Analysis Workspace");
    expect(markup).not.toContain("Captured UI");
  });

  it("shows the immediate starting-analysis label on the setup surface when submission is in progress", () => {
    const markup = renderToStaticMarkup(
      React.createElement(NewRunSetup, {
        submitting: true,
        pendingSubmitLabel: "Starting analysis…"
      })
    );

    expect(markup).toContain("Starting analysis…");
    expect(markup).toContain("disabled");
  });
});
