import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { AssistantResponse } from "../../src/api/ai";
import type { Dashboard } from "../../src/api/analytics";
import {
  mockApi,
  openSuggestions,
  openContext,
  closeAssistantSheet,
} from "./api";

const dashboard: Dashboard = {
  month: "2026-10",
  total_income: "3000.00",
  total_expenses: "1350.50",
  balance: "1649.50",
  total_transactions: 5,
  expense_transactions: 4,
  balance_series: [],
  comparison: null,
  categories: [
    { category: "Housing", amount: "800.00", share_percent: "59.2" },
    { category: "Food", amount: "420.00", share_percent: "31.1" },
    { category: "Transport", amount: "80.00", share_percent: "5.9" },
    { category: "Entertainment", amount: "50.50", share_percent: "3.7" },
  ],
};
const response: AssistantResponse = {
  answer:
    "Period: October 2026. Housing: $800.00 (59.2% of expenses). Food: $420.00 (31.1% of expenses).",
  period: "2026-10",
  status: "answered",
  answer_source: "gemini",
  data_used: {
    captured_at: "2026-12-03T12:00:00Z",
    intent: "largest",
    category: null,
    dashboard,
    comparison: null,
    comparison_totals: null,
    facts: [{ id: "Housing", text: "Housing: $800.00 (59.2% of expenses)." }],
  },
};

async function setup(page: Page) {
  const api = await mockApi(page);
  api.dashboards["2026-10"] = structuredClone(dashboard);
  await page.clock.setFixedTime(new Date("2026-10-24T12:00:00Z"));
  const state = {
    result: structuredClone(response),
    fail: false,
    hold: null as Promise<void> | null,
    requests: [] as { question: string; period: string }[],
  };
  await page.route("**/api/v1/assistant", async (route) => {
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "Content-Type, X-Timezone-Offset",
      "access-control-allow-methods": "POST,OPTIONS",
    };
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    state.requests.push(route.request().postDataJSON());
    if (state.hold) await state.hold;
    return route.fulfill({
      status: state.fail ? 503 : 200,
      headers,
      contentType: "application/json",
      body: JSON.stringify(
        state.fail
          ? { message: "Could not load financial facts." }
          : state.result,
      ),
    });
  });
  return state;
}

test("renders chat, context, category facts, collapsed provenance and copy action", async ({
  page,
}, testInfo) => {
  const state = await setup(page);
  await page.goto("/assistant");
  await expect(
    page.getByRole("heading", {
      name: "Assistant",
    }),
  ).toBeVisible();
  await openSuggestions(page);
  await page
    .getByRole("button", {
      name: "Where did most of my money go this month?",
      exact: true,
    })
    .click();
  const answer = page.locator(".assistant-answer");
  await expect(answer).toHaveText(response.answer);
  await expect(page.locator(".assistant-category")).toHaveCount(3);
  await openContext(page);
  await expect(
    page.getByRole("complementary", { name: "Financial context" }),
  ).toContainText("$1,649.50");
  await closeAssistantSheet(page);
  const details = page.locator(".assistant-data-used");
  await expect(details).not.toHaveAttribute("open");
  await details.locator("summary").click();
  await expect(details).toContainText("5 transactions");
  await expect(details).toContainText("$1,350.50");
  expect(state.requests).toEqual([
    {
      question: "Where did most of my money go this month?",
      period: "2026-10",
    },
  ]);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (value: string) => {
          sessionStorage.setItem("copied-answer", value);
        },
      },
    });
  });
  await page.getByRole("button", { name: "Copy answer" }).click();
  await expect(page.getByText("Answer copied.")).toBeVisible();
  expect(
    await page.evaluate(() => sessionStorage.getItem("copied-answer")),
  ).toBe(response.answer);
  if (testInfo.project.name === "mobile")
    await page.setViewportSize({ width: 320, height: 800 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    await page
      .locator(".assistant-category")
      .evaluateAll((rows) =>
        rows.every((row) =>
          [...row.children].every(
            (child) =>
              child.getBoundingClientRect().right <=
              row.getBoundingClientRect().right + 1,
          ),
        ),
      ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("assistant.png"),
    fullPage: true,
  });
});

