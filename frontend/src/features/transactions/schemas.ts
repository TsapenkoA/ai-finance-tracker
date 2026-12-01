import { z } from "zod";

import type {
  Categories,
  TransactionFilters,
  TransactionType,
} from "../../api/types";
import { isCalendarDate } from "../../lib/dates";

export const emptyFilters: TransactionFilters = {
  q: "",
  type: "",
  category: "",
  date_from: "",
  date_to: "",
};
export const defaultCategories: Record<TransactionType, string> = {
  expense: "Other",
  income: "Other income",
};

const amount = z
  .string()
  .trim()
  .regex(
    /^\d+(?:\.\d{1,2})?$/,
    "Use an amount with at most two decimal places.",
  )
  .refine((value) => /[1-9]/.test(value), "Amount must be greater than 0.")
  .refine(
    (value) => value.split(".")[0].replace(/^0+/, "").length <= 12,
    "Amount must not exceed 999,999,999,999.99.",
  );

export function transactionSchema(categories: Categories) {
  return z
    .object({
      type: z.enum(["expense", "income"]),
      amount,
      date: z.string().refine(isCalendarDate, "Enter a valid date."),
      description: z
        .string()
        .trim()
        .min(1, "Enter a description.")
        .max(255, "Use at most 255 characters."),
      category: z.string().min(1, "Choose a category."),
    })
    .refine((data) => categories[data.type].includes(data.category), {
      path: ["category"],
      message: "Choose a category matching the transaction type.",
    });
}

export const filterSchema = z
  .object({
    q: z.string().max(255),
    type: z.enum(["", "expense", "income"]),
    category: z.string(),
    date_from: z
      .string()
      .refine(
        (value) => !value || isCalendarDate(value),
        "Enter a valid start date.",
      ),
    date_to: z
      .string()
      .refine(
        (value) => !value || isCalendarDate(value),
        "Enter a valid end date.",
      ),
  })
  .refine(
    (data) =>
      !data.date_from || !data.date_to || data.date_from <= data.date_to,
    {
      path: ["date_to"],
      message: "End date must not be earlier than start date.",
    },
  );
