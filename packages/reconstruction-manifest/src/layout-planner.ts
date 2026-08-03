import type {
  PageStructureNodeRecord,
  ReconstructionGeometryPlan,
  ReconstructionLayoutPlan
} from "@wyndrom/shared-types";

const toBehavior = (
  value: "UNKNOWN" | "FIXED" | "HUG" | "FILL" | "AUTO" | undefined
): ReconstructionGeometryPlan["widthBehavior"] =>
  value === "AUTO" || value === undefined || value === "UNKNOWN" ? "UNKNOWN" : value;

export const planGeometry = (
  node: Pick<PageStructureNodeRecord, "geometry" | "layout">
): ReconstructionGeometryPlan => ({
  x: node.geometry.x,
  y: node.geometry.y,
  width: node.geometry.width,
  height: node.geometry.height,
  widthBehavior: toBehavior(node.layout.sizing?.width),
  heightBehavior: toBehavior(node.layout.sizing?.height)
});

export const planLayout = (
  node: Pick<PageStructureNodeRecord, "layout" | "geometry">
): ReconstructionLayoutPlan => {
  const mode =
    node.layout.mode === "HORIZONTAL"
      ? "HORIZONTAL"
      : node.layout.mode === "VERTICAL"
        ? "VERTICAL"
        : node.layout.mode === "GRID"
          ? "FREE"
          : "NONE";
  const primaryAxisSizing =
    mode === "HORIZONTAL"
      ? toBehavior(node.layout.sizing?.width)
      : toBehavior(node.layout.sizing?.height);
  const counterAxisSizing =
    mode === "HORIZONTAL"
      ? toBehavior(node.layout.sizing?.height)
      : toBehavior(node.layout.sizing?.width);

  return {
    mode,
    primaryAxisSizing,
    counterAxisSizing,
    ...(typeof node.layout.gap === "number" ? { gap: node.layout.gap } : {}),
    ...(node.layout.padding ? { padding: node.layout.padding } : {}),
    ...(node.layout.alignment ? { alignment: node.layout.alignment } : {}),
    ...(mode === "FREE"
      ? {
          absolutePositioning: true,
          x: node.geometry.x,
          y: node.geometry.y
        }
      : {})
  };
};