test("keeps answers and Data used unchanged across periods, new questions and navigation", async ({
  page,
}, testInfo) => {
  const state = await setup(page);
  await page.goto("/assistant");
  const input = page.getByRole("textbox", { name: "Your question" });
  await input.fill("Where did most of my money go in October 2026?");
  await input.press("Enter");
  await expect(page.locator(".assistant-answer")).toHaveText(response.answer);
  await page
    .getByRole("button", { name: /^Period for new questions:/ })
    .click();
  await page.getByRole("button", { name: "Nov", exact: true }).click();
  await openContext(page);
  await expect(
    page.getByRole("complementary", { name: "Financial context" }),
  ).toContainText("November 2026");
  await expect(
    page.getByRole("complementary", { name: "Financial context" }),
  ).not.toContainText("$1,350.50");
  await closeAssistantSheet(page);
  state.result = structuredClone(response);
  state.result.answer = "Period: November 2026. The balance was $100.00.";
  state.result.period = "2026-11";
  state.result.data_used.intent = "balance";
  state.result.data_used.dashboard = {
    ...dashboard,
    month: "2026-11",
    balance: "100.00",
  };
  await input.fill("What is my balance?");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(page.locator(".assistant-answer")).toHaveCount(2);
  await expect(page.locator(".assistant-answer").first()).toHaveText(
    response.answer,
  );
  await expect(page.locator(".assistant-answer").last()).toHaveText(
    state.result.answer,
  );
  expect(state.requests.at(-1)?.period).toBe("2026-11");
  await page.getByRole("button", { name: "View context" }).first().click();
  await expect(
    page.getByRole("complementary", { name: "Financial context" }),
  ).toContainText("October 2026");
  await closeAssistantSheet(page);
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  await page.getByRole("link", { name: "Assistant", exact: true }).click();
  await expect(page.locator(".assistant-answer").first()).toHaveText(
    response.answer,
  );
  await page.locator(".assistant-data-used summary").first().click();
  await expect(page.locator(".assistant-data-used").first()).toContainText(
    "$1,350.50",
  );
});

test("disables duplicate sends and retries the original question after a network error", async ({
  page,
}) => {
  const state = await setup(page);
  state.fail = true;
  let release!: () => void;
  state.hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.goto("/assistant");
  await page
    .getByRole("textbox", { name: "Your question" })
    .fill("What is my balance?");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(
    page.getByText("Analysing recorded transactions…"),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Send question" }),
  ).toBeDisabled();
  release();
  await expect(page.getByRole("alert")).toContainText(
    "Could not load financial facts.",
  );
  state.fail = false;
  state.hold = null;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.locator(".assistant-answer")).toHaveText(response.answer);
  expect(state.requests).toHaveLength(2);
  expect(state.requests[0]).toEqual(state.requests[1]);
  await expect(page.locator(".assistant-turn")).toHaveCount(1);
});

test("shows AI unavailable, empty and unsupported responses without invented charts", async ({
  page,
}) => {
  const state = await setup(page);
  state.result = {
    ...structuredClone(response),
    status: "ai_unavailable",
    answer: "AI is unavailable right now. Please try again.",
    data_used: { ...response.data_used, dashboard: null, facts: [] },
  };
  await page.goto("/assistant");
  await page.getByRole("textbox", { name: "Your question" }).fill("Balance?");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  state.result.status = "no_data";
  state.result.answer = "I don't have any transactions for this period yet.";
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(".assistant-answer")).toHaveText(
    state.result.answer,
  );
  await expect(page.locator(".assistant-category")).toHaveCount(0);
  state.result.status = "unsupported";
  state.result.answer = "I can only analyse your recorded transactions.";
  await page
    .getByRole("textbox", { name: "Your question" })
    .fill("Give investment advice");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(page.locator(".assistant-answer").last()).toHaveText(
    state.result.answer,
  );
});

