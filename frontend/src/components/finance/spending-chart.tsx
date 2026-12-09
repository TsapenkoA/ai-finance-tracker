import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { CategoryIcon } from "./category-icon";
import { money } from "@/lib/format";

const greens = [
  "#126335",
  "#237a47",
  "#3b8c5c",
  "#529b70",
  "#71aa87",
  "#8ab99b",
  "#a4cbb3",
  "#bed8c7",
  "#d2e3d8",
];
type Category = { category: string; amount: string; share_percent: string };
export function SpendingChart({
  categories,
  total,
  onCategory,
}: {
  categories: Category[];
  total: string;
  onCategory?: (category: string) => void;
}) {
  const nonzero = categories.filter((item) => Number(item.amount) > 0);
  if (!nonzero.length) return <p className="empty-inline">No expenses in this period.</p>;
  return (
    <div className="spending-layout">
      <div
        className="donut"
        role="img"
        aria-label={`Total expenses ${money(total)}. Category amounts are listed below.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={nonzero.map((item) => ({ ...item, value: Number(item.amount) }))}
              dataKey="value"
              nameKey="category"
              innerRadius="70%"
              outerRadius="98%"
              stroke="none"
              isAnimationActive={false}
            >
              {nonzero.map((item, index) => (
                <Cell key={item.category} fill={greens[index % greens.length]} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-label">
          <strong>{money(total)}</strong>
          <span>Total expenses</span>
        </div>
      </div>
      <div className="category-list">
        <div className="category-heading">
          <span>Category</span>
          <span>Amount</span>
          <span>Share</span>
        </div>
        {nonzero.map((item, index) => (
          <div className="category-row" key={item.category}>
            <div className="category-values">
              {onCategory ? (
                <button className="category-link" onClick={() => onCategory(item.category)}>
                  <CategoryIcon name={item.category} />
                  {item.category}
                </button>
              ) : (
                <span className="category-name">
                  <CategoryIcon name={item.category} />
                  {item.category}
                </span>
              )}
              <strong>{money(item.amount)}</strong>
              <span>{item.share_percent}%</span>
            </div>
            <div className="category-track">
              <div
                style={{
                  width: `${item.share_percent}%`,
                  background: greens[index % greens.length],
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
