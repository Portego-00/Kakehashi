import { expect, test } from "@playwright/test";

test("the navigation bar and More menu load destinations only on click", async ({ page }) => {
  const prefetched = new Set<string>();
  page.on("request", request => {
    if (request.headers()["next-router-prefetch"]) prefetched.add(new URL(request.url()).pathname);
  });
  await page.goto("/login");
  await page.getByRole("button", { name: "Explore the demo" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.locator('button[aria-controls="more-navigation"]:visible').first().click();
  const menu = page.getByRole("navigation", { name: "All destinations" });
  const settings = menu.getByRole("link", { name: "Settings", exact: true });
  await settings.hover();
  await page.waitForLoadState("networkidle");
  const destinations = await page.locator('header a, nav a').evaluateAll(links =>
    links.map(link => new URL((link as HTMLAnchorElement).href).pathname));
  expect([...prefetched].filter(path => destinations.includes(path))).toEqual([]);
  await settings.click();
  await expect(page).toHaveURL(/\/settings$/);
});

test("dashboard subject links only fetch details on demand", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", request => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/subjects/")) requests.push(pathname);
  });
  await page.goto("/login");
  await page.getByRole("button", { name: "Explore the demo" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  const tile = page.locator('a[href^="/subjects/"]').first();
  await tile.scrollIntoViewIfNeeded();
  await tile.hover();
  await page.waitForLoadState("networkidle");
  expect(requests).toEqual([]);
  const href = await tile.getAttribute("href");
  await tile.click();
  await expect(page).toHaveURL(url => url.pathname === href);
});

test("rapid dashboard reloads pause session requests until the user continues", async ({ page }) => {
  let checks = 0;
  await page.route("**/api/session/wanikani", route => {
    checks++;
    return route.fulfill({ status: 503, json: { error: "Temporarily unavailable" } });
  });
  for (let i = 0; i < 6; i++) {
    await page.goto("/dashboard");
    if (i < 5) await expect.poll(() => checks).toBe(i + 1);
  }
  const resume = page.getByRole("button", { name: "Continue to dashboard" });
  await expect(resume).toBeVisible({ timeout: 2000 });
  expect(checks).toBe(5);
  await resume.click();
  await expect.poll(() => checks).toBe(6);
});

test("repeat visits reuse the complete catalog only within the same account", async ({ page }) => {
  let account = "one";
  let ceiling = 3;
  let now = new Date();
  const catalog: string[] = [];
  const user = () => ({ object: "user", data: {
    id: account, username: account, level: 1, subscription: { max_level_granted: ceiling }, preferences: {},
  } });
  await page.route("**/api/session/wanikani", route => route.fulfill({ json: { user: user() } }));
  await page.route("**/api/wanikani/**", route => {
    const { pathname, searchParams } = new URL(route.request().url());
    if (pathname.endsWith("/user")) return route.fulfill({ json: user() });
    const data = [];
    if (pathname.endsWith("/assignments")) {
      for (const id of [1, 2]) {
        data.push({ id: 100 + id, object: "assignment", data: { subject_id: id, unlocked_at: now.toISOString() } });
      }
    }
    let next = null;
    if (pathname.endsWith("/subjects")) {
      const update = searchParams.has("updated_after");
      const id = update || searchParams.has("page_after_id") ? 2 : 1;
      if (!searchParams.has("levels")) {
        catalog.push(account + ":" + (update ? searchParams.get("updated_after") : id));
        if (id === 1) next = "https://api.wanikani.com/v2/subjects?page_after_id=1";
      }
      data.push({ id, object: "kanji", data_updated_at: "2026-10-10T10:00:00Z",
        data: { level: 1, characters: id === 1 ? "一" : "二", meanings: [{ meaning: update ? "updated" : account + id, primary: true }] } });
    }
    return route.fulfill({ json: { object: "collection", pages: { next_url: next }, data, total_count: data.length } });
  });
  async function visit(expected: string) {
    await page.goto("/items");
    await expect(page.locator('a[href^="/subjects/2"]')).toContainText(expected);
    await expect(page.locator('a[href^="/subjects/1"]')).toContainText(account + 1);
  }
  await visit("one2");
  await visit("one2");
  expect(catalog.splice(0)).toEqual(["one:1", "one:2"]);

  now = new Date(Date.now() + 25 * 60 * 60_000);
  await page.clock.setFixedTime(now);
  await visit("updated");
  expect(catalog.splice(0)).toEqual(["one:2026-10-10T09:59:59.000Z"]);
  account = "two";
  await visit("two2");
  ceiling = 60;
  await visit("two2");
  expect(catalog.splice(0)).toEqual(["two:1", "two:2", "two:1", "two:2"]);

  now = new Date(Date.now() + 32 * 24 * 60 * 60_000);
  await page.clock.setFixedTime(now);
  await visit("two2");
  expect(catalog.splice(0)).toEqual(["two:1", "two:2"]);

  await page.addInitScript(() => {
    Object.defineProperty(window, "indexedDB", { get() { throw new Error("storage disabled"); } });
  });
  await visit("two2");
  expect(catalog.splice(0)).toEqual(["two:1", "two:2"]);
});
