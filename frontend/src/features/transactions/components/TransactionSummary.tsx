import type { TransactionPage } from "../../../api/types";
import { Icon } from "../../../components/ui/Icon";
import type { IconName } from "../../../components/ui/Icon";
import { formatUsd } from "../../../lib/currency";

export function TransactionSummary({ data }: { data?: TransactionPage }) {
  const cards: {
    label: string;
    value: string;
    icon: IconName;
    variant: string;
  }[] = [
    {
      label: "All transactions",
      value: data ? data.total.toLocaleString("en-US") : "—",
      icon: "layers",
      variant: "all",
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
        <div
          key={card.label}
          className={`summary-card summary-${card.variant}`}
        >
          <span className="summary-icon">
            <Icon name={card.icon} />
          </span>
          <div>
            <h2>{card.label}</h2>
            <p>{card.value}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
