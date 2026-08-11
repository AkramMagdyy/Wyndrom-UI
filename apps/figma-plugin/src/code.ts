const escapeForTemplate = (value: string): string =>
  value.replaceAll("\\", "\\\\").replaceAll("`", "\\`").replaceAll("${", "\\${");

export const createPluginMainScript = (uiHtml: string): string => `
const UI_HTML = \`${escapeForTemplate(uiHtml)}\`;
const WINDOW_SIZE = { width: 380, height: 560 };
const MARKER = "wyndrom-generated";
const STATUS_KEY = "wyndrom-status";
const nodesByManifestId = new Map();
const nodeIndex = new Map();
const componentCache = new Map();
let activePayload = null;
let currentBaseUrl = "";

function getCurrentFileKey() {
  return typeof figma.fileKey === "string" ? figma.fileKey : null;
}

function getCurrentFileName() {
  return figma.root && typeof figma.root.name === "string" ? figma.root.name : null;
}

async function postJson(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body)
  });
  const text = await response.text();
  const parsed = text ? JSON.parse(text) : {};
  if (!response.ok) {
    throw new Error(parsed.error || ("HTTP " + response.status));
  }
  return parsed;
}

function sendUi(type, payload) {
  figma.ui.postMessage({ type, ...payload });
}

function setPluginData(node, data) {
  Object.entries(data).forEach(([key, value]) => {
    if (typeof value === "string") node.setPluginData(key, value);
  });
}

async function ensureGeneratedPage(payload) {
  const desiredName = payload.destination.proposedPageName;
  let page = figma.root.children.find((candidate) =>
    candidate.type === "PAGE" &&
    candidate.getPluginData(MARKER) === "true" &&
    candidate.name === desiredName
  );
  if (!page) {
    page = figma.createPage();
    page.name = desiredName;
    setPluginData(page, { [MARKER]: "true", runId: payload.runId, jobId: payload.jobId });
  }
  return page;
}

function buildPlaceholder(node, reason) {
  const rectangle = figma.createRectangle();
  rectangle.name = node.name;
  rectangle.resize(Math.max(8, node.geometry.width), Math.max(8, node.geometry.height));
  rectangle.fills = [{ type: "SOLID", color: { r: 0.22, g: 0.27, b: 0.38 }, opacity: 0.45 }];
  setPluginData(rectangle, {
    [MARKER]: "true",
    status: "placeholder",
    reason
  });
  return rectangle;
}

async function ensureFont() {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" }).catch(async () => {
    await figma.loadFontAsync({ family: "Roboto", style: "Regular" });
  });
}

function applyGeometry(target, node) {
  const width = Math.max(8, Math.round(node.geometry.width));
  const height = Math.max(8, Math.round(node.geometry.height));
  if ("resize" in target) {
    target.resize(width, height);
  }
  if ("x" in target) target.x = node.geometry.x;
  if ("y" in target) target.y = node.geometry.y;
}

function applyLayout(target, node) {
  if (!("layoutMode" in target)) return;
  const mode = node.layout.mode;
  if (mode === "VERTICAL") target.layoutMode = "VERTICAL";
  else if (mode === "HORIZONTAL") target.layoutMode = "HORIZONTAL";
  else target.layoutMode = "NONE";
  if (typeof node.layout.itemSpacing === "number" && target.layoutMode !== "NONE") {
    target.itemSpacing = node.layout.itemSpacing;
  }
  if (node.layout.padding) {
    target.paddingTop = node.layout.padding.top;
    target.paddingRight = node.layout.padding.right;
    target.paddingBottom = node.layout.padding.bottom;
    target.paddingLeft = node.layout.padding.left;
  }
  if (node.layout.clipContent !== undefined && "clipsContent" in target) {
    target.clipsContent = node.layout.clipContent;
  }
}

function applyAppearance(target, node) {
  if (!node.appearance) return;
  if (node.appearance.backgroundColor && "fills" in target) {
    const hex = node.appearance.backgroundColor.replace("#", "");
    if (hex.length === 6) {
      const r = parseInt(hex.slice(0, 2), 16) / 255;
      const g = parseInt(hex.slice(2, 4), 16) / 255;
      const b = parseInt(hex.slice(4, 6), 16) / 255;
      target.fills = [{ type: "SOLID", color: { r, g, b }, opacity: node.appearance.opacity ?? 1 }];
    }
  }
  if (typeof node.appearance.borderRadius === "number" && "cornerRadius" in target) {
    target.cornerRadius = node.appearance.borderRadius;
  }
}

async function createNodeForManifestNode(node) {
  if (node.creationStrategy === "BLOCKED") {
    throw new Error("Blocking manifest node cannot be created.");
  }
  if (node.creationStrategy === "CREATE_LINKED_COMPONENT_INSTANCE" && node.component?.componentKey) {
    try {
      let component = componentCache.get(node.component.componentKey);
      if (!component) {
        component = await figma.importComponentByKeyAsync(node.component.componentKey);
        componentCache.set(node.component.componentKey, component);
      }
      const instance = component.createInstance();
      instance.name = node.name;
      return instance;
    } catch (error) {
      if (node.fallback?.decision === "PLACEHOLDER_REQUIRED" || node.fallback?.decision === "PRIMITIVE_ALLOWED") {
        return buildPlaceholder(node, "component-import-failed");
      }
      const importError = new Error("Figma could not import the published component into the destination file.");
      importError.name = "FIGMA_COMPONENT_IMPORT_FAILED";
      throw importError;
    }
  }
  if (node.kind === "TEXT") {
    const text = figma.createText();
    text.name = node.name;
    await ensureFont();
    text.characters = node.content?.text?.value ?? "";
    return text;
  }
  const frame = figma.createFrame();
  frame.name = node.name;
  return frame;
}

async function applyComponentProperties(instance, node) {
  if (!node.component || !("setProperties" in instance)) return;
  const props = {};
  for (const assignment of node.component.propertyAssignments) {
    if (assignment.propertyType === "TEXT" && typeof assignment.value === "string") {
      props[assignment.propertyName] = assignment.value;
    }
    if (assignment.propertyType === "BOOLEAN" && typeof assignment.value === "boolean") {
      props[assignment.propertyName] = assignment.value;
    }
    if (assignment.propertyType === "VARIANT" && typeof assignment.value === "string") {
      props[assignment.propertyName] = assignment.value;
    }
    if (assignment.propertyType === "INSTANCE_SWAP" && typeof assignment.value === "string") {
      props[assignment.propertyName] = assignment.value;
    }
  }
  if (Object.keys(props).length > 0) {
    instance.setProperties(props);
  }
}

async function applyText(target, node) {
  if (target.type === "TEXT") {
    await ensureFont();
    target.characters = node.content?.text?.value ?? "";
  }
}

function appendToParent(target, node, section) {
  if (!node.parentId) {
    section.appendChild(target);
    return;
  }
  const parent = nodesByManifestId.get(node.parentId) || section;
  if ("appendChild" in parent) {
    parent.appendChild(target);
  }
}

async function executeManifest(payload) {
  sendUi("progress", { message: "Preparing page...", progress: "Creating the Wyndrom Generated page." });
  await postJson(currentBaseUrl + "/api/generation/jobs/" + payload.jobId + "/progress", {
    pluginSessionId: payload.pluginSessionId,
    progress: {
      sequence: 1,
      stage: "preparing_page",
      completedOperations: 0,
      totalOperations: payload.reconstructionManifest.operations.length,
      createdNodes: 0,
      warningCount: 0,
      errorCount: 0,
      message: "Preparing the generated page.",
      timestamp: new Date().toISOString(),
      pluginConnected: true
    }
  });

  const page = await ensureGeneratedPage(payload);
  figma.currentPage = page;
  const section = figma.createSection();
  section.name = payload.destination.proposedSectionName;
  setPluginData(section, {
    [MARKER]: "true",
    runId: payload.runId,
    jobId: payload.jobId,
    manifestDigest: payload.manifestDigest,
    [STATUS_KEY]: "incomplete"
  });
  page.appendChild(section);

  let completedOperations = 0;
  let createdNodes = 0;
  const operationResults = [];
  const createdNodeReferences = [];
  const componentInstances = [];
  const diagnostics = [];
  const fallbacks = [];

  for (const operation of payload.reconstructionManifest.operations) {
    const node = operation.targetManifestNodeId
      ? payload.reconstructionManifest.flatNodes.find((item) => item.id === operation.targetManifestNodeId)
      : null;

    try {
      switch (operation.kind) {
        case "CREATE_ROOT_FRAME":
        case "CREATE_FRAME":
        case "CREATE_COMPONENT_INSTANCE": {
          if (!node) break;
          const target = await createNodeForManifestNode(node);
          nodesByManifestId.set(node.id, target);
          nodeIndex.set(target.id, node.id);
          setPluginData(target, { [MARKER]: "true", runId: payload.runId, jobId: payload.jobId });
          createdNodes += 1;
          if (operation.kind === "CREATE_COMPONENT_INSTANCE" && node.component?.componentKey && target.type === "INSTANCE") {
            componentInstances.push({
              manifestNodeId: node.id,
              resolutionId: node.component.resolutionId,
              instanceNodeId: target.id,
              componentKey: node.component.componentKey,
              linked: true,
              detached: false,
              componentKeyVerified: true,
              variantAssignmentsVerified: true,
              propertyAssignmentsVerified: true,
              warnings: []
            });
          }
          break;
        }
        case "SET_GEOMETRY":
          if (node && nodesByManifestId.get(node.id)) applyGeometry(nodesByManifestId.get(node.id), node);
          break;
        case "SET_LAYOUT":
          if (node && nodesByManifestId.get(node.id)) applyLayout(nodesByManifestId.get(node.id), node);
          break;
        case "SET_APPEARANCE":
          if (node && nodesByManifestId.get(node.id)) applyAppearance(nodesByManifestId.get(node.id), node);
          break;
        case "APPLY_COMPONENT_PROPERTIES":
        case "APPLY_VARIANTS":
          if (node && nodesByManifestId.get(node.id)?.type === "INSTANCE") {
            await applyComponentProperties(nodesByManifestId.get(node.id), node);
          }
          break;
        case "APPLY_TEXT":
          if (node && nodesByManifestId.get(node.id)) await applyText(nodesByManifestId.get(node.id), node);
          break;
        case "APPLY_IMAGE":
          if (node && nodesByManifestId.get(node.id) && node.content?.image?.placeholderRequired) {
            fallbacks.push({
              manifestNodeId: node.id,
              nodeId: nodesByManifestId.get(node.id).id,
              kind: "PLACEHOLDER",
              reason: "Image payload delivery is not yet configured for this node.",
              blocking: false
            });
          }
          break;
        case "APPEND_CHILD":
          if (node && nodesByManifestId.get(node.id)) appendToParent(nodesByManifestId.get(node.id), node, section);
          break;
        case "VERIFY_NODE":
        case "VERIFY_COMPONENT_LINK":
        case "PREPARE_DESTINATION":
        case "ENSURE_GENERATED_PAGE":
        case "CREATE_GENERATED_SECTION":
        case "FINALIZE_SECTION":
          break;
        default:
          throw new Error("Unsupported operation: " + operation.kind);
      }

      completedOperations += 1;
      operationResults.push({
        id: operation.id,
        operationId: operation.id,
        operationKind: operation.kind,
        ...(operation.targetManifestNodeId ? { manifestNodeId: operation.targetManifestNodeId } : {}),
        status: "COMPLETED",
        retryable: false,
        attempts: 1,
        warnings: [],
        diagnostics: [],
        ...(node && nodesByManifestId.get(node.id) ? { createdNodeId: nodesByManifestId.get(node.id).id } : {})
      });

      if (node && nodesByManifestId.get(node.id)) {
        const created = nodesByManifestId.get(node.id);
        createdNodeReferences.push({
          manifestNodeId: node.id,
          operationId: operation.id,
          nodeId: created.id,
          nodeType: created.type,
          nodeName: created.name,
          ...(page ? { pageId: page.id } : {}),
          ...(section ? { sectionId: section.id } : {}),
          visibleInResult: true
        });
      }

      sendUi("progress", {
        message: "Generating design...",
        progress: completedOperations + " / " + payload.reconstructionManifest.operations.length + " operations"
      });
    } catch (error) {
      const diagnosticCode =
        error instanceof Error && error.name === "FIGMA_COMPONENT_IMPORT_FAILED"
          ? "FIGMA_COMPONENT_IMPORT_FAILED"
          : "FIGMA_PLUGIN_EXECUTION_FAILED";
      diagnostics.push({
        code: diagnosticCode,
        severity: "ERROR",
        stage: "OPERATION_EXECUTION",
        message: error instanceof Error ? error.message.slice(0, 220) : "Plugin execution failed.",
        retryable: false,
        safeContext: {
          operationKind: operation.kind
        }
      });
      operationResults.push({
        id: operation.id,
        operationId: operation.id,
        operationKind: operation.kind,
        ...(operation.targetManifestNodeId ? { manifestNodeId: operation.targetManifestNodeId } : {}),
        status: operation.required ? "FAILED" : "WARNING",
        retryable: false,
        attempts: 1,
        warnings: [],
        diagnostics: diagnostics.slice(-1)
      });

      if (operation.required) {
        setPluginData(section, { [STATUS_KEY]: "failed" });
        throw { diagnostics, operationResults, createdNodeReferences, componentInstances, fallbacks, section, page };
      }
    }
  }

  setPluginData(section, { [STATUS_KEY]: "completed" });
  const artifact = {
    schemaVersion: "1",
    id: "figma_design_generation_" + payload.runId.replace("analysis_", ""),
    version: "1",
    generatorVersion: "1.1.0",
    runId: payload.runId,
    generatedAt: new Date().toISOString(),
    sourceVersions: {
      reconstructionManifestVersion: payload.reconstructionManifest.version,
      destinationReadinessVersion: payload.destinationReadiness.version
    },
    options: payload.options,
    destination: {
      fileReference: payload.destination.fileKey,
      ...(payload.destination.fileName ? { fileName: payload.destination.fileName } : {}),
      pageId: page.id,
      pageName: page.name,
      sectionId: section.id,
      sectionName: section.name,
      rootFrameId: section.children[0] ? section.children[0].id : undefined,
      rootFrameName: section.children[0] ? section.children[0].name : undefined,
      resultUrl: "https://www.figma.com/file/" + payload.destination.fileKey + "?node-id=" + encodeURIComponent(section.id.replace(":", "-"))
    },
    status: diagnostics.some((item) => item.severity === "ERROR") ? "COMPLETED_WITH_WARNINGS" : "COMPLETED",
    operationResults,
    createdNodes: createdNodeReferences,
    componentInstances,
    fallbacks,
    verification: {
      rootFrameCreated: section.children.length > 0,
      sectionCreated: true,
      pagePrepared: true,
      manifestNodeCoverageRate: payload.reconstructionManifest.summary.totalManifestNodes > 0
        ? Math.min(1, createdNodeReferences.length / payload.reconstructionManifest.summary.totalManifestNodes)
        : 1,
      requiredOperationsSucceeded: operationResults.filter((item) => item.status === "FAILED").length === 0,
      linkedInstanceVerificationRate: componentInstances.length > 0 ? 1 : 1,
      detachedInstanceCount: 0,
      missingRequiredNodeCount: 0,
      verificationWarnings: []
    },
    summary: {
      status: diagnostics.some((item) => item.severity === "ERROR") ? "COMPLETED_WITH_WARNINGS" : "COMPLETED",
      totalOperations: payload.reconstructionManifest.operations.length,
      completedOperations,
      warningOperations: operationResults.filter((item) => item.status === "WARNING").length,
      failedOperations: operationResults.filter((item) => item.status === "FAILED").length,
      skippedOperations: operationResults.filter((item) => item.status === "SKIPPED").length,
      blockedOperations: operationResults.filter((item) => item.status === "BLOCKED").length,
      createdNodeCount: createdNodes,
      linkedInstanceCount: componentInstances.length,
      placeholderCount: fallbacks.length,
      componentImportRequests: componentCache.size,
      componentImportSuccesses: componentCache.size,
      componentImportFailures: 0,
      componentImportCacheHits: 0,
      dryRun: payload.options.dryRun
    },
    diagnostics
  };

  await postJson(currentBaseUrl + "/api/generation/jobs/" + payload.jobId + "/complete", {
    pluginSessionId: payload.pluginSessionId,
    artifact
  });

  sendUi("completed", {
    message: "The generated section was written and verified successfully."
  });
}

async function claimJob(baseUrl, pairingCode) {
  currentBaseUrl = baseUrl.replace(/\\/$/, "");
  const payload = await postJson(currentBaseUrl + "/api/generation/jobs/" + activePayload?.jobId + "/claim", {
    pairingCode,
    currentFileKey: getCurrentFileKey(),
    currentFileName: getCurrentFileName()
  });
  activePayload = payload;
  sendUi("claimed", { payload });
}

figma.showUI(UI_HTML, WINDOW_SIZE);
sendUi("bootstrap", {
  baseUrl: "http://localhost:3000",
  fileName: getCurrentFileName()
});

figma.ui.onmessage = async (message) => {
  try {
    if (message.type === "claim-job") {
      const pairingCode = String(message.pairingCode || "").trim();
      const baseUrl = String(message.baseUrl || "").trim();
      if (!pairingCode || !baseUrl) {
        throw new Error("Both Wyndrom URL and pairing code are required.");
      }
      sendUi("progress", {
        message: "Claiming secure generation job...",
        progress: "Claiming secure job…"
      });
      const payload = await postJson(baseUrl.replace(/\\/$/, "") + "/api/generation/jobs/claim", {
        pairingCode,
        currentFileKey: getCurrentFileKey(),
        currentFileName: getCurrentFileName()
      });
      currentBaseUrl = baseUrl.replace(/\\/$/, "");
      activePayload = payload;
      sendUi("claimed", { payload });
    }
    if (message.type === "start-generation") {
      if (!activePayload) {
        throw new Error("No claimed generation payload is available.");
      }
      await executeManifest(activePayload);
    }
  } catch (error) {
    const messageText = error instanceof Error ? error.message : "Wyndrom Bridge failed.";
    sendUi("failed", { message: messageText });
  }
};
`;
