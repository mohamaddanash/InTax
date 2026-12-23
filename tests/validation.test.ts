import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ApiError,
  asBody,
  email,
  escapeLike,
  int,
  isUuid,
  likePattern,
  nullableInt,
  oneOf,
  optDate,
  optStr,
  pagination,
  str,
} from "../src/lib/api/validation.ts";

const status = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    assert.ok(e instanceof ApiError);
    return (e as ApiError).status;
  }
  return 0;
};

test("str trims, enforces presence and length", () => {
  assert.equal(str({ a: "  hi " }, "a"), "hi");
  assert.equal(status(() => str({}, "a")), 400);
  assert.equal(status(() => str({ a: "   " }, "a")), 400);
  assert.equal(status(() => str({ a: "abcdef" }, "a", { max: 3 })), 400);
  assert.equal(optStr({}, "a"), undefined);
});

test("int accepts numbers and numeric strings within bounds", () => {
  assert.equal(int({ n: 5 }, "n"), 5);
  assert.equal(int({ n: "7" }, "n"), 7);
  assert.equal(status(() => int({ n: 1.5 }, "n")), 400);
  assert.equal(status(() => int({ n: -1 }, "n", { min: 0 })), 400);
  assert.equal(nullableInt({ n: null }, "n"), null);
});

test("oneOf, email, dates and uuids", () => {
  assert.equal(oneOf({ r: "up" }, "r", ["up", "down"] as const), "up");
  assert.equal(status(() => oneOf({ r: "sideways" }, "r", ["up", "down"] as const)), 400);
  assert.equal(email({ email: " Ali@Firm.LB " }), "ali@firm.lb");
  assert.equal(status(() => email({ email: "nope" })), 400);
  assert.equal(optDate({ d: "2026-01-31" }, "d"), "2026-01-31");
  assert.equal(status(() => optDate({ d: "31/01/2026" }, "d")), 400);
  assert.ok(isUuid("0b8c3f5e-2b6f-4c1a-9d3e-7f1a2b3c4d5e"));
  assert.ok(!isUuid("not-a-uuid"));
  assert.equal(status(() => asBody([1, 2])), 400);
});

test("pagination clamps limit and offset", () => {
  assert.deepEqual(pagination(new URLSearchParams("limit=500&offset=-3")), { limit: 100, offset: 0, from: 0, to: 99 });
  assert.deepEqual(pagination(new URLSearchParams("limit=10&offset=20")), { limit: 10, offset: 20, from: 20, to: 29 });
});

test("search helpers neutralise wildcards and PostgREST syntax", () => {
  assert.equal(escapeLike("a_b%c"), "a\\_b\\%c");
  assert.equal(likePattern("vat,(x)*"), "%vat  x%");
});
