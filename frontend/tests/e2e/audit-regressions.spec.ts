import { expect, test } from "@playwright/test";
import { mockApi, transaction, openFilters, closeFilters } from "./api";

const dashboard = {
  month: "2026-10",
  total_income: "0.00",
  total_expenses: "275.00",
  balance: "-275.00",
  total_transactions: 55,
  expense_transactions: 55,
  balance_series: [],
  comparison: null,
  categories: [{ category: "Food", amount: "275.00", share_percent: "100.0" }],
};
const answer = {
  answer: "Period: October 2026. Food: $275.00 (100.0% of expenses).",
  period: "2026-10",
  status: "answered",
  answer_source: "template",
  data_used: {
    captured_at: "2026-10-24T12:00:00Z",
    intent: "category",
    category: "Food",
    dashboard,
    comparison: null,
    comparison_totals: null,
    facts: [],
  },
};
const headers = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers":
    "Content-Type, Idempotency-Key, X-Timezone-Offset",
  "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
};

test("assistant restores the reading position after navigation and still follows new messages at the bottom", async ({
  page,
}) => {
  await mockApi(page);
  await page.addInitScript((response) => {
    sessionStorage.setItem(
      "fintrack-assistant-session",
      JSON.stringify(
        Array.from({ length: 20 }, (_, index) => ({
          id: index + 1,
          question: `History question ${index + 1}`,
          period: "2026-10",
          response,
        })),
      ),
    );
  }, answer);
  await page.route("**/api/v1/assistant", (route) =>
    route.request().method() === "OPTIONS"
      ? route.fulfill({ status: 204, headers })
      : route.fulfill({ headers, json: answer }),
  );
  await page.goto("/assistant");
  const history = page.locator(".assistant-history");
  await expect
    .poll(() =>
      history.evaluate(
        (el) => el.scrollHeight - el.scrollTop - el.clientHeight,
      ),
    )
    .toBeLessThan(2);
  await history.evaluate((el) => {
    el.scrollTop = el.scrollHeight / 2;
    el.dispatchEvent(new Event("scroll", { bubbles: true }));
  });
  const position = await history.evaluate((el) => el.scrollTop);
  expect(position).toBeGreaterThan(0);
  await page
    .getByRole("link", { name: "Dashboard", exact: true })
    .filter({ visible: true })
    .click();
  await page
    .getByRole("link", { name: "Assistant", exact: true })
    .filter({ visible: true })
    .click();
  await expect
    .poll(() => history.evaluate((el) => el.scrollTop))
    .toBeCloseTo(position, 0);
  await history.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
    el.dispatchEvent(new Event("scroll", { bubbles: true }));
  });
  await page
    .getByRole("textbox", { name: "Your question" })
    .fill("How much did I spend on Food?");
  await page
    .getByRole("button", { name: "Send question", exact: true })
    .click();
  await expect(page.locator(".assistant-answer")).toHaveCount(21);
  await expect
    .poll(() =>
      history.evaluate(
        (el) => el.scrollHeight - el.scrollTop - el.clientHeight,
      ),
    )
    .toBeLessThan(2);
});

