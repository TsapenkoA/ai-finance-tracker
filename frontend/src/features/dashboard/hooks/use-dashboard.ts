import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { calendar, dashboard } from "@/api/resources";
import { useUrlState } from "@/hooks/use-url-state";
import { periodSchema } from "../schemas";

export function useDashboard() {
  const clock = useQuery({
    queryKey: ["calendar"],
    queryFn: ({ signal }) => calendar(signal),
    staleTime: 60_000,
  });
  const [state, set] = useUrlState(periodSchema);
  const month = state.month || clock.data?.today.slice(0, 7) || "";
  const data = useQuery({
    queryKey: ["dashboard", month],
    queryFn: ({ signal }) => dashboard(month, signal),
    enabled: !!month,
    placeholderData: keepPreviousData,
  });
  return { clock, state: { month }, set, data };
}
