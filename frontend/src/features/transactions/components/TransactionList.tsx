import { useEffect, useId, useRef, useState } from "react";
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
                <TransactionMenu
                  transaction={transaction}
                  canEdit={canEdit}
                  busy={busy}
                  onEdit={onEdit}
                  onDelete={onDelete}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TransactionMenu({
  transaction,
  canEdit,
  busy,
  onEdit,
  onDelete,
}: Omit<TransactionListProps, "transactions"> & { transaction: Transaction }) {
  const [open, setOpen] = useState(false);
  const [above, setAbove] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    root.current
      ?.querySelector<HTMLButtonElement>("[data-action]:not(:disabled)")
      ?.focus();
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target))
        setOpen(false);
    };
    const resize = () => setOpen(false);
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", resize);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", resize);
    };
  }, [open]);
  function toggle() {
    setAbove(
      (trigger.current?.getBoundingClientRect().bottom ?? 0) + 108 >
        window.innerHeight - 64,
    );
    setOpen(!open);
  }
  function act(action: (transaction: Transaction) => void) {
    trigger.current?.focus();
    setOpen(false);
    action(transaction);
  }
  return (
    <div
      ref={root}
      className="transaction-menu"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          event.stopPropagation();
          trigger.current?.focus();
          setOpen(false);
        }
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          if (!open) {
            toggle();
            return;
          }
          const items = [
            ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
              "[data-action]:not(:disabled)",
            ),
          ];
          const index = items.indexOf(
            document.activeElement as HTMLButtonElement,
          );
          items[
            (index + (event.key === "ArrowDown" ? 1 : items.length - 1)) %
              items.length
          ]?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="table-action"
        aria-label={`Actions for ${transaction.description}`}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        disabled={busy}
        onClick={toggle}
      >
        <Icon name="moreVertical" />
      </button>
      {open && (
        <div
          id={id}
          role="group"
          aria-label="Transaction actions"
          className="transaction-menu-options"
          data-above={above}
        >
          <button
            type="button"
            data-action
            disabled={!canEdit}
            aria-label={`Edit ${transaction.description}`}
            onClick={() => act(onEdit)}
          >
            <Icon name="edit" />
            Edit
          </button>
          <button
            type="button"
            data-action
            disabled={busy}
            aria-label={`Delete ${transaction.description}`}
            className="transaction-menu-delete"
            onClick={() => act(onDelete)}
          >
            <Icon name="trash" />
            Delete
          </button>
        </div>
      )}
    </div>
  );
}
