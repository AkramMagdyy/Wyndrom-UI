import type { CaptureSummary, ProductionPageCapture, RawCapturedElement } from "@wyndrom/shared-types";

const count = (
  elements: RawCapturedElement[],
  predicate: (element: RawCapturedElement) => boolean
): number => elements.filter(predicate).length;

export const generateCaptureSummary = (
  capture: ProductionPageCapture
): CaptureSummary => {
  const elements = capture.elements;
  return {
    pageInformation: {
      requestedUrl: capture.requestedUrl ?? capture.pageUrl,
      finalUrl: capture.finalUrl ?? capture.pageUrl,
      ...(capture.pageMetadata?.title ? { pageTitle: capture.pageMetadata.title } : {}),
      viewport:
        capture.viewport ?? {
          width: 1440,
          height: 1024,
          deviceScaleFactor: 1,
          isMobile: false,
          hasTouch: false,
          locale: "en-US",
          timezone: "UTC",
          colorScheme: "light",
          reducedMotion: "reduce"
        },
      ...(capture.pageMetadata?.documentWidth
        ? { documentWidth: capture.pageMetadata.documentWidth }
        : {}),
      ...(capture.pageMetadata?.documentHeight
        ? { documentHeight: capture.pageMetadata.documentHeight }
        : {}),
      captureDurationMs:
        capture.startedAt && capture.completedAt
          ? new Date(capture.completedAt).getTime() -
            new Date(capture.startedAt).getTime()
          : 0,
      captureStatus: capture.status
    },
    structuralCoverage: {
      totalDomElementsInspected: elements.length,
      totalElementsCaptured: elements.length,
      visibleElements: count(elements, (element) => element.visibilityState === "VISIBLE"),
      hiddenStructuralElements: count(elements, (element) => element.visibilityState === "HIDDEN"),
      textElements: count(elements, (element) => element.nodeType === "text"),
      formControls: count(elements, (element) => Boolean(element.inputType)),
      images: count(elements, (element) => element.tagName === "img"),
      svgs: count(elements, (element) => element.namespace === "http://www.w3.org/2000/svg"),
      iframes: count(elements, (element) => element.tagName === "iframe"),
      shadowRoots: count(elements, (element) => element.nodeType === "shadow-root"),
      pseudoElements: elements.reduce(
        (sum, element) => sum + element.pseudoElements.length,
        0
      )
    },
    layoutCoverage: {
      flexContainers: count(elements, (element) => element.computedStyles.display === "flex"),
      gridContainers: count(elements, (element) => element.computedStyles.display === "grid"),
      absolutelyPositionedElements: count(
        elements,
        (element) => element.computedStyles.position === "absolute"
      ),
      fixedElements: count(elements, (element) => element.computedStyles.position === "fixed"),
      stickyElements: count(elements, (element) => element.computedStyles.position === "sticky"),
      scrollContainers: count(elements, (element) =>
        ["auto", "scroll"].includes(element.computedStyles.overflow ?? "")
      ),
      potentialVirtualizedContainers: count(elements, (element) =>
        element.warnings.some((warning) => warning.includes("virtualized"))
      )
    },
    semanticCoverage: {
      buttons: count(elements, (element) => element.role === "button"),
      links: count(elements, (element) => element.tagName === "a"),
      inputs: count(elements, (element) => element.tagName === "input"),
      selects: count(elements, (element) => element.tagName === "select"),
      checkboxes: count(elements, (element) => element.inputType === "checkbox"),
      radioControls: count(elements, (element) => element.inputType === "radio"),
      tables: count(elements, (element) => element.tagName === "table"),
      headings: count(elements, (element) => /^h[1-6]$/.test(element.tagName)),
      navigationRegions: count(elements, (element) => element.role === "navigation"),
      landmarkRegions: count(elements, (element) =>
        ["banner", "main", "navigation", "contentinfo"].includes(element.role ?? "")
      )
    },
    captureWarnings: capture.warnings
  };
};
