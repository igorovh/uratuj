import { useEffect, useState } from "react";
import type { Settings } from "./App";

const darkQuery = matchMedia("(prefers-color-scheme: dark)");

/** Resolved theme: the saved choice, or the system setting when there is none. */
export function useTheme(theme: Settings["theme"]) {
  const [systemDark, setSystemDark] = useState(darkQuery.matches);
  useEffect(() => {
    const onChange = () => setSystemDark(darkQuery.matches);
    darkQuery.addEventListener("change", onChange);
    return () => darkQuery.removeEventListener("change", onChange);
  }, []);
  const resolved = theme ?? (systemDark ? "dark" : "light");
  useEffect(() => {
    document.documentElement.dataset.theme = resolved;
  }, [resolved]);
  return resolved;
}

type Props = { theme: "light" | "dark"; onChange: (theme: "light" | "dark") => void };

export function ThemeToggle({ theme, onChange }: Props) {
  const dark = theme === "dark";
  return (
    <button
      type="button"
      className="icon-btn theme-toggle"
      onClick={() => onChange(dark ? "light" : "dark")}
      aria-pressed={dark}
      aria-label="Ciemny motyw"
      title={dark ? "Włącz jasny motyw" : "Włącz ciemny motyw"}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {dark ? (
          <path d="M12 4V2M12 22v-2M4 12H2M22 12h-2M6.3 6.3L4.9 4.9M19.1 19.1l-1.4-1.4M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4M12 16a4 4 0 100-8 4 4 0 000 8z" />
        ) : (
          <path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z" />
        )}
      </svg>
    </button>
  );
}
