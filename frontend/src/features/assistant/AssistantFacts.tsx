import type { AssistantResponse } from "../../api/ai";
import type { Dashboard } from "../../api/analytics";
import { ComparisonChart } from "../../components/charts/ComparisonChart";
import { SpendingChart } from "../../components/charts/SpendingChart";
import { categoryIcons, Icon } from "../../components/ui/Icon";
import { formatUsd } from "../../lib/currency";
import { monthLabel } from "../../lib/months";
import { categoryColor } from "../../lib/categoryColors";

export function AssistantVisual({ response }: { response: AssistantResponse }) {
  const { dashboard, comparison, intent, category } = response.data_used;
  if (!dashboard || response.status !== "answered") return null;
  if (
    comparison &&
    (Number(comparison.current) > 0 || Number(comparison.previous) > 0)
  )
    return (
      <div className="assistant-comparison">
        <ComparisonChart
          data={comparison}
          label={category ? `${category} expenses` : "Expenses"}
        />
        <dl className="assistant-change-list">
          <div>
            <dt>Change in {category ? `${category} expenses` : "expenses"}</dt>
            <dd>
              {formatUsd(comparison.difference)} (
              {comparison.change_percent === "new"
                ? "new"
                : `${comparison.change_percent}%`}
              )
            </dd>
          </div>
          {comparison.categories
            .filter(
              (item) => item.current !== "0.00" || item.previous !== "0.00",
            )
            .slice(0, 3)
            .map((item) => (
              <div key={item.category}>
                <dt>{item.category}</dt>
                <dd>
                  {formatUsd(item.previous)} → {formatUsd(item.current)}
                </dd>
              </div>
            ))}
        </dl>
      </div>
    );
  if (
    intent === "summary" &&
    Number(dashboard.total_expenses) > 0 &&
    dashboard.categories.some((item) => Number(item.amount) > 0)
  )
    return (
      <div className="assistant-summary-chart">
        <SpendingChart
          categories={dashboard.categories.filter(
            (item) => Number(item.amount) > 0,
          )}
          total={dashboard.total_expenses}
        />
      </div>
    );
  if (intent !== "largest" && intent !== "category") return null;
  const categories =
    intent === "category"
      ? dashboard.categories.filter((item) => item.category === category)
      : dashboard.categories.slice(0, 3);
  return (
    <div className="assistant-category-list">
      {categories.map((item) => (
        <div key={item.category} className="assistant-category">
          <span>
            <Icon
              name={categoryIcons[item.category] ?? "more"}
              style={{ color: categoryColor(item.category) }}
            />
            {item.category}
          </span>
          <div className="spending-track" aria-hidden="true">
            <span
              style={{
                width: `${item.share_percent}%`,
                background: categoryColor(item.category),
              }}
            />
          </div>
          <strong>
            {formatUsd(item.amount)} <small>({item.share_percent}%)</small>
          </strong>
        </div>
      ))}
    </div>
  );
}

export function DataUsed({ response }: { response: AssistantResponse }) {
  const { dashboard, comparison, comparison_totals, facts, captured_at } =
    response.data_used;
  const transactionCount =
    (dashboard?.total_transactions ?? 0) +
    (comparison && comparison.compare_to !== dashboard?.month
      ? (comparison_totals?.total_transactions ?? 0)
      : 0);
  return (
    <details className="assistant-data-used">
      <summary>
        <Icon name="database" />
        <span>
          Data used
          {dashboard ? ` · ${transactionCount} transactions` : ""}
        </span>
      </summary>
      <div>
        <p>Period: {monthLabel(response.period)}</p>
        {dashboard && (
          <dl className="assistant-totals">
            <div>
              <dt>Total income</dt>
              <dd>{formatUsd(dashboard.total_income)}</dd>
            </div>
            <div>
              <dt>Total expenses</dt>
              <dd>{formatUsd(dashboard.total_expenses)}</dd>
            </div>
            <div>
              <dt>Balance</dt>
              <dd>{formatUsd(dashboard.balance)}</dd>
            </div>
            <div>
              <dt>Expense transactions</dt>
              <dd>{dashboard.expense_transactions}</dd>
            </div>
          </dl>
        )}
        {comparison && (
          <p>
            Compared with {monthLabel(comparison.compare_to)}:{" "}
            {formatUsd(comparison.previous)} in{" "}
            {response.data_used.category
              ? `${response.data_used.category} expenses`
              : "total expenses"}{" "}
            ({comparison_totals?.total_transactions ?? 0} transactions).
          </p>
        )}
        {!!facts.length && (
          <ul>
            {facts.map((fact) => (
              <li key={fact.id}>{fact.text}</li>
            ))}
          </ul>
        )}
        {!dashboard && <p>No transaction data was used.</p>}
        <p className="assistant-snapshot">
          Snapshot:{" "}
          <time dateTime={captured_at}>
            {new Date(captured_at).toLocaleString("en-US")}
          </time>
        </p>
      </div>
    </details>
  );
}

export function AssistantContext({
  data,
  snapshot,
}: {
  data: Dashboard;
  snapshot: boolean;
}) {
  return (
    <>
      <section className="assistant-context-card">
        <h2>Context</h2>
        <p>
          {snapshot
            ? "Data used for the selected answer."
            : "Recorded data for the selected period."}
        </p>
        <dl className="assistant-totals">
          <div>
            <dt>
              <Icon name="calendar" />
              Period
            </dt>
            <dd>{monthLabel(data.month)}</dd>
          </div>
          <div>
            <dt>
              <Icon name="income" />
              Total income
            </dt>
            <dd className="income">{formatUsd(data.total_income)}</dd>
          </div>
          <div>
            <dt>
              <Icon name="expense" />
              Total expenses
            </dt>
            <dd className="expense">{formatUsd(data.total_expenses)}</dd>
          </div>
          <div>
            <dt>
              <Icon name="wallet" />
              Balance
            </dt>
            <dd>{formatUsd(data.balance)}</dd>
          </div>
        </dl>
      </section>
      <section className="assistant-context-card">
        <h2>Spending by category</h2>
        {data.categories.length ? (
          <>
            <SpendingChart
              categories={data.categories}
              total={data.total_expenses}
            />
            <div className="assistant-context-breakdown">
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
            <ul className="assistant-legend">
              {data.categories.map((item) => (
                <li key={item.category}>
                  <span>
                    <i
                      className="category-color-dot"
                      style={{ background: categoryColor(item.category) }}
                      aria-hidden="true"
                    />
                    {item.category}
                  </span>
                  <strong>{item.share_percent}%</strong>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p>No expenses for this period.</p>
        )}
      </section>
    </>
  );
}
