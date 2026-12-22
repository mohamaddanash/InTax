import { test } from "node:test";
import assert from "node:assert/strict";
import { MockTaxAdvisor, detectTopic, estimateTokens } from "../src/lib/ai/mock-advisor.ts";
import type { AnswerInput } from "../src/lib/ai/types.ts";

const input = (over: Partial<AnswerInput> = {}): AnswerInput => ({
  question: "What is the VAT rate?",
  locale: "en",
  history: [],
  inputType: "text",
  upload: null,
  userRole: "user",
  ...over,
});

test("estimateTokens is about 4 characters per token, at least 1", () => {
  assert.equal(estimateTokens(""), 1);
  assert.equal(estimateTokens("abcdefgh"), 2);
});

test("detects topics in English, French and Arabic", () => {
  assert.equal(detectTopic("vat on imports")?.key, "vat");
  assert.equal(detectTopic("Quel est le taux de TVA ?")?.key, "vat");
  assert.equal(detectTopic("كيف أحسب ضريبة الدخل؟")?.key, "income");
  assert.equal(detectTopic("hello"), null);
});

test("answers in the user's language with token counts and no citations", async () => {
  const advisor = new MockTaxAdvisor();
  const en = await advisor.answer(input());
  assert.match(en.content, /Sample answer/);
  assert.match(en.content, /VAT/);
  assert.equal(en.confidence, "low");
  assert.equal(en.citations.length, 0);
  assert.ok(en.inputTokens > 0 && en.outputTokens > 0);
  assert.equal(en.model, advisor.name);

  const ar = await advisor.answer(input({ locale: "ar", question: "ما هي ضريبة القيمة المضافة؟" }));
  assert.match(ar.content, /إجابة تجريبية/);

  const fr = await advisor.answer(input({ locale: "fr", upload: { id: "x", mimeType: "application/pdf", storagePath: "p" } }));
  assert.match(fr.content, /fichier/);
});

test("history counts toward the input estimate", () => {
  const advisor = new MockTaxAdvisor();
  const short = advisor.estimateInputTokens(input());
  const long = advisor.estimateInputTokens(
    input({ history: [{ role: "user", content: "x".repeat(400) }, { role: "assistant", content: "y".repeat(400) }] }),
  );
  assert.ok(long >= short + 200);
});
