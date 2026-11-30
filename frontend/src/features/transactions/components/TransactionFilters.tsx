import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import type {
  Categories,
  TransactionFilters as Filters,
  TransactionType,
} from "../../../api/types";
import { emptyFilters, filterSchema } from "../schemas";

interface TransactionFiltersProps {
  categories?: Categories;
  onApply: (filters: Filters) => void;
}

export function TransactionFilters({
  categories,
  onApply,
}: TransactionFiltersProps) {
  const {
    register,
    handleSubmit,
    watch,
    getValues,
    setValue,
    reset,
    formState: { errors },
  } = useForm<Filters>({
    resolver: zodResolver(filterSchema),
    defaultValues: emptyFilters,
  });
  const type = watch("type");
  const options = categories
    ? type
      ? categories[type]
      : [...categories.expense, ...categories.income]
    : [];

  return (
    <form
      aria-label="Filter transactions"
      className="filter-panel"
      noValidate
      onSubmit={handleSubmit(onApply)}
    >
      <div className="field">
        <label htmlFor="filter-type">Type</label>
        <select
          id="filter-type"
          {...register("type", {
            onChange: (event) => {
              const nextType = event.target.value as TransactionType | "";
              if (
                nextType &&
                categories &&
                !categories[nextType].includes(getValues("category"))
              )
                setValue("category", "");
            },
          })}
        >
          <option value="">All types</option>
          <option value="expense">Expense</option>
          <option value="income">Income</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="filter-category">Category</label>
        <select
          id="filter-category"
          {...register("category")}
          disabled={!categories}
        >
          <option value="">All categories</option>
          {options.map((category) => (
            <option key={category}>{category}</option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="filter-from">From</label>
        <input
          id="filter-from"
          {...register("date_from")}
          type="date"
          aria-invalid={!!errors.date_from}
          aria-describedby={errors.date_from ? "filter-from-error" : undefined}
        />
        {errors.date_from && (
          <p id="filter-from-error" className="field-error">
            {errors.date_from.message}
          </p>
        )}
      </div>
      <div className="field">
        <label htmlFor="filter-to">To</label>
        <input
          id="filter-to"
          {...register("date_to")}
          type="date"
          aria-invalid={!!errors.date_to}
          aria-describedby={errors.date_to ? "filter-to-error" : undefined}
        />
        {errors.date_to && (
          <p id="filter-to-error" className="field-error">
            {errors.date_to.message}
          </p>
        )}
      </div>
      <div className="filter-actions">
        <button type="submit" className="button button-secondary">
          Apply filters
        </button>
        <button
          type="button"
          className="button button-quiet"
          onClick={() => {
            reset(emptyFilters);
            onApply({ ...emptyFilters });
          }}
        >
          Clear filters
        </button>
      </div>
    </form>
  );
}
