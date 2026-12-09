import { Bar, BarChart, Cell, ResponsiveContainer, XAxis, YAxis } from "recharts";
import type { Comparison } from "@/api/contracts";
import { isNegative, money, monthLabel } from "@/lib/format";

export function ComparisonChart({ comparison }: { comparison: Comparison }) {
  const data = [
    { month: monthLabel(comparison.compare_to), amount: Number(comparison.previous) },
    { month: monthLabel(comparison.month), amount: Number(comparison.current) },
  ];
  return (
    <div className="comparison-layout">
      <div>
        <div className="comparison-totals">
          <span>{money(comparison.previous)}</span>
          <strong>{money(comparison.current)}</strong>
        </div>
        <div
          className="bar-chart"
          role="img"
          aria-label={`${data[0].month}: ${money(comparison.previous)}; ${data[1].month}: ${money(comparison.current)}`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ left: 0, right: 12, bottom: 4 }}>
              <XAxis dataKey="month" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis
                width={53}
                tick={{ fontSize: 11 }}
                tickFormatter={(value: number) =>
                  `$${new Intl.NumberFormat("en-US", { notation: "compact" }).format(value)}`
                }
                axisLine={false}
                tickLine={false}
              />
              <Bar dataKey="amount" isAnimationActive={false} maxBarSize={75}>
                <Cell fill="#d3d7d4" />
                <Cell fill="#176b3a" />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div>
        <h3>Key changes by category</h3>
        <div className="comparison-table">
          <div className="comparison-table-row muted">
            <span>Category</span>
            <span>{monthLabel(comparison.compare_to)}</span>
            <span>{monthLabel(comparison.month)}</span>
            <span>Change</span>
          </div>
          {comparison.categories.map((row) => (
            <div className="comparison-table-row" key={row.category}>
              <span>{row.category}</span>
              <span>{money(row.previous)}</span>
              <span>{money(row.current)}</span>
              <strong
                className={
                  isNegative(row.difference)
                    ? "positive"
                    : Number(row.difference) > 0
                      ? "negative"
                      : ""
                }
              >
                {Number(row.difference) > 0 ? "+" : ""}
                {money(row.difference)}
                <small>{row.change_percent === "new" ? "new" : `${row.change_percent}%`}</small>
              </strong>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
