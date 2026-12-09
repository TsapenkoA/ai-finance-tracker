import { useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { SummaryCards } from "@/components/finance/summary-cards";
import { SpendingChart } from "@/components/finance/spending-chart";
import { ComparisonChart } from "@/components/finance/comparison-chart";
import { PeriodPicker } from "@/components/finance/period-picker";
import { Status } from "@/components/feedback/status";
import { Button } from "@/components/ui/primitives/button";
import { Skeleton } from "@/components/ui/primitives/skeleton";
import { monthLabel, monthRange, previousMonth } from "@/lib/format";
import { useDashboard } from "./hooks/use-dashboard";

export function DashboardPage() {
  const { clock, state, set, data } = useDashboard();
  const navigate = useNavigate();
  const current = data.data;
  return (
    <div className="page dashboard-page">
      <header className="page-heading">
        <div>
          <h1>Dashboard</h1>
          <p>Your financial overview and spending analysis.</p>
        </div>
        <PeriodPicker
          value={state.month}
          month={clock.data?.today.slice(0, 7) || state.month}
          onChange={(month) => set({ month })}
        />
      </header>
      <Status
        error={data.error || clock.error}
        busy={data.isFetching && !!current}
        onRetry={() => {
          void data.refetch();
          void clock.refetch();
        }}
      />
      {!current ? (
        <div className="space-y-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-80 w-full" />
        </div>
      ) : (
        <div
          aria-busy={data.isFetching}
          className={data.isPlaceholderData ? "stale-results space-y-4" : "space-y-4"}
        >
          <SummaryCards
            balance={current.balance}
            income={current.total_income}
            expenses={current.total_expenses}
          />
          {current.total_transactions === 0 ? (
            <section className="panel empty-state">
              <h2>
                {state.month === "all"
                  ? "No transactions yet."
                  : `No transactions for ${monthLabel(state.month)}.`}
              </h2>
              <p>Add a transaction to start tracking your finances.</p>
              <Button onClick={() => navigate("/transactions?create=1")}>
                <Plus />
                Add transaction
              </Button>
            </section>
          ) : (
            <section className="panel">
              <header className="section-heading">
                <h2>Spending analysis</h2>
                <span className="muted">{current.expense_transactions} expense transactions</span>
              </header>
              <SpendingChart
                categories={current.categories}
                total={current.total_expenses}
                onCategory={(category) =>
                  navigate(
                    `/transactions?${new URLSearchParams({ category, type: "expense", ...(current.month === "all" ? {} : monthRange(current.month)) })}`,
                  )
                }
              />
            </section>
          )}
          {state.month !== "all" && (
            <section className="panel">
              <header className="section-heading">
                <h2>Monthly comparison</h2>
                {current.comparison && (
                  <span className="muted">
                    {monthLabel(current.comparison.compare_to)} →{" "}
                    {monthLabel(current.comparison.month)}
                  </span>
                )}
              </header>
              {current.comparison ? (
                <ComparisonChart comparison={current.comparison} />
              ) : (
                <p className="empty-inline">
                  No comparison data for {monthLabel(state.month)} and{" "}
                  {monthLabel(previousMonth(state.month))}.
                </p>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
