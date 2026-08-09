export const RUN_SETUP_DRAFT_STORAGE_KEY = "wyndrom-ui.run-setup-draft";
const RUN_SETUP_DRAFT_VERSION = 2;
const MAX_PRODUCTION_URL_LENGTH = 2048;
const MAX_FIGMA_LINK_LENGTH = 2048;
const MAX_FIGMA_NAME_LENGTH = 80;
const MAX_FILE_KEY_LENGTH = 128;
const MAX_ACTION_LENGTH = 32;
const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const FIGMA_ALLOWED_HOSTS = new Set(["figma.com", "www.figma.com"]);
const FIGMA_ALLOWED_PATH_PREFIXES = new Set(["file", "design"]);

export type RunSetupAction = "ANALYZE" | "RECONSTRUCT" | "COMPARE_SYNC";

export interface RunSetupDraft {
  version: number;
  source: "run-setup";
  action: "ANALYZE";
  productionUrl: string;
  figmaLink: string;
  figmaFileKey: string;
  figmaFileLabel?: string;
  destinationLink?: string;
  destinationFileKey?: string;
  destinationFileLabel?: string;
}

export interface RunSetupStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

type ValidationFailure = {
  ok: false;
  error: string;
};

type ValidationSuccess<T> = {
  ok: true;
  value: T;
};

export type ValidationResult<T> = ValidationSuccess<T> | ValidationFailure;

export interface ValidatedProductionUrl {
  url: string;
  host: string;
  route: string;
}

export interface ParsedFigmaLink {
  link: string;
  fileKey: string;
  fileLabel?: string;
  nodeId?: string;
  branchKey?: string;
}

export interface RunSetupSourceFingerprint {
  productionUrl: string;
  figmaLink: string;
  figmaFileKey: string;
  destinationLink?: string;
  destinationFileKey?: string;
}

const boundText = (value: string, maximumLength: number): string =>
  value.trim().slice(0, maximumLength);

const normalizeHostname = (hostname: string): string =>
  hostname.replace(/\.$/, "").toLowerCase();

const isIPv4Address = (hostname: string): boolean =>
  /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname);

const isPrivateIPv4Address = (hostname: string): boolean =>
  hostname.startsWith("10.") ||
  hostname.startsWith("127.") ||
  hostname.startsWith("192.168.") ||
  hostname.startsWith("169.254.") ||
  /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname);

const isBlockedMetadataHost = (hostname: string): boolean =>
  hostname === "169.254.169.254" ||
  hostname === "metadata.google.internal" ||
  hostname.endsWith(".internal");

const isBlockedHost = (hostname: string): boolean => {
  const normalized = normalizeHostname(hostname);

  if (!normalized) {
    return true;
  }

  if (
    LOCAL_HOSTNAMES.has(normalized) ||
    normalized.endsWith(".localhost") ||
    normalized.endsWith(".local")
  ) {
    return true;
  }

  if (normalized.includes(":")) {
    return (
      normalized === "::1" ||
      normalized === "[::1]" ||
      normalized.startsWith("fc") ||
      normalized.startsWith("fd") ||
      normalized.startsWith("fe80:")
    );
  }

  if (isIPv4Address(normalized) && isPrivateIPv4Address(normalized)) {
    return true;
  }

  return isBlockedMetadataHost(normalized);
};

const getFigmaPathParts = (pathname: string): string[] =>
  pathname
    .split("/")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

const decodeFigmaName = (value: string | undefined): string | undefined => {
  if (!value) {
    return undefined;
  }

  const normalized = boundText(
    value
      .replace(/[-_]+/g, " ")
      .replace(/\s+/g, " "),
    MAX_FIGMA_NAME_LENGTH
  );

  return normalized.length > 0 ? normalized : undefined;
};

export const isAvailableRunSetupAction = (
  action: RunSetupAction
): action is "ANALYZE" => action === "ANALYZE";

