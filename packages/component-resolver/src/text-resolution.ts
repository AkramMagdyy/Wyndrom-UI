import type {
  DesignSystemComponentRecord,
  PageStructureNodeRecord,
  ResolvedTextAssignment
} from "@wyndrom/shared-types";

const GENERIC_NODE_NAMES = new Set([
  "button",
  "input",
  "field group",
  "form",
  "card",
  "section",
  "list item",
  "text",
  "label"
]);

const sanitizeText = (value: string): string =>
  value.replace(/\s+/g, " ").trim().slice(0, 160);

export const resolveTextAssignments = (input: {
  node: PageStructureNodeRecord;
  component: DesignSystemComponentRecord;
  childNodes: PageStructureNodeRecord[];
}): ResolvedTextAssignment[] => {
  const assignments: ResolvedTextAssignment[] = [];
  const nodeName = sanitizeText(input.node.name);

  const directText =
    nodeName.length > 0 && !GENERIC_NODE_NAMES.has(nodeName.toLowerCase()) ? nodeName : "";

  for (const slot of input.component.textSlots) {
    const normalizedSlot = slot.name.toLowerCase();
    const child = input.childNodes.find((item) => {
      const childName = item.name.toLowerCase();
      return (
        (normalizedSlot.includes("label") && item.kind === "LABEL") ||
        (normalizedSlot.includes("helper") && item.kind === "TEXT") ||
        (normalizedSlot.includes("title") && childName.length > 0) ||
        (normalizedSlot.includes("description") && childName.length > 0)
      );
    });

    const text = sanitizeText(child?.name ?? directText ?? "");
    if (!text) {
      continue;
    }

    assignments.push({
      targetName: slot.name,
      ...(slot.propertyReference ? { propertyName: slot.propertyReference } : {}),
      text,
      confidence: child ? 0.86 : 0.74
    });
  }

  if (assignments.length === 0 && directText) {
    const textProperty = input.component.propertyDefinitions.find(
      (property) => property.type === "TEXT"
    );
    if (textProperty) {
      assignments.push({
        targetName: textProperty.name,
        propertyName: textProperty.name,
        text: directText,
        confidence: 0.72
      });
    }
  }

  return assignments;
};
