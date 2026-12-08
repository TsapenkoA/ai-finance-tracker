import { apiRequest, createOnce } from "./client";
import type { Transaction, TransactionInput } from "./types";
import type { Comparison, Dashboard } from "./analytics";

export interface AssistantResponse {
  answer: string;
  period: string;
  status: "answered" | "no_data" | "unsupported" | "ai_unavailable";
  answer_source: "gemini" | "template";
  data_used: {
    captured_at: string;
    intent:
      | "largest"
      | "category"
      | "comparison"
      | "balance"
      | "income"
      | "expenses"
      | "summary"
      | "unsupported";
    category: string | null;
    dashboard: Dashboard | null;
    comparison: Comparison | null;
    comparison_totals: Pick<
      Dashboard,
      | "total_income"
      | "total_expenses"
      | "balance"
      | "total_transactions"
      | "expense_transactions"
    > | null;
    facts: { id: string; text: string }[];
  };
}

export function askAssistant(question: string, period: string) {
  return apiRequest<AssistantResponse>(
    "/assistant",
    {
      method: "POST",
      body: JSON.stringify({ question, period }),
    },
    70_000,
  );
}

export interface ParsedTransaction {
  draft: Omit<TransactionInput, "amount"> & { amount: string | null };
  message: string | null;
}

export function parseTransaction(text: string, signal?: AbortSignal) {
  return apiRequest<ParsedTransaction>(
    "/ai/parse",
    { method: "POST", body: JSON.stringify({ text }), signal },
    70_000,
  );
}

export function confirmTransaction(data: TransactionInput) {
  return createOnce<Transaction>("/ai/confirm", data);
}
