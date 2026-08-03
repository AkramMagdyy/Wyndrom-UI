import type { DesignSystemComponentRecord, PageStructureNodeRecord } from "@wyndrom/shared-types";

const round = (value: number): number => Number(value.toFixed(4));

export const scoreLayoutCompatibility = (
  node: Pick<PageStructureNodeRecord, "geometry" | "layout">,
  candidate: Pick<DesignSystemComponentRecord, "geometry" | "layout">
): number => {
  let score = 0.5;

  if (candidate.layout?.mode && node.layout.mode !== "NONE") {
    score += candidate.layout.mode === node.layout.mode ? 0.25 : -0.1;
  }

  if (candidate.geometry && node.geometry.width > 0 && node.geometry.height > 0) {
    const nodeRatio = node.geometry.width / Math.max(node.geometry.height, 1);
    const componentRatio = candidate.geometry.width / Math.max(candidate.geometry.height, 1);
    const ratioDifference = Math.abs(nodeRatio - componentRatio);
    score += ratioDifference <= 0.35 ? 0.2 : ratioDifference <= 0.8 ? 0.08 : -0.1;
  }

  if (typeof node.layout.gap === "number" && typeof candidate.layout?.itemSpacing === "number") {
    const difference = Math.abs(node.layout.gap - candidate.layout.itemSpacing);
    score += difference <= 8 ? 0.05 : difference <= 24 ? 0.02 : -0.04;
  }

  return Math.max(0, Math.min(1, round(score)));
};
