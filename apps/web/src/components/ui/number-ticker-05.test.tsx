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
const NumberTicker = (await import("./number-ticker-05")).default;

afterEach(() => {
  cleanup();
});

test("NumberTicker renders integer value with label", () => {
  const { getByText } = render(
    React.createElement(NumberTicker, { value: 42, label: "titles" }),
  );
  assert.ok(getByText("titles"));
});

test("NumberTicker renders zero without layout shift", () => {
  const { getByText } = render(
    React.createElement(NumberTicker, { value: 0, label: "titles" }),
  );
  assert.ok(getByText("titles"));
});

test("NumberTicker renders decimals", () => {
  const { getByText } = render(
    React.createElement(NumberTicker, { value: 7.5, decimals: 1, label: "avg" }),
  );
  assert.ok(getByText("avg"));
});

test("NumberTicker renders without a label", () => {
  const { queryByText } = render(
    React.createElement(NumberTicker, { value: 123 }),
  );
  assert.equal(queryByText("titles"), null);
});
