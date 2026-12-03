import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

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
  return useQuery({
    queryKey: ["transactions", filters, page, limit, sort],
    queryFn: ({ signal }) =>
      getTransactions(filters, page, limit, sort, signal),
  });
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
