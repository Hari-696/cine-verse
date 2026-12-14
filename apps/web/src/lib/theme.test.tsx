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
const { ThemeProvider, useTheme } = await import("../lib/theme");

function ThemeTester() {
  const { theme, toggleTheme } = useTheme();
  return (
    <div>
      <span data-testid="current-theme">{theme}</span>
      <button data-testid="toggle-theme" onClick={toggleTheme}>
        Toggle
      </button>
    </div>
  );
}

test("ThemeProvider renders with dark theme by default", () => {
  render(
    React.createElement(ThemeProvider, null,
      React.createElement(ThemeTester),
    ),
  );
  assert.equal(
    document.querySelector('[data-testid="current-theme"]')?.textContent,
    "dark",
  );
});

test("ThemeProvider applies .dark class to documentElement", () => {
  render(
    React.createElement(ThemeProvider, null,
      React.createElement(ThemeTester),
    ),
  );
  assert.ok(document.documentElement.classList.contains("dark"));
});

test("toggleTheme switches theme and updates localStorage", async () => {
  render(
    React.createElement(ThemeProvider, null,
      React.createElement(ThemeTester),
    ),
  );

  // Access the toggleTheme function from the hook by re-rendering with a ref
  // Instead, verify via the rendered output: toggle via click
  const button = document.querySelector('[data-testid="toggle-theme"]');
  assert.ok(button, "Toggle button should exist");

  // Simulate click
  button!.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));

  // Flush effects
  await new Promise((resolve) => setTimeout(resolve, 50));

  assert.equal(
    document.querySelector('[data-testid="current-theme"]')?.textContent,
    "light",
  );
  assert.ok(!document.documentElement.classList.contains("dark"));
  assert.equal(dom.window.localStorage.getItem("cineverse-theme"), "light");
});
