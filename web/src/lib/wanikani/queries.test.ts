import { afterEach, describe, expect, it, vi } from "vitest";
import { focusManager, QueryClient, QueryObserver } from "@tanstack/react-query";
import { availableReviewCountQuery, cachedSubjectsById, fetchAvailableReviewCount, userQuery, wkKeys } from "./queries";

describe("WaniKani queries", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("refreshes the review count on the hour, after changes and every five visible minutes", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-21T10:57:00Z"));
    focusManager.setFocused(true);
    const fetchMock = vi.fn(async () => Response.json({ total_count: 7 }));
    vi.stubGlobal("fetch", fetchMock);
    const client = new QueryClient();
    client.mount();
    const observer = new QueryObserver(client, availableReviewCountQuery());
    const unsubscribe = observer.subscribe(() => {});
    try {
      await vi.advanceTimersByTimeAsync(180_000);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1_000);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(300_000);
      expect(fetchMock).toHaveBeenCalledTimes(3);
      await client.invalidateQueries({ queryKey: wkKeys.assignments() });
      expect(fetchMock).toHaveBeenCalledTimes(4);
      focusManager.setFocused(false);
      await vi.advanceTimersByTimeAsync(600_000);
      expect(fetchMock).toHaveBeenCalledTimes(4);
      focusManager.setFocused(true);
      await vi.advanceTimersByTimeAsync(0);
      expect(fetchMock).toHaveBeenCalledTimes(5);
    } finally {
      unsubscribe();
      client.unmount();
      client.clear();
      focusManager.setFocused(undefined);
      vi.useRealTimers();
    }
  });

  it("checks Vacation Mode on mount without polling every minute", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { current_vacation_started_at: null } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const observer = new QueryObserver(client, userQuery());
    const unsubscribe = observer.subscribe(() => {});
    try {
      await vi.advanceTimersByTimeAsync(0);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(120_000);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      unsubscribe();
      client.clear();
      vi.useRealTimers();
    }
  });

  it("only reuses complete, current catalog matches in the requested order", () => {
    const client = new QueryClient();
    const key = wkKeys.subjects("");
    const rows = [{ id: 8 }, { id: 9 }];
    expect(cachedSubjectsById(client, [8])).toBeUndefined();
    client.setQueryData(key, rows, { updatedAt: Date.now() - 86_400_000 });
    expect(cachedSubjectsById(client, [8])).toBeUndefined();
    client.setQueryData(key, rows);
    expect(cachedSubjectsById(client, [9, 8])).toEqual([rows[1], rows[0]]);
    expect(cachedSubjectsById(client, [8, 10])).toBeUndefined();
    void client.invalidateQueries({ queryKey: key });
    expect(cachedSubjectsById(client, [8])).toBeUndefined();
    client.clear();
  });

  it("uses WaniKani's filtered review scope and collection total", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toBe("/api/wanikani/assignments?immediately_available_for_review=true&hidden=false");
      expect(init?.cache).toBe("no-store");
      expect(new Headers(init?.headers).get("X-Kakehashi-Count-Only")).toBe("1");
      expect(new Headers(init?.headers).get("X-Kakehashi-Cache")).toBe("bypass");
      return new Response(JSON.stringify({
        object: "collection",
        url: "",
        pages: { next_url: "https://api.wanikani.com/v2/assignments?page_after_id=500", previous_url: null, per_page: 500 },
        total_count: 214,
        data_updated_at: "2026-08-28T12:00:00Z",
        data: [],
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchAvailableReviewCount()).resolves.toBe(214);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("uses an assignments prefix that invalidates collections and the live count", () => {
    expect(wkKeys.assignments()).toEqual(["wanikani", "assignments"]);
    expect(wkKeys.assignments("")).toEqual(["wanikani", "assignments", ""]);
    expect(wkKeys.availableReviewCount()).toEqual(["wanikani", "assignments", "available-review-count"]);
  });
});
