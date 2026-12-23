import { test } from "node:test";
import assert from "node:assert/strict";
import { canMove, staffRoleCovers } from "../src/lib/api/roles.ts";

test("admin covers every staff role; others only their own", () => {
  assert.ok(staffRoleCovers("admin", ["data"]));
  assert.ok(staffRoleCovers("sales", ["sales", "analytics"]));
  assert.ok(!staffRoleCovers("sales", ["data"]));
  assert.ok(!staffRoleCovers(null, ["sales"]));
});

test("purchase status moves", () => {
  assert.ok(canMove("pending", "paid"));
  assert.ok(canMove("paid", "refunded"));
  assert.ok(!canMove("paid", "cancelled"));
  assert.ok(!canMove("refunded", "paid"));
});
