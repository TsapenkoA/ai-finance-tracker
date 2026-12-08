import { expect, test } from "@playwright/test";
import { mockApi, transaction } from "./api";

test("desktop navigation keeps the same shell, title alignment and financial cards", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop");
  const api = await mockApi(page, [transaction(1)]);
  api.dashboards["2026-10"] = {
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
  await page.clock.setFixedTime(new Date("2026-10-24T12:00:00Z"));
  await page.route("**/api/v1/assistant", (route) => {
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "POST,OPTIONS",
      "access-control-allow-headers": "Content-Type, X-Timezone-Offset",
    };
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    return route.fulfill({
      headers,
      json: {
        answer: "Period: October 2026. Food: $420.00 (31.1% of expenses).",
        period: "2026-10",
        status: "answered",
        answer_source: "template",
        data_used: {
          captured_at: "2026-10-24T12:00:00Z",
          intent: "category",
          category: "Food",
          dashboard: api.dashboards["2026-10"],
          comparison: null,
          comparison_totals: null,
          facts: [],
        },
      },
    });
  });
  for (const width of [1280, 1672]) {
    await page.setViewportSize({ width, height: 941 });
    await page.goto("/");
    const baseline = await page.locator(".brand").boundingBox();
    const heading = await page
      .getByRole("heading", { name: "Dashboard", exact: true })
      .boundingBox();
    await expect(page.locator(".financial-card")).toHaveCount(3);
    const income = await page
      .getByRole("article", { name: "Total income", exact: true })
      .boundingBox();
    const family = await page
      .locator(".main-content")
      .evaluate((el) => getComputedStyle(el).fontFamily);
    for (const title of ["Dashboard", "Transactions", "Assistant"]) {
      await page
        .getByRole("navigation", { name: "Main navigation" })
        .getByRole("link", { name: title, exact: true })
        .click();
      const current = await page
        .getByRole("heading", { name: title, exact: true })
        .boundingBox();
      expect(current!.x).toBe(heading!.x);
      expect(current!.y).toBe(heading!.y);
      expect(await page.locator(".brand").boundingBox()).toEqual(baseline);
      await expect(page.locator(".brand-copy > span")).toBeHidden();
      expect(
        await page
          .locator(".main-content")
          .evaluate((el) => getComputedStyle(el).fontFamily),
      ).toBe(family);
      if (title === "Transactions") {
        await expect(page.locator(".financial-card")).toHaveCount(3);
        expect(
          (await page
            .getByRole("article", { name: "Total income", exact: true })
            .boundingBox())!.height,
        ).toBe(income!.height);
        expect(
          (await page.locator(".transactions-summary").boundingBox())!.y,
        ).toBe(income!.y);
        await expect(
          page.getByRole("button", { name: "Parse", exact: true }),
        ).toBeDisabled();
        await expect(
          page.getByRole("button", { name: "Parse", exact: true }),
        ).toHaveCSS("opacity", "1");
      }
      if (title === "Assistant") {
        expect((await page.locator(".assistant-chat").boundingBox())!.y).toBe(
          income!.y,
        );
        await expect(
          page.getByRole("button", { name: "Send question" }),
        ).toHaveCSS("background-color", "rgb(24, 24, 27)");
        await expect(
          page.getByRole("button", { name: "Send question" }),
        ).toHaveCSS("opacity", "1");
        await expect(
          page.locator(".assistant-context-breakdown"),
        ).toContainText("$420.00");
        await page
          .getByLabel("Your question")
          .fill("How much did I spend on Food?");
        await page.getByRole("button", { name: "Send question" }).click();
        await expect(page.locator(".assistant-answer").last()).toContainText(
          "$420.00",
        );
        await expect(page.getByLabel("Your question")).toBeInViewport();
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: testInfo.outputPath(`${title}-${width}.png`),
        scale: "css",
      });
    }
  }
});

test("desktop filters and row menus remain reachable without crowding the table", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop");
  await mockApi(page, [
    transaction(1),
    transaction(2, {
      type: "income",
      category: "Salary",
      description: "Salary",
      amount: "3000.00",
    }),
  ]);
  await page.goto("/transactions");
  const filters = page.getByRole("button", { name: "Filters", exact: true });
  const search = page.getByRole("textbox", { name: "Search transactions" });
  const sort = page.getByRole("button", { name: /^Sort by date/ });
  expect(
    (await page.locator(".transaction-search").boundingBox())!.y,
  ).toBeCloseTo((await sort.boundingBox())!.y, -1);
  await expect(
    page.getByRole("combobox", { name: "Type", exact: true }),
  ).toBeHidden();
  await filters.click();
  await page.getByRole("combobox", { name: "Type", exact: true }).click();
  await page.getByRole("option", { name: "Income", exact: true }).click();
  await expect(page.locator(".transaction-row")).toHaveCount(1);
  await expect(
    page.getByRole("article", { name: "Total income", exact: true }),
  ).toContainText("$3,000.00");
  await page
    .getByRole("button", { name: "Clear filters", exact: true })
    .click();
  await expect(page.locator(".transaction-row")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(filters).toBeFocused();
  await expect(filters).toHaveAttribute("aria-expanded", "false");
  await filters.click();
  await search.click();
  await expect(filters).toHaveAttribute("aria-expanded", "false");
  const actions = page.getByRole("button", {
    name: "Actions for Coffee 1",
    exact: true,
  });
  await actions.press("ArrowDown");
  const edit = page.getByRole("button", { name: "Edit Coffee 1", exact: true });
  await expect(edit).toBeFocused();
  expect(
    await edit.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return el.contains(
        document.elementFromPoint(
          rect.x + rect.width / 2,
          rect.y + rect.height / 2,
        ),
      );
    }),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await expect(actions).toBeFocused();
  await page.screenshot({
    path: testInfo.outputPath("compact-transactions.png"),
    fullPage: true,
  });
});
