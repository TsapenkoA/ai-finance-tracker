import { z } from "zod";

export const periodValue = z.union([
  z.literal("all"),
  z.string().regex(/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/),
]);
export const periodSchema = z.object({ month: periodValue.catch("") });
