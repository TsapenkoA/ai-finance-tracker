import { useEffect, useState } from "react";

export function useSessionState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = sessionStorage.getItem(key);
      if (saved === null) return initial;
      const parsed = JSON.parse(saved);
      if (typeof parsed !== typeof initial || parsed === null) return initial;
      if (
        typeof initial === "object" &&
        initial !== null &&
        Object.entries(initial).some(
          ([field, value]) => typeof parsed[field] !== typeof value,
        )
      )
        return initial;
      return parsed;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }, [key, value]);
  return [value, setValue] as const;
}
