import { useLayoutEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { sessionRestriction } from "../lib/freethink/consent";
import "./dark.css";

const themeKey = "genius.theme.v1";

function initialTheme() {
  try {
    return !sessionRestriction() && sessionStorage.getItem(themeKey) === "dark";
  } catch {
    return false;
  }
}

export function Appearance() {
  const [dark, setDark] = useState(initialTheme);
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (dark) root.dataset.theme = "dark";
    else delete root.dataset.theme;
    const bar = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const original = bar?.content;
    if (bar && dark) bar.content = "#000000";
    return () => {
      delete root.dataset.theme;
      if (bar && original !== undefined) bar.content = original;
    };
  }, [dark]);

  function toggle() {
    setDark(!dark);
    // Only keep a manual choice for this tab. Restricted tabs use memory alone.
    try {
      if (sessionRestriction()) return;
      if (dark) sessionStorage.removeItem(themeKey);
      else sessionStorage.setItem(themeKey, "dark");
    } catch {
      // The switch still works with browser storage disabled.
    }
  }

  return (
    <button
      type="button"
      className="appearance"
      aria-label="Dark mode"
      aria-pressed={dark}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={toggle}
    >
      {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
    </button>
  );
}
