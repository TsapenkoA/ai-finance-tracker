import { z } from "zod";
import { periodValue } from "@/features/dashboard/schemas";

const category = z.object({ category: z.string(), amount: z.string(), share_percent: z.string() });
const change = z.object({
  current: z.string(),
  previous: z.string(),
  difference: z.string(),
  change_percent: z.string(),
});
export const toolResultSchema = z.object({
  period: periodValue,
  total_income: z.string(),
  total_expenses: z.string(),
  balance: z.string(),
  total_transactions: z.number(),
  expense_transactions: z.number(),
  categories: z.array(category).max(11),
  formatted_values: z.array(z.string()).max(300),
  comparison: change
    .extend({
      month: periodValue,
      compare_to: periodValue,
      base_transactions: z.number(),
      categories: z.array(change.extend({ category: z.string() })).max(11),
    })
    .nullable()
    .optional(),
});
export const answerSchema = z.object({
  answer: z.string().max(8000),
  period: periodValue,
  status: z.enum(["answered", "no_data", "unsupported", "ai_unavailable", "ai_invalid_response"]),
  answer_source: z.enum(["gemini", "template"]),
  data_used: z.object({
    captured_at: z.iso.datetime({ offset: true }),
    tools: z
      .array(
        z.object({
          name: z.string(),
          arguments: z.record(z.string(), z.json()),
          result: toolResultSchema.nullable().optional(),
          error: z.string().nullable().optional(),
        }),
      )
      .max(6),
  }),
});
export const turnSchema = z.object({
  id: z.string(),
  question: z.string().max(500),
  period: periodValue,
  created: z.iso.datetime({ offset: true }),
  response: answerSchema.optional(),
  error: z.string().optional(),
  pending: z.boolean().optional(),
});
export const chatSchema = z.array(turnSchema).max(20);
export type Turn = z.infer<typeof turnSchema>;
