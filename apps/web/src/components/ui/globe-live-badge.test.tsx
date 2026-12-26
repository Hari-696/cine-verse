import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

// --- jsdom setup for React rendering in Node ---
const { JSDOM } = await import("jsdom");
const dom = new JSDOM("<!DOCTYPE html><html><body></body></html>", {
  url: "http://localhost",
});
Object.defineProperty(globalThis, "window", { value: dom.window, configurable: true });
Object.defineProperty(globalThis, "document", { value: dom.window.document, configurable: true });
Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true });
Object.defineProperty(globalThis, "HTMLElement", { value: dom.window.HTMLElement, configurable: true });
Object.defineProperty(globalThis, "Element", { value: dom.window.Element, configurable: true });
Object.defineProperty(globalThis, "Node", { value: dom.window.Node, configurable: true });
Object.defineProperty(globalThis, "Document", { value: dom.window.Document, configurable: true });
Object.defineProperty(globalThis, "HTMLInputElement", { value: dom.window.HTMLInputElement, configurable: true });
Object.defineProperty(globalThis, "HTMLButtonElement", { value: dom.window.HTMLButtonElement, configurable: true });
Object.defineProperty(globalThis, "HTMLFormElement", { value: dom.window.HTMLFormElement, configurable: true });
Object.defineProperty(globalThis, "SVGElement", { value: dom.window.SVGElement, configurable: true });
Object.defineProperty(globalThis, "Event", { value: dom.window.Event, configurable: true });
Object.defineProperty(globalThis, "MouseEvent", { value: dom.window.MouseEvent, configurable: true });
Object.defineProperty(globalThis, "KeyboardEvent", { value: dom.window.KeyboardEvent, configurable: true });
Object.defineProperty(globalThis, "getComputedStyle", {
  value: dom.window.getComputedStyle.bind(dom.window),
  configurable: true,
});
Object.defineProperty(globalThis, "requestAnimationFrame", {
  value: (cb: FrameRequestCallback) => setTimeout(cb, 0),
  configurable: true,
});
Object.defineProperty(globalThis, "cancelAnimationFrame", {
  value: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
  configurable: true,
});

// Provide a minimal matchMedia stub for motion's useReducedMotion().
Object.defineProperty(dom.window, "matchMedia", {
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
  configurable: true,
});
Object.defineProperty(globalThis, "matchMedia", {
  value: dom.window.matchMedia,
  configurable: true,
});

// --- Dynamically import after jsdom is set ---
const React = await import("react");
const { render, cleanup } = await import("@testing-library/react");
const { GlobeLiveBadge } = await import("./globe-live-badge");

afterEach(() => {
  cleanup();
});

test("GlobeLiveBadge renders real count with aria-label", () => {
  const { getByRole, getByText } = render(
    React.createElement(GlobeLiveBadge, { count: 1_234 }),
  );

  const status = getByRole("status");
  assert.equal(status.getAttribute("aria-label"), "1,234 titles live");
  assert.ok(getByText("LIVE"));
  assert.ok(getByText("titles"));
});

test("GlobeLiveBadge shows placeholder while loading", () => {
  const { getByRole, queryByText } = render(
    React.createElement(GlobeLiveBadge, { count: 0, loading: true }),
  );

  const status = getByRole("status");
  assert.equal(status.getAttribute("aria-label"), "Loading globe titles");
  // NumberFlow rolling digits not shown while loading; ellipsis placeholder instead.
  assert.equal(queryByText("titles"), null);
});

test("GlobeLiveBadge renders zero count without hardcoding", () => {
  const { getByRole, getByText } = render(
    React.createElement(GlobeLiveBadge, { count: 0 }),
  );

  const status = getByRole("status");
  assert.equal(status.getAttribute("aria-label"), "0 titles live");
  assert.ok(getByText("titles"));
});
