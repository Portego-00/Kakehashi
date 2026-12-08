import { getStudyMaterials } from "./api";
import { getStudyMaterialsFromPermanentCache } from "./cache";
import { excludedSubjectIds, filterExcludedReviews } from "./reviewExclusions";
import { useSettingsStore } from "./store";

export async function loadReviewExclusions(apiToken: string, refresh = false): Promise<Set<number>> {
  // A complete local snapshot lets offline reviews start without a network probe.
  const cached = refresh ? null : await getStudyMaterialsFromPermanentCache([]);
  const materials = cached ?? (await getStudyMaterials(apiToken, {}, { skipCache: refresh })).data;
  return excludedSubjectIds(materials);
}

export async function applyReviewExclusions<T extends { data: { subject_id: number; subject_type?: string } }>(
  apiToken: string, assignments: T[], refresh = false,
): Promise<T[]> {
  if (!useSettingsStore.getState().honorReviewExclusions || assignments.length === 0) return assignments;
  return filterExcludedReviews(assignments, await loadReviewExclusions(apiToken, refresh));
}
