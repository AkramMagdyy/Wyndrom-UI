import { createElement } from "react";
import AgentWorkspace from "./workspace";

export const metadata = {
  title: "Workspace | Wyndrom UI",
  description: "Agent-guided workflow for turning a live interface into an editable Figma design."
};

export default function WorkspacePage() {
  return createElement(AgentWorkspace, {
    nodeEnv: process.env.NODE_ENV
  });
}
