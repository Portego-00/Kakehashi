/** Shared with Tsurukame and Takashika; stored in WaniKani meaning notes. */
export const REVIEW_EXCLUSION_MARKER = "#tsurukameExclude";

export function isReviewExcluded(note: string | null | undefined): boolean {
  return note?.includes(REVIEW_EXCLUSION_MARKER) ?? false;
}

export function setReviewExcluded(note: string | null | undefined, excluded: boolean): string {
  const original = note ?? "";
  if (excluded) {
    return isReviewExcluded(original) ? original : `${original}${original ? "\n" : ""}${REVIEW_EXCLUSION_MARKER}`;
  }
  // Remove only the marker. Preserve the user's whitespace, images and formatting.
  return original.split(REVIEW_EXCLUSION_MARKER).join("");
}

export function excludedSubjectIds(materials: { data?: { subject_id?: number; meaning_note?: string | null } }[]): Set<number> {
  return new Set(materials.flatMap(({ data }) =>
    typeof data?.subject_id === "number" && isReviewExcluded(data.meaning_note) ? [data.subject_id] : []));
}

export function filterExcludedReviews<T extends { data: { subject_id: number; subject_type?: string } }>(
  assignments: T[], excluded: ReadonlySet<number>, enabled = true,
): T[] {
  if (!enabled || excluded.size === 0) return assignments;
  return assignments.filter(({ data }) =>
    // Tsurukame exclusions apply to vocabulary, never radicals or kanji.
    !((data.subject_type === "vocabulary" || data.subject_type === "kana_vocabulary") && excluded.has(data.subject_id)));
}

const listeners = new Set<() => void>();
export function notifyReviewExclusionsChanged() { listeners.forEach((listener) => listener()); }
export function subscribeReviewExclusions(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
