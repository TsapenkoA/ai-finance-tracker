import { ArrowDownRight, ArrowUpRight, Layers, Wallet } from "lucide-react";
import { isNegative, money } from "@/lib/format";

export function SummaryCards({
  balance,
  count,
  income,
  expenses,
}: {
  balance?: string;
  count?: number;
  income: string;
  expenses: string;
}) {
  return (
    <div className="summary-grid">
      {[
        {
          label: balance !== undefined ? "Balance" : "All transactions",
          value: balance !== undefined ? money(balance) : String(count ?? 0),
          Icon: balance !== undefined ? Wallet : Layers,
          tone: balance !== undefined ? "balance" : "neutral",
          negative: balance !== undefined && isNegative(balance),
        },
        { label: "Total income", value: money(income), Icon: ArrowDownRight, tone: "income" },
        { label: "Total expenses", value: money(expenses), Icon: ArrowUpRight, tone: "expense" },
      ].map(({ label, value, Icon, tone, negative }) => (
        <section key={label} className={`summary-card ${tone}`}>
          <span className="summary-icon">
            <Icon size={24} strokeWidth={1.8} />
          </span>
          <div>
            <h2>{label}</h2>
            <strong className={negative ? "negative" : ""}>{value}</strong>
          </div>
        </section>
      ))}
    </div>
  );
}
