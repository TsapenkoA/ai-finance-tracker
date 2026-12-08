import type { TransactionPage } from "../../../api/types";
import { FinancialSummaryCard } from "../../../components/ui/FinancialSummaryCard";
import type { IconName } from "../../../components/ui/Icon";
import { formatUsd } from "../../../lib/currency";

export function TransactionSummary({ data }: { data?: TransactionPage }) {
  const cards: {
    label: string;
    value: string;
    icon: IconName;
    variant: "neutral" | "income" | "expense";
  }[] = [
    {
      label: "All transactions",
      value: data ? data.total.toLocaleString("en-US") : "—",
      icon: "layers",
      variant: "neutral",
    },
    {
      label: "Total income",
      value: data ? formatUsd(data.total_income) : "—",
      icon: "income",
      variant: "income",
    },
    {
      label: "Total expenses",
      value: data ? formatUsd(data.total_expenses) : "—",
      icon: "expense",
      variant: "expense",
    },
  ];
  return (
    <div className="transactions-summary" aria-label="Transaction totals">
      {cards.map((card) => (
        <FinancialSummaryCard
          key={card.label}
          label={card.label}
          value={card.value}
          icon={card.icon}
          tone={card.variant}
        />
      ))}
    </div>
  );
}
