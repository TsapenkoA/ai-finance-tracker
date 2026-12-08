import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { confirmTransaction } from "../../api/ai";
import {
  createTransaction,
  deleteTransaction,
  getCategories,
  getTransactions,
  updateTransaction,
} from "../../api/transactions";
import type { TransactionFilters, TransactionInput } from "../../api/types";
import { ApiError, RecoveredCreationError } from "../../api/client";

export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: ({ signal }) => getCategories(signal),
    staleTime: Infinity,
  });
}

export function useTransactions(
  filters: TransactionFilters,
  page: number,
  limit: number,
  sort: "asc" | "desc",
  enabled = true,
) {
  const [search, setSearch] = useState(filters.q);
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(filters.q), 300);
    return () => window.clearTimeout(timer);
  }, [filters.q]);
  const queryFilters = { ...filters, q: search };
  const query = useQuery({
    enabled,
    queryKey: ["transactions", queryFilters, page, limit, sort],
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) =>
      getTransactions(queryFilters, page, limit, sort, signal),
  });
  return { ...query, isSearchPending: search !== filters.q };
}

export function useTransactionMutations() {
  const queryClient = useQueryClient();
  const refresh = () => {
    void Promise.all(
      ["transactions", "dashboard", "analytics"].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    );
  };
  const save = useMutation({
    networkMode: "always",
    mutationFn: ({
      id,
      data,
      expectedUpdatedAt,
    }: {
      id?: string;
      data: TransactionInput;
      expectedUpdatedAt?: string;
    }) =>
      id
        ? updateTransaction(id, data, expectedUpdatedAt)
        : createTransaction(data),
    onSuccess: refresh,
    onError: (error) => {
      if (
        error instanceof RecoveredCreationError ||
        (error instanceof ApiError && error.code === "transaction_conflict")
      )
        return refresh();
    },
  });
  const remove = useMutation({
    networkMode: "always",
    mutationFn: ({
      id,
      expectedUpdatedAt,
    }: {
      id: string;
      expectedUpdatedAt: string;
    }) => deleteTransaction(id, expectedUpdatedAt),
    onSuccess: refresh,
    onError: (error) => {
      if (error instanceof ApiError && error.code === "transaction_conflict")
        refresh();
    },
  });
  const confirm = useMutation({
    networkMode: "always",
    mutationFn: confirmTransaction,
    onSuccess: refresh,
    onError: (error) => {
      if (error instanceof RecoveredCreationError) return refresh();
    },
  });
  return { save, remove, confirm };
}
