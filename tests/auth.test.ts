import { test } from "node:test";
import assert from "node:assert/strict";
import { isSignedInOnly, isSignedOutOnly, safeNext } from "../src/lib/auth/paths.ts";
import { authErrorMessage, checkEmail, checkLocale, checkNewPassword } from "../src/lib/auth/form.ts";

test("safeNext keeps same-site paths and drops everything else", () => {
  assert.equal(safeNext("/account"), "/account");
  assert.equal(safeNext("/chat?c=1#top"), "/chat?c=1#top");
  assert.equal(safeNext(undefined), "/dashboard");
  assert.equal(safeNext(""), "/dashboard");
  assert.equal(safeNext("https://evil.example"), "/dashboard");
  assert.equal(safeNext("//evil.example"), "/dashboard");
  assert.equal(safeNext("/\\evil.example"), "/dashboard");
  assert.equal(safeNext("/ok\nSet-Cookie:x"), "/dashboard");
  assert.equal(safeNext("/login"), "/dashboard");
  assert.equal(safeNext("/signup?x=1"), "/dashboard");
  assert.equal(safeNext("/auth/confirm"), "/dashboard");
  assert.equal(safeNext("/reset-password"), "/reset-password");
  assert.equal(safeNext("nope", "/"), "/");
});

test("which pages need a session and which need none", () => {
  assert.ok(isSignedInOnly("/account"));
  assert.ok(isSignedInOnly("/account/settings"));
  assert.ok(isSignedInOnly("/reset-password"));
  assert.ok(isSignedInOnly("/dashboard"));
  assert.ok(isSignedInOnly("/admin/users"));
  assert.ok(isSignedInOnly("/invite/abc"));
  assert.ok(!isSignedInOnly("/firmware"));
  assert.ok(!isSignedInOnly("/accounting"));
  assert.ok(!isSignedInOnly("/"));
  assert.ok(isSignedOutOnly("/login"));
  assert.ok(isSignedOutOnly("/signup"));
  assert.ok(isSignedOutOnly("/forgot-password"));
  assert.ok(!isSignedOutOnly("/api/me"));
});

test("form checks", () => {
  assert.equal(checkEmail("moe@example.com"), undefined);
  assert.ok(checkEmail(""));
  assert.ok(checkEmail("not-an-email"));
  assert.equal(checkNewPassword("long enough"), undefined);
  assert.ok(checkNewPassword("short"));
  assert.ok(checkNewPassword("long enough", "different"));
  assert.equal(checkNewPassword("long enough", "long enough"), undefined);
  assert.equal(checkLocale("fr"), "fr");
  assert.equal(checkLocale("de"), "ar");
});

test("auth errors become plain sentences", () => {
  assert.match(authErrorMessage({ code: "invalid_credentials" }), /don't match/);
  assert.match(authErrorMessage({ message: "Email not confirmed" }), /confirm your email/);
  assert.match(authErrorMessage({ status: 429 }), /Too many tries/);
  assert.match(authErrorMessage(null), /Something went wrong/);
});
