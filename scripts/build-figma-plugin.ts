import { mkdir, writeFile, rm } from "node:fs/promises";
import path from "node:path";

import { createPluginMainScript } from "../apps/figma-plugin/src/code.js";
import { createPluginUiHtml } from "../apps/figma-plugin/src/ui.js";

const root = path.resolve(process.cwd(), "apps/figma-plugin");
const dist = path.join(root, "dist");

const buildManifest = () => {
  const configuredOrigin =
    process.env.WYNDROM_PLUGIN_ALLOWED_ORIGIN?.trim() || "http://localhost:3000";
  const localhostAllowed =
    configuredOrigin.includes("localhost") || configuredOrigin.includes("127.0.0.1");

  return {
    name: localhostAllowed ? "Wyndrom Bridge (Dev)" : "Wyndrom Bridge",
    id: "com.wyndrom.bridge",
    api: "1.0.0",
    main: "./code.js",
    editorType: ["figma"],
    documentAccess: "dynamic-page",
    networkAccess: {
      allowedDomains: localhostAllowed
        ? [configuredOrigin]
        : [configuredOrigin]
    }
  };
};

const main = async (): Promise<void> => {
  await rm(dist, { recursive: true, force: true });
  await mkdir(dist, { recursive: true });

  const uiHtml = createPluginUiHtml();
  const codeJs = createPluginMainScript(uiHtml);
  const manifest = buildManifest();

  await writeFile(path.join(dist, "ui.html"), uiHtml, "utf8");
  await writeFile(path.join(dist, "code.js"), codeJs, "utf8");
  await writeFile(
    path.join(dist, "manifest.json"),
    JSON.stringify(manifest, null, 2),
    "utf8"
  );
};

void main();
