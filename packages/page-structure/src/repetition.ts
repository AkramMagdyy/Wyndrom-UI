import type { PageStructureNode, PageStructureNodeRecord } from "@wyndrom/shared-types";

const signatureOf = (node: Pick<PageStructureNodeRecord, "kind" | "childIds" | "geometry">): string =>
  [
    node.kind,
    node.childIds.length,
    Math.round(node.geometry.width / 24),
    Math.round(node.geometry.height / 24)
  ].join(":");

export const findRepeatedGroups = (
  children: PageStructureNode[]
): Array<{ signature: string; memberIds: string[] }> => {
  const buckets = new Map<string, string[]>();

  for (const child of children) {
    const signature = signatureOf(child);
    const existing = buckets.get(signature) ?? [];
    existing.push(child.id);
    buckets.set(signature, existing);
  }

  return [...buckets.entries()]
    .filter(([, memberIds]) => memberIds.length >= 2)
    .map(([signature, memberIds]) => ({
      signature,
      memberIds
    }));
};
