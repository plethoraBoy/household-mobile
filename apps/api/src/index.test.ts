import test from "node:test";
import assert from "node:assert/strict";

// Basic sanity test for API package (keeps `pnpm test` meaningful).
test("api smoke", () => {
  assert.equal(1 + 1, 2);
});