export const getRunSetupActionStatus = (
  action: RunSetupAction
): {
  available: boolean;
  statusLabel: string;
  disabledReason?: string;
} => {
  switch (action) {
    case "ANALYZE":
      return {
        available: true,
        statusLabel: "Available"
      };
    case "RECONSTRUCT":
      return {
        available: false,
        statusLabel: "Coming next",
        disabledReason: "Reconstruction is not available in this MVP yet."
      };
    case "COMPARE_SYNC":
      return {
        available: false,
        statusLabel: "Planned",
        disabledReason: "Compare and Sync is planned, but not available yet."
      };
  }
};

export const validateProductionUrl = (
  input: string
): ValidationResult<ValidatedProductionUrl> => {
  const trimmed = boundText(input, MAX_PRODUCTION_URL_LENGTH);

  if (!trimmed) {
    return {
      ok: false,
      error: "Production URL is required."
    };
  }

  let parsed: URL;

  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error: "Enter a valid HTTP or HTTPS Production URL."
    };
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    return {
      ok: false,
      error: "Only HTTP and HTTPS Production URLs are supported."
    };
  }

  if (parsed.username || parsed.password) {
    return {
      ok: false,
      error: "Production URLs with embedded credentials are not allowed."
    };
  }

  if (isBlockedHost(parsed.hostname)) {
    return {
      ok: false,
      error: "This Production URL target is blocked by the current safety policy."
    };
  }

  return {
    ok: true,
    value: {
      url: parsed.toString(),
      host: parsed.host,
      route: `${parsed.pathname}${parsed.search}`
    }
  };
};

export const validateFigmaFileKey = (
  value: string
): ValidationResult<string> => {
  const trimmed = boundText(value, MAX_FILE_KEY_LENGTH);

  if (!trimmed) {
    return {
      ok: false,
      error: "Figma file reference is required."
    };
  }

  if (!/^[A-Za-z0-9]+$/.test(trimmed)) {
    return {
      ok: false,
      error: "The Figma file reference is invalid."
    };
  }

  return {
    ok: true,
    value: trimmed
  };
};

export const parseFigmaDesignLink = (
  input: string,
  label: string = "Figma Design System"
): ValidationResult<ParsedFigmaLink> => {
  const trimmed = boundText(input, MAX_FIGMA_LINK_LENGTH);

  if (!trimmed) {
    return {
      ok: false,
      error: `${label} link is required.`
    };
  }

  let parsed: URL;

  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error: `Enter a valid ${label} design or file link.`
    };
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    return {
      ok: false,
      error: `Only HTTP and HTTPS ${label} links are supported.`
    };
  }

  const hostname = normalizeHostname(parsed.hostname);
  if (!FIGMA_ALLOWED_HOSTS.has(hostname)) {
    return {
      ok: false,
      error: `Only supported figma.com design or file links are allowed for ${label}.`
    };
  }

  const pathParts = getFigmaPathParts(parsed.pathname);
  if (pathParts.length < 2 || !FIGMA_ALLOWED_PATH_PREFIXES.has(pathParts[0] ?? "")) {
    return {
      ok: false,
      error: `Only supported Figma design or file links are allowed for ${label}.`
    };
  }

  const fileKeyResult = validateFigmaFileKey(pathParts[1] ?? "");
  if (!fileKeyResult.ok) {
    return fileKeyResult;
  }

  parsed.search = "";
  parsed.hash = "";
  const fileLabel = decodeFigmaName(pathParts[2]);
  const nodeId = boundText(parsed.searchParams.get("node-id") ?? "", 128);
  const branchKey = boundText(parsed.searchParams.get("branch") ?? "", 128);

  return {
    ok: true,
    value: {
      link: parsed.toString(),
      fileKey: fileKeyResult.value,
      ...(fileLabel ? { fileLabel } : {}),
      ...(nodeId ? { nodeId } : {}),
      ...(branchKey ? { branchKey } : {})
    }
  };
};

