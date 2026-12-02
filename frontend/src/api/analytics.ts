import { apiRequest } from "./client";

export interface CategorySpending {
  category: string;
  amount: string;
  share_percent: string;
}
export interface ExpenseChange {
  current: string;
  previous: string;
  difference: string;
  change_percent: string;
}
export interface Comparison extends ExpenseChange {
  month: string;
  compare_to: string;
  categories: (ExpenseChange & { category: string })[];
}
export interface BalancePoint {
  date: string;
  balance: string;
}
export interface Dashboard {
  month: string;
  total_income: string;
  total_expenses: string;
  balance: string;
  total_transactions: number;
  expense_transactions: number;
  categories: CategorySpending[];
  balance_series: BalancePoint[];
  comparison: Comparison | null;
}
export function getDashboard(month: string, signal?: AbortSignal) {
  return apiRequest<Dashboard>(`/dashboard?${new URLSearchParams({ month })}`, {
    signal,
  });
}
export function getComparison(
  month: string,
  compareTo: string,
  signal?: AbortSignal,
) {
  return apiRequest<Comparison>(
    `/analytics/comparison?${new URLSearchParams({ month, compare_to: compareTo })}`,
    { signal },
  );
}
