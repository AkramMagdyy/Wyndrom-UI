import type {
  FigmaComponentCategory,
  NormalizedUIElement
} from "@wyndrom/shared-types";

import type { RawFigmaNode } from "./raw-types.js";

const CATEGORY_KEYWORDS: Array<{
  category: FigmaComponentCategory;
  keywords: string[];
}> = [
  { category: "BUTTON", keywords: ["button"] },
  { category: "ICON_BUTTON", keywords: ["icon button"] },
  { category: "INPUT", keywords: ["input", "text field"] },
  { category: "TEXT_AREA", keywords: ["textarea"] },
  { category: "SELECT", keywords: ["select", "dropdown"] },
  { category: "CHECKBOX", keywords: ["checkbox"] },
  { category: "RADIO", keywords: ["radio"] },
  { category: "SWITCH", keywords: ["switch", "toggle"] },
  { category: "TAB", keywords: ["tab"] },
  { category: "BADGE", keywords: ["badge", "status"] },
  { category: "CARD", keywords: ["card"] },
  { category: "TABLE_ROW", keywords: ["table /", "row"] },
  { category: "TABLE", keywords: ["table"] },
  { category: "PAGINATION", keywords: ["pagination"] },
  { category: "FILTER", keywords: ["filter"] },
  { category: "SEARCH", keywords: ["search"] },
  { category: "NAVIGATION", keywords: ["nav"] },
  { category: "SIDEBAR", keywords: ["sidebar"] },
  { category: "HEADER", keywords: ["header"] },
  { category: "MODAL", keywords: ["modal"] },
  { category: "DRAWER", keywords: ["drawer"] },
  { category: "TOOLTIP", keywords: ["tooltip"] },
  { category: "EMPTY_STATE", keywords: ["empty"] },
  { category: "STATUS_INDICATOR", keywords: ["status"] },
  { category: "ICON", keywords: ["icon"] }
];

const normalize = (value: string): string =>
  value.toLowerCase().replace(/\s+/g, " ").trim();

export const inferComponentCategory = (
  node: RawFigmaNode,
  pageName: string,
  hierarchyText: string = ""
): {
  category: FigmaComponentCategory;
  evidence: string[];
  confidence: number;
  reviewRecommended: boolean;
  supportedElementTypes: NormalizedUIElement["type"][];
} => {
  const haystack = normalize(
    [pageName, hierarchyText, node.name, node.description ?? ""]
      .filter(Boolean)
      .join(" ")
  );
  const evidence: string[] = [];

  for (const candidate of CATEGORY_KEYWORDS) {
    if (candidate.keywords.some((keyword) => haystack.includes(keyword))) {
      evidence.push(`Matched keyword group for ${candidate.category}.`);

      return {
        category:
          pageName.toLowerCase().includes("product")
            ? "PRODUCT_SPECIFIC"
            : candidate.category,
        evidence,
        confidence: 0.82,
        reviewRecommended: candidate.category === "UNKNOWN",
        supportedElementTypes: mapCategoryToElementTypes(candidate.category)
      };
    }
  }

  if (pageName.toLowerCase().includes("product")) {
    return {
      category: "PRODUCT_SPECIFIC",
      evidence: ["Component originates from product extension page."],
      confidence: 0.7,
      reviewRecommended: true,
      supportedElementTypes: ["unknown"]
    };
  }

  return {
    category: "UNKNOWN",
    evidence: ["No deterministic category rule matched."],
    confidence: 0.3,
    reviewRecommended: true,
    supportedElementTypes: ["unknown"]
  };
};

const mapCategoryToElementTypes = (
  category: FigmaComponentCategory
): NormalizedUIElement["type"][] => {
  switch (category) {
    case "BUTTON":
    case "ICON_BUTTON":
      return ["button"];
    case "INPUT":
    case "TEXT_AREA":
      return ["input"];
    case "SELECT":
      return ["select"];
    case "TABLE":
      return ["table"];
    case "TABLE_ROW":
      return ["table-row"];
    case "TABLE_CELL":
      return ["table-cell"];
    case "BADGE":
    case "STATUS_INDICATOR":
      return ["badge"];
    default:
      return ["unknown"];
  }
};
