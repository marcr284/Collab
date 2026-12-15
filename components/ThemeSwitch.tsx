"use client";
import { useEffect, useState } from "react";
import Icon from "./Icon";

type Theme = "light" | "dark" | "system";
const OPTS: { key: Theme; label: string; icon: string }[] = [
  { key: "light", label: "Light", icon: "sun" },
  { key: "dark", label: "Dark", icon: "moon" },
  { key: "system", label: "System", icon: "monitor" }
];

export function applyTheme(t: Theme) {
  const root = document.documentElement;
  if (t === "system") root.removeAttribute("data-theme"); else root.dataset.theme = t;
  try { if (t === "system") localStorage.removeItem("collab-theme"); else localStorage.setItem("collab-theme", t); } catch {}
}

export default function ThemeSwitch({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme] = useState<Theme>("system");
  useEffect(() => {
    try { const t = localStorage.getItem("collab-theme"); if (t === "light" || t === "dark") setTheme(t); } catch {}
  }, []);
  return (
    <div className={`theme-switch${compact ? " compact" : ""}`} role="group" aria-label="Colour theme">
      {OPTS.map(o => (
        <button key={o.key} aria-pressed={theme === o.key} title={o.label} onClick={() => { setTheme(o.key); applyTheme(o.key); }}>
          <Icon name={o.icon} size={14} /> {o.label}
        </button>
      ))}
    </div>
  );
}
