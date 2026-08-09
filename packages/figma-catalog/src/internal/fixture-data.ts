import type { RawFigmaSourceBundle } from "./raw-types.js";

export const createFixtureFigmaSourceBundle = (): RawFigmaSourceBundle => ({
  fileKey: "fixture-fleet-ds",
  fileName: "Fleet Design System",
  fileVersion: "v1",
  lastModified: "2026-07-27T09:00:00.000Z",
  editorType: "figma",
  partialFailures: [
    {
      stage: "remote-library-enrichment",
      retryable: true,
      message: "Remote library metadata unavailable for one nested instance.",
      category: "UNKNOWN",
      optional: true
    }
  ],
  endpointResults: [
    {
      endpoint: "FILE",
      status: "SUCCESS",
      httpStatus: 200
    },
    {
      endpoint: "COMPONENTS",
      status: "SUCCESS",
      httpStatus: 200
    },
    {
      endpoint: "COMPONENT_SETS",
      status: "SUCCESS",
      httpStatus: 200
    },
    {
      endpoint: "STYLES",
      status: "SUCCESS",
      httpStatus: 200
    },
    {
      endpoint: "VARIABLES",
      status: "WARNING",
      httpStatus: 429,
      error: {
        code: "FIGMA_RATE_LIMITED",
        category: "RATE_LIMIT",
        message: "Figma rate limit exceeded.",
        retryable: true
      }
    }
  ],
  document: {
    id: "0:0",
    type: "DOCUMENT",
    name: "Fleet Design System",
    children: [
      {
        id: "1:1",
        type: "CANVAS",
        name: "Foundations",
        children: [
          {
            id: "1:10",
            type: "TEXT",
            name: "Typography/Body",
            characters: "Body",
            style: {
              fontFamily: "Inter",
              fontWeight: 400,
              fontSize: 14,
              lineHeightPx: 20
            },
            styles: {
              text: "S:body"
            }
          }
        ]
      },
      {
        id: "2:1",
        type: "CANVAS",
        name: "Core",
        children: [
          {
            id: "2:10",
            type: "COMPONENT_SET",
            name: "Button",
            key: "button-set-key",
            description: "Shared button system",
            children: [
              {
                id: "2:11",
                type: "COMPONENT",
                key: "button-primary-sm-default",
                name: "Type=Primary, Size=Small, State=Default, Icon=None",
                componentPropertyDefinitions: {
                  Label: { type: "TEXT", defaultValue: "Button" },
                  Disabled: { type: "BOOLEAN", defaultValue: false },
                  Icon: {
                    type: "INSTANCE_SWAP",
                    preferredValues: ["icon-plus", "icon-chevron-right"]
                  }
                },
                variantProperties: {
                  Type: "Primary",
                  Size: "Small",
                  State: "Default",
                  Icon: "None"
                },
                layoutMode: "HORIZONTAL",
                paddingTop: 10,
                paddingRight: 16,
                paddingBottom: 10,
                paddingLeft: 16,
                itemSpacing: 8,
                primaryAxisAlignItems: "CENTER",
                counterAxisAlignItems: "CENTER",
                absoluteBoundingBox: {
                  width: 120,
                  height: 36
                },
                fills: [
                  {
                    type: "SOLID",
                    color: { r: 0.11, g: 0.31, b: 0.85, a: 1 }
                  }
                ],
                cornerRadius: 8,
                children: [
                  {
                    id: "2:11:1",
                    type: "TEXT",
                    name: "Label",
                    characters: "Button",
                    style: {
                      fontFamily: "Inter",
                      fontWeight: 600,
                      fontSize: 14,
                      lineHeightPx: 20,
                      textAlignHorizontal: "CENTER"
                    },
                    styles: {
                      text: "S:button"
                    },
                    boundVariables: {
                      fills: { id: "var-color-fg-inverse" }
                    }
                  }
                ],
                boundVariables: {
                  fills: { id: "var-color-brand-600" }
                },
                documentationLinks: [{ uri: "https://example.com/button-docs" }]
              },
              {
                id: "2:12",
                type: "COMPONENT",
                key: "button-secondary-md-hover",
                name: "Type=Secondary, Size=Medium, State=Hover, Icon=Leading",
                variantProperties: {
                  Type: "Secondary",
                  Size: "Medium",
                  State: "Hover",
                  Icon: "Leading"
                },
                layoutMode: "HORIZONTAL",
                paddingTop: 12,
                paddingRight: 18,
                paddingBottom: 12,
                paddingLeft: 18,
                itemSpacing: 8,
                absoluteBoundingBox: {
                  width: 148,
                  height: 40
                },
                fills: [
                  {
                    type: "SOLID",
                    color: { r: 1, g: 1, b: 1, a: 1 }
                  }
                ],
                strokes: [
                  {
                    type: "SOLID",
                    color: { r: 0.11, g: 0.31, b: 0.85, a: 1 }
                  }
                ],
                children: [
                  {
                    id: "2:12:1",
                    type: "INSTANCE",
                    name: "Leading Icon",
                    key: "icon-plus",
                    componentProperties: {
                      Icon: { type: "INSTANCE_SWAP", value: "plus" }
                    }
                  },
                  {
                    id: "2:12:2",
                    type: "TEXT",
                    name: "Label",
                    characters: "Create user",
                    style: {
                      fontFamily: "Inter",
                      fontWeight: 600,
                      fontSize: 14,
                      lineHeightPx: 20
                    }
                  }
                ]
              }
            ]
          },
          {
            id: "2:20",
            type: "COMPONENT",
            key: "input-default-key",
            name: "Input / Text Field",
            description: "Input with label and helper text",
            layoutMode: "VERTICAL",
            itemSpacing: 6,
            absoluteBoundingBox: {
              width: 280,
              height: 88
            },
            componentPropertyDefinitions: {
              Error: { type: "BOOLEAN", defaultValue: false },
              Placeholder: { type: "TEXT", defaultValue: "Search..." }
            },
            children: [
              {
                id: "2:20:1",
                type: "TEXT",
                name: "Label",
                characters: "User name",
                style: {
                  fontFamily: "Inter",
                  fontWeight: 500,
                  fontSize: 12,
                  lineHeightPx: 16
                }
              },
              {
                id: "2:20:2",
                type: "FRAME",
                name: "Field",
                layoutMode: "HORIZONTAL",
                paddingTop: 10,
                paddingRight: 12,
                paddingBottom: 10,
                paddingLeft: 12,
                itemSpacing: 8,
                absoluteBoundingBox: {
                  width: 280,
                  height: 40
                },
                strokes: [
                  {
                    type: "SOLID",
                    color: { r: 0.82, g: 0.84, b: 0.89, a: 1 }
                  }
                ],
                children: [
                  {
                    id: "2:20:2:1",
                    type: "INSTANCE",
                    name: "Leading Icon",
                    key: "icon-search"
                  },
                  {
                    id: "2:20:2:2",
                    type: "TEXT",
                    name: "Placeholder",
                    characters: "Search..."
                  }
                ]
              },
              {
                id: "2:20:3",
                type: "TEXT",
                name: "Helper",
                characters: "Helper text"
              }
            ]
          },
          {
            id: "2:30",
            type: "COMPONENT",
            key: "status-badge-success",
            name: "Badge / Status",
            absoluteBoundingBox: {
              width: 90,
              height: 24
            },
            layoutMode: "HORIZONTAL",
            itemSpacing: 4,
            children: [
              {
                id: "2:30:1",
                type: "TEXT",
                name: "Text",
                characters: "Active"
              }
            ]
          },
          {
            id: "2:40",
            type: "COMPONENT",
            key: "table-row-user",
            name: "Table / User Row",
            absoluteBoundingBox: {
              width: 960,
              height: 48
            },
            layoutMode: "HORIZONTAL",
            itemSpacing: 12,
            children: [
              {
                id: "2:40:1",
                type: "TEXT",
                name: "Name Cell",
                characters: "Afaq"
              },
              {
                id: "2:40:2",
                type: "INSTANCE",
                name: "Status Badge",
                key: "status-badge-success"
              },
              {
                id: "2:40:3",
                type: "INSTANCE",
                name: "Action Button",
                key: "button-secondary-md-hover"
              }
            ]
          }
        ]
      },
      {
        id: "3:1",
        type: "CANVAS",
        name: "Product Extensions",
        children: [
          {
            id: "3:10",
            type: "COMPONENT",
            key: "fleet-status-card",
            name: "Fleet / Vehicle Status Card",
            description: "Product-specific card that reuses badge and button",
            layoutMode: "VERTICAL",
            itemSpacing: 12,
            absoluteBoundingBox: {
              width: 320,
              height: 180
            },
            children: [
              {
                id: "3:10:1",
                type: "TEXT",
                name: "Title",
                characters: "Vehicle 102"
              },
              {
                id: "3:10:2",
                type: "INSTANCE",
                name: "Badge",
                key: "status-badge-success"
              },
              {
                id: "3:10:3",
                type: "INSTANCE",
                name: "Action",
                key: "button-primary-sm-default"
              }
            ]
          },
          {
            id: "3:20",
            type: "COMPONENT",
            name: "Component 1",
            description: "Intentionally incomplete fixture without key"
          }
        ]
      }
    ]
  },
  variableCollections: [
    {
      id: "vc-colors",
      name: "Colors",
      defaultModeId: "mode-light",
      modes: [
        { modeId: "mode-light", name: "Light" },
        { modeId: "mode-dark", name: "Dark" }
      ]
    },
    {
      id: "vc-spacing",
      name: "Spacing",
      defaultModeId: "mode-base",
      modes: [{ modeId: "mode-base", name: "Base" }]
    },
    {
      id: "vc-product",
      name: "Fleet Product Theme",
      defaultModeId: "mode-fleet",
      modes: [{ modeId: "mode-fleet", name: "Fleet" }]
    }
  ],
  variables: [
    {
      id: "var-color-brand-600",
      name: "color/brand/600",
      resolvedType: "COLOR",
      variableCollectionId: "vc-colors",
      valuesByMode: {
        "mode-light": "#1D4ED8",
        "mode-dark": "#60A5FA"
      }
    },
    {
      id: "var-color-fg-inverse",
      name: "color/fg/inverse",
      resolvedType: "COLOR",
      variableCollectionId: "vc-colors",
      valuesByMode: {
        "mode-light": "#FFFFFF",
        "mode-dark": "#111827"
      },
      aliasTo: "var-color-brand-600"
    },
    {
      id: "var-space-4",
      name: "space/4",
      resolvedType: "FLOAT",
      variableCollectionId: "vc-spacing",
      valuesByMode: {
        "mode-base": 4
      }
    },
    {
      id: "var-space-8",
      name: "space/8",
      resolvedType: "FLOAT",
      variableCollectionId: "vc-spacing",
      valuesByMode: {
        "mode-base": 8
      },
      aliasTo: "var-space-4"
    },
    {
      id: "var-alias-cycle-a",
      name: "alias/cycle/a",
      resolvedType: "STRING",
      variableCollectionId: "vc-product",
      valuesByMode: {
        "mode-fleet": null
      },
      aliasTo: "var-alias-cycle-b"
    },
    {
      id: "var-alias-cycle-b",
      name: "alias/cycle/b",
      resolvedType: "STRING",
      variableCollectionId: "vc-product",
      valuesByMode: {
        "mode-fleet": null
      },
      aliasTo: "var-alias-cycle-a"
    }
  ],
  styles: [
    {
      id: "style-text-button",
      key: "style-text-button-key",
      name: "Text/Button",
      styleType: "TEXT",
      appliedProperties: {
        fontFamily: "Inter",
        fontSize: "14",
        fontWeight: "600"
      }
    },
    {
      id: "style-fill-brand",
      name: "Fill/Brand",
      styleType: "FILL",
      appliedProperties: {
        color: "#1D4ED8"
      }
    }
  ]
});
