import assert from "node:assert/strict";
import test from "node:test";
import { errorMessage, formatRuntime } from "./format";

test("errorMessage preserves PostgREST validation messages", () => {
  assert.equal(
    errorMessage({
      code: "22023",
      message: "Watch status is invalid",
      details: null,
      hint: null,
    }),
    "Watch status is invalid",
  );
  assert.equal(
    errorMessage({ error: { message: "Nested request failed" } }),
    "Nested request failed",
  );
  assert.equal(errorMessage({}), "Something went wrong. Please try again.");
});

test("formatRuntime formats known runtimes and omits unknown values", () => {
  assert.equal(formatRuntime(45), "45m");
  assert.equal(formatRuntime(120), "2h");
  assert.equal(formatRuntime(150), "2h 30m");
  assert.equal(formatRuntime(0), null);
  assert.equal(formatRuntime(null), null);
});
