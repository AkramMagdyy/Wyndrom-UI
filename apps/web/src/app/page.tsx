import { createElement } from "react";
import NewRunSetup from "./new-run-setup";

export const metadata = {
  title: "Wyndrom UI | New Run Setup",
  description: "Configure Production and Figma sources, choose an action, and start a new Wyndrom UI analysis run."
};

export default function HomePage() {
  return createElement(NewRunSetup);
}
