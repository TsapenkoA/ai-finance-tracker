import { describe, expect, it } from "vitest";
import {
  amountInput,
  dateLabel,
  money,
  monthRange,
  previousMonth,
  requestKey,
} from "../../src/lib/format";
import { filtersSchema, inputSchema } from "../../src/features/transactions/schemas";

describe("financial input and formatting", () => {
  it.each([
    ["0.1", "$0.10"],
    ["-5.01", "-$5.01"],
    ["9999999999999999.99", "$9,999,999,999,999,999.99"],
  ])("formats exact decimal %s", (value, expected) => expect(money(value)).toBe(expected));
  it.each([
    [".5", "0.5"],
    ["1,250.50", "1250.50"],
    ["1,25", "1,25"],
  ])("normalizes input %s without rounding", (value, expected) =>
    expect(amountInput(value)).toBe(expected),
  );
  const valid = {
    type: "expense",
    amount: "5.00",
    date: "2026-10-01",
    category: "Food",
    description: "Coffee",
  };
  it.each(["0", "-1", "1.001", "NaN", "Infinity", "1,25", ""])(
    "rejects invalid amount %s",
    (amount) => expect(inputSchema.safeParse({ ...valid, amount }).success).toBe(false),
  );
  it("counts Unicode code points and keeps future dates", () =>
    expect(
      inputSchema.parse({ ...valid, date: "2099-01-01", description: "😀".repeat(255) })
        .description,
    ).toHaveLength(510));
  it("handles leap years and year boundaries", () => {
    expect(monthRange("2028-02").date_to).toBe("2028-02-29");
    expect(previousMonth("2027-01")).toBe("2026-12");
    expect(dateLabel("2026-10-01")).toBe("Oct 1, 2026");
  });
  it("validates URL state and resets invalid values", () => {
    const result = filtersSchema.parse({ sort: "bogus", pages: -1 });
    expect(result.sort).toBe("desc");
    expect(result.pages).toBe(1);
  });
  it("creates UUID request keys", () => expect(requestKey()).toMatch(/^[a-f0-9-]{36}$/));
});
