import { request } from "./http";
import type {
  AssistantResponse,
  CalendarContext,
  CreationStatus,
  Dashboard,
  ParseResponse,
  Transaction,
  TransactionInput,
  TransactionList,
} from "./contracts";
import type { components } from "./generated";

export const calendar = (signal?: AbortSignal) => request<CalendarContext>("/calendar", { signal });
export const categories = (signal?: AbortSignal) =>
  request<Record<string, string[]>>("/categories", { signal });
export const dashboard = (month: string, signal?: AbortSignal) =>
  request<Dashboard>(`/dashboard?${new URLSearchParams({ month })}`, { signal });
export const transactions = (params: URLSearchParams, signal?: AbortSignal) =>
  request<TransactionList>(`/transactions?${params}`, { signal });
export const transaction = (id: string) =>
  request<Transaction>(`/transactions/${id}`, { cache: "no-store" });
export const creation = (key: string) =>
  request<CreationStatus>(`/transaction-creations/${key}`, { cache: "no-store" });
export const create = (input: TransactionInput, key: string, ai: boolean) =>
  request<Transaction>(ai ? "/ai/confirm" : "/transactions", {
    method: "POST",
    body: JSON.stringify(input),
    headers: { "Idempotency-Key": key },
  });
export const update = (id: string, input: TransactionInput, version: number) =>
  request<Transaction>(`/transactions/${id}`, {
    method: "PATCH",
    body: JSON.stringify({
      ...input,
      expected_version: version,
    } satisfies components["schemas"]["TransactionUpdate"]),
  });
export const remove = (id: string, version: number) =>
  request<void>(`/transactions/${id}?expected_version=${version}`, { method: "DELETE" });
export const parse = (text: string) =>
  request<ParseResponse>(
    "/ai/parse",
    {
      method: "POST",
      body: JSON.stringify({ text } satisfies components["schemas"]["ParseRequest"]),
    },
    85_000,
  );
export const ask = (question: string, period: string) =>
  request<AssistantResponse>(
    "/assistant",
    {
      method: "POST",
      body: JSON.stringify({
        question,
        period,
      } satisfies components["schemas"]["AssistantRequest"]),
    },
    85_000,
  );
