import type { Dashboard } from "../../../api/analytics";
import { SpendingChart } from "../../../components/charts/SpendingChart";
import { categoryIcons, Icon } from "../../../components/ui/Icon";
import { formatUsd } from "../../../lib/currency";
import { monthLabel } from "../../../lib/months";
import { categoryColor } from "../../../lib/categoryColors";

export function SpendingAnalysis({ data }: { data: Dashboard }) {
  return (
    <section
      className="dashboard-panel spending-panel"
      aria-labelledby="spending-title"
    >
      <div className="panel-heading">
        <div>
          <h2 id="spending-title">Spending analysis</h2>
          <p>Your expenses by category for {monthLabel(data.month)}.</p>
        </div>
        <span className="expense-count">
          <Icon name="layers" />
          {data.expense_transactions} expense transactions
        </span>
      </div>
      {!data.categories.length ? (
        <p className="dashboard-no-expenses">
          {data.month === "all"
            ? "No expenses recorded yet."
            : "No expenses in this month."}
        </p>
      ) : (
        <div className="spending-content">
          <SpendingChart
            categories={data.categories}
            total={data.total_expenses}
          />
          <div className="spending-categories">
            <div className="category-head" aria-hidden="true">
              <span>Category</span>
              <span>Amount</span>
              <span>Share</span>
            </div>
            {data.categories.map((item) => (
              <div className="spending-category" key={item.category}>
                <span className="spending-name">
                  <span
                    className="spending-icon"
                    style={{ color: categoryColor(item.category) }}
                  >
                    <Icon name={categoryIcons[item.category] ?? "more"} />
                  </span>
                  {item.category}
                </span>
                <strong>{formatUsd(item.amount)}</strong>
                <span className="spending-share">{item.share_percent}%</span>
                <div className="spending-track" aria-hidden="true">
                  <span
                    style={{
                      width: `${item.share_percent}%`,
                      background: categoryColor(item.category),
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
