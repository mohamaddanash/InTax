import { test } from "node:test";
import assert from "node:assert/strict";
import { chunkText, cleanText } from "../src/lib/documents/chunker.ts";

test("cleanText collapses whitespace and strips stray control characters", () => {
  assert.equal(cleanText("a\u200B  b\r\n\r\n\r\n\r\nc\u0007"), "a b\n\nc");
});

test("splits by Arabic article headings and keeps the reference", () => {
  const text = "المادة 1\nتفرض ضريبة على الدخل.\nالمادة 2\nيعفى من الضريبة ما يلي.";
  const chunks = chunkText(text);
  assert.equal(chunks.length, 2);
  assert.equal(chunks[0].articleRef, "المادة 1");
  assert.match(chunks[1].text, /يعفى/);
  assert.deepEqual(chunks.map((c) => c.chunkIndex), [0, 1]);
});

test("splits by French/English article headings", () => {
  const chunks = chunkText("Preamble text.\nArticle 1\nFirst rule.\nArticle 2\nSecond rule.");
  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].articleRef, null);
  assert.equal(chunks[1].articleRef, "Article 1");
});

test("packs paragraphs and splits long text under maxChars", () => {
  const para = "Sentence one is here. ".repeat(30).trim();
  const chunks = chunkText([para, para, para].join("\n\n"), { maxChars: 400, overlap: 50 });
  assert.ok(chunks.length > 3);
  for (const c of chunks) assert.ok(c.text.length <= 400, `chunk too long: ${c.text.length}`);
});

test("empty input gives no chunks", () => {
  assert.deepEqual(chunkText("   \n\n  "), []);
});
