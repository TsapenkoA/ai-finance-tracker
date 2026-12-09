import { format, parseISO, subMonths, startOfMonth, endOfMonth } from "date-fns";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export function money(value: string) {
  return usd.format(value as unknown as number);
}
export const dateLabel = (value: string) => format(parseISO(value), "MMM d, yyyy");
export const monthLabel = (value: string) =>
  value === "all" ? "All time" : format(parseISO(`${value}-01`), "MMMM yyyy");
export const previousMonth = (value: string) =>
  format(subMonths(parseISO(`${value}-01`), 1), "yyyy-MM");
export function monthRange(value: string) {
  const day = parseISO(`${value}-01`);
  return {
    date_from: format(startOfMonth(day), "yyyy-MM-dd"),
    date_to: format(endOfMonth(day), "yyyy-MM-dd"),
  };
}
export const isNegative = (value: string) => value.startsWith("-") && /[1-9]/.test(value);
export function amountInput(value: string) {
  const text = value.trim();
  const normalized = /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(text) ? text.replaceAll(",", "") : text;
  return normalized.startsWith(".") ? `0${normalized}` : normalized;
}
export function requestKey() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
