import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Theme } from "./theme-constants";
import { THEME_KEY } from "./theme-constants";

const ThemeContext = createContext<{
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
} | null>(null);

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return context;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => {
    let initial: Theme = "dark";
    try {
      const stored = localStorage.getItem(THEME_KEY);
      if (stored === "light" || stored === "dark") initial = stored;
    } catch { /* localStorage unavailable */ }
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", initial === "dark");
      document.documentElement.classList.toggle("light", initial === "light");
    }
    return initial;
  });

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (theme === "dark") {
      document.documentElement.classList.add("dark");
      document.documentElement.classList.remove("light");
    } else {
      document.documentElement.classList.remove("dark");
      document.documentElement.classList.add("light");
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch { /* localStorage unavailable */ }
  }, [theme]);

  // Keep the app theme state in sync with <ThemeSwitch> (which dispatches
  // sb-theme-change and writes the data-theme attribute / cookie).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleThemeChange = (event: Event) => {
      const detail = (event as CustomEvent<{ theme?: string; scheme?: string }>).detail;
      const next: Theme =
        detail?.theme === "dark" || detail?.theme === "light"
          ? detail.theme
          : detail?.scheme === "dark"
            ? "dark"
            : "light";
      setThemeState(next);
    };
    window.addEventListener("sb-theme-change", handleThemeChange);
    return () => window.removeEventListener("sb-theme-change", handleThemeChange);
  }, []);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
