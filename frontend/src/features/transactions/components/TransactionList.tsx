import type { Transaction } from "../../../api/types";
import { Icon } from "../../../components/ui/Icon";
import type { IconName } from "../../../components/ui/Icon";
import { formatUsd } from "../../../lib/currency";
import { formatShortDate } from "../../../lib/dates";

interface TransactionListProps {
  transactions: Transaction[];
  canEdit: boolean;
  sort: "asc" | "desc";
  onSort: () => void;
  onEdit: (transaction: Transaction) => void;
  onDelete: (transaction: Transaction) => void;
}

const categoryIcons: Record<string, IconName> = {
  Food: "coffee",
  Transport: "car",
  Housing: "home",
  Utilities: "bolt",
  Health: "health",
  Entertainment: "game",
  Shopping: "bag",
  Education: "book",
  Salary: "card",
  "Other income": "card",
  Other: "more",
};

export function TransactionList({
  transactions,
  canEdit,
  sort,
  onSort,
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
    <div className="transactions-table-wrap">
      <table className="transactions-table">
        <caption className="sr-only">Transactions</caption>
        <colgroup>
          <col className="column-description" />
          <col className="column-category" />
          <col className="column-amount" />
          <col className="column-actions" />
        </colgroup>
        <thead>
          <tr>
            <th
              scope="col"
              aria-sort={sort === "desc" ? "descending" : "ascending"}
            >
              <div className="description-heading">
                <span>Description</span>
                <button
                  className="date-group-sort"
                  type="button"
                  onClick={onSort}
                  aria-label={`Sort by date, ${sort === "desc" ? "newest" : "oldest"} first`}
                >
                  Date
                  <Icon
                    name="down"
                    className={sort === "asc" ? "sort-ascending" : undefined}
                  />
                </button>
              </div>
            </th>
            <th scope="col">Category</th>
            <th scope="col" className="amount-heading">
              Amount
            </th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        {[...groups].map(([date, items]) => (
          <tbody key={date} aria-label={formatShortDate(date)}>
            <tr className="date-group">
              <th scope="rowgroup" colSpan={4}>
                <time dateTime={date}>{formatShortDate(date)}</time>
              </th>
            </tr>
            {items.map((transaction) => {
              const icon = /grocer/i.test(transaction.description)
                ? "cart"
                : (categoryIcons[transaction.category] ?? "more");
              return (
                <tr className="transaction-row" key={transaction.id}>
                  <td className="cell-description">
                    <div className="description-content">
                      <span className="transaction-category-icon">
                        <Icon name={icon} />
                      </span>
                      <span>{transaction.description}</span>
                    </div>
                  </td>
                  <td className="cell-category">
                    <span className="category-pill">
                      {transaction.category}
                    </span>
                  </td>
                  <td
                    className={`cell-amount transaction-amount ${transaction.type}`}
                  >
                    {transaction.type === "income" ? "+" : "−"}
                    {formatUsd(transaction.amount)}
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
                        aria-label={`Delete ${transaction.description}`}
                        title="Delete"
                        onClick={() => onDelete(transaction)}
                      >
                        <Icon name="trash" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
    </div>
  );
}
