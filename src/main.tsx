import "@fontsource-variable/host-grotesk/wght.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./ui/App";
import { restoreTheme } from "./ui/theme";
import "./ui/styles/base.css";
import "./ui/styles/search.css";
import "./ui/styles/list.css";
import "./ui/styles/cv.css";

restoreTheme();
const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root element");
createRoot(root).render(<StrictMode><App /></StrictMode>);
