import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { transactions } from "@/api/resources";
import { useUrlState } from "@/hooks/use-url-state";
import { filtersSchema } from "../schemas";

export function useTransactions() {
  const [filters, set] = useUrlState(filtersSchema);
  const query = {
    q: filters.q,
    type: filters.type,
    category: filters.category,
    date_from: filters.date_from,
    date_to: filters.date_to,
    sort: filters.sort,
  };
  const result = useInfiniteQuery({
    queryKey: ["transactions", query],
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limit: "50" });
      for (const [key, value] of Object.entries(query)) if (value) params.set(key, value);
      if (pageParam) params.set("cursor", pageParam);
      return transactions(params, signal);
    },
    getNextPageParam: (last) => last.next_cursor || undefined,
    placeholderData: keepPreviousData,
  });
  const items = [
    ...new Map(
      (result.data?.pages.slice(0, filters.pages).flatMap((page) => page.items) ?? []).map(
        (item) => [item.id, item],
      ),
    ).values(),
  ];
  return { filters, set, result, items, totals: result.data?.pages[0] };
}
