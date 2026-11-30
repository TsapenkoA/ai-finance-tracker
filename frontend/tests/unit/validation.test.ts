import { afterEach, describe, expect, it, vi } from "vitest";

import { formatUsd } from "../../src/lib/currency";
import { formatDate, isCalendarDate, today } from "../../src/lib/dates";
import {
  emptyFilters,
  filterSchema,
  transactionSchema,
} from "../../src/features/transactions/schemas";

const categories = {
  expense: ["Food", "Other"],
  income: ["Salary", "Other income"],
};
const valid = {
  type: "expense",
  amount: "24.50",
  date: "2099-01-01",
  description: "Coffee",
  category: "Food",
};

afterEach(() => vi.useRealTimers());

describe("USD formatting", () => {
  it.each([
    ["0", "$0.00"],
    ["0.1", "$0.10"],
    ["1250.50", "$1,250.50"],
    ["999999999999.99", "$999,999,999,999.99"],
    ["-5.01", "-$5.01"],
  ])("formats %s without binary floating point", (value, expected) => {
    expect(formatUsd(value)).toBe(expected);
  });

  it("does not silently round excessive precision", () => {
    expect(() => formatUsd("1.001")).toThrow();
  });
});

describe("calendar dates", () => {
  it.each(["2028-02-29", "2099-01-01", "0001-01-01"])("accepts %s", (value) => {
    expect(isCalendarDate(value)).toBe(true);
  });
  it.each([
    "2026-02-29",
    "2026-02-30",
    "2026-13-01",
    "0000-01-01",
    "2026-10-01T00:00:00",
  ])("rejects %s", (value) => {
    expect(isCalendarDate(value)).toBe(false);
  });
  it("uses the local calendar day for new entries", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 1, 0, 15));
    expect(today()).toBe("2026-10-01");
  });
  it("displays a date without shifting to the previous day", () => {
    expect(formatDate("2026-10-01")).toBe("Thursday, October 1, 2026");
  });
});

describe("transaction form", () => {
  it.each([
    "0",
    "0.00",
    "-1",
    "1.001",
    "1.000",
    "1000000000000.00",
    "NaN",
    "Infinity",
    "",
  ])("rejects invalid amount %s", (amount) => {
    expect(
      transactionSchema(categories).safeParse({ ...valid, amount }).success,
    ).toBe(false);
  });
  it("preserves the decimal string and trims the description", () => {
    const result = transactionSchema(categories).parse({
      ...valid,
      description: " Coffee ",
    });
    expect(result.amount).toBe("24.50");
    expect(result.description).toBe("Coffee");
  });
  it("rejects an incompatible category and blank description", () => {
    expect(
      transactionSchema(categories).safeParse({ ...valid, category: "Salary" })
        .success,
    ).toBe(false);
    expect(
      transactionSchema(categories).safeParse({ ...valid, description: "  " })
        .success,
    ).toBe(false);
  });
  it("rejects reversed date filters", () => {
    const result = filterSchema.safeParse({
      ...emptyFilters,
      date_from: "2026-10-02",
      date_to: "2026-10-01",
    });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.issues[0].path).toEqual(["date_to"]);
  });
});
