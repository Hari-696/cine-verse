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
const { render, fireEvent, cleanup } = await import("@testing-library/react");
const { default: ScrySearch, CINE_SCRY_SKINS, SKINS } = await import("./scry-flip-search-bar");

afterEach(() => {
  cleanup();
});

test("ScrySearch renders collapsed by default with accessible button attributes", () => {
  const { getByRole } = render(
    React.createElement(ScrySearch, { label: "Filter titles", size: 48 }),
  );
  const trigger = getByRole("button", { name: "Filter titles" });
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.ok(SKINS.paper.face);
  assert.ok(CINE_SCRY_SKINS.light.face);
  assert.ok(CINE_SCRY_SKINS.dark.face);
});

test("ScrySearch opens on click and updates aria-expanded to true", () => {
  const { getByRole } = render(
    React.createElement(ScrySearch, { label: "Filter titles", size: 48 }),
  );
  const trigger = getByRole("button", { name: "Filter titles" });
  fireEvent.click(trigger);
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  assert.equal(trigger.getAttribute("aria-label"), "Close search");
});

test("ScrySearch calls onQueryChange while typing and on clear button click", () => {
  const changes: string[] = [];
  const { getByRole } = render(
    React.createElement(ScrySearch, {
      label: "Filter titles",
      size: 48,
      onQueryChange: (q: string) => changes.push(q),
    }),
  );

  const trigger = getByRole("button", { name: "Filter titles" });
  fireEvent.click(trigger);

  const input = getByRole("searchbox", { hidden: true }) as HTMLInputElement;
  fireEvent.change(input, { target: { value: "Dune" } });
  assert.deepEqual(changes, ["Dune"]);
  assert.equal(trigger.getAttribute("aria-label"), "Clear search");

  fireEvent.click(trigger);
  assert.equal(input.value, "");
  assert.deepEqual(changes, ["Dune", ""]);
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  assert.equal(trigger.getAttribute("aria-label"), "Close search");
});

test("ScrySearch calls onSearch with trimmed query on submit and hides echo by default", () => {
  const submitted: string[] = [];
  const { getByRole, queryByText } = render(
    React.createElement(ScrySearch, {
      label: "Filter titles",
      size: 48,
      defaultOpen: true,
      onSearch: (q: string) => submitted.push(q),
    }),
  );

  const input = getByRole("searchbox", { hidden: true }) as HTMLInputElement;
  fireEvent.change(input, { target: { value: "  Spirited Away  " } });
  fireEvent.submit(getByRole("search"));

  assert.deepEqual(submitted, ["Spirited Away"]);
  assert.equal(queryByText(/Searched for/), null);
});

test("ScrySearch shows echo text when showEcho is true", () => {
  const { getByRole, queryByText } = render(
    React.createElement(ScrySearch, {
      label: "Filter titles",
      size: 48,
      defaultOpen: true,
      showEcho: true,
    }),
  );

  const input = getByRole("searchbox", { hidden: true }) as HTMLInputElement;
  fireEvent.change(input, { target: { value: "Akira" } });
  fireEvent.submit(getByRole("search"));

  assert.ok(queryByText(/Searched for/));
});

test("ScrySearch Escape clears non-empty text first, then closes when empty", () => {
  const changes: string[] = [];
  const { getByRole } = render(
    React.createElement(ScrySearch, {
      label: "Filter titles",
      size: 48,
      defaultOpen: true,
      onQueryChange: (q: string) => changes.push(q),
    }),
  );

  const input = getByRole("searchbox", { hidden: true }) as HTMLInputElement;
  const form = getByRole("search");
  const trigger = getByRole("button", { name: "Close search" });

  fireEvent.change(input, { target: { value: "Matrix" } });
  fireEvent.keyDown(form, { key: "Escape" });

  assert.equal(input.value, "");
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  assert.deepEqual(changes, ["Matrix", ""]);

  fireEvent.keyDown(form, { key: "Escape" });
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
});

test("ScrySearch button closes when open and empty", () => {
  const { getByRole } = render(
    React.createElement(ScrySearch, {
      label: "Filter titles",
      size: 48,
      defaultOpen: true,
    }),
  );

  const trigger = getByRole("button", { name: "Close search" });
  fireEvent.click(trigger);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
});