export const createNormalizedFigmaDesignLink = (
  fileKey: string,
  fileLabel?: string
): string => {
  const normalizedLabel = fileLabel
    ? fileLabel
        .trim()
        .replace(/\s+/g, "-")
        .replace(/[^A-Za-z0-9-]/g, "")
        .slice(0, MAX_FIGMA_NAME_LENGTH)
    : "";

  return normalizedLabel.length > 0
    ? `https://www.figma.com/design/${fileKey}/${normalizedLabel}`
    : `https://www.figma.com/design/${fileKey}`;
};

export const createRunSetupSourceFingerprint = (
  draft: Pick<
    RunSetupDraft,
    "productionUrl" | "figmaLink" | "figmaFileKey" | "destinationLink" | "destinationFileKey"
  >
): RunSetupSourceFingerprint => ({
  productionUrl: draft.productionUrl,
  figmaLink: draft.figmaLink,
  figmaFileKey: draft.figmaFileKey,
  ...(draft.destinationLink ? { destinationLink: draft.destinationLink } : {}),
  ...(draft.destinationFileKey ? { destinationFileKey: draft.destinationFileKey } : {})
});

export const validateDistinctFigmaFiles = (
  sourceFileKey: string,
  destinationFileKey: string
): ValidationResult<true> => {
  if (sourceFileKey.trim() === destinationFileKey.trim()) {
    return {
      ok: false,
      error: "Destination Figma File must be different from the Figma Design System file."
    };
  }

  return {
    ok: true,
    value: true
  };
};

export const maskFigmaFileKey = (fileKey: string): string => {
  const bounded = boundText(fileKey, MAX_FILE_KEY_LENGTH);
  if (bounded.length <= 8) {
    return bounded;
  }

  return `${bounded.slice(0, 4)}…${bounded.slice(-4)}`;
};

export const createRunSetupDraft = (input: {
  action: RunSetupAction;
  productionUrl: string;
  figmaLink: string;
  destinationLink?: string;
  allowMissingDestination?: boolean;
}): ValidationResult<RunSetupDraft> => {
  if (!isAvailableRunSetupAction(input.action)) {
    return {
      ok: false,
      error: "Only Analyze & Audit can be started in this MVP."
    };
  }

  const productionUrl = validateProductionUrl(input.productionUrl);
  if (!productionUrl.ok) {
    return productionUrl;
  }

  const figmaLink = parseFigmaDesignLink(input.figmaLink, "Figma Design System");
  if (!figmaLink.ok) {
    return figmaLink;
  }

  const allowMissingDestination = input.allowMissingDestination ?? true;
  const destinationLink = input.destinationLink?.trim().length
    ? parseFigmaDesignLink(input.destinationLink, "Destination Figma File")
    : allowMissingDestination
      ? ({
          ok: true,
          value: undefined
        } as const)
      : ({
          ok: false,
          error: "Destination Figma File link is required."
        } as const);

  if (!destinationLink.ok) {
    return destinationLink;
  }

  if (destinationLink.value) {
    const distinctFiles = validateDistinctFigmaFiles(
      figmaLink.value.fileKey,
      destinationLink.value.fileKey
    );

    if (!distinctFiles.ok) {
      return distinctFiles;
    }
  }

  return {
    ok: true,
    value: {
      version: RUN_SETUP_DRAFT_VERSION,
      source: "run-setup",
      action: "ANALYZE",
      productionUrl: productionUrl.value.url,
      figmaLink: figmaLink.value.link,
      figmaFileKey: figmaLink.value.fileKey,
      ...(figmaLink.value.fileLabel ? { figmaFileLabel: figmaLink.value.fileLabel } : {}),
      ...(destinationLink.value
        ? {
            destinationLink: destinationLink.value.link,
            destinationFileKey: destinationLink.value.fileKey,
            ...(destinationLink.value.fileLabel
              ? { destinationFileLabel: destinationLink.value.fileLabel }
              : {})
          }
        : {})
    }
  };
};

