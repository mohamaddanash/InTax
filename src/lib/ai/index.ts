import { MockTaxAdvisor } from "./mock-advisor";
import type { TaxAdvisor } from "./types";

export type { TaxAdvisor, AnswerInput, AnswerResult, AnswerCitation } from "./types";

let cached: TaxAdvisor | null = null;

/**
 * Returns the advisor the chat route uses. Today this is always the mock.
 * When the RAG pipeline is ready, add e.g. `ClaudeRagAdvisor` and pick it here
 * with `TAX_ADVISOR=claude`.
 */
export function getTaxAdvisor(): TaxAdvisor {
  if (cached) return cached;
  const kind = process.env.TAX_ADVISOR ?? "mock";
  switch (kind) {
    case "mock":
    default:
      cached = new MockTaxAdvisor({ delayMs: Number(process.env.MOCK_ADVISOR_DELAY_MS ?? 0) || 0 });
  }
  return cached;
}
