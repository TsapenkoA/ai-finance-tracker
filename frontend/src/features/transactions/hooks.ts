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
) {
  const [search, setSearch] = useState(filters.q);
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(filters.q), 300);
    return () => window.clearTimeout(timer);
  }, [filters.q]);
  const queryFilters = { ...filters, q: search };
  const query = useQuery({
    queryKey: ["transactions", queryFilters, page, limit, sort],
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) =>
      getTransactions(queryFilters, page, limit, sort, signal),
  });
  return { ...query, isSearchPending: search !== filters.q };
}

export function useTransactionMutations() {
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all(
      ["transactions", "dashboard", "analytics"].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    );
  const save = useMutation({
    mutationFn: ({ id, data }: { id?: string; data: TransactionInput }) =>
      id ? updateTransaction(id, data) : createTransaction(data),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: deleteTransaction,
    onSuccess: refresh,
  });
  const confirm = useMutation({
    mutationFn: confirmTransaction,
    onSuccess: refresh,
  });
  return { save, remove, confirm };
}
