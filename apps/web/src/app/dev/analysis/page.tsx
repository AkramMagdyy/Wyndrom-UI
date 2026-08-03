import { createElement } from "react";
import AnalysisWorkspace from "../../analysis/analysis-workspace";

export const metadata = {
  title: "Developer Analysis Workspace | Wyndrom UI",
  description: "Technical workspace for fixture and real-mode Wyndrom UI analysis."
};

export default function DeveloperAnalysisPage() {
  return createElement(AnalysisWorkspace, {
    nodeEnv: process.env.NODE_ENV
  });
}
