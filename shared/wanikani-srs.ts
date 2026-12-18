type AssignmentStage = { data: { subject_id: number; srs_stage: number } };

// Use the mistake counts sent to WaniKani. Each pair (rounded up) costs
// one stage in Apprentice and two from Guru onward.
// https://knowledge.wanikani.com/wanikani/srs-stages/
export function predictedReviewStage(currentStage: number, meaningIncorrect: number, readingIncorrect: number) {
  const stage = Math.max(1, Math.min(9, Math.trunc(currentStage || 1)));
  const mistakes = meaningIncorrect + readingIncorrect;
  if (mistakes === 0) return Math.min(9, stage + 1);
  return Math.max(1, stage - Math.ceil(mistakes / 2) * (stage >= 5 ? 2 : 1));
}

// Estimate the wait until WaniKani returns available_at. Levels 1 and 2
// have a faster Apprentice schedule. Burned items have no next review.
const reviewHours = [4, 8, 23, 47, 167, 335, 719, 2879];
const acceleratedApprenticeHours = [2, 4, 8, 23];

export function predictedReviewIntervalHours(stage: number, subjectLevel?: number): number | null {
  const accelerated = subjectLevel === 1 || subjectLevel === 2;
  const intervals = accelerated && stage <= 4 ? acceleratedApprenticeHours : reviewHours;
  return intervals[stage - 1] ?? null;
}

export function formatNextReviewInterval(
  availableAt: string | null | undefined,
  stage: number,
  subjectLevel?: number,
) {
  if (isBurnedSrsStage(stage)) return "Burned!";

  const minutes = availableAt
    ? (Date.parse(availableAt) - Date.now()) / 60_000
    : (predictedReviewIntervalHours(stage, subjectLevel) ?? 4) * 60;
  if (!Number.isFinite(minutes) || minutes <= 5) return "Now";
  if (minutes < 60) return `${Math.ceil(minutes)}m`;

  const hours = minutes / 60;
  if (hours < 24) return `${Math.round(hours)}h`;
  if (hours < 168) {
    const days = Math.round(hours / 24);
    return days === 1 ? "1 day" : `${days} days`;
  }
  if (hours < 720) {
    const weeks = Math.round(hours / 168);
    return weeks === 1 ? "1 week" : `${weeks} weeks`;
  }
  const months = Math.round(hours / 720);
  return months === 1 ? "1 month" : `${months} months`;
}

// A resurrected assignment can still have its original burned_at timestamp.
export function isBurnedSrsStage(stage?: number) {
  return stage === 9;
}

export function burnedSubjectIds(assignments: readonly AssignmentStage[]) {
  const ids = new Set<number>();
  for (const { data } of assignments) {
    if (isBurnedSrsStage(data.srs_stage)) ids.add(data.subject_id);
  }
  return ids;
}
