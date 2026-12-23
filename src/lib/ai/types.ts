// The one interface the chat route talks to. Swap the mock for the real
// retrieval + Claude implementation by adding a class that implements TaxAdvisor
// and returning it from getTaxAdvisor() in ./index.ts.

export type AdvisorLocale = "ar" | "en" | "fr";

export type AdvisorHistoryMessage = {
  role: "user" | "assistant";
  content: string;
};

export type AnswerInput = {
  question: string;
  locale: AdvisorLocale;
  /** Earlier messages in the conversation, oldest first. */
  history: AdvisorHistoryMessage[];
  inputType: "text" | "document" | "voice";
  /** Set when the user attached a file to this question. */
  upload?: { id: string; mimeType: string; storagePath: string } | null;
  /** Who is asking, for tone (students vs accountants) and logging. */
  userRole: string;
};

export type AnswerCitation = {
  /** A row in public.chunks. The mock returns none. */
  chunkId: string;
  citedText: string;
};

export type AnswerResult = {
  content: string;
  confidence: "high" | "low" | "refused";
  model: string;
  inputTokens: number;
  outputTokens: number;
  citations: AnswerCitation[];
  /** Cost of the call in USD, if the provider reports it. */
  costUsd?: number | null;
};

export interface TaxAdvisor {
  /** A short name stored in messages.model / usage_events.model. */
  readonly name: string;
  /** Rough token count for a question, used to check limits before answering. */
  estimateInputTokens(input: AnswerInput): number;
  answer(input: AnswerInput): Promise<AnswerResult>;
}
