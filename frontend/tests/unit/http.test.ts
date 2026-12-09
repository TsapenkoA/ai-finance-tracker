import { afterEach, expect, it, vi } from "vitest";
import { request, RequestError } from "../../src/api/http";
import { readStored } from "../../src/lib/storage";
import { chatSchema } from "../../src/features/assistant/schemas";

afterEach(() => vi.unstubAllGlobals());
it("keeps server errors structured and never logs or retries POST bodies", async () => {
  vi.stubGlobal("navigator", { onLine: true });
  const fetch = vi
    .fn()
    .mockResolvedValue(
      Response.json({ code: "database_error", message: "Please try again." }, { status: 500 }),
    );
  vi.stubGlobal("fetch", fetch);
  await expect(request("/transactions", { method: "POST", body: "private" })).rejects.toMatchObject(
    { status: 500, details: { code: "database_error" } },
  );
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(new Headers(fetch.mock.calls[0][1].headers).has("X-Timezone-Offset")).toBe(false);
});
it("rejects offline mutations before transmission", async () => {
  vi.stubGlobal("navigator", { onLine: false });
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await expect(request("/transactions", { method: "POST" })).rejects.toBeInstanceOf(RequestError);
  expect(fetch).not.toHaveBeenCalled();
});
it("does not crash on invalid or incompatible stored chats", () => {
  vi.stubGlobal("sessionStorage", { getItem: () => '{"broken":true}' });
  expect(readStored("chat", chatSchema)).toBeUndefined();
  vi.stubGlobal("sessionStorage", {
    getItem: () => {
      throw new Error("Unavailable");
    },
  });
  expect(readStored("chat", chatSchema)).toBeUndefined();
});
