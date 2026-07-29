import type { PageStructureLayout, RawCapturedElement } from "@wyndrom/shared-types";

const round = (value: number, precision = 2): number =>
  Number(value.toFixed(precision));

const median = (values: number[]): number | undefined => {
  if (values.length === 0) {
    return undefined;
  }

  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  const value =
    sorted.length % 2 === 0
      ? ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2
      : (sorted[middle] ?? 0);

  return round(value);
};

const inferSizing = (
  element: RawCapturedElement,
  children: RawCapturedElement[]
): NonNullable<PageStructureLayout["sizing"]> => {
  if (children.length === 0) {
    return {
      width:
        element.textContent && element.bounds.width < 240 ? "HUG" : "FIXED",
      height:
        element.textContent && element.bounds.height < 96 ? "HUG" : "FIXED"
    };
  }

  const rightMost = Math.max(...children.map((child) => child.bounds.x + child.bounds.width));
  const bottomMost = Math.max(...children.map((child) => child.bounds.y + child.bounds.height));
  const fillWidth = element.bounds.width > 0 && rightMost - element.bounds.x >= element.bounds.width * 0.9;
  const fillHeight =
    element.bounds.height > 0 && bottomMost - element.bounds.y >= element.bounds.height * 0.9;

  return {
    width: fillWidth ? "FILL" : "FIXED",
    height: fillHeight ? "FILL" : "FIXED"
  };
};

export const inferLayout = (
  element: RawCapturedElement,
  children: RawCapturedElement[]
): PageStructureLayout => {
  if (children.length === 0) {
    return {
      mode: "NONE",
      sizing: inferSizing(element, children)
    };
  }

  const styles = element.computedStyles;
  const display = styles.display ?? "";
  const position = styles.position ?? "";
  const orderedByY = [...children].sort((left, right) => left.bounds.y - right.bounds.y);
  const orderedByX = [...children].sort((left, right) => left.bounds.x - right.bounds.x);
  const horizontalGaps = orderedByX
    .slice(1)
    .map((child, index) => child.bounds.x - (orderedByX[index]?.bounds.x ?? 0) - (orderedByX[index]?.bounds.width ?? 0))
    .filter((gap) => gap >= 0);
  const verticalGaps = orderedByY
    .slice(1)
    .map((child, index) => child.bounds.y - (orderedByY[index]?.bounds.y ?? 0) - (orderedByY[index]?.bounds.height ?? 0))
    .filter((gap) => gap >= 0);
  const minX = Math.min(...children.map((child) => child.bounds.x));
  const minY = Math.min(...children.map((child) => child.bounds.y));
  const maxRight = Math.max(...children.map((child) => child.bounds.x + child.bounds.width));
  const maxBottom = Math.max(...children.map((child) => child.bounds.y + child.bounds.height));
  const overlapDetected = children.some((child, index) =>
    children.slice(index + 1).some((other) =>
      child.bounds.x < other.bounds.x + other.bounds.width &&
      child.bounds.x + child.bounds.width > other.bounds.x &&
      child.bounds.y < other.bounds.y + other.bounds.height &&
      child.bounds.y + child.bounds.height > other.bounds.y
    )
  );
  const sameRowVariance =
    Math.max(...children.map((child) => child.bounds.y)) -
    Math.min(...children.map((child) => child.bounds.y));
  const sameColumnVariance =
    Math.max(...children.map((child) => child.bounds.x)) -
    Math.min(...children.map((child) => child.bounds.x));
  const distinctRows = new Set(children.map((child) => Math.round(child.bounds.y / 24))).size;
  const distinctColumns = new Set(children.map((child) => Math.round(child.bounds.x / 24))).size;

  let mode: PageStructureLayout["mode"] = "FREE";

  if (display === "grid" || (distinctRows > 1 && distinctColumns > 1 && children.length >= 4)) {
    mode = "GRID";
  } else if (display === "flex" && styles["flex-direction"] === "column") {
    mode = "VERTICAL";
  } else if (display === "flex") {
    mode = "HORIZONTAL";
  } else if (position === "absolute" || position === "fixed" || overlapDetected) {
    mode = "FREE";
  } else if (sameRowVariance <= Math.max(24, element.bounds.height * 0.1)) {
    mode = "HORIZONTAL";
  } else if (sameColumnVariance <= Math.max(24, element.bounds.width * 0.1)) {
    mode = "VERTICAL";
  } else {
    mode = "FREE";
  }

  return {
    mode,
    ...(mode === "GRID" ? { columns: Math.max(1, distinctColumns) } : {}),
    ...(mode === "HORIZONTAL"
      ? {
          gap: median(horizontalGaps),
          alignment: {
            primary: "START",
            counter: "CENTER"
          }
        }
      : {}),
    ...(mode === "VERTICAL"
      ? {
          gap: median(verticalGaps),
          alignment: {
            primary: "START",
            counter: "STRETCH"
          }
        }
      : {}),
    ...(mode === "GRID"
      ? {
          gap: median([...horizontalGaps, ...verticalGaps].filter((value) => value >= 0))
        }
      : {}),
    ...(children.length > 0
      ? {
          padding: {
            top: round(Math.max(0, minY - element.bounds.y)),
            right: round(Math.max(0, element.bounds.x + element.bounds.width - maxRight)),
            bottom: round(Math.max(0, element.bounds.y + element.bounds.height - maxBottom)),
            left: round(Math.max(0, minX - element.bounds.x))
          }
        }
      : {}),
    sizing: inferSizing(element, children)
  };
};
