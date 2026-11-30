import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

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

export function useTransactions(filters: TransactionFilters) {
  return useInfiniteQuery({
    queryKey: ["transactions", filters],
    queryFn: ({ pageParam, signal }) =>
      getTransactions(filters, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.next_cursor ?? undefined,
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
  return { save, remove };
}