test("mixed-case routes show the page and preserve URL parameters", async ({
  page,
}) => {
  await mockApi(page, [transaction(1)]);
  await page.goto("/Transactions/?category=Food&type=expense");
  await expect(
    page.getByRole("heading", { name: "Transactions", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("link", { name: "Transactions", exact: true })
      .filter({ visible: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("Coffee 1", { exact: true })).toBeVisible();
  await page.goto("/ASSISTANT/#main");
  await expect(
    page.getByRole("heading", { name: "Assistant", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Your question" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("link", { name: "Assistant", exact: true })
      .filter({ visible: true }),
  ).toHaveAttribute("aria-current", "page");
});

test("a successful save closes the form while the list refresh is still pending", async ({
  page,
}) => {
  const api = await mockApi(page, [transaction(1)]);
  await page.goto("/transactions");
  await page
    .getByRole("button", { name: "Add transaction", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Add transaction",
    exact: true,
  });
  await dialog
    .getByRole("textbox", { name: "Amount (USD)", exact: true })
    .fill("12.34");
  await dialog
    .getByRole("textbox", { name: "Description", exact: true })
    .fill("Saved before refresh");
  let release!: () => void;
  api.holdList = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    await dialog
      .getByRole("button", { name: "Add transaction", exact: true })
      .click();
    await expect(dialog).toBeHidden({ timeout: 2000 });
    await expect(
      page.getByText("Transaction added.", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Refreshing results…", { exact: true }),
    ).toBeVisible();
    expect(api.rows).toHaveLength(2);
  } finally {
    api.holdList = null;
    release();
  }
  await expect(
    page.getByText("Saved before refresh", { exact: true }),
  ).toBeVisible();
});

test("successful deletion restores focus before and after a delayed list refresh", async ({
  page,
}) => {
  const api = await mockApi(page, [transaction(1)]);
  await page.goto("/transactions");
  await page
    .getByRole("button", { name: "Actions for Coffee 1", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Delete Coffee 1", exact: true })
    .filter({ visible: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Delete transaction?",
    exact: true,
  });
  let release!: () => void;
  api.holdList = new Promise<void>((resolve) => {
    release = resolve;
  });
  const add = page.getByRole("button", {
    name: "Add transaction",
    exact: true,
  });
  try {
    await dialog
      .getByRole("button", { name: "Delete transaction", exact: true })
      .click();
    await expect(dialog).toBeHidden({ timeout: 2000 });
    await expect(add).toBeFocused();
    expect(api.rows).toHaveLength(0);
  } finally {
    api.holdList = null;
    release();
  }
  await expect(
    page.getByRole("heading", { name: "No transactions yet" }),
  ).toBeVisible();
  await expect(add).toBeFocused();
});

test("deleting a changed transaction sends its version and preserves the newer record", async ({
  page,
}) => {
  const original = transaction(1);
  const api = await mockApi(page, [original]);
  let version: string | null = null;
  await page.route("**/api/v1/transactions/*", async (route) => {
    if (route.request().method() !== "DELETE") return route.fallback();
    version = new URL(route.request().url()).searchParams.get(
      "expected_updated_at",
    );
    return route.fulfill({
      status: 409,
      headers,
      json: {
        code: "transaction_conflict",
        message:
          "This transaction has changed in another tab. Nothing was deleted. Close this dialog and review the latest version before deleting.",
      },
    });
  });
  await page.goto("/transactions");
  await page
    .getByRole("button", { name: "Actions for Coffee 1", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Delete Coffee 1", exact: true })
    .filter({ visible: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Delete transaction?",
    exact: true,
  });
  api.rows[0] = {
    ...original,
    amount: "500.00",
    updated_at: "2026-10-25T10:00:00Z",
  };
  await dialog
    .getByRole("button", { name: "Delete transaction", exact: true })
    .click();
  await expect(dialog.getByRole("alert")).toContainText("Nothing was deleted.");
  expect(version).toBe(original.updated_at);
  expect(api.rows).toHaveLength(1);
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByText("−$500.00", { exact: true })).toBeVisible();
});

test("a lost PATCH response is recovered without another write or a false conflict", async ({
  page,
}) => {
  const api = await mockApi(page, [transaction(1)]);
  let attempts = 0;
  await page.route("**/api/v1/transactions/*", async (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
    attempts++;
    if (attempts === 1) {
      const { expected_updated_at, ...data } = route.request().postDataJSON();
      Object.assign(api.rows[0], data, { updated_at: "2026-10-25T10:00:00Z" });
      return route.abort("failed");
    }
    return route.fulfill({
      status: 409,
      headers,
      json: {
        code: "transaction_conflict",
        message: "This transaction has changed in another tab.",
      },
    });
  });
  await page.goto("/transactions");
  await page
    .getByRole("button", { name: "Actions for Coffee 1", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Edit Coffee 1", exact: true })
    .filter({ visible: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Edit transaction",
    exact: true,
  });
  await dialog.getByLabel("Amount (USD)").fill("7.25");
  await dialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(dialog.getByRole("alert")).toContainText("Could not connect");
  expect(api.rows[0].amount).toBe("7.25");
  await dialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByText("Transaction updated.", { exact: true }),
  ).toBeVisible();
  expect(attempts).toBe(2);
  expect(api.rows).toHaveLength(1);
  expect(api.rows[0].amount).toBe("7.25");
});

test("an unsent assistant question survives navigation and reload, then clears on send", async ({
  page,
}) => {
  const api = await mockApi(page);
  let requests = 0;
  await page.route("**/api/v1/assistant", async (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    requests++;
    return route.fulfill({ headers, json: answer });
  });
  const draft =
    "Please explain my recorded expenses in detail and compare them with the previous month.";
  await page.goto("/assistant");
  await page.getByRole("textbox", { name: "Your question" }).fill(draft);
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  await page.getByRole("link", { name: "Assistant", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "Your question" }),
  ).toHaveValue(draft);
  await page.reload();
  await expect(
    page.getByRole("textbox", { name: "Your question" }),
  ).toHaveValue(draft);
  expect(requests).toBe(0);
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(page.locator(".assistant-answer")).toHaveText(answer.answer);
  await expect(
    page.getByRole("textbox", { name: "Your question" }),
  ).toHaveValue("");
  await page.reload();
  await expect(
    page.getByRole("textbox", { name: "Your question" }),
  ).toHaveValue("");
  await expect(page.locator(".assistant-answer")).toHaveText(answer.answer);
  expect(requests).toBe(1);
  expect(api.rows).toHaveLength(0);
});

test("an edit conflict preserves the draft and reopening loads the current record", async ({
  page,
}) => {
  const api = await mockApi(page, [transaction(1)]);
  const originalVersion = api.rows[0].updated_at;
  await page.route("**/api/v1/transactions/*", async (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
    const { expected_updated_at, ...data } = route.request().postDataJSON();
    if (expected_updated_at !== api.rows[0].updated_at)
      return route.fulfill({
        status: 409,
        headers,
        json: {
          code: "transaction_conflict",
          message:
            "This transaction has changed in another tab. Your changes were not saved. Close this form and reopen the transaction to review the latest version.",
        },
      });
    Object.assign(api.rows[0], data);
    return route.fulfill({ headers, json: api.rows[0] });
  });
  await page.goto("/transactions");
  await page
    .getByRole("button", { name: "Actions for Coffee 1", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Edit Coffee 1", exact: true })
    .filter({ visible: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Edit transaction",
    exact: true,
  });
  await dialog
    .getByLabel("Description", { exact: true })
    .fill("Unsaved description");
  api.rows[0].amount = "7.25";
  api.rows[0].updated_at = "2026-10-25T10:00:00Z";
  expect(originalVersion).not.toBe(api.rows[0].updated_at);
  await dialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(dialog.getByRole("alert")).toContainText(
    "changed in another tab",
  );
  await expect(dialog.getByLabel("Description", { exact: true })).toHaveValue(
    "Unsaved description",
  );
  expect(api.rows[0].amount).toBe("7.25");
  expect(api.rows[0].description).toBe("Coffee 1");
  page.once("dialog", (d) => d.accept());
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await page
    .getByRole("button", { name: "Actions for Coffee 1", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Edit Coffee 1", exact: true })
    .filter({ visible: true })
    .click();
  await expect(dialog.getByLabel("Amount (USD)")).toHaveValue("7.25");
  await dialog
    .getByLabel("Description", { exact: true })
    .fill("Reviewed description");
  await dialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  expect(api.rows[0].amount).toBe("7.25");
  expect(api.rows[0].description).toBe("Reviewed description");
});

test("retrying a lost delete response refreshes an already absent record", async ({
  page,
}) => {
  const api = await mockApi(page, [transaction(1)]);
  let attempts = 0;
  await page.route("**/api/v1/transactions/*", async (route) => {
    if (route.request().method() !== "DELETE") return route.fallback();
    attempts++;
    if (attempts === 1) {
      api.rows = [];
      return route.abort("failed");
    }
    return route.fulfill({
      status: 404,
      headers,
      json: {
        code: "transaction_not_found",
        message: "Transaction not found.",
      },
    });
  });
  await page.goto("/transactions");
  await page
    .getByRole("button", { name: "Actions for Coffee 1", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Delete Coffee 1", exact: true })
    .filter({ visible: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Delete transaction?",
    exact: true,
  });
  await dialog
    .getByRole("button", { name: "Delete transaction", exact: true })
    .click();
  await expect(dialog.getByRole("alert")).toContainText("Could not connect");
  await dialog
    .getByRole("button", { name: "Delete transaction", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "No transactions yet", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Transaction deleted.", { exact: true }),
  ).toBeVisible();
  expect(attempts).toBe(2);
});

test("cancelled parsing cannot interrupt manual entry with a late draft", async ({
  page,
}) => {
  const api = await mockApi(page);
  let release!: () => void;
  let started!: () => void;
  const hold = new Promise<void>((r) => {
    release = r;
  });
  const requestStarted = new Promise<void>((r) => {
    started = r;
  });
  await page.route("**/api/v1/ai/parse", async (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    started();
    await hold;
    await route
      .fulfill({
        headers,
        json: {
          draft: {
            type: "expense",
            amount: "5.00",
            date: "2026-10-24",
            description: "Late coffee",
            category: "Food",
          },
          message: null,
        },
      })
      .catch(() => {});
  });
  await page.goto("/transactions");
  await page
    .getByPlaceholder("Bought coffee for $5")
    .fill("Bought coffee for $5");
  await page.getByRole("button", { name: "Parse", exact: true }).click();
  await requestStarted;
  await page
    .getByRole("button", { name: "Cancel parsing", exact: true })
    .click();
  await expect(page.getByPlaceholder("Bought coffee for $5")).toHaveValue(
    "Bought coffee for $5",
  );
  await page
    .getByRole("button", { name: "Add transaction", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Add transaction",
    exact: true,
  });
  release();
  await expect(dialog).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  expect(api.rows).toHaveLength(0);
});

test("an old cancelled parse cannot reset a newer request", async ({
  page,
}) => {
  await mockApi(page);
  const releases: (() => void)[] = [];
  await page.route("**/api/v1/ai/parse", async (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    const index = releases.length;
    await new Promise<void>((resolve) => {
      releases.push(resolve);
    });
    await route
      .fulfill({
        headers,
        json: {
          draft: {
            type: "expense",
            amount: "5.00",
            date: "2026-10-24",
            description: index === 0 ? "Old coffee" : "New coffee",
            category: "Food",
          },
          message: null,
        },
      })
      .catch(() => {});
  });
  await page.goto("/transactions");
  const input = page.getByPlaceholder("Bought coffee for $5");
  await input.fill("Old coffee for $5");
  await page.getByRole("button", { name: "Parse", exact: true }).click();
  await expect.poll(() => releases.length).toBe(1);
  await page
    .getByRole("button", { name: "Cancel parsing", exact: true })
    .click();
  await input.fill("New coffee for $5");
  await page.getByRole("button", { name: "Parse", exact: true }).click();
  await expect.poll(() => releases.length).toBe(2);
  releases[0]();
  await expect(
    page.getByRole("button", { name: "Cancel parsing", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Add transaction", exact: true }),
  ).toBeDisabled();
  releases[1]();
  await expect(
    page.getByRole("dialog").getByLabel("Description", { exact: true }),
  ).toHaveValue("New coffee");
});

test("AI requests share the browser calendar date at the UTC year boundary", async ({
  browser,
  page,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    timezoneId: "Europe/Berlin",
    viewport: page.viewportSize()!,
  });
  try {
    const calendarPage = await context.newPage();
    await calendarPage.clock.setFixedTime(new Date("2026-12-31T23:30:00Z"));
    const api = await mockApi(calendarPage);
    api.aiUnavailable = false;
    api.aiDraft.date = "2027-01-01";
    await calendarPage.goto("/transactions");
    await calendarPage
      .getByRole("button", { name: "Add transaction", exact: true })
      .click();
    let dialog = calendarPage.getByRole("dialog");
    await expect(
      dialog.getByRole("button", { name: /^Date:/ }),
    ).toHaveAccessibleName("Date: Jan 01, 2027");
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await calendarPage
      .getByPlaceholder("Bought coffee for $5")
      .fill("Bought coffee today for $5");
    const sent = calendarPage.waitForRequest(
      (r) => r.url().endsWith("/ai/parse") && r.method() === "POST",
    );
    await calendarPage
      .getByRole("button", { name: "Parse", exact: true })
      .click();
    expect((await sent).headers()["x-timezone-offset"]).toBe("60");
    dialog = calendarPage.getByRole("dialog");
    await expect(
      dialog.getByRole("button", { name: /^Date:/ }),
    ).toHaveAccessibleName("Date: Jan 01, 2027");
    expect(api.rows).toHaveLength(0);
  } finally {
    await context.close();
  }
});

test("routes with trailing slashes retain the page and navigation", async ({
  page,
}) => {
  await mockApi(page);
  for (const [path, title] of [
    ["/transactions/", "Transactions"],
    ["/assistant/", "Assistant"],
  ]) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { level: 1, name: title, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: title, exact: true }),
    ).toHaveAttribute("aria-current", "page");
  }
});

for (const action of ["create", "edit", "delete", "ai"] as const) {
  test(`offline ${action} fails without trapping the dialog or sending a queued write`, async ({
    page,
    context,
  }) => {
    const api = await mockApi(page);
    api.aiUnavailable = false;
    if (action === "edit" || action === "delete")
      api.rows.push(transaction(1, { description: "Existing coffee" }));
    const originalRows = structuredClone(api.rows);
    await page.goto("/transactions");
    if (action === "ai") {
      await page
        .getByPlaceholder("Bought coffee for $5")
        .fill("Bought coffee for $5");
      await page.getByRole("button", { name: "Parse", exact: true }).click();
    } else if (action === "create") {
      await page
        .getByRole("button", { name: "Add transaction", exact: true })
        .click();
    } else {
      await page
        .getByRole("button", {
          name: "Actions for Existing coffee",
          exact: true,
        })
        .click();
      await page
        .getByRole("button", {
          name: `${action === "edit" ? "Edit" : "Delete"} Existing coffee`,
          exact: true,
        })
        .filter({ visible: true })
        .click();
    }
    const dialog = page.getByRole("dialog");
    if (action !== "delete") {
      await dialog.getByLabel("Amount (USD)").fill("7.25");
      await dialog
        .getByLabel("Description", { exact: true })
        .fill("Unsaved offline coffee");
    }
    const count = api.requests.length;
    await context.setOffline(true);
    await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
    await dialog
      .getByRole("button", {
        name:
          action === "ai"
            ? "Confirm"
            : action === "create"
              ? "Add transaction"
              : action === "edit"
                ? "Save changes"
                : "Delete transaction",
        exact: true,
      })
      .click();
    await expect(dialog.getByRole("alert")).toContainText(
      "You’re offline. Nothing was saved.",
    );
    await expect(
      dialog.getByRole("button", { name: "Close dialog" }),
    ).toBeEnabled();
    await expect(
      dialog.getByRole("button", { name: "Cancel", exact: true }),
    ).toBeEnabled();
    if (action !== "delete")
      await expect(dialog.getByLabel("Amount (USD)")).toHaveValue("7.25");
    page.once("dialog", (d) => d.accept());
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await context.setOffline(false);
    await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(true);
    await page.waitForTimeout(500);
    expect(
      api.requests
        .slice(count)
        .filter((r) => ["POST", "PATCH", "DELETE"].includes(r.method)),
    ).toHaveLength(0);
    expect(api.rows).toEqual(originalRows);
  });
}

for (const ai of [false, true]) {
  test(`a deleted ${ai ? "AI" : "manual"} save is explained before an explicit new creation`, async ({
    page,
  }) => {
    const api = await mockApi(page);
    api.aiUnavailable = false;
    const keys: string[] = [];
    await page.route(
      ai ? "**/api/v1/ai/confirm" : "**/api/v1/transactions",
      async (route) => {
        if (route.request().method() === "OPTIONS")
          return route.fulfill({ status: 204, headers });
        if (route.request().method() !== "POST") return route.fallback();
        keys.push(route.request().headers()["idempotency-key"]);
        if (keys.length === 1) return route.abort("failed");
        if (keys.length === 2)
          return route.fulfill({
            status: 410,
            headers,
            json: {
              code: "transaction_deleted",
              message:
                "The earlier transaction was saved, but has since been deleted. Nothing was added. Submit again to create a new transaction.",
            },
          });
        return route.fallback();
      },
    );
    await page.goto("/transactions");
    if (ai) {
      await page
        .getByPlaceholder("Bought coffee for $5")
        .fill("Bought coffee for $5");
      await page.getByRole("button", { name: "Parse", exact: true }).click();
    } else
      await page
        .getByRole("button", { name: "Add transaction", exact: true })
        .click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Amount (USD)").fill("5.00");
    await dialog
      .getByLabel("Description", { exact: true })
      .fill("Explicit new coffee");
    const submit = dialog.getByRole("button", {
      name: ai ? "Confirm" : "Add transaction",
      exact: true,
    });
    await submit.click();
    await expect(dialog.getByRole("alert")).toContainText("Could not connect");
    await submit.click();
    await expect(dialog.getByRole("alert")).toContainText(
      "has since been deleted",
    );
    expect(api.rows).toHaveLength(0);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
    await submit.click();
    await expect(dialog).toHaveCount(0);
    expect(keys).toHaveLength(3);
    expect(keys[2]).not.toBe(keys[0]);
    expect(api.rows).toHaveLength(1);
  });
}

test("assistant request survives navigation and composer stays inside the viewport", async ({
  page,
}) => {
  await mockApi(page);
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requests = 0;
  await page.route("**/api/v1/assistant", async (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    requests++;
    expect(route.request().postDataJSON().period).toBe("all");
    await hold;
    await route.fulfill({ json: answer, headers });
  });
  await page.goto("/assistant");
  await page.getByRole("button", { name: "All time", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Your question" })
    .fill("Food expenses?");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(
    page.getByText("Analysing recorded transactions…"),
  ).toBeVisible();
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  release();
  await page.getByRole("link", { name: "Assistant", exact: true }).click();
  await expect(page.locator(".assistant-answer")).toHaveText(answer.answer);
  expect(requests).toBe(1);
  await expect(
    page.getByText("Request interrupted. Please try again."),
  ).toHaveCount(0);
  const bounds = await page.locator(".assistant-composer").boundingBox();
  expect(bounds!.y).toBeGreaterThan(0);
  expect(bounds!.y + bounds!.height).toBeLessThan(
    page.viewportSize()!.height - (page.viewportSize()!.width < 768 ? 75 : 0),
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight <= innerHeight + 1,
    ),
  ).toBe(true);
});

test("dirty form requires discard confirmation and announces the selected date", async ({
  page,
}) => {
  await mockApi(page);
  await page.goto("/");
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  let discard = false;
  page.on("dialog", (dialog) => (discard ? dialog.accept() : dialog.dismiss()));
  await page
    .getByRole("button", { name: "Add transaction", exact: true })
    .click();
  const form = page.getByRole("dialog", { name: "Add transaction" });
  await form.getByLabel("Amount (USD)").fill("12.34");
  await form.getByLabel("Description", { exact: true }).fill("Unsaved coffee");
  await expect(form.getByRole("button", { name: /^Date: / })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(form).toBeVisible();
  await expect(form.getByLabel("Description", { exact: true })).toHaveValue(
    "Unsaved coffee",
  );
  await page.goBack();
  await expect(page).toHaveURL(/\/transactions$/);
  await expect(form).toBeVisible();
  discard = true;
  await form.getByRole("button", { name: "Close dialog" }).click();
  await expect(form).toHaveCount(0);
});

test("parsing cannot stack manual or delete dialogs", async ({ page }) => {
  await mockApi(page, [transaction(1)]);
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/v1/ai/parse", async (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    await hold;
    await route.fulfill({
      headers,
      json: {
        draft: {
          type: "expense",
          amount: "5.00",
          category: "Food",
          date: "2026-10-24",
          description: "Coffee",
        },
        message: null,
      },
    });
  });
  await page.goto("/transactions");
  await page
    .getByRole("textbox", { name: "Add with AI", exact: true })
    .fill("Bought coffee for $5");
  await page.getByRole("button", { name: "Parse", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Add transaction", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", {
      name: "Actions for Coffee 1",
      exact: true,
    }),
  ).toBeDisabled();
  release();
  await expect(
    page.getByRole("dialog", { name: "Review AI transaction" }),
  ).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("filters, page and periods survive navigation and category links apply the month", async ({
  page,
}) => {
  const api = await mockApi(
    page,
    Array.from({ length: 55 }, (_, i) => transaction(i + 1)),
  );
  api.dashboards["2026-10"] = dashboard;
  await page.clock.setFixedTime(new Date("2026-10-24T12:00:00Z"));
  await page.goto("/transactions");
  await page
    .getByRole("textbox", { name: /Search transactions/ })
    .fill("Coffee");
  await expect(page.getByText("Showing 1–50 of 55 transactions")).toBeVisible();
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(
    page.getByText("Showing 51–55 of 55 transactions"),
  ).toBeVisible();
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await page.getByRole("button", { name: "All time", exact: true }).click();
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: /Search transactions/ }),
  ).toHaveValue("Coffee");
  await expect(
    page.getByText("Showing 51–55 of 55 transactions"),
  ).toBeVisible();
  await openFilters(page);
  await page.getByRole("button", { name: "This month", exact: true }).click();
  await closeFilters(page);
  await expect(page.getByText("Showing 1–50 of 55 transactions")).toBeVisible();
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "All time", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "All time", exact: true }).click();
  await page
    .getByRole("link", { name: "View Food transactions for October 2026" })
    .click();
  await openFilters(page);
  await expect(
    page.getByRole("combobox", { name: "Category", exact: true }),
  ).toContainText("Food");
  await expect(
    page.getByRole("textbox", { name: /Search transactions/ }),
  ).toHaveValue("");
  await expect(
    page.getByRole("button", { name: /^Date range:/ }),
  ).toHaveAttribute("title", /Oct 0?1, 2026.*Oct 31, 2026/);
  await page.getByRole("button", { name: "Last month", exact: true }).click();
  await closeFilters(page);
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  await openFilters(page);
  await expect(
    page.getByRole("button", { name: /^Date range:/ }),
  ).toHaveAttribute("title", /Sep 0?1, 2026.*Sep 30, 2026/);
});

test("slow and offline searches explain why previous results remain visible", async ({
  page,
  context,
}) => {
  const api = await mockApi(page, [transaction(1)]);
  await page.goto("/transactions");
  await expect(page.locator(".transaction-row")).toHaveCount(1);
  let release!: () => void;
  api.holdList = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page
    .getByRole("textbox", { name: /Search transactions/ })
    .fill("missing");
  await expect(page.getByText(/Previous results are shown/)).toBeVisible();
  await expect(page.locator(".transaction-row")).toHaveCount(1);
  api.holdList = null;
  release();
  await expect(
    page.getByRole("heading", { name: "No matching transactions" }),
  ).toBeVisible();
  await openFilters(page);
  await page
    .getByRole("button", { name: "Clear filters", exact: true })
    .click();
  await closeFilters(page);
  await expect(page.locator(".transaction-row")).toHaveCount(1);
  await context.setOffline(true);
  await page
    .getByRole("textbox", { name: /Search transactions/ })
    .fill("another");
  await expect(
    page.locator(".transactions-page").getByText(/You’re offline/),
  ).toBeVisible();
  await expect(page.locator(".transaction-row")).toHaveCount(1);
  await context.setOffline(false);
  await expect(
    page.getByRole("heading", { name: "No matching transactions" }),
  ).toBeVisible();
});

test("retrying a lost creation response reuses the idempotency key", async ({
  page,
}) => {
  const api = await mockApi(page);
  const keys: string[] = [];
  await page.route("**/api/v1/transactions", async (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    if (route.request().method() !== "POST") return route.fallback();
    keys.push(route.request().headers()["idempotency-key"]);
    if (keys.length === 1) {
      api.rows.push(transaction(1001, route.request().postDataJSON()));
      return route.abort("failed");
    }
    await route.fulfill({ status: 201, headers, json: api.rows[0] });
  });
  await page.goto("/transactions");
  await page
    .getByRole("button", { name: "Add transaction", exact: true })
    .click();
  const form = page.getByRole("dialog", { name: "Add transaction" });
  await form.getByLabel("Amount (USD)").fill("5.00");
  await form.getByLabel("Description", { exact: true }).fill("Coffee");
  await form
    .getByRole("button", { name: "Add transaction", exact: true })
    .click();
  await expect(form.getByRole("alert")).toContainText("Could not connect");
  await form
    .getByRole("button", { name: "Add transaction", exact: true })
    .click();
  await expect(form).toHaveCount(0);
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBeTruthy();
  expect(keys[0]).toBe(keys[1]);
  expect(api.rows).toHaveLength(1);
});

for (const ai of [false, true]) {
  test(`editing after a lost ${ai ? "AI" : "manual"} save recovers the original record before applying changes`, async ({
    page,
  }) => {
    const api = await mockApi(page);
    api.aiUnavailable = false;
    const keys: string[] = [];
    await page.route(
      ai ? "**/api/v1/ai/confirm" : "**/api/v1/transactions",
      async (route) => {
        if (route.request().method() === "OPTIONS")
          return route.fulfill({ status: 204, headers });
        if (route.request().method() !== "POST") return route.fallback();
        keys.push(route.request().headers()["idempotency-key"]);
        if (keys.length === 1) {
          api.rows.push(
            transaction(1001, {
              ...route.request().postDataJSON(),
              source: ai ? "ai" : "manual",
            }),
          );
          return route.abort("failed");
        }
        return route.fulfill({ status: 201, headers, json: api.rows[0] });
      },
    );
    await page.goto("/transactions");
    if (ai) {
      await page
        .getByPlaceholder("Bought coffee for $5")
        .fill("Bought coffee for $5");
      await page.getByRole("button", { name: "Parse", exact: true }).click();
    } else
      await page
        .getByRole("button", { name: "Add transaction", exact: true })
        .click();
    let form = page.getByRole("dialog");
    await form.getByLabel("Amount (USD)").fill("5.00");
    await form
      .getByLabel("Description", { exact: true })
      .fill("Original coffee");
    await form
      .getByRole("button", {
        name: ai ? "Confirm" : "Add transaction",
        exact: true,
      })
      .click();
    await expect(form.getByRole("alert")).toContainText("Could not connect");
    page.once("dialog", (dialog) => dialog.accept());
    await page.reload();
    if (!ai)
      await page
        .getByRole("button", { name: "Add transaction", exact: true })
        .click();
    form = page.getByRole("dialog");
    await form.getByLabel("Amount (USD)").fill("7.25");
    await form.getByRole("combobox", { name: "Category", exact: true }).click();
    await form.getByRole("option", { name: "Transport", exact: true }).click();
    await form.getByRole("button", { name: /^Date:/ }).click();
    await form.getByLabel("Choose date", { exact: true }).fill("2026-10-25");
    await form.getByRole("button", { name: "Apply date", exact: true }).click();
    await form
      .getByLabel("Description", { exact: true })
      .fill("Corrected coffee");
    await form
      .getByRole("button", {
        name: ai ? "Confirm" : "Add transaction",
        exact: true,
      })
      .click();
    form = page.getByRole("dialog", { name: "Edit transaction", exact: true });
    await expect(form.getByRole("status")).toContainText(
      "earlier save succeeded",
    );
    await expect(form.getByLabel("Description", { exact: true })).toHaveValue(
      "Corrected coffee",
    );
    await form
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(form).toHaveCount(0);
    expect(api.rows).toHaveLength(1);
    expect(api.rows[0].description).toBe("Corrected coffee");
    expect(api.rows[0].amount).toBe("7.25");
    expect(api.rows[0].category).toBe("Transport");
    expect(api.rows[0].date).toBe("2026-10-25");
    expect(api.rows[0].source).toBe(ai ? "ai" : "manual");
    if (ai)
      await expect(page.getByPlaceholder("Bought coffee for $5")).toHaveValue(
        "",
      );
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });
}

test("AI parsing and its draft survive navigation and the draft survives reload", async ({
  page,
}) => {
  const api = await mockApi(page);
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/v1/ai/parse", async (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    await held;
    await route.fulfill({
      headers,
      json: {
        draft: {
          type: "expense",
          amount: "5.00",
          date: "2026-10-24",
          description: "Preserved coffee",
          category: "Food",
        },
        message: null,
      },
    });
  });
  await page.goto("/transactions");
  await page
    .getByPlaceholder("Bought coffee for $5")
    .fill("Bought coffee for $5");
  await page.getByRole("button", { name: "Parse", exact: true }).click();
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  release();
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Review AI transaction", exact: true }),
  ).toBeVisible();
  await page.reload();
  const draft = page.getByRole("dialog", {
    name: "Review AI transaction",
    exact: true,
  });
  await expect(draft.getByLabel("Description", { exact: true })).toHaveValue(
    "Preserved coffee",
  );
  await draft.getByRole("button", { name: "Cancel", exact: true }).click();
  expect(api.rows).toHaveLength(0);
});