export const readRunSetupDraft = (
  storage: RunSetupStorage
): ValidationResult<RunSetupDraft | null> => {
  const raw = storage.getItem(RUN_SETUP_DRAFT_STORAGE_KEY);

  if (!raw) {
    return {
      ok: true,
      value: null
    };
  }

  try {
    const parsed = JSON.parse(raw) as Partial<RunSetupDraft>;
    if (
      ![1, RUN_SETUP_DRAFT_VERSION].includes(parsed.version ?? 0) ||
      parsed.source !== "run-setup" ||
      parsed.action !== "ANALYZE" ||
      typeof parsed.productionUrl !== "string" ||
      typeof parsed.figmaLink !== "string" ||
      typeof parsed.figmaFileKey !== "string"
    ) {
      throw new Error("invalid-draft-shape");
    }

    const draftResult = createRunSetupDraft({
      action: parsed.action,
      productionUrl: parsed.productionUrl,
      figmaLink: parsed.figmaLink,
      ...(typeof parsed.destinationLink === "string"
        ? { destinationLink: parsed.destinationLink }
        : {}),
      allowMissingDestination: true
    });

    if (!draftResult.ok) {
      throw new Error("invalid-draft-values");
    }

    if (draftResult.value.figmaFileKey !== boundText(parsed.figmaFileKey, MAX_FILE_KEY_LENGTH)) {
      throw new Error("invalid-draft-key");
    }

    if (
      typeof parsed.destinationFileKey === "string" &&
      draftResult.value.destinationFileKey &&
      draftResult.value.destinationFileKey !==
        boundText(parsed.destinationFileKey, MAX_FILE_KEY_LENGTH)
    ) {
      throw new Error("invalid-destination-key");
    }

    return {
      ok: true,
      value: {
        ...draftResult.value,
        ...(typeof parsed.figmaFileLabel === "string" && parsed.figmaFileLabel.trim()
          ? { figmaFileLabel: boundText(parsed.figmaFileLabel, MAX_FIGMA_NAME_LENGTH) }
          : {}),
        ...(typeof parsed.destinationFileLabel === "string" &&
        parsed.destinationFileLabel.trim()
          ? {
              destinationFileLabel: boundText(
                parsed.destinationFileLabel,
                MAX_FIGMA_NAME_LENGTH
              )
            }
          : {})
      }
    };
  } catch {
    storage.removeItem(RUN_SETUP_DRAFT_STORAGE_KEY);
    return {
      ok: false,
      error: "Stored run setup draft was invalid and has been cleared safely."
    };
  }
};

export const writeRunSetupDraft = (
  storage: RunSetupStorage,
  draft: RunSetupDraft
): void => {
  storage.setItem(
    RUN_SETUP_DRAFT_STORAGE_KEY,
    JSON.stringify({
      version: draft.version,
      source: draft.source,
      action: draft.action.slice(0, MAX_ACTION_LENGTH),
      productionUrl: draft.productionUrl,
      figmaLink: draft.figmaLink,
      figmaFileKey: draft.figmaFileKey,
      ...(draft.figmaFileLabel ? { figmaFileLabel: draft.figmaFileLabel } : {}),
      ...(draft.destinationLink ? { destinationLink: draft.destinationLink } : {}),
      ...(draft.destinationFileKey ? { destinationFileKey: draft.destinationFileKey } : {}),
      ...(draft.destinationFileLabel
        ? { destinationFileLabel: draft.destinationFileLabel }
        : {})
    })
  );
};

export const clearRunSetupDraft = (storage: RunSetupStorage): void => {
  storage.removeItem(RUN_SETUP_DRAFT_STORAGE_KEY);
};

export const canSubmitRunSetup = (input: {
  action: RunSetupAction;
  productionUrl: string;
  figmaLink: string;
  destinationLink?: string;
}): boolean =>
  createRunSetupDraft(input).ok;

export const buildAnalysisSetupUrl = (
  action: RunSetupAction = "ANALYZE"
): string => `/workspace?action=${encodeURIComponent(action)}&source=setup`;
