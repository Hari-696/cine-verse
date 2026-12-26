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
const { render, cleanup, fireEvent } = await import("@testing-library/react");
const { FilterBar } = await import("./filter-token-bar");

const FIELDS = [
  { key: "type", label: "Media Type", options: [{ value: "movie", label: "Movies" }, { value: "tv", label: "Series" }] },
  { key: "genre", label: "Genre", options: [{ value: "28", label: "Action" }, { value: "35", label: "Comedy" }] },
];
const OPERATORS = [
  { key: "is", label: "is" },
  { key: "is_any_of", label: "is any of", multiple: true },
];

function makeSegment(fieldKey: string, operatorKey: string, values: string[]) {
  return {
    id: `seg-${fieldKey}-${operatorKey}-${values.join(",")}`,
    field: FIELDS.find((f) => f.key === fieldKey)!,
    operator: OPERATORS.find((o) => o.key === operatorKey)!,
    values,
  };
}

afterEach(() => {
  cleanup();
});

test("FilterBar renders a default segment with field, operator, value placeholder", () => {
  const { getByLabelText, getByText } = render(
    React.createElement(FilterBar, {
      fields: FIELDS,
      operators: OPERATORS,
      filters: [makeSegment("type", "is", [])],
      onChange: () => {},
    }),
  );
  assert.ok(getByLabelText(/Filter field: Media Type/));
  assert.ok(getByLabelText(/Filter operator: is/));
  assert.ok(getByText("select value…"));
});

test("FilterBar shows selected values as tokens", () => {
  const { getByText } = render(
    React.createElement(FilterBar, {
      fields: FIELDS,
      operators: OPERATORS,
      filters: [makeSegment("type", "is", ["movie"])],
      onChange: () => {},
    }),
  );
  assert.ok(getByText("Movies"));
});

test("FilterBar removes a segment and fires onChange", () => {
  const changes: unknown[][] = [];
  const { getByText } = render(
    React.createElement(FilterBar, {
      fields: FIELDS,
      operators: OPERATORS,
      filters: [
        makeSegment("type", "is", ["movie"]),
        makeSegment("genre", "is", ["Action"]),
      ],
      onChange: (filters) => changes.push(filters),
    }),
  );
  assert.ok(getByText("Movies"));
  assert.ok(getByText("Action"));
  const removeBtns = document.querySelectorAll<HTMLElement>('[data-slot="filter-remove"]');
  assert.equal(removeBtns.length, 2);
  const btn = removeBtns[0];
  assert.ok(btn);
  fireEvent.click(btn!);
  assert.equal(changes.length, 1);
  assert.ok(changes[0]);
  assert.equal(changes[0]!.length, 1);
});

test("FilterBar Clear removes all segments and fires onClear + onChange", () => {
  const clears: unknown[] = [];
  const changes: unknown[][] = [];
  const { getByText } = render(
    React.createElement(FilterBar, {
      fields: FIELDS,
      operators: OPERATORS,
      filters: [
        makeSegment("type", "is", ["movie"]),
        makeSegment("genre", "is", ["Action"]),
      ],
      onChange: (filters) => changes.push(filters),
      onClear: () => clears.push(true),
    }),
  );
  assert.ok(getByText("Clear filters"));
  fireEvent.click(getByText("Clear filters"));
  assert.equal(clears.length, 1);
  assert.ok(changes[changes.length - 1]);
  assert.equal(changes[changes.length - 1]!.length, 1);
});

test("FilterBar disable add trigger at max segments", () => {
  render(
    React.createElement(FilterBar, {
      fields: FIELDS,
      operators: OPERATORS,
      filters: [makeSegment("type", "is", ["movie"]), makeSegment("genre", "is", ["Action"])],
      onChange: () => {},
      maxSegments: 2,
    }),
  );
  const addBtn = document.querySelector('[data-slot="filter-add"]') as HTMLButtonElement;
  assert.ok(addBtn.disabled);
});

test("FilterBar renders with zero segments (fallback to one empty segment)", () => {
  const { getByText } = render(
    React.createElement(FilterBar, {
      fields: FIELDS,
      operators: OPERATORS,
      filters: [],
      onChange: () => {},
    }),
  );
  assert.ok(getByText("Media Type"));
  assert.ok(getByText("select value…"));
});
