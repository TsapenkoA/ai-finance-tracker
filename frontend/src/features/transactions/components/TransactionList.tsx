import type { Transaction } from "../../../api/types";
import { categoryIcons, Icon } from "../../../components/ui/Icon";
import { formatUsd } from "../../../lib/currency";
import { formatShortDate } from "../../../lib/dates";

interface TransactionListProps {
  transactions: Transaction[];
  canEdit: boolean;
  busy?: boolean;
  onEdit: (transaction: Transaction) => void;
  onDelete: (transaction: Transaction) => void;
}

export function TransactionList({
  transactions,
  canEdit,
  busy = false,
  onEdit,
  onDelete,
}: TransactionListProps) {
  return (
    <div
      className="transactions-table-wrap"
      role="region"
      aria-label="Transactions"
      tabIndex={0}
    >
      <table className="transactions-table">
        <caption className="sr-only">Transactions</caption>
        <colgroup>
          <col className="column-description" />
          <col className="column-category" />
          <col className="column-amount" />
          <col className="column-date" />
          <col className="column-actions" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Description</th>
            <th scope="col" className="category-heading">
              Category
            </th>
            <th scope="col" className="amount-heading">
              Amount
            </th>
            <th scope="col">Date</th>
            <th scope="col" className="actions-heading">
              Actions
            </th>
          </tr>
        </thead>
        <tbody>
          {transactions.map((transaction) => (
            <tr className="transaction-row" key={transaction.id}>
              <td className="cell-description">
                <div className="description-content">
                  <span title={transaction.description}>
                    {transaction.description}
                  </span>
                </div>
              </td>
              <td className="cell-category">
                <span className="category-pill">
                  <Icon name={categoryIcons[transaction.category] ?? "more"} />
                  <span>{transaction.category}</span>
                </span>
              </td>
              <td className="cell-amount">
                <span
                  className={`transaction-amount ${transaction.type}`}
                  data-compact={formatUsd(transaction.amount).length > 13}
                >
                  {transaction.type === "income" ? "+" : "−"}
                  {formatUsd(transaction.amount)}
                </span>
              </td>
              <td className="cell-date">
                <div className="transaction-date">
                  <Icon name="calendar" />
                  <time dateTime={transaction.date}>
                    {formatShortDate(transaction.date)}
                  </time>
                </div>
              </td>
              <td className="cell-actions">
                <div className="transaction-actions">
                  <button
                    type="button"
                    className="table-action"
                    disabled={!canEdit}
                    aria-label={`Edit ${transaction.description}`}
                    title="Edit"
                    onClick={() => onEdit(transaction)}
                  >
                    <Icon name="edit" />
                  </button>
                  <button
                    type="button"
                    className="table-action table-action-delete"
                    disabled={busy}
                    aria-label={`Delete ${transaction.description}`}
                    title="Delete"
                    onClick={() => onDelete(transaction)}
                  >
                    <Icon name="trash" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
