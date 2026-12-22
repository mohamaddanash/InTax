import { test } from "node:test";
import assert from "node:assert/strict";
import { answerCost, checkLimits, monthStartIso, titleFromQuestion } from "../src/lib/tokens/limits.ts";

const base = {
  balance: 1000,
  estimate: 100,
  freeUsage: false,
  userMonthlyUsed: 0,
  userMonthlyLimit: null,
  firmMonthlyUsed: 0,
  firmMonthlyLimit: null,
};

test("allows an answer when the balance covers it", () => {
  assert.deepEqual(checkLimits(base), { ok: true });
});

test("blocks when the balance is too low, unless usage is free (testers)", () => {
  const low = checkLimits({ ...base, balance: 50 });
  assert.equal(low.ok, false);
  assert.equal(!low.ok && low.reason, "insufficient_balance");
  assert.deepEqual(checkLimits({ ...base, balance: 0, freeUsage: true }), { ok: true });
});

test("monthly caps apply to users and firms, even for testers", () => {
  const user = checkLimits({ ...base, freeUsage: true, userMonthlyUsed: 950, userMonthlyLimit: 1000 });
  assert.equal(!user.ok && user.reason, "user_monthly_limit");
  const firm = checkLimits({ ...base, firmMonthlyUsed: 10_000, firmMonthlyLimit: 10_050 });
  assert.equal(!firm.ok && firm.reason, "firm_monthly_limit");
  assert.deepEqual(checkLimits({ ...base, userMonthlyUsed: 900, userMonthlyLimit: 1000 }), { ok: true });
});

test("cost, month start and titles", () => {
  assert.equal(answerCost(10.4, 20.6), 31);
  assert.equal(monthStartIso(new Date("2026-12-22T17:45:00Z")), "2026-12-01T00:00:00.000Z");
  assert.equal(titleFromQuestion("  What   is VAT?  "), "What is VAT?");
  const long = titleFromQuestion("How do I declare income tax for a small business that also rents out a flat in Beirut?", 40);
  assert.ok(long.length <= 41 && long.endsWith("…"));
  assert.equal(titleFromQuestion("   "), "New conversation");
});
