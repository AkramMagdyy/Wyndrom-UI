import type {
  DesignSystemComponentRecord,
  PageStructureNodeRecord,
  ResolvedComponentProperty,
  ResolvedInstanceSwapAssignment,
  ResolvedTextAssignment
} from "@wyndrom/shared-types";

const lower = (value: string | undefined): string => (value ?? "").toLowerCase();

export const resolveComponentProperties = (input: {
  node: PageStructureNodeRecord;
  component: DesignSystemComponentRecord;
  textAssignments: ResolvedTextAssignment[];
}): {
  componentProperties: ResolvedComponentProperty[];
  instanceSwapAssignments: ResolvedInstanceSwapAssignment[];
} => {
  const properties: ResolvedComponentProperty[] = [];
  const instanceSwapAssignments: ResolvedInstanceSwapAssignment[] = [];
  const nodeName = lower(input.node.name);
  const hasIcon = nodeName.includes("icon");
  const hasHelper = input.node.kind === "FIELD_GROUP" || nodeName.includes("help");

  for (const property of input.component.propertyDefinitions) {
    if (property.type === "TEXT") {
      const assignment = input.textAssignments.find(
        (item) => item.propertyName === property.name || item.targetName === property.name
      );
      if (assignment) {
        properties.push({
          propertyName: property.name,
          propertyType: "TEXT",
          value: assignment.text,
          confidence: assignment.confidence
        });
      }
      continue;
    }

    if (property.type === "BOOLEAN") {
      const normalizedName = lower(property.name);
      let value: boolean | undefined;

      if (normalizedName.includes("icon")) {
        value = hasIcon;
      } else if (normalizedName.includes("helper")) {
        value = hasHelper;
      } else if (normalizedName.includes("disabled")) {
        value = nodeName.includes("disabled");
      } else if (normalizedName.includes("selected") || normalizedName.includes("checked")) {
        value = nodeName.includes("selected") || nodeName.includes("checked");
      }

      if (typeof value === "boolean") {
        properties.push({
          propertyName: property.name,
          propertyType: "BOOLEAN",
          value,
          confidence: 0.8
        });
      }
      continue;
    }

    if (property.type === "INSTANCE_SWAP") {
      const preferred = property.preferredValues[0];
      instanceSwapAssignments.push({
        propertyName: property.name,
        ...(preferred?.componentKey ? { preferredComponentKey: preferred.componentKey } : {}),
        ...(preferred?.componentName ? { preferredComponentName: preferred.componentName } : {}),
        confidence: 0.62,
        warning: "Recommended only; nested instance execution is out of scope for this phase."
      });
    }
  }

  return {
    componentProperties: properties,
    instanceSwapAssignments
  };
};
