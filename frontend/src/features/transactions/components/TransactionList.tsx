import type { Transaction } from "../../../api/types";
import { formatUsd } from "../../../lib/currency";
import { formatDate } from "../../../lib/dates";

interface TransactionListProps {
  transactions: Transaction[];
  canEdit: boolean;
  onEdit: (transaction: Transaction) => void;
  onDelete: (transaction: Transaction) => void;
}

export function TransactionList({
  transactions,
  canEdit,
  onEdit,
  onDelete,
}: TransactionListProps) {
  const groups = new Map<string, Transaction[]>();
  for (const transaction of transactions) {
    const group = groups.get(transaction.date) ?? [];
    group.push(transaction);
    groups.set(transaction.date, group);
  }

  return (
    <div className="transaction-groups">
      {[...groups].map(([date, items]) => (
        <section key={date} aria-labelledby={`date-${date}`}>
          <h2 id={`date-${date}`} className="date-heading">
            <time dateTime={date}>{formatDate(date)}</time>
          </h2>
          <ul className="transaction-list">
            {items.map((transaction) => (
              <li key={transaction.id} className="transaction-row">
                <div className="transaction-details">
                  <p className="transaction-description">
                    {transaction.description}
                  </p>
                  <p className="transaction-meta">
                    {transaction.category}
                    <span>
                      {transaction.type === "income" ? "Income" : "Expense"}
                    </span>
                  </p>
                </div>
                <p className={`transaction-amount ${transaction.type}`}>
                  {transaction.type === "income" ? "+" : "−"}
                  {formatUsd(transaction.amount)}
                </p>
                <div className="transaction-actions">
                  <button
                    type="button"
                    className="button button-quiet"
                    disabled={!canEdit}
                    aria-label={`Edit ${transaction.description}`}
                    onClick={() => onEdit(transaction)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="button button-quiet delete-action"
                    aria-label={`Delete ${transaction.description}`}
                    onClick={() => onDelete(transaction)}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
