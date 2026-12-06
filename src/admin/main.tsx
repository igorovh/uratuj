import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Admin } from "./Admin";
import "@fontsource-variable/bricolage-grotesque/standard.css";
import "@fontsource-variable/source-serif-4/standard.css";
import "../styles.css";
import "./admin.css";

try {
  const theme = (JSON.parse(localStorage.getItem("uratuj.settings") ?? "{}") as { theme?: string }).theme;
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
} catch {}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Admin />
  </StrictMode>,
);
