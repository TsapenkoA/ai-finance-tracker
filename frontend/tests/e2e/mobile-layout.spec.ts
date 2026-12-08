import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { Dashboard } from "../../src/api/analytics";
import { mockApi, transaction } from "./api";

const dashboard: Dashboard = {
  month: "2026-10",
  total_income: "3000.00",
  total_expenses: "1350.50",
  balance: "1649.50",
  total_transactions: 5,
  expense_transactions: 4,
  balance_series: [],
  comparison: {
    month: "2026-10",
    compare_to: "2026-09",
    current: "1350.50",
    previous: "1200.00",
    difference: "150.50",
    change_percent: "12.5",
    categories: [
      {
        category: "Housing",
        current: "1350.50",
        previous: "1200.00",
        difference: "150.50",
        change_percent: "12.5",
      },
    ],
  },
  categories: [
    { category: "Housing", amount: "800.00", share_percent: "59.2" },
    { category: "Food", amount: "420.00", share_percent: "31.1" },
    { category: "Transport", amount: "80.00", share_percent: "5.9" },
    { category: "Entertainment", amount: "50.50", share_percent: "3.7" },
  ],
};

async function setup(page: Page) {
  const api = await mockApi(page, [
    transaction(1),
    transaction(2, {
      description: "A long transaction description for a small screen".repeat(
        3,
      ),
      amount: "999999999999.99",
    }),
  ]);
  api.dashboards["2026-10"] = structuredClone(dashboard);
  await page.clock.setFixedTime(new Date("2026-10-24T12:00:00Z"));
  return api;
}

async function noOverflow(page: Page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
  const outside = await page
    .locator(
      "main button, main input, main textarea, .transaction-row, .financial-card, .spending-donut, .category-change > *, .comparison-column > *",
    )
    .evaluateAll((elements) =>
      elements
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.width && r.height && (r.left < -1 || r.right > innerWidth + 1)
          );
        })
        .map((el) => el.className),
    );
  expect(outside).toEqual([]);
}

