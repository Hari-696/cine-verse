import assert from "node:assert/strict";
import test from "node:test";
import { errorMessage } from "./format";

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
