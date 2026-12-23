import { test } from "node:test";
import assert from "node:assert/strict";
import { dirFor, dynamicKey, isUiLocale, MESSAGES, translate, UI_LOCALES } from "../src/lib/i18n/messages.ts";

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test("every language has every key, with the same placeholders", () => {
  const keys = Object.keys(MESSAGES.en).sort();
  for (const locale of UI_LOCALES) {
    assert.deepEqual(Object.keys(MESSAGES[locale]).sort(), keys, `${locale} keys`);
    for (const key of keys) {
      const text = MESSAGES[locale][key as keyof typeof MESSAGES.en];
      assert.ok(text.trim().length > 0, `${locale} ${key} is empty`);
      assert.deepEqual(placeholders(text), placeholders(MESSAGES.en[key as keyof typeof MESSAGES.en]), `${locale} ${key}`);
    }
  }
});

test("translate fills placeholders and leaves unknown ones", () => {
  assert.equal(translate("en", "chat.usage", { n: "1,200" }), "1,200 tokens used");
  assert.equal(translate("fr", "app.tokens", { n: 5 }), "5 jetons");
  assert.equal(translate("en", "chat.usage"), "{n} tokens used");
});

test("Arabic reads right to left", () => {
  assert.equal(dirFor("ar"), "rtl");
  assert.equal(dirFor("en"), "ltr");
  assert.equal(dirFor("fr"), "ltr");
});

test("locale and dynamic key checks", () => {
  assert.ok(isUiLocale("ar"));
  assert.ok(!isUiLocale("de"));
  assert.ok(!isUiLocale(undefined));
  assert.equal(dynamicKey("tokens.status", "paid"), "tokens.status.paid");
  assert.equal(dynamicKey("tokens.status", "lost"), null);
  assert.equal(dynamicKey("role", null), null);
});
