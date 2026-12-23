import { CATALOG_TTL, loadSubjectCatalog } from "./subject-catalog";
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { wkCollection, wkRequest } from "./client";
import type { Assignment, LevelProgression, ReviewStatistic, Subject, WKCollection, WKSummary, WKUser } from "@/types/wanikani";

export const AVAILABLE_REVIEW_ASSIGNMENT_FILTERS = "immediately_available_for_review=true&hidden=false";

export const wkKeys = {
  root: ["wanikani"] as const,
  user: () => [...wkKeys.root, "user"] as const,
  summary: () => [...wkKeys.root, "summary"] as const,
  assignments: (filters?: string) => filters === undefined
    ? [...wkKeys.root, "assignments"] as const
    : [...wkKeys.root, "assignments", filters] as const,
  availableReviewCount: () => [...wkKeys.root, "assignments", "available-review-count"] as const,
  subjects: (filters = "all") => [...wkKeys.root, "subjects", filters] as const,
  statistics: () => [...wkKeys.root, "review-statistics"] as const,
  levelProgressions: () => [...wkKeys.root, "level-progressions"] as const,
};

export const userQuery = () => queryOptions({
  queryKey: wkKeys.user(),
  queryFn: ({ signal }) => wkRequest<WKUser>("user", { cache: "no-store", fresh: true, signal }),
  staleTime: 30_000,
  refetchOnMount: true,
  refetchOnWindowFocus: true,
});
export const summaryQuery = () => queryOptions({ queryKey: wkKeys.summary(), queryFn: () => wkRequest<WKSummary>("summary"), staleTime: 5 * 60_000 });
export const assignmentsQuery = (filters = "") => queryOptions({ queryKey: wkKeys.assignments(filters), queryFn: ({ signal }) => wkCollection<Assignment>(`assignments${filters ? `?${filters}` : ""}`, 30, { signal }), staleTime: 5 * 60_000 });
export async function fetchAvailableReviewCount() {
  const response = await wkRequest<Pick<WKCollection<Assignment>, "total_count">>(`assignments?${AVAILABLE_REVIEW_ASSIGNMENT_FILTERS}`, {
    cache: "no-store", fresh: true, headers: { "X-Kakehashi-Count-Only": "1" },
  });
  return response.total_count;
}
export const availableReviewCountQuery = () => queryOptions({
  queryKey: wkKeys.availableReviewCount(),
  queryFn: fetchAvailableReviewCount,
  staleTime: 30_000,
  refetchOnMount: true,
  refetchOnWindowFocus: true,
  // Review submissions invalidate the count immediately. Check other devices
  // less often while the dashboard stays open and catch the next hourly batch.
  refetchInterval: () => Math.min(5 * 60_000, 3_600_000 - Date.now() % 3_600_000 + 1_000),
  refetchIntervalInBackground: false,
});
export const subjectsQuery = (filters = "") => queryOptions({
  queryKey: wkKeys.subjects(filters),
  queryFn: ({ signal, meta }) => {
    if (!filters && typeof meta?.catalogScope === "string" && meta.catalogScope) {
      return loadSubjectCatalog(meta.catalogScope, signal);
    }
    return wkCollection<Subject>(`subjects${filters ? `?${filters}` : ""}`, 30, { signal });
  },
  staleTime: CATALOG_TTL,
});

// Share an index for each immutable React Query result. Missing IDs fall back
// to the original request, so a partial hit never shortens a study queue.
const indexes = new WeakMap<Subject[], Map<number, Subject>>();
export function cachedSubjectsById(client: QueryClient, ids: readonly number[]) {
  const state = client.getQueryState<Subject[]>(wkKeys.subjects(""));
  if (!state?.data || state.isInvalidated || Date.now() - state.dataUpdatedAt >= CATALOG_TTL) return;
  let index = indexes.get(state.data);
  if (!index) {
    index = new Map(state.data.map(subject => [subject.id, subject]));
    indexes.set(state.data, index);
  }
  const rows: Subject[] = [];
  for (const id of ids) {
    const row = index.get(id);
    if (!row) return;
    rows.push(row);
  }
  return rows;
}

export const reviewStatisticsQuery = () => queryOptions({ queryKey: wkKeys.statistics(), queryFn: () => wkCollection<ReviewStatistic>("review_statistics"), staleTime: 15 * 60_000 });
export const levelProgressionsQuery = () => queryOptions({ queryKey: wkKeys.levelProgressions(), queryFn: () => wkCollection<LevelProgression>("level_progressions"), staleTime: 60 * 60_000 });
