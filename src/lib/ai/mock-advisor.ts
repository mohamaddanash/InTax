// A fake tax advisor that returns canned answers. It has no runtime imports so
// it can be unit-tested with `node --test`.
import type { AnswerInput, AnswerResult, TaxAdvisor } from "./types";

/** About 4 characters per token, the usual rough rule. Never less than 1. */
export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

const TOPICS: { key: string; words: string[]; en: string; fr: string; ar: string }[] = [
  {
    key: "vat",
    words: ["vat", "tva", "ضريبة القيمة المضافة", "القيمة المضافة"],
    en: "value added tax (VAT)",
    fr: "la taxe sur la valeur ajoutée (TVA)",
    ar: "الضريبة على القيمة المضافة",
  },
  {
    key: "income",
    words: ["income", "salary", "salaire", "revenu", "الدخل", "راتب", "رواتب"],
    en: "income tax",
    fr: "l'impôt sur le revenu",
    ar: "ضريبة الدخل",
  },
  {
    key: "nssf",
    words: ["nssf", "cnss", "الضمان"],
    en: "social security (NSSF) contributions",
    fr: "les cotisations à la CNSS",
    ar: "اشتراكات الضمان الاجتماعي",
  },
  {
    key: "property",
    words: ["property", "rent", "built", "foncier", "loyer", "الأملاك المبنية", "إيجار"],
    en: "built property tax",
    fr: "l'impôt sur la propriété bâtie",
    ar: "ضريبة الأملاك المبنية",
  },
];

export function detectTopic(question: string) {
  const q = question.toLowerCase();
  return TOPICS.find((t) => t.words.some((w) => q.includes(w.toLowerCase()))) ?? null;
}

function buildAnswer(input: AnswerInput): string {
  const topic = detectTopic(input.question);
  const file = input.upload ? true : false;
  switch (input.locale) {
    case "en":
      return [
        `[Sample answer] This is a placeholder reply about ${topic ? topic.en : "Lebanese tax"}.`,
        file ? "I received your file, but documents are not read yet." : "",
        "Real answers with citations to Lebanese laws and circulars will appear once the tax library is loaded.",
      ]
        .filter(Boolean)
        .join(" ");
    case "fr":
      return [
        `[Réponse d'exemple] Ceci est une réponse provisoire sur ${topic ? topic.fr : "la fiscalité libanaise"}.`,
        file ? "J'ai bien reçu votre fichier, mais les documents ne sont pas encore lus." : "",
        "Les vraies réponses, avec des références aux lois et circulaires libanaises, arriveront une fois la base fiscale chargée.",
      ]
        .filter(Boolean)
        .join(" ");
    default:
      return [
        `[إجابة تجريبية] هذه إجابة مؤقتة حول ${topic ? topic.ar : "الضرائب في لبنان"}.`,
        file ? "وصلني الملف، لكن قراءة المستندات غير مفعّلة بعد." : "",
        "ستظهر الإجابات الحقيقية مع الإشارة إلى القوانين والتعاميم اللبنانية بعد تحميل المكتبة الضريبية.",
      ]
        .filter(Boolean)
        .join(" ");
  }
}

export type MockAdvisorOptions = {
  /** Artificial delay so the front end can show a loading state. */
  delayMs?: number;
};

export class MockTaxAdvisor implements TaxAdvisor {
  readonly name = "mock-advisor-v1";
  private delayMs: number;

  constructor(options: MockAdvisorOptions = {}) {
    this.delayMs = options.delayMs ?? 0;
  }

  estimateInputTokens(input: AnswerInput): number {
    const historyText = input.history.map((m) => m.content).join("\n");
    return estimateTokens(input.question) + estimateTokens(historyText);
  }

  async answer(input: AnswerInput): Promise<AnswerResult> {
    if (this.delayMs > 0) await new Promise((r) => setTimeout(r, this.delayMs));
    const content = buildAnswer(input);
    return {
      content,
      confidence: "low",
      model: this.name,
      inputTokens: this.estimateInputTokens(input),
      outputTokens: estimateTokens(content),
      citations: [],
      costUsd: 0,
    };
  }
}
