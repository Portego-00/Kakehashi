import { afterEach, expect, it, vi } from "vitest";
import { pauseDashboardStartup, resetDashboardStarts } from "./dashboard-loads";

afterEach(() => {
  window.history.replaceState(null, "", "/");
  vi.useRealTimers();
  vi.restoreAllMocks();
  sessionStorage.clear();
});

it("counts only rapid dashboard starts, with explicit recovery and expiry", () => {
  vi.useFakeTimers();
  window.history.replaceState(null, "", "/reviews");
  for (let i = 0; i < 10; i++) expect(pauseDashboardStartup()).toBe(false);
  window.history.replaceState(null, "", "/dashboard?from=login");
  for (let i = 0; i < 5; i++) expect(pauseDashboardStartup()).toBe(false);
  expect(pauseDashboardStartup()).toBe(true);
  expect(pauseDashboardStartup()).toBe(true);
  resetDashboardStarts();
  for (let i = 0; i < 5; i++) expect(pauseDashboardStartup()).toBe(false);
  expect(pauseDashboardStartup()).toBe(true);
  vi.advanceTimersByTime(15_000);
  expect(pauseDashboardStartup()).toBe(false);
});

it("keeps the dashboard available when tab storage is unavailable", () => {
  window.history.replaceState(null, "", "/dashboard");
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("disabled"); });
  expect(pauseDashboardStartup()).toBe(false);
});
