import { ApiError, apiRequest, createOnce } from "./client";
import { formatUsd } from "../lib/currency";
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
  return createOnce<Transaction>("/transactions", data);
}

export async function updateTransaction(
  id: string,
  data: TransactionInput,
  expectedUpdatedAt?: string,
) {
  try {
    return await apiRequest<Transaction>(`/transactions/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ ...data, expected_updated_at: expectedUpdatedAt }),
    });
  } catch (error) {
    if (
      !(error instanceof ApiError) ||
      error.status !== 409 ||
      error.code !== "transaction_conflict"
    )
      throw error;
    let current: Transaction;
    try {
      current = await apiRequest<Transaction>(`/transactions/${id}`, {
        cache: "no-store",
      });
    } catch (verificationError) {
      if (
        verificationError instanceof ApiError &&
        verificationError.status === 404
      )
        throw verificationError;
      throw new ApiError(503, {
        code: "update_status_unknown",
        message:
          "Could not verify the saved transaction. Keep this form open and try again.",
      });
    }
    if (
      current.type === data.type &&
      current.date === data.date &&
      current.category === data.category &&
      current.description === data.description.trim() &&
      formatUsd(current.amount) === formatUsd(data.amount.trim())
    )
      return current;
    throw error;
  }
}

export async function deleteTransaction(
  id: string,
  expectedUpdatedAt?: string,
) {
  const query = expectedUpdatedAt
    ? `?${new URLSearchParams({ expected_updated_at: expectedUpdatedAt })}`
    : "";
  try {
    return await apiRequest<void>(`/transactions/${id}${query}`, {
      method: "DELETE",
    });
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === 404 &&
      error.code === "transaction_not_found"
    )
      return;
    throw error;
  }
}
