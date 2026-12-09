import { CalendarDays, MoreVertical, Pencil, Trash2 } from "lucide-react";
import type { Transaction } from "@/api/contracts";
import { Button } from "@/components/ui/primitives/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/primitives/dropdown-menu";
import { CategoryIcon } from "@/components/finance/category-icon";
import { dateLabel, money } from "@/lib/format";

export function TransactionList({
  items,
  onEdit,
  onDelete,
}: {
  items: Transaction[];
  onEdit: (item: Transaction) => void;
  onDelete: (item: Transaction) => void;
}) {
  return (
    <div className="transaction-table" role="table" aria-label="Transactions">
      <div className="transaction-columns table-heading" role="row">
        <span role="columnheader">Description</span>
        <span role="columnheader">Category</span>
        <span role="columnheader" className="text-right">
          Amount
        </span>
        <span role="columnheader" className="text-center">
          Actions
        </span>
      </div>
      {items.map((item, index) => (
        <div key={item.id} role="rowgroup">
          {items[index - 1]?.date !== item.date && (
            <div className="date-group" role="row">
              <span role="cell">
                <CalendarDays size={14} />
                {dateLabel(item.date)}
              </span>
            </div>
          )}
          <div className="transaction-columns transaction-row" role="row">
            <span role="cell" className="transaction-description">
              {item.description}
            </span>
            <span role="cell" className="transaction-category">
              <span className="category-badge">
                <CategoryIcon name={item.category} />
                {item.category}
              </span>
            </span>
            <span role="cell" className="transaction-amount">
              <span className={`amount-badge ${item.type === "income" ? "positive" : "negative"}`}>
                {item.type === "income" ? "+" : "−"}
                {money(item.amount)}
              </span>
            </span>
            <span role="cell" className="transaction-actions">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    id={`transaction-actions-${item.id}`}
                    variant="ghost"
                    size="icon"
                    aria-label={`Actions for ${item.description}`}
                  >
                    <MoreVertical />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => onEdit(item)}>
                    <Pencil />
                    Edit
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => onDelete(item)} className="text-red-700">
                    <Trash2 />
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </span>
            <span className="transaction-mobile-date">{dateLabel(item.date)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
