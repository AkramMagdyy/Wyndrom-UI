import { createElement } from "react";
import AnalysisWorkspace from "./analysis-workspace";

export const metadata = {
  title: "Analysis Workspace | Wyndrom UI",
  description: "Interactive workspace for fixture and real-mode Wyndrom UI analysis."
};

export default function AnalysisPage() {
  return createElement(AnalysisWorkspace, {
    nodeEnv: process.env.NODE_ENV
  });
}
