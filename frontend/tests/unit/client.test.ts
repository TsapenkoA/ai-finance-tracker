import { afterEach, expect, it, vi } from "vitest";

import { ApiError, apiRequest } from "../../src/api/client";

afterEach(() => vi.unstubAllGlobals());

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