test("mobile pages fit seven phone widths and retain every transaction field", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile");
  await setup(page);
  for (const width of [320, 360, 375, 390, 400, 414, 430]) {
    await page.setViewportSize({ width, height: 636 });
    let shell: unknown = null;
    await page.goto("/");
    for (const [path, title] of [
      ["/", "Dashboard"],
      ["/transactions", "Transactions"],
      ["/assistant", "Assistant"],
    ]) {
      await page
        .getByRole("navigation", { name: "Main navigation" })
        .getByRole("link", { name: title, exact: true })
        .click();
      const currentShell = await page.evaluate(() => {
        const box = (selector: string) => {
          const rect = document
            .querySelector(selector)!
            .getBoundingClientRect();
          return {
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
          };
        };
        const heading = document.querySelector("h1")!;
        const title = heading.getBoundingClientRect();
        const style = getComputedStyle(heading);
        return {
          header: box(".app-header"),
          brand: box(".brand"),
          navigation: box(".navigation"),
          title: {
            x: title.x,
            y: title.y,
            family: style.fontFamily,
            size: style.fontSize,
            weight: style.fontWeight,
            lineHeight: style.lineHeight,
          },
        };
      });
      if (shell) expect(currentShell).toEqual(shell);
      else shell = currentShell;
      await expect(
        page.getByRole("heading", { name: title, exact: true }),
      ).toHaveCSS("font-size", "24px");
      await expect(
        page.getByRole("heading", { name: title, exact: true }),
      ).toHaveCSS("font-weight", "500");
      if (path === "/transactions")
        await expect(page.locator(".page-description")).toBeVisible();
      else await expect(page.locator(".page-description")).toBeHidden();
      expect(
        (await page.locator(".app-header").boundingBox())!.height,
      ).toBeLessThanOrEqual(54);
      expect(
        (await page.locator(".navigation").boundingBox())!.height,
      ).toBeLessThanOrEqual(64);
      if (path !== "/assistant") {
        for (const card of await page.locator(".financial-card").all()) {
          await expect(card).toHaveCSS("border-top-width", "1px");
          await expect(card).toHaveCSS("border-radius", "12px");
          await expect(card.locator("h2")).toHaveCSS("font-weight", "400");
          await expect(card.locator(".financial-value")).toHaveCSS(
            "font-weight",
            "500",
          );
        }
        await expect(page.locator(".financial-card-income")).toHaveCSS(
          "background-color",
          "rgb(244, 250, 246)",
        );
        await expect(page.locator(".financial-card-expense")).toHaveCSS(
          "background-color",
          "rgb(255, 246, 247)",
        );
      }
      if (path === "/") {
        const donut = page.locator(".spending-donut");
        await expect(donut).toBeVisible();
        expect((await donut.boundingBox())!.width).toBeLessThanOrEqual(150);
        const chartBox = (await donut.boundingBox())!;
        expect(chartBox.y + chartBox.height).toBeLessThanOrEqual(
          (await page.locator(".navigation").boundingBox())!.y,
        );
        const selected = (await page
          .getByRole("button", { name: /^Selected month:/ })
          .boundingBox())!;
        const compared = (await page
          .getByRole("button", { name: /^Compare with:/ })
          .boundingBox())!;
        expect(selected.y).toBe(compared.y);
        expect(
          (await page
            .getByRole("button", { name: "All time", exact: true })
            .boundingBox())!.width,
        ).toBeLessThan(96);
        expect(
          (await page.locator(".spending-categories").boundingBox())!.y,
        ).toBeGreaterThan((await donut.boundingBox())!.y);
      } else if (path === "/transactions") {
        const parse = page.getByRole("button", { name: "Parse", exact: true });
        await expect(parse).toBeDisabled();
        await expect(parse).toHaveCSS("background-color", "rgb(24, 24, 27)");
        await expect(parse).toHaveCSS("color", "rgb(255, 255, 255)");
        await expect(parse).toHaveCSS("opacity", "1");
        const add = (await page
          .getByRole("button", { name: "Add transaction", exact: true })
          .boundingBox())!;
        expect(add.width).toBeLessThanOrEqual(44);
        const subtitle = (await page
          .locator(".page-description")
          .boundingBox())!;
        expect(add.y + add.height).toBeLessThanOrEqual(subtitle.y);
        const titleBox = (await page
          .getByRole("heading", { name: "Transactions", exact: true })
          .boundingBox())!;
        expect(titleBox.x + titleBox.width - 52).toBeLessThanOrEqual(add.x);
        await expect(page.locator(".transaction-row")).toHaveCount(2);
        expect(
          (await page.locator(".transaction-row").last().boundingBox())!.height,
        ).toBeLessThanOrEqual(94);
        await expect(
          page.getByRole("button", { name: "Filters", exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole("combobox", { name: "Type", exact: true }),
        ).toBeHidden();
        for (const field of [
          ".cell-description",
          ".cell-amount",
          ".cell-category",
          ".cell-date",
          ".cell-actions",
        ])
          await expect(
            page.locator(`.transaction-row ${field}`).first(),
          ).toBeVisible();
        const first = (await page
          .locator(".transaction-row")
          .first()
          .boundingBox())!;
        expect(first.y).toBeLessThan(560);
        await page.evaluate(() =>
          window.scrollTo(0, document.documentElement.scrollHeight),
        );
        const footer = (await page
          .locator(".transactions-footer")
          .boundingBox())!;
        const nav = (await page.locator(".navigation").boundingBox())!;
        expect(footer.y + footer.height).toBeLessThanOrEqual(nav.y);
        await page.evaluate(() => window.scrollTo(0, 0));
      } else {
        await expect(
          page.getByRole("button", { name: "Financial context", exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole("button", {
            name: "Suggested questions",
            exact: true,
          }),
        ).toBeVisible();
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await expect(page.locator(".connection-status")).toBeHidden();
        const send = page.getByRole("button", { name: "Send question" });
        await expect(send).toBeDisabled();
        await expect(send).toHaveCSS("background-color", "rgb(24, 24, 27)");
        await expect(send).toHaveCSS("color", "rgb(255, 255, 255)");
        await expect(send).toHaveCSS("opacity", "1");
        const contextButton = page.getByRole("button", {
          name: "Financial context",
          exact: true,
        });
        await contextButton.click();
        await expect(
          page.getByRole("dialog", { name: "Financial context", exact: true }),
        ).toBeVisible();
        const donut = page.locator(".assistant-sheet .spending-donut");
        await expect(donut).toBeVisible();
        expect((await donut.locator("svg").boundingBox())!.width).toBe(
          (await donut.boundingBox())!.width,
        );
        expect((await donut.locator("svg").boundingBox())!.height).toBe(
          (await donut.boundingBox())!.height,
        );
        await page.keyboard.press("Escape");
        await expect(contextButton).toBeFocused();
        await page
          .getByRole("button", { name: /^Period for new questions:/ })
          .click();
        const picker = (await page
          .getByRole("group", { name: "Period for new questions month picker" })
          .boundingBox())!;
        expect(picker.x).toBeGreaterThanOrEqual(0);
        expect(picker.x + picker.width).toBeLessThanOrEqual(width);
        await page.keyboard.press("Escape");
        const composer = (await page
          .locator(".assistant-composer")
          .boundingBox())!;
        const nav = (await page.locator(".navigation").boundingBox())!;
        expect(composer.y + composer.height).toBeLessThanOrEqual(nav.y);
        await expect(page.getByLabel("Your question")).toBeInViewport();
      }
      await noOverflow(page);
      if (width === 390 || width === 400)
        await page.screenshot({
          path: testInfo.outputPath(`${title}-${width}.png`),
          scale: "css",
        });
    }
  }
});

test("mobile filter sheet keeps filters, dates, sorting, focus and manual editing", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile");
  await setup(page);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/transactions");
  const trigger = page.getByRole("button", { name: "Filters", exact: true });
  await trigger.click();
  const sheet = page.getByRole("dialog", { name: "Filters", exact: true });
  await expect(sheet).toBeVisible();
  await page.getByRole("combobox", { name: "Type", exact: true }).click();
  await page.getByRole("option", { name: "Expense", exact: true }).click();
  await page
    .getByRole("button", { name: "Sort by date, newest first" })
    .click();
  await expect(
    page.getByRole("button", { name: "Sort by date, oldest first" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "This month", exact: true }).click();
  await page.getByRole("button", { name: /^Date range:/ }).click();
  await expect(page.getByLabel("From", { exact: true })).toBeVisible();
  await page.getByLabel("From", { exact: true }).fill("2026-10-31");
  await page.getByLabel("To", { exact: true }).fill("2026-10-01");
  await page.getByRole("button", { name: "Apply dates" }).click();
  await expect(sheet.getByRole("alert")).toBeVisible();
  await page
    .getByRole("button", { name: "Clear filters", exact: true })
    .click();
  await page.getByRole("button", { name: "Show transactions" }).click();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(trigger).toBeFocused();
  await page
    .getByRole("button", { name: "Add transaction", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Add transaction", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  const actions = page.getByRole("button", {
    name: "Actions for Coffee 1",
    exact: true,
  });
  await actions.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: "Edit Coffee 1", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(actions).toBeFocused();
  await expect(actions).toHaveAttribute("aria-expanded", "false");
  await actions.click();
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByRole("button", { name: "Delete Coffee 1", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Delete transaction?", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(actions).toBeFocused();
  await actions.click();
  await page
    .getByRole("heading", { name: "Transactions", exact: true })
    .click();
  await expect(actions).toHaveAttribute("aria-expanded", "false");
});

test("mobile assistant has readable long replies and a reachable composer with a shortened keyboard viewport", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile");
  await setup(page);
  await page.route("**/api/v1/assistant", (route) =>
    route.fulfill({
      json: {
        answer: "Period: October 2026. Housing was $1,350.50. ".repeat(25),
        period: "2026-10",
        status: "answered",
        answer_source: "template",
        data_used: {
          captured_at: "2026-10-24T12:00:00Z",
          intent: "largest",
          category: null,
          dashboard,
          comparison: null,
          comparison_totals: null,
          facts: [],
        },
      },
      headers: { "access-control-allow-origin": "*" },
    }),
  );
  await page.setViewportSize({ width: 400, height: 636 });
  await page.goto("/assistant");
  await page
    .getByRole("button", { name: "Suggested questions", exact: true })
    .click();
  await page
    .getByRole("button", {
      name: "Where did most of my money go this month?",
      exact: true,
    })
    .click();
  await expect(page.locator(".assistant-answer")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const history = page.locator(".assistant-history");
  await history.evaluate((el) => {
    el.scrollTop = 0;
  });
  const bounds = (await history.boundingBox())!;
  expect(
    (await page.locator(".assistant-question").first().boundingBox())!.y,
  ).toBeGreaterThanOrEqual(bounds.y);
  expect(
    await history.evaluate((el) => el.scrollHeight > el.clientHeight),
  ).toBe(true);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight <= innerHeight + 1,
    ),
  ).toBe(true);
  await history.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await page.getByText(/Data used ·/).click();
  await page.getByLabel("Your question").fill("How much did I spend?");
  await page.evaluate(() => {
    Object.defineProperty(window.visualViewport!, "height", {
      configurable: true,
      value: 460,
    });
    window.visualViewport!.dispatchEvent(new Event("resize"));
  });
  await expect(page.locator("html")).toHaveAttribute("data-keyboard-open");
  await expect(page.getByLabel("Your question")).toBeInViewport();
  const composer = (await page.locator(".assistant-composer").boundingBox())!;
  expect(composer.y + composer.height).toBeLessThanOrEqual(460);
  await expect(page.locator(".navigation")).toBeHidden();
  await noOverflow(page);
});

test("mobile assistant renders category, comparison and summary facts inside compact replies", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile");
  await setup(page);
  let held: Promise<void> | null = null;
  await page.route("**/api/v1/assistant", async (route) => {
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "POST,OPTIONS",
      "access-control-allow-headers": "Content-Type, X-Timezone-Offset",
    };
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    if (held) await held;
    const { question } = route.request().postDataJSON();
    const intent = question.includes("compare")
      ? "comparison"
      : question.includes("summary")
        ? "summary"
        : "category";
    return route.fulfill({
      headers,
      json: {
        answer:
          "Period: October 2026. Expenses: $1,350.50. Food: $420.00 (31.1%).",
        period: "2026-10",
        status: "answered",
        answer_source: "template",
        data_used: {
          captured_at: "2026-10-24T12:00:00Z",
          intent,
          category: intent === "category" ? "Food" : null,
          dashboard,
          comparison: intent === "comparison" ? dashboard.comparison : null,
          comparison_totals: null,
          facts: [],
        },
      },
    });
  });
  for (const width of [320, 360, 375, 390, 400, 414, 430]) {
    await page.setViewportSize({ width, height: 636 });
    await page.goto("/assistant");
    for (const question of [
      "Food spending?",
      "compare months",
      "summary of expenses",
    ]) {
      await page.getByLabel("Your question").fill(question);
      await page.getByRole("button", { name: "Send question" }).click();
      const reply = page
        .getByRole("article", { name: "Assistant answer" })
        .last();
      await expect(reply.locator(".assistant-answer")).toContainText("$420.00");
      const visual = reply.locator(
        question.includes("compare")
          ? ".assistant-comparison"
          : question.includes("summary")
            ? ".assistant-summary-chart"
            : ".assistant-category-list",
      );
      await expect(visual).toBeVisible();
      const chart = (await visual.boundingBox())!;
      const frame = (await reply.boundingBox())!;
      expect(chart.x).toBeGreaterThanOrEqual(frame.x);
      expect(chart.x + chart.width).toBeLessThanOrEqual(
        frame.x + frame.width + 1,
      );
      const provenance = (await reply
        .locator(".assistant-data-used")
        .boundingBox())!;
      expect(chart.y + chart.height).toBeLessThanOrEqual(provenance.y);
      if (question.includes("compare")) {
        await expect(visual.locator(".comparison-bar-track")).toHaveCount(2);
        for (const track of await visual.locator(".comparison-bar-track").all())
          expect((await track.boundingBox())!.height).toBe(100);
        const bar = (await visual
          .locator(".comparison-bar.is-current")
          .boundingBox())!;
        expect(bar.height).toBeGreaterThan(50);
      } else if (question.includes("summary")) {
        expect((await visual.locator("svg").boundingBox())!.width).toBe(130);
        await expect(visual.locator("circle")).toHaveCount(4);
      } else
        await expect(visual.locator(".spending-track span")).toHaveCSS(
          "width",
          /.+px/,
        );
      await expect(page.getByLabel("Your question")).toBeInViewport();
      await noOverflow(page);
    }
    if (width === 400)
      await page.screenshot({
        path: testInfo.outputPath("assistant-inline-charts-400.png"),
        scale: "css",
      });
  }
  let release!: () => void;
  held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page
    .getByLabel("Your question")
    .fill("Food while reading earlier messages");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(page.locator(".assistant-sending")).toBeVisible();
  await page.locator(".assistant-history").evaluate((el) => {
    el.scrollTop = 0;
    el.dispatchEvent(new Event("scroll"));
  });
  release();
  held = null;
  await expect(page.locator(".assistant-sending")).toHaveCount(0);
  expect(
    await page.locator(".assistant-history").evaluate((el) => el.scrollTop),
  ).toBe(0);
  await page
    .getByLabel("Your question")
    .fill("A longer question about recorded finances ".repeat(7));
  expect(
    (await page.getByLabel("Your question").boundingBox())!.height,
  ).toBeGreaterThan(36);
  const history = page.locator(".assistant-history");
  await history.evaluate((el) => {
    el.scrollTop = 0;
    el.dispatchEvent(new Event("scroll"));
  });
  await expect(
    page.getByRole("article", { name: "Assistant answer" }).first(),
  ).toBeInViewport();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight <= innerHeight + 1,
    ),
  ).toBe(true);
});
