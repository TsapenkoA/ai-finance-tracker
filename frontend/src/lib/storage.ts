import { z } from "zod";

export function readStored<T>(key: string, schema: z.ZodType<T>): T | undefined {
  try {
    const parsed = schema.safeParse(
      JSON.parse(sessionStorage.getItem(`fintrack:v2:${key}`) ?? "null"),
    );
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}
export function writeStored(key: string, value: unknown) {
  try {
    if (value === undefined) sessionStorage.removeItem(`fintrack:v2:${key}`);
    else sessionStorage.setItem(`fintrack:v2:${key}`, JSON.stringify(value));
  } catch {
    return;
  }
}
