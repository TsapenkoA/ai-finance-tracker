import { afterEach, expect, it, vi } from "vitest";
import { updateTransaction } from "../../src/api/transactions";

import {
  ApiError,
  apiRequest,
  createOnce,
  RecoveredCreationError,
} from "../../src/api/client";

afterEach(() => vi.unstubAllGlobals());

const edited = {
  type: "expense" as const,
  amount: "7.20",
  date: "2026-10-24",
  description: "Updated coffee",
  category: "Food",
};
const savedEdit = {
  ...edited,
  id: "record",
  source: "manual",
  created_at: "2026-10-24T10:00:00Z",
  updated_at: "2026-10-24T11:00:00Z",
};
const conflict = () =>
  Response.json(
    { code: "transaction_conflict", message: "This transaction has changed." },
    { status: 409 },
  );

it("confirms a lost PATCH response by reading the saved record without writing it again", async () => {
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new TypeError("Lost response"))
    .mockResolvedValueOnce(conflict())
    .mockResolvedValueOnce(Response.json(savedEdit));
  vi.stubGlobal("fetch", fetch);
  const input = {
    ...edited,
    amount: "0007.2",
    description: " Updated coffee ",
  };
  await expect(updateTransaction("record", input, "old")).rejects.toThrow();
  await expect(updateTransaction("record", input, "old")).resolves.toEqual(
    savedEdit,
  );
  expect(fetch.mock.calls.map((call) => call[1].method ?? "GET")).toEqual([
    "PATCH",
    "PATCH",
    "GET",
  ]);
});

it.each([
  { amount: "7.21" },
  { description: "Someone else's description" },
  { date: "2026-10-25" },
  { category: "Transport" },
  { type: "income" },
])(
  "preserves a real edit conflict when saved fields differ: %j",
  async (changes) => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(conflict())
      .mockResolvedValueOnce(Response.json({ ...savedEdit, ...changes }));
    vi.stubGlobal("fetch", fetch);
    await expect(
      updateTransaction("record", edited, "old"),
    ).rejects.toMatchObject({ status: 409, code: "transaction_conflict" });
    expect(fetch.mock.calls.map((call) => call[1].method ?? "GET")).toEqual([
      "PATCH",
      "GET",
    ]);
  },
);

it("does not claim success or data loss when verification is unavailable", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(conflict())
      .mockRejectedValueOnce(new TypeError("Offline")),
  );
  await expect(
    updateTransaction("record", edited, "old"),
  ).rejects.toMatchObject({ status: 503, code: "update_status_unknown" });
});

it("does not queue or retain a create that was never sent while offline", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ id: "new" }));
  const storage = {
    getItem: vi.fn(() => null),
    setItem: vi.fn(),
    removeItem: vi.fn(),
  };
  vi.stubGlobal("navigator", { onLine: false });
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("sessionStorage", storage);
  await expect(
    createOnce("/offline-test", { amount: "5.00" }),
  ).rejects.toMatchObject({ status: 0 });
  expect(fetch).not.toHaveBeenCalled();
  expect(storage.setItem).not.toHaveBeenCalled();
  vi.stubGlobal("navigator", { onLine: true });
  await createOnce("/offline-test", { amount: "7.25" });
  expect(JSON.parse(fetch.mock.calls[0][1].body).amount).toBe("7.25");
});

it("clears a deleted create only after explaining the loss and requires a new submission", async () => {
  vi.stubGlobal("sessionStorage", {
    getItem: () => null,
    setItem: vi.fn(),
    removeItem: vi.fn(),
  });
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new TypeError("Lost response"))
    .mockResolvedValueOnce(
      Response.json(
        { message: "The earlier transaction was deleted. Nothing was added." },
        { status: 410 },
      ),
    )
    .mockResolvedValueOnce(Response.json({ id: "explicit-new" }));
  vi.stubGlobal("fetch", fetch);
  await expect(
    createOnce("/deleted-test", { amount: "5.00" }),
  ).rejects.toThrow();
  await expect(
    createOnce("/deleted-test", { amount: "7.25" }),
  ).rejects.toMatchObject({ status: 410 });
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[1][1].headers.get("Idempotency-Key")).toBe(
    fetch.mock.calls[0][1].headers.get("Idempotency-Key"),
  );
  await expect(
    createOnce("/deleted-test", { amount: "7.25" }),
  ).resolves.toEqual({ id: "explicit-new" });
  expect(fetch.mock.calls[2][1].headers.get("Idempotency-Key")).not.toBe(
    fetch.mock.calls[0][1].headers.get("Idempotency-Key"),
  );
});

it("accepts a successful DELETE response without parsing JSON", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 204 })),
  );
  await expect(
    apiRequest<void>("/transactions/id", { method: "DELETE" }),
  ).resolves.toBeUndefined();
});

it("preserves server validation fields for the form", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      Response.json(
        {
          message: "Invalid request data.",
          fields: [{ field: "amount", message: "Invalid amount." }],
        },
        { status: 422 },
      ),
    ),
  );
  await expect(apiRequest("/transactions")).rejects.toMatchObject({
    status: 422,
    message: "Invalid request data.",
    fields: [{ field: "amount", message: "Invalid amount." }],
  });
});

it("handles a non-JSON server error", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response("Bad gateway", { status: 502 })),
  );
  await expect(apiRequest("/transactions")).rejects.toBeInstanceOf(ApiError);
});

it("sends JSON without changing decimal strings", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ id: "new" }));
  vi.stubGlobal("fetch", fetch);
  await apiRequest("/transactions", {
    method: "POST",
    body: JSON.stringify({ amount: "999999999999.99" }),
  });
  const options = fetch.mock.calls[0][1] as RequestInit;
  expect(new Headers(options.headers).get("Content-Type")).toBe(
    "application/json",
  );
  expect(JSON.parse(options.body as string).amount).toBe("999999999999.99");
});

it("reconciles an uncertain create before accepting changed input", async () => {
  vi.stubGlobal("sessionStorage", {
    getItem: () => null,
    setItem: vi.fn(),
    removeItem: vi.fn(),
  });
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new TypeError("Lost response"))
    .mockResolvedValueOnce(Response.json({ id: "saved" }));
  vi.stubGlobal("fetch", fetch);
  await expect(
    createOnce("/recovery-test", { description: "Original" }),
  ).rejects.toThrow();
  await expect(
    createOnce("/recovery-test", { description: "Edited" }),
  ).rejects.toBeInstanceOf(RecoveredCreationError);
  expect(fetch.mock.calls).toHaveLength(2);
  expect(fetch.mock.calls[1][1].body).toBe(fetch.mock.calls[0][1].body);
  expect(fetch.mock.calls[1][1].headers.get("Idempotency-Key")).toBe(
    fetch.mock.calls[0][1].headers.get("Idempotency-Key"),
  );
});
