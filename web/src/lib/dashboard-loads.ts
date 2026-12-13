const KEY = "kakehashi-web:dashboard-loads";
const WINDOW_MS = 15_000;
const LIMIT = 5;

// Count document starts in this tab only. Client-side navigation and ordinary
// session retries should never consume the reload budget.
export function pauseDashboardStartup() {
  if (window.location.pathname !== "/dashboard") return false;
  try {
    const now = Date.now();
    const starts: number[] = JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
    const recent = starts.filter(time => time <= now && now - time < WINDOW_MS);
    sessionStorage.setItem(KEY, JSON.stringify([...recent, now].slice(-LIMIT)));
    return recent.length >= LIMIT;
  } catch {
    return false;
  }
}

export function resetDashboardStarts() {
  try { sessionStorage.removeItem(KEY); } catch { /* Storage is optional. */ }
}
