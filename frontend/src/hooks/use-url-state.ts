import { useSearchParams } from "react-router-dom";
import { z } from "zod";

export function useUrlState<T extends Record<string, unknown>>(schema: z.ZodType<T>) {
  const [params, setParams] = useSearchParams();
  const parsed = schema.safeParse(Object.fromEntries(params));
  const value = parsed.success ? parsed.data : schema.parse({});
  function set(patch: Partial<T>, replace = false) {
    const next = schema.parse({ ...value, ...patch });
    const search = new URLSearchParams();
    for (const [key, val] of Object.entries(next))
      if (val !== "" && val !== undefined && val !== null) search.set(key, String(val));
    setParams(search, { replace });
  }
  return [value, set] as const;
}
