import assert from "node:assert/strict";
import test from "node:test";
import { computeAmmAmountOut } from "../src/index.js";

test("computes exact Soroswap constant-product output with 30 bps fee", () => {
  // 25 TRSS / 25 USDC pool, swapping 1.00 TRSS -> floor(9587644.72...) = 9587644 stroops
  const out = computeAmmAmountOut(1_0000000n, 25_0000000n, 25_0000000n);
  assert.equal(out, 9587644n);
});

test("returns zero on non-positive inputs or reserves", () => {
  assert.equal(computeAmmAmountOut(0n, 100n, 100n), 0n);
  assert.equal(computeAmmAmountOut(10n, 0n, 100n), 0n);
});
