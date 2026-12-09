import { z } from "zod";
import { amountInput } from "@/lib/format";
import { format, isValid, parseISO } from "date-fns";

const calendarDay = z
  .string()
  .regex(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
  .refine(
    (value) => isValid(parseISO(value)) && format(parseISO(value), "yyyy-MM-dd") === value,
    "Choose a valid calendar date.",
  );
const day = z.union([z.literal(""), calendarDay]).catch("");
export const filtersSchema = z.object({
  q: z.string().max(255).catch(""),
  type: z.enum(["", "income", "expense"]).catch(""),
  category: z.string().max(40).catch(""),
  date_from: day,
  date_to: day,
  sort: z.enum(["asc", "desc"]).catch("desc"),
  pages: z.coerce.number().int().min(1).max(1000).catch(1),
  create: z.enum(["", "1"]).catch(""),
});
export type Filters = z.infer<typeof filtersSchema>;
export const inputSchema = z.object({
  type: z.enum(["income", "expense"]),
  amount: z
    .string()
    .transform(amountInput)
    .refine(
      (value) =>
        /^\d+(\.\d{1,2})?$/.test(value) &&
        /[1-9]/.test(value) &&
        BigInt(value.split(".")[0] + (value.split(".")[1] || "").padEnd(2, "0")) <= 99999999999999n,
      "Enter a positive amount up to 999,999,999,999.99 with up to two decimals.",
    ),
  category: z.string().min(1, "Choose a category."),
  date: calendarDay,
  description: z
    .string()
    .trim()
    .refine(
      (value) => [...value].length >= 1 && [...value].length <= 255,
      "Enter a description between 1 and 255 characters.",
    ),
});
export type FormValues = z.input<typeof inputSchema>;
export const pendingSchema = z.object({
  key: z.string().uuid(),
  body: inputSchema,
  ai: z.boolean(),
  created: z.number(),
});
export const savedDraftSchema = z.object({
  values: z.object({
    type: z.enum(["income", "expense"]),
    amount: z.string(),
    category: z.string(),
    date: day,
    description: z.string(),
  }),
  pending: pendingSchema.optional(),
  ai: z.boolean(),
});
