import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useId, useState } from "react";
import { Controller, useForm } from "react-hook-form";

import { ApiError, errorMessage } from "../../../api/client";
import type {
  Categories,
  Transaction,
  TransactionInput,
  TransactionType,
} from "../../../api/types";
import { Select } from "../../../components/ui/Select";
import { today } from "../../../lib/dates";
import { defaultCategories, transactionSchema } from "../schemas";

interface TransactionFormProps {
  transaction?: Transaction;
  categories: Categories;
  onSave: (data: TransactionInput) => Promise<void>;
  onCancel: () => void;
}

const fieldNames = [
  "type",
  "amount",
  "date",
  "description",
  "category",
] as const;

export function TransactionForm({
  transaction,
  categories,
  onSave,
  onCancel,
}: TransactionFormProps) {
  const id = useId();
  const [focusField, setFocusField] = useState<keyof TransactionInput | null>(
    null,
  );
  const {
    register,
    control,
    handleSubmit,
    watch,
    getValues,
    setValue,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<TransactionInput>({
    resolver: zodResolver(transactionSchema(categories)),
    defaultValues: transaction
      ? {
          type: transaction.type,
          amount: transaction.amount,
          date: transaction.date,
          description: transaction.description,
          category: transaction.category,
        }
      : {
          type: "expense",
          amount: "",
          date: today(),
          description: "",
          category: "Other",
        },
  });
  const type = watch("type");
  useEffect(() => {
    if (focusField && !isSubmitting) {
      setFocus(focusField);
      setFocusField(null);
    }
  }, [focusField, isSubmitting, setFocus]);
  const typeField = register("type", {
    onChange: (event) => {
      const nextType = event.target.value as TransactionType;
      if (!categories[nextType].includes(getValues("category"))) {
        setValue("category", defaultCategories[nextType], {
          shouldValidate: true,
        });
      }
    },
  });

  const submit = handleSubmit(
    async (data) => {
      try {
        await onSave(data);
      } catch (error) {
        let focused = false;
        if (error instanceof ApiError) {
          for (const detail of error.fields) {
            if (
              fieldNames.includes(detail.field as (typeof fieldNames)[number])
            ) {
              setError(detail.field as (typeof fieldNames)[number], {
                message: detail.message,
              });
              if (!focused)
                setFocusField(detail.field as (typeof fieldNames)[number]);
              focused = true;
            }
          }
        }
        setError("root", {
          message: focused
            ? "Check the highlighted fields."
            : errorMessage(error),
        });
      }
    },
    (invalid) =>
      setFocusField(fieldNames.find((field) => invalid[field]) ?? null),
  );

  return (
    <form onSubmit={submit} noValidate>
      <fieldset disabled={isSubmitting} className="form-fields">
        <fieldset className="type-options">
          <legend>Type</legend>
          <label>
            <input
              {...typeField}
              type="radio"
              value="expense"
              data-dialog-focus={type === "expense" ? "" : undefined}
            />
            Expense
          </label>
          <label>
            <input
              {...typeField}
              type="radio"
              value="income"
              data-dialog-focus={type === "income" ? "" : undefined}
            />
            Income
          </label>
        </fieldset>
        <div className="form-grid">
          <div className="field">
            <label htmlFor={`${id}-amount`}>Amount (USD)</label>
            <input
              id={`${id}-amount`}
              {...register("amount")}
              type="text"
              inputMode="decimal"
              placeholder="0.00"
              autoComplete="off"
              aria-invalid={!!errors.amount}
              aria-describedby={`${id}-amount-message`}
            />
            <p
              id={`${id}-amount-message`}
              className={errors.amount ? "field-error" : "field-hint"}
            >
              {errors.amount?.message || "USD only. Up to two decimal places."}
            </p>
          </div>
          <div className="field">
            <label htmlFor={`${id}-category`}>Category</label>
            <Controller
              name="category"
              control={control}
              render={({ field }) => (
                <Select
                  id={`${id}-category`}
                  label="Category"
                  {...field}
                  disabled={isSubmitting}
                  options={categories[type].map((category) => ({
                    value: category,
                    label: category,
                  }))}
                  aria-invalid={!!errors.category}
                  aria-describedby={
                    errors.category ? `${id}-category-error` : undefined
                  }
                />
              )}
            />
            {errors.category && (
              <p id={`${id}-category-error`} className="field-error">
                {errors.category.message}
              </p>
            )}
          </div>
          <div className="field field-wide">
            <label htmlFor={`${id}-date`}>Date</label>
            <input
              id={`${id}-date`}
              {...register("date")}
              type="date"
              aria-invalid={!!errors.date}
              aria-describedby={errors.date ? `${id}-date-error` : undefined}
            />
            {errors.date && (
              <p id={`${id}-date-error`} className="field-error">
                {errors.date.message}
              </p>
            )}
          </div>
          <div className="field field-wide">
            <label htmlFor={`${id}-description`}>Description</label>
            <input
              id={`${id}-description`}
              {...register("description")}
              maxLength={255}
              autoComplete="off"
              aria-invalid={!!errors.description}
              aria-describedby={
                errors.description ? `${id}-description-error` : undefined
              }
            />
            {errors.description && (
              <p id={`${id}-description-error`} className="field-error">
                {errors.description.message}
              </p>
            )}
          </div>
        </div>
        {errors.root && (
          <p role="alert" className="form-error">
            {errors.root.message}
          </p>
        )}
        <div className="dialog-actions">
          <button
            type="button"
            className="button button-secondary"
            onClick={onCancel}
          >
            Cancel
          </button>
          <button type="submit" className="button button-primary">
            {isSubmitting
              ? "Saving…"
              : transaction
                ? "Save changes"
                : "Add transaction"}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
