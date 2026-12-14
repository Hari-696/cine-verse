import assert from "node:assert/strict";
import test from "node:test";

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
Object.defineProperty(globalThis, "Event", { value: dom.window.Event, configurable: true });
Object.defineProperty(globalThis, "MouseEvent", { value: dom.window.MouseEvent, configurable: true });
Object.defineProperty(globalThis, "getComputedStyle", {
  value: dom.window.getComputedStyle.bind(dom.window),
  configurable: true,
});
Object.defineProperty(globalThis, "requestAnimationFrame", {
  value: (cb: FrameRequestCallback) => setTimeout(cb, 16),
  configurable: true,
});
Object.defineProperty(globalThis, "cancelAnimationFrame", {
  value: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
  configurable: true,
});

// --- Dynamically import after jsdom is set ---
const React = await import("react");
const { render, fireEvent, waitFor } = await import("@testing-library/react");
const { QueryClientProvider, QueryClient } = await import("@tanstack/react-query");
const { CossPCombobox18 } = await import("./ui/coss-p-combobox-18");

function renderWithQueryClient(element: React.ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: 0 }, mutations: { retry: 0 } },
  });
  return render(
    React.createElement(QueryClientProvider, { client: queryClient }, element),
  );
}

test("CossPCombobox18 renders and Status dropdown opens cleanly", async () => {
  renderWithQueryClient(
    React.createElement(CossPCombobox18, {
      value: null,
      onValueChange: () => {},
      options: [
        { value: null, label: "Not Set" },
        { value: "watching", label: "Watching" },
        { value: "planning", label: "Planning" },
        { value: "completed", label: "Completed" },
        { value: "rewatching", label: "Re-watching" },
        { value: "paused", label: "Paused" },
        { value: "dropped", label: "Dropped" },
      ],
      triggerClassName: "h-9",
    }),
  );

  const triggers = Array.from(document.body.querySelectorAll("button")).filter((btn) =>
    btn.className.includes("rounded-xl border border-border bg-muted"),
  );
  assert.ok(triggers.length >= 1, "Expected at least 1 combobox trigger");
  const firstTrigger = triggers[0]!;
  fireEvent.click(firstTrigger);
  await waitFor(() => {
    const popup = Array.from(document.body.querySelectorAll("div")).some(
      (el) => el.className.includes("z-[100]"),
    );
    assert.ok(popup, "Combobox popup should render after clicking trigger");
  }, { timeout: 5000 });

  const popupOptions = Array.from(document.querySelectorAll("div")).filter(
    (el) => el.textContent?.includes("Watching"),
  );
  assert.ok(popupOptions.length > 0, "Expected to find 'Watching' option in popup");
});

test("CossPCombobox18 renders without throwing", () => {
  const { unmount } = renderWithQueryClient(
    React.createElement(CossPCombobox18, {
      value: null,
      onValueChange: () => {},
      options: [
        { value: null, label: "Not Set" },
        { value: "watching", label: "Watching" },
      ],
      triggerClassName: "h-9",
    }),
  );
  unmount();
});
