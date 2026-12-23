import { useState, useEffect, useCallback } from "react";

/**
 * Shared light/dark theme hook synced with `document.documentElement` class `.dark`
 * and `localStorage.getItem("theme")`. Reused by PublicHeader, AppShell, and CommandPalette.
 */
export function useThemeToggle() {
  const [isDarkMode, setIsDarkMode] = useState(() => {
    if (typeof document === "undefined") return false;
    return document.documentElement.classList.contains("dark");
  });

  const applyTheme = useCallback((dark: boolean, persist = true) => {
    setIsDarkMode(dark);
    if (typeof document !== "undefined") {
      if (dark) {
        document.documentElement.classList.add("dark");
        document.documentElement.style.colorScheme = "dark";
      } else {
        document.documentElement.classList.remove("dark");
        document.documentElement.style.colorScheme = "light";
      }
    }
    if (persist && typeof window !== "undefined") {
      localStorage.setItem("theme", dark ? "dark" : "light");
    }
  }, []);

  const toggleTheme = useCallback(() => {
    applyTheme(!isDarkMode, true);
  }, [applyTheme, isDarkMode]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    const handleChange = (e: MediaQueryListEvent) => {
      if (!localStorage.getItem("theme")) {
        applyTheme(e.matches, false);
      }
    };

    mediaQuery.addEventListener("change", handleChange);

    if (!localStorage.getItem("theme")) {
      const systemDark = mediaQuery.matches;
      if (systemDark !== isDarkMode) {
        applyTheme(systemDark, false);
      }
    }

    return () => mediaQuery.removeEventListener("change", handleChange);
  }, [applyTheme, isDarkMode]);

  return { isDarkMode, toggleTheme, applyTheme };
}
