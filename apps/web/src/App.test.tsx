import assert from "node:assert/strict";
import test from "node:test";

// --- jsdom setup ---
const { JSDOM } = await import("jsdom");
const dom = new JSDOM("<!DOCTYPE html><html><body></body></html>", {
  url: "http://localhost",
});
Object.defineProperty(globalThis, "window", { value: dom.window, configurable: true });
Object.defineProperty(globalThis, "document", { value: dom.window.document, configurable: true });

// --- Mock localStorage on window (jsdom) ---
const localStorageStore: Record<string, string> = {};
const localStorageMock = {
  getItem: (key: string) => localStorageStore[key] ?? null,
  setItem: (key: string, value: string) => {
    localStorageStore[key] = value;
  },
  removeItem: (key: string) => {
    delete localStorageStore[key];
  },
};
Object.defineProperty(dom.window, "localStorage", {
  value: localStorageMock,
  configurable: true,
});
Object.defineProperty(globalThis, "localStorage", {
  value: localStorageMock,
  configurable: true,
});

// --- Import ThemeProvider after jsdom setup ---
const React = await import("react");
const { render } = await import("@testing-library/react");
const { ThemeProvider, useTheme } = await import("./lib/theme");

// A small component that consumes the theme context at the root level, mirroring
// how the root `App` consumes `ThemeProvider` (see `main.tsx`).
function ThemeRootProbe() {
  const { theme } = useTheme();
  return <div data-testid="theme-root-probe">{theme}</div>;
}

test("ThemeProvider mounts at the root and applies the dark theme", () => {
  render(
    React.createElement(ThemeProvider, null,
      React.createElement(ThemeRootProbe),
    ),
  );
  assert.ok(document.documentElement.classList.contains("dark"), "ThemeProvider applies .dark class to documentElement");
  assert.equal(
    document.querySelector('[data-testid="theme-root-probe"]')?.textContent,
    "dark",
    "ThemeProvider provides the default dark theme to root-level consumers",
  );
});
