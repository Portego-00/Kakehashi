import {
  buildReviewQuestionQueue,
  hasReadingQuestion,
  shouldGroupReviewQuestions,
  sortReviewItemsForQueue,
  type OrderableReviewItem,
  type ReviewQueueQuestion,
} from "./reviewOrdering";

/** Rebuild only pending sides; preserve the active occurrence and all graded work. */
export function reorderPendingReviewSession<T extends OrderableReviewItem & { submitted?: boolean; meaningDone?: boolean; readingDone?: boolean }>(
  queue: ReviewQueueQuestion[], items: T[], current: ReviewQueueQuestion | null,
  ordering: Parameters<typeof sortReviewItemsForQueue>[1], questions: Parameters<typeof buildReviewQuestionQueue>[1],
): ReviewQueueQuestion[] {
  const pendingIds = new Set(queue.map(question => question.itemId));
  const pendingItems = sortReviewItemsForQueue(items.filter(item => pendingIds.has(item.id) && !item.submitted), ordering);
  const byId = new Map(pendingItems.map(item => [item.id, item]));
  const remaining = buildReviewQuestionQueue(pendingItems, questions).filter(question => {
    const item = byId.get(question.itemId);
    if (!item || item.submitted) return false;
    const grouped = shouldGroupReviewQuestions(item, questions);
    if (current && question.itemId === current.itemId && (grouped || question.type === current.type)) return false;
    if (grouped) return !item.meaningDone || !item.readingDone;
    return question.type === "meaning" ? !item.meaningDone : !item.readingDone;
  });
  return current ? [current, ...remaining] : remaining;
}

export function getPartialReviewIds(
  items: readonly (OrderableReviewItem & { meaningDone: boolean; readingDone: boolean })[],
): Set<number> {
  return new Set(
    items
      .filter(item => item.meaningDone !== item.readingDone && hasReadingQuestion(item))
      .map(item => item.id),
  );
}

/** The queue starts with the visible question. Only new subjects are limited by the target. */
export function partitionReviewWrapUp(
  queue: readonly ReviewQueueQuestion[],
  target: number,
  partialIds: ReadonlySet<number>,
) {
  const selected = new Set<number>();
  if (queue.length) selected.add(queue[0].itemId);
  for (const { itemId } of queue) {
    if (partialIds.has(itemId)) selected.add(itemId);
  }
  for (const { itemId } of queue) {
    if (selected.size >= target) break;
    selected.add(itemId);
  }

  const kept: ReviewQueueQuestion[] = [];
  const deferred: ReviewQueueQuestion[] = [];
  for (const question of queue) {
    (selected.has(question.itemId) ? kept : deferred).push(question);
  }
  return { kept, deferred };
}
