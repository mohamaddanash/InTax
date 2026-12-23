import { test } from "node:test";
import assert from "node:assert/strict";
import { describeError, errorKey, isWriteRefused, limitReason } from "../src/lib/client/errors.ts";
import { fileKind, formatBytes } from "../src/lib/client/files.ts";

const err = (status: number, code: string, message = "x", details?: Record<string, unknown>) => ({ status, code, message, details });

test("a write the database refuses gets its own message", () => {
  const refused = err(403, "forbidden", "Updating your profile: not allowed.");
  assert.ok(isWriteRefused(refused));
  assert.equal(errorKey(refused), "error.writeOff");
  // A role check is a different 403, shown with the server's own words.
  const role = err(403, "forbidden", "Only the firm's owner can do this.");
  assert.ok(!isWriteRefused(role));
  assert.equal(describeError(role, (k) => k), "Only the firm's owner can do this.");
});

test("out of tokens and monthly caps come from the 402 reason", () => {
  assert.equal(limitReason(err(402, "payment_required", "x", { reason: "insufficient_balance" })), "insufficient_balance");
  assert.equal(errorKey(err(402, "payment_required", "x", { reason: "firm_monthly_limit" })), "error.firm_monthly_limit");
  assert.equal(limitReason(err(402, "payment_required", "x", { reason: "other" })), null);
  assert.equal(limitReason(err(400, "bad_request", "x", { reason: "insufficient_balance" })), null);
});

test("network, session and server errors", () => {
  assert.equal(errorKey(err(0, "network")), "error.network");
  assert.equal(errorKey(err(401, "unauthorized")), "error.session");
  assert.equal(errorKey(err(500, "db_error", "Saving failed.")), "error.generic");
  assert.equal(errorKey(err(404, "not_found", "Conversation not found.")), null);
});

test("file kinds and sizes", () => {
  assert.equal(fileKind("application/pdf"), "pdf");
  assert.equal(fileKind("image/png"), "image");
  assert.equal(fileKind("application/vnd.openxmlformats-officedocument.wordprocessingml.document"), "word");
  assert.equal(fileKind("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"), "excel");
  assert.equal(fileKind("text/csv"), "text");
  assert.equal(fileKind("audio/webm"), "audio");
  assert.equal(fileKind(null), "other");
  assert.equal(formatBytes(500), "500 B");
  assert.equal(formatBytes(1536), "1.5 KB");
  assert.equal(formatBytes(10 * 1024 * 1024), "10 MB");
});
