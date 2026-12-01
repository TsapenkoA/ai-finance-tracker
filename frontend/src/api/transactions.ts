import { apiRequest } from "./client";
import type {
  Categories,
  Transaction,
  TransactionFilters,
  TransactionInput,
  TransactionPage,
} from "./types";

export function getCategories(signal?: AbortSignal) {
  return apiRequest<Categories>("/categories", { signal });
}

export function getTransactions(
  filters: TransactionFilters,
  page: number,
  limit: number,
  sort: "asc" | "desc",
  signal?: AbortSignal,
) {
  const params = new URLSearchParams();
  for (const [field, value] of Object.entries(filters)) {
    if (value) params.set(field, value);
  }
  params.set("page", String(page));
  params.set("limit", String(limit));
  params.set("sort", sort);
  return apiRequest<TransactionPage>(`/transactions?${params}`, { signal });
}

export function createTransaction(data: TransactionInput) {
  return apiRequest<Transaction>("/transactions", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function updateTransaction(id: string, data: TransactionInput) {
  return apiRequest<Transaction>(`/transactions/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export function deleteTransaction(id: string) {
  return apiRequest<void>(`/transactions/${id}`, { method: "DELETE" });
}