test("renders comparison figures from the response snapshot", async ({
  page,
}) => {
  const state = await setup(page);
  state.result.data_used.intent = "comparison";
  state.result.data_used.comparison = {
    month: "2026-10",
    compare_to: "2026-09",
    current: "1350.50",
    previous: "1200.00",
    difference: "150.50",
    change_percent: "12.5",
    categories: [
      {
        category: "Food",
        current: "420.00",
        previous: "300.00",
        difference: "120.00",
        change_percent: "40.0",
      },
    ],
  };
  await page.goto("/assistant");
  await openSuggestions(page);
  await page
    .getByRole("button", {
      name: "How does this month compare to last month?",
      exact: true,
    })
    .click();
  await expect(page.locator(".assistant-comparison")).toContainText(
    "$1,200.00",
  );
  await expect(page.locator(".assistant-comparison")).toContainText("$150.50");
  await expect(page.locator(".comparison-chart")).toHaveAttribute(
    "aria-label",
    /September 2026.*October 2026/,
  );
});

test("category comparison keeps its own amounts and labels in the chart and Data used", async ({
  page,
}) => {
  const state = await setup(page);
  state.result.data_used.intent = "comparison";
  state.result.data_used.category = "Food";
  state.result.data_used.comparison = {
    month: "2026-10",
    compare_to: "2026-09",
    current: "420.00",
    previous: "300.00",
    difference: "120.00",
    change_percent: "40.0",
    categories: [
      {
        category: "Food",
        current: "420.00",
        previous: "300.00",
        difference: "120.00",
        change_percent: "40.0",
      },
    ],
  };
  state.result.answer =
    "Period: October 2026. Food: expenses were $420.00 compared with $300.00 in September 2026, a change of $120.00 (40.0%).";
  await page.goto("/assistant");
  await page
    .getByRole("textbox", { name: "Your question" })
    .fill("Compare Food in October 2026 with September 2026.");
  await page
    .getByRole("button", { name: "Send question", exact: true })
    .click();
  await expect(page.locator(".comparison-chart")).toHaveAttribute(
    "aria-label",
    /^Food expenses:.*\$300\.00.*\$420\.00/,
  );
  await expect(page.locator(".assistant-change-list")).toContainText(
    "Change in Food expenses",
  );
  await expect(page.locator(".assistant-change-list")).toContainText(
    "$120.00 (40.0%)",
  );
  await page.locator(".assistant-data-used summary").click();
  await expect(page.locator(".assistant-data-used")).toContainText(
    "$300.00 in Food expenses",
  );
});

test("an empty target month keeps the comparison and counts the base records in Data used", async ({
  page,
}) => {
  const state = await setup(page);
  state.result.period = "2027-02";
  state.result.answer =
    "Period: February 2027. Expenses were $0.00 compared with $1,350.50 in October 2026, a change of -100.0%.";
  state.result.data_used.intent = "comparison";
  state.result.data_used.dashboard = {
    ...dashboard,
    month: "2027-02",
    total_income: "0.00",
    total_expenses: "0.00",
    balance: "0.00",
    total_transactions: 0,
    expense_transactions: 0,
    categories: [],
  };
  state.result.data_used.comparison = {
    month: "2027-02",
    compare_to: "2026-10",
    current: "0.00",
    previous: "1350.50",
    difference: "-1350.50",
    change_percent: "-100.0",
    categories: [],
  };
  state.result.data_used.comparison_totals = {
    total_income: "3000.00",
    total_expenses: "1350.50",
    balance: "1649.50",
    total_transactions: 5,
    expense_transactions: 4,
  };
  await page.goto("/assistant");
  await page
    .getByRole("textbox", { name: "Your question" })
    .fill("Compare February 2027 with October 2026.");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(page.locator(".assistant-answer")).toContainText("-100.0%");
  await expect(page.locator(".assistant-comparison")).toContainText(
    "$1,350.50",
  );
  await expect(page.locator(".assistant-data-used summary")).toHaveText(
    /Data used.*5 transactions/,
  );
  await page.locator(".assistant-data-used summary").click();
  await expect(page.locator(".assistant-data-used")).toContainText(
    "October 2026",
  );
});
