import { Button } from "@/components/ui/primitives/button";
import { ChoiceField } from "@/components/forms/choice-field";
import { DateField } from "@/components/forms/date-field";
import { monthRange, previousMonth } from "@/lib/format";
import type { Filters } from "../schemas";

export function FilterPanel({
  value,
  onChange,
  categories,
  today,
}: {
  value: Filters;
  onChange: (patch: Partial<Filters>) => void;
  categories: Record<string, string[]>;
  today: string;
}) {
  const available = value.type ? categories[value.type] || [] : Object.values(categories).flat();
  return (
    <div className="filter-panel">
      <div>
        <label htmlFor="filter-type">Type</label>
        <ChoiceField
          id="filter-type"
          label="Type"
          value={value.type || "all"}
          options={[
            { value: "all", label: "All types" },
            { value: "expense", label: "Expense" },
            { value: "income", label: "Income" },
          ]}
          onChange={(type) =>
            onChange({ type: type === "all" ? "" : (type as Filters["type"]), category: "" })
          }
        />
      </div>
      <div>
        <label htmlFor="filter-category">Category</label>
        <ChoiceField
          id="filter-category"
          label="Category filter"
          value={value.category || "all"}
          options={[
            { value: "all", label: "All categories" },
            ...available.map((category) => ({ value: category, label: category })),
          ]}
          onChange={(category) => onChange({ category: category === "all" ? "" : category })}
        />
      </div>
      <div>
        <label htmlFor="filter-from">From</label>
        <DateField
          id="filter-from"
          label="From date"
          value={value.date_from}
          onChange={(date_from) => onChange({ date_from })}
        />
      </div>
      <div>
        <label htmlFor="filter-to">To</label>
        <DateField
          id="filter-to"
          label="To date"
          value={value.date_to}
          onChange={(date_to) => onChange({ date_to })}
        />
      </div>
      <div>
        <label htmlFor="filter-sort">Sort by date</label>
        <ChoiceField
          id="filter-sort"
          label="Sort by date"
          value={value.sort}
          options={[
            { value: "desc", label: "Newest first" },
            { value: "asc", label: "Oldest first" },
          ]}
          onChange={(sort) => onChange({ sort: sort as Filters["sort"] })}
        />
      </div>
      <div className="filter-presets">
        <Button
          variant="outline"
          disabled={!today}
          onClick={() => onChange(monthRange(today.slice(0, 7)))}
        >
          This month
        </Button>
        <Button
          variant="outline"
          disabled={!today}
          onClick={() => onChange(monthRange(previousMonth(today.slice(0, 7))))}
        >
          Last month
        </Button>
        <Button
          variant="ghost"
          onClick={() => onChange({ q: "", type: "", category: "", date_from: "", date_to: "" })}
        >
          Clear filters
        </Button>
      </div>
    </div>
  );
}
