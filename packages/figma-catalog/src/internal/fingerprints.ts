import { createHash } from "node:crypto";

import type { RawFigmaNode } from "./raw-types.js";

const simplifyName = (value: string): string =>
  value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const collectTextRoles = (node: RawFigmaNode): string[] => {
  const roles: string[] = [];

  for (const child of node.children ?? []) {
    if (child.type === "TEXT") {
      roles.push(simplifyName(child.name));
    }

    roles.push(...collectTextRoles(child));
  }

  return roles.sort();
};

const collectNestedKeys = (node: RawFigmaNode): string[] => {
  const keys: string[] = [];

  for (const child of node.children ?? []) {
    if (child.type === "INSTANCE" && child.key) {
      keys.push(child.key);
    }

    keys.push(...collectNestedKeys(child));
  }

  return keys.sort();
};

export const createStructuralFingerprint = (node: RawFigmaNode): string => {
  const payload = {
    type: node.type,
    layoutMode: node.layoutMode ?? "NONE",
    childTypes: (node.children ?? []).map((child) => child.type).sort(),
    childCount: node.children?.length ?? 0,
    propertyTypes: Object.values(node.componentPropertyDefinitions ?? {})
      .map((property) => property.type)
      .sort(),
    variantAxes: Object.keys(node.variantProperties ?? {}).sort(),
    nestedKeys: collectNestedKeys(node),
    textRoles: collectTextRoles(node),
    hasLabel: collectTextRoles(node).some((role) => role.includes("label"))
  };

  return createHash("sha1")
    .update(JSON.stringify(payload))
    .digest("hex");
};

export const createVisualSignature = (node: RawFigmaNode): {
  width?: number;
  height?: number;
  aspectRatio?: number;
  fillCategories: string[];
  hasBorder: boolean;
  radius: number | null;
  paddingDensity: "compact" | "comfortable" | "spacious" | "unknown";
  hasIcon: boolean;
  hasShadow: boolean;
  typographySummary?: string;
} => {
  const width = node.absoluteBoundingBox?.width;
  const height = node.absoluteBoundingBox?.height;
  const totalPadding =
    (node.paddingTop ?? 0) +
    (node.paddingRight ?? 0) +
    (node.paddingBottom ?? 0) +
    (node.paddingLeft ?? 0);

  const paddingDensity =
    totalPadding === 0
      ? "unknown"
      : totalPadding <= 24
        ? "compact"
        : totalPadding <= 48
          ? "comfortable"
          : "spacious";

  const typographyNodes = (node.children ?? []).filter((child) => child.type === "TEXT");
  const typographySummary =
    typographyNodes.length > 0
      ? typographyNodes
          .map((child) => `${child.style?.fontFamily ?? "unknown"}-${child.style?.fontSize ?? 0}`)
          .join("|")
      : undefined;

  return {
    ...(typeof width === "number" ? { width } : {}),
    ...(typeof height === "number" ? { height } : {}),
    ...(width && height
      ? { aspectRatio: Number((width / height).toFixed(3)) }
      : {}),
    fillCategories: (node.fills ?? []).map((fill) => fill.type).sort(),
    hasBorder: (node.strokes?.length ?? 0) > 0,
    radius: node.cornerRadius ?? null,
    paddingDensity,
    hasIcon: (node.children ?? []).some(
      (child) =>
        child.type === "INSTANCE" &&
        simplifyName(child.name).includes("icon")
    ),
    hasShadow: (node.effects?.length ?? 0) > 0,
    ...(typographySummary ? { typographySummary } : {})
  };
};
