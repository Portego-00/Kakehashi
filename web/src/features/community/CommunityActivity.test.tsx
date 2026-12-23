import { act, cleanup, renderHook } from "@testing-library/react";
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { useCommunityActivity } from "./CommunityActivity";

afterEach(() => {
  cleanup();
  focusManager.setFocused(undefined);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("shares fresh activity for the same account, pauses when hidden and refreshes on return", async () => {
  vi.useFakeTimers();
  focusManager.setFocused(true);
  const client = new QueryClient();
  const fetchMock = vi.fn(async () => Response.json({ items: [{ issue: { id: "first" } }] }));
  vi.stubGlobal("fetch", fetchMock);
  const tick = async (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  const { result, rerender } = renderHook((name: string | undefined) => useCommunityActivity(name), {
    initialProps: "reader",
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  await tick(2);
  expect(result.current.items[0]?.issue.id).toBe("first");
  act(() => { focusManager.setFocused(false); focusManager.setFocused(true); });
  await tick(299_997);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await tick(2);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  act(() => focusManager.setFocused(false));
  await tick(600_000);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  act(() => focusManager.setFocused(true));
  await tick(2);
  expect(fetchMock).toHaveBeenCalledTimes(3);
  rerender("another reader");
  expect(result.current.items).toEqual([]);
  await tick(2);
  expect(fetchMock).toHaveBeenCalledTimes(4);
  rerender(undefined);
  await tick(600_000);
  expect(fetchMock).toHaveBeenCalledTimes(4);
});
