export type LessonOrderSetting =
  | "random"
  | "wanikaniOrder"
  | "currentLevelFirst"
  | "lowestLevelFirst"
  | "newestUnlockedFirst"
  | "oldestUnlockedFirst"
  | "ascendingSubjectId"
  | "descendingSubjectId";

export type LessonTypeOrderSetting = "radical" | "kanji" | "vocabulary";

export interface LessonOrderOption {
  value: LessonOrderSetting;
  label: string;
  description: string;
}

export const DEFAULT_LESSON_ORDER: LessonOrderSetting = "random";
export const LESSON_TYPE_ORDER_VALUES: readonly LessonTypeOrderSetting[] = [
  "radical",
  "kanji",
  "vocabulary",
];
export const DEFAULT_LESSON_TYPE_ORDER: LessonTypeOrderSetting[] = [
  ...LESSON_TYPE_ORDER_VALUES,
];

export const LESSON_ORDER_OPTIONS: readonly LessonOrderOption[] = [
  {
    value: "random",
    label: "Random",
    description: "Shuffle lessons with no fixed ordering.",
  },
  {
    value: "wanikaniOrder",
    label: "Match WaniKani's Lessons",
    description:
      "Pick and mix lessons like WaniKani's Today's Lessons. The order within a batch may differ slightly.",
  },
  {
    value: "currentLevelFirst",
    label: "Current level first",
    description: "Prioritize higher-level lessons before older levels.",
  },
  {
    value: "lowestLevelFirst",
    label: "Lowest level first",
    description:
      "Prioritize lower-level (older) lessons first, then subject ID.",
  },
  {
    value: "newestUnlockedFirst",
    label: "Newest unlocked first",
    description: "Show lessons that became available most recently.",
  },
  {
    value: "oldestUnlockedFirst",
    label: "Oldest unlocked first",
    description: "Show lessons that have been waiting the longest.",
  },
  {
    value: "ascendingSubjectId",
    label: "Ascending subject ID",
    description: "Follow WaniKani's canonical subject ordering.",
  },
  {
    value: "descendingSubjectId",
    label: "Descending subject ID",
    description: "Start with the most recently added subjects.",
  },
];

export function getLessonOrderLabel(order: LessonOrderSetting): string {
  return (
    LESSON_ORDER_OPTIONS.find((option) => option.value === order)?.label ??
    LESSON_ORDER_OPTIONS[0].label
  );
}

type SubjectType = "radical" | "kanji" | "vocabulary" | "kana_vocabulary";

interface OrderableLessonSubject {
  id?: number;
  object: SubjectType;
  data: {
    level?: number;
    lessonPosition?: number;
  };
}

export interface OrderableLessonItem {
  id: number;
  subjectId: number;
  subject: OrderableLessonSubject;
  availableAt?: string | null;
}

interface SortLessonItemsOptions {
  lessonOrder?: LessonOrderSetting;
  lessonTypeOrderEnabled?: boolean;
  lessonTypeOrder?: LessonTypeOrderSetting[];
  interleaveLessonTypesEnabled?: boolean;
  minimumRadicalKanjiPerBatchEnabled?: boolean;
  lessonBatchSize?: number;
  /** Lessons left today. Used by "wanikaniOrder" to size each session. */
  lessonSessionLimit?: number;
  prioritizeCriticalItems?: boolean;
  userLevel?: number;
  randomFn?: () => number;
}

const SUBJECT_TYPE_FALLBACK_ORDER: Record<SubjectType, number> = {
  radical: 0,
  kanji: 1,
  vocabulary: 2,
  kana_vocabulary: 3,
};

function shuffleArray<T>(array: T[], randomFn: () => number): T[] {
  const newArray = [...array];
  for (let i = newArray.length - 1; i > 0; i -= 1) {
    const j = Math.floor(randomFn() * (i + 1));
    [newArray[i], newArray[j]] = [newArray[j], newArray[i]];
  }
  return newArray;
}

function isCriticalLesson(
  item: OrderableLessonItem,
  userLevel: number
): boolean {
  if (item.subject.data.level !== userLevel) return false;
  return (
    item.subject.object === "radical" || item.subject.object === "kanji"
  );
}

function getFallbackSubjectTypeOrder(item: OrderableLessonItem): number {
  return SUBJECT_TYPE_FALLBACK_ORDER[item.subject.object] ?? 0;
}

function getTypeOrderBucket(item: OrderableLessonItem): LessonTypeOrderSetting {
  if (item.subject.object === "kana_vocabulary") {
    return "vocabulary";
  }
  return item.subject.object;
}

export function normalizeLessonTypeOrder(
  lessonTypeOrder?: LessonTypeOrderSetting[]
): LessonTypeOrderSetting[] {
  if (!lessonTypeOrder || lessonTypeOrder.length === 0) {
    return [...DEFAULT_LESSON_TYPE_ORDER];
  }

  const seen = new Set<LessonTypeOrderSetting>();
  const normalized: LessonTypeOrderSetting[] = [];

  lessonTypeOrder.forEach((value) => {
    if (!LESSON_TYPE_ORDER_VALUES.includes(value) || seen.has(value)) {
      return;
    }
    seen.add(value);
    normalized.push(value);
  });

  LESSON_TYPE_ORDER_VALUES.forEach((value) => {
    if (!seen.has(value)) {
      normalized.push(value);
    }
  });

  return normalized;
}

function parseDateToMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function compareDateAscending(
  left: string | null | undefined,
  right: string | null | undefined
): number {
  const leftTime = parseDateToMs(left);
  const rightTime = parseDateToMs(right);

  if (leftTime === null && rightTime === null) return 0;
  if (leftTime === null) return 1;
  if (rightTime === null) return -1;
  return leftTime - rightTime;
}

function compareDateDescending(
  left: string | null | undefined,
  right: string | null | undefined
): number {
  return compareDateAscending(right, left);
}

function compareByLessonOrder(
  left: OrderableLessonItem,
  right: OrderableLessonItem,
  lessonOrder: LessonOrderSetting
): number {
  switch (lessonOrder) {
    case "random":
      return 0;
    case "currentLevelFirst": {
      const levelComparison =
        (right.subject.data.level ?? 0) - (left.subject.data.level ?? 0);
      if (levelComparison !== 0) return levelComparison;
      return (left.subjectId ?? 0) - (right.subjectId ?? 0);
    }
    case "lowestLevelFirst": {
      const levelComparison =
        (left.subject.data.level ?? 0) - (right.subject.data.level ?? 0);
      if (levelComparison !== 0) return levelComparison;
      return (left.subjectId ?? 0) - (right.subjectId ?? 0);
    }
    case "newestUnlockedFirst":
      return compareDateDescending(left.availableAt, right.availableAt);
    case "oldestUnlockedFirst":
      return compareDateAscending(left.availableAt, right.availableAt);
    case "ascendingSubjectId":
      return (left.subjectId ?? 0) - (right.subjectId ?? 0);
    case "descendingSubjectId":
      return (right.subjectId ?? 0) - (left.subjectId ?? 0);
    default:
      return 0;
  }
}

function compareByConfiguredOrder(
  left: OrderableLessonItem,
  right: OrderableLessonItem,
  options: {
    lessonOrder: LessonOrderSetting;
    prioritizeCriticalItems: boolean;
    userLevel: number;
    shuffledIndex: Map<number, number>;
    includeSubjectTypeFallback: boolean;
  }
): number {
  const {
    lessonOrder,
    prioritizeCriticalItems,
    userLevel,
    shuffledIndex,
    includeSubjectTypeFallback,
  } = options;

  if (prioritizeCriticalItems) {
    const leftIsCritical = isCriticalLesson(left, userLevel);
    const rightIsCritical = isCriticalLesson(right, userLevel);
    if (leftIsCritical && !rightIsCritical) return -1;
    if (!leftIsCritical && rightIsCritical) return 1;
  }

  const lessonOrderComparison = compareByLessonOrder(left, right, lessonOrder);
  if (lessonOrderComparison !== 0) return lessonOrderComparison;

  if (includeSubjectTypeFallback) {
    const subjectTypeComparison =
      getFallbackSubjectTypeOrder(left) - getFallbackSubjectTypeOrder(right);
    if (subjectTypeComparison !== 0) return subjectTypeComparison;
  }

  return (shuffledIndex.get(left.id) ?? 0) - (shuffledIndex.get(right.id) ?? 0);
}

function interleaveItemsBySubjectType<T extends OrderableLessonItem>(
  sortedItems: T[],
  lessonTypeOrder: LessonTypeOrderSetting[]
): T[] {
  if (sortedItems.length <= 1) {
    return [...sortedItems];
  }

  const buckets = new Map<LessonTypeOrderSetting, T[]>();
  const totalByType = new Map<LessonTypeOrderSetting, number>();
  const consumedByType = new Map<LessonTypeOrderSetting, number>();

  lessonTypeOrder.forEach((type) => {
    buckets.set(type, []);
    totalByType.set(type, 0);
    consumedByType.set(type, 0);
  });

  sortedItems.forEach((item) => {
    const bucket = getTypeOrderBucket(item);
    const targetBucket = buckets.get(bucket);
    if (!targetBucket) {
      return;
    }

    targetBucket.push(item);
    totalByType.set(bucket, (totalByType.get(bucket) ?? 0) + 1);
  });

  const totalItems = sortedItems.length;
  const interleaved: T[] = [];
  const epsilon = 1e-9;
  const typePriority = new Map<LessonTypeOrderSetting, number>();
  lessonTypeOrder.forEach((type, index) => {
    typePriority.set(type, index);
  });

  while (interleaved.length < totalItems) {
    const nextPosition = interleaved.length + 1;
    let selectedType: LessonTypeOrderSetting | null = null;
    let selectedDeficit = Number.NEGATIVE_INFINITY;

    lessonTypeOrder.forEach((type) => {
      const queue = buckets.get(type);
      if (!queue || queue.length === 0) {
        return;
      }

      const typeTotal = totalByType.get(type) ?? 0;
      if (typeTotal <= 0) {
        return;
      }

      const consumed = consumedByType.get(type) ?? 0;
      const expected = (nextPosition * typeTotal) / totalItems;
      const deficit = expected - consumed;

      if (deficit > selectedDeficit + epsilon) {
        selectedType = type;
        selectedDeficit = deficit;
        return;
      }

      if (
        selectedType &&
        Math.abs(deficit - selectedDeficit) <= epsilon &&
        (typePriority.get(type) ?? Number.POSITIVE_INFINITY) <
          (typePriority.get(selectedType) ?? Number.POSITIVE_INFINITY)
      ) {
        selectedType = type;
      }
    });

    if (!selectedType) {
      break;
    }

    const selectedQueue = buckets.get(selectedType);
    if (!selectedQueue || selectedQueue.length === 0) {
      break;
    }

    const nextItem = selectedQueue.shift();
    if (!nextItem) {
      break;
    }

    consumedByType.set(
      selectedType,
      (consumedByType.get(selectedType) ?? 0) + 1
    );
    interleaved.push(nextItem);
  }

  if (interleaved.length !== totalItems) {
    const remainder: T[] = [];
    lessonTypeOrder.forEach((type) => {
      const queue = buckets.get(type);
      if (!queue || queue.length === 0) {
        return;
      }
      remainder.push(...queue);
    });

    if (remainder.length > 0) {
      interleaved.push(...remainder);
    }
  }

  return interleaved;
}

function shouldInterleaveWithinLessonOrderGroups(
  lessonOrder: LessonOrderSetting
): boolean {
  return (
    lessonOrder === "currentLevelFirst" || lessonOrder === "lowestLevelFirst"
  );
}

function getLessonOrderGroupKey(item: OrderableLessonItem): number {
  return item.subject.data.level ?? 0;
}

function interleaveLessonOrderGroupsBySubjectType<T extends OrderableLessonItem>(
  sortedItems: T[],
  lessonOrder: LessonOrderSetting,
  lessonTypeOrder: LessonTypeOrderSetting[]
): T[] {
  if (
    sortedItems.length <= 1 ||
    !shouldInterleaveWithinLessonOrderGroups(lessonOrder)
  ) {
    return interleaveItemsBySubjectType(sortedItems, lessonTypeOrder);
  }

  const interleaved: T[] = [];
  let currentGroup: T[] = [];
  let currentGroupKey: number | null = null;

  sortedItems.forEach((item) => {
    const groupKey = getLessonOrderGroupKey(item);
    if (currentGroupKey !== null && groupKey !== currentGroupKey) {
      interleaved.push(
        ...interleaveItemsBySubjectType(currentGroup, lessonTypeOrder)
      );
      currentGroup = [];
    }

    currentGroupKey = groupKey;
    currentGroup.push(item);
  });

  if (currentGroup.length > 0) {
    interleaved.push(
      ...interleaveItemsBySubjectType(currentGroup, lessonTypeOrder)
    );
  }

  return interleaved;
}

function countBatchMinimumTypes<T extends OrderableLessonItem>(
  batch: T[],
  minimumTypes: LessonTypeOrderSetting[]
): Map<LessonTypeOrderSetting, number> {
  const counts = new Map<LessonTypeOrderSetting, number>();
  minimumTypes.forEach((type) => counts.set(type, 0));

  batch.forEach((item) => {
    const bucket = getTypeOrderBucket(item);
    if (counts.has(bucket)) {
      counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
    }
  });

  return counts;
}

function findBatchMinimumReplacementIndex<T extends OrderableLessonItem>(
  batch: T[],
  minimumTypes: LessonTypeOrderSetting[]
): number {
  const minimumTypeSet = new Set(minimumTypes);

  for (let index = batch.length - 1; index >= 0; index -= 1) {
    if (!minimumTypeSet.has(getTypeOrderBucket(batch[index]))) {
      return index;
    }
  }

  const counts = countBatchMinimumTypes(batch, minimumTypes);
  for (let index = batch.length - 1; index >= 0; index -= 1) {
    const bucket = getTypeOrderBucket(batch[index]);
    if ((counts.get(bucket) ?? 0) > 1) {
      return index;
    }
  }

  return batch.length - 1;
}

export function ensureMinimumTypesPerBatch<T extends OrderableLessonItem>(
  sortedItems: T[],
  batchSize: number,
  minimumTypes: LessonTypeOrderSetting[]
): T[] {
  const normalizedBatchSize = Math.floor(batchSize);
  if (
    sortedItems.length <= 1 ||
    normalizedBatchSize < minimumTypes.length ||
    minimumTypes.length === 0
  ) {
    return [...sortedItems];
  }

  const remaining = [...sortedItems];
  const arranged: T[] = [];

  while (remaining.length > 0) {
    const batch = remaining.splice(0, normalizedBatchSize);

    minimumTypes.forEach((minimumType) => {
      const hasMinimumType = batch.some(
        (item) => getTypeOrderBucket(item) === minimumType
      );
      if (hasMinimumType) {
        return;
      }

      const replacementSourceIndex = remaining.findIndex(
        (item) => getTypeOrderBucket(item) === minimumType
      );
      if (replacementSourceIndex === -1) {
        return;
      }

      const [minimumItem] = remaining.splice(replacementSourceIndex, 1);
      if (!minimumItem) {
        return;
      }

      if (batch.length < normalizedBatchSize) {
        batch.push(minimumItem);
        return;
      }

      const replacementIndex = findBatchMinimumReplacementIndex(
        batch,
        minimumTypes
      );
      const [displacedItem] = batch.splice(replacementIndex, 1, minimumItem);
      if (displacedItem) {
        remaining.unshift(displacedItem);
      }
    });

    arranged.push(...batch);
  }

  return arranged;
}

// WaniKani's "Today's Lessons" algorithm, as described by WaniKani staff:
// https://community.wanikani.com/t/today%E2%80%99s-lessons-lesson-picker/64740/223
const WANIKANI_DEFAULT_LESSON_BATCH_SIZE = 5;
const WANIKANI_SESSION_BATCHES_WITHOUT_LIMIT = 3;
const WANIKANI_TYPE_GROUPS: readonly LessonTypeOrderSetting[] = [
  "radical",
  "kanji",
  "vocabulary",
];

type WaniKaniTypeCounts = Record<LessonTypeOrderSetting, number>;

// WaniKani's Lesson Picker order: level, then type, then lesson position.
function compareByWaniKaniLessonOrder(
  left: OrderableLessonItem,
  right: OrderableLessonItem
): number {
  const levelComparison =
    (left.subject.data.level ?? 0) - (right.subject.data.level ?? 0);
  if (levelComparison !== 0) return levelComparison;
  const subjectTypeComparison =
    getFallbackSubjectTypeOrder(left) - getFallbackSubjectTypeOrder(right);
  if (subjectTypeComparison !== 0) return subjectTypeComparison;
  const positionComparison =
    (left.subject.data.lessonPosition ?? Number.MAX_SAFE_INTEGER) -
    (right.subject.data.lessonPosition ?? Number.MAX_SAFE_INTEGER);
  if (positionComparison !== 0) return positionComparison;
  return (left.subjectId ?? 0) - (right.subjectId ?? 0);
}

function emptyWaniKaniTypeCounts(): WaniKaniTypeCounts {
  return { radical: 0, kanji: 0, vocabulary: 0 };
}

// Each type gets its share of the session, rounded up for radicals and then
// kanji. Every available type gets at least one lesson when there's room.
function getWaniKaniSessionTypeCounts(
  available: WaniKaniTypeCounts,
  sessionLimit: number
): WaniKaniTypeCounts {
  const counts = emptyWaniKaniTypeCounts();
  const totalAvailable = WANIKANI_TYPE_GROUPS.reduce(
    (total, type) => total + available[type],
    0
  );
  let remaining = Math.min(sessionLimit, totalAvailable);
  if (remaining <= 0) return counts;
  const sessionSize = remaining;

  WANIKANI_TYPE_GROUPS.forEach((type, index) => {
    if (available[type] === 0 || remaining === 0) return;
    const laterTypesNeedingOne = WANIKANI_TYPE_GROUPS.slice(index + 1).filter(
      (laterType) => available[laterType] > 0
    ).length;
    const share =
      type === "vocabulary"
        ? remaining
        : Math.ceil((available[type] * sessionSize) / totalAvailable);
    const count = Math.min(
      available[type],
      Math.max(1, share),
      Math.max(1, remaining - laterTypesNeedingOne)
    );
    counts[type] = count;
    remaining -= count;
  });

  // If vocabulary ran out, give its unused places to kanji, then radicals.
  ["kanji", "radical"].forEach((type) => {
    const key = type as LessonTypeOrderSetting;
    const extra = Math.min(available[key] - counts[key], remaining);
    counts[key] += extra;
    remaining -= extra;
  });

  return counts;
}

// Split each batch's places between types in proportion to what's left
// (largest remainder; ties go to the type with more lessons left).
function getWaniKaniBatchTypeCounts(
  remainingByType: WaniKaniTypeCounts,
  capacity: number
): WaniKaniTypeCounts {
  const counts = emptyWaniKaniTypeCounts();
  const remainingTotal = WANIKANI_TYPE_GROUPS.reduce(
    (total, type) => total + remainingByType[type],
    0
  );
  if (remainingTotal === 0 || capacity <= 0) return counts;

  const exactShares = WANIKANI_TYPE_GROUPS.map((type) => {
    const exact = (remainingByType[type] * capacity) / remainingTotal;
    counts[type] = Math.floor(exact);
    return { type, remainder: exact - Math.floor(exact) };
  });
  let unfilled =
    capacity - WANIKANI_TYPE_GROUPS.reduce((total, type) => total + counts[type], 0);

  exactShares
    .sort(
      (left, right) =>
        right.remainder - left.remainder ||
        remainingByType[right.type] - remainingByType[left.type] ||
        WANIKANI_TYPE_GROUPS.indexOf(left.type) -
          WANIKANI_TYPE_GROUPS.indexOf(right.type)
    )
    .forEach(({ type }) => {
      if (unfilled > 0 && counts[type] < remainingByType[type]) {
        counts[type] += 1;
        unfilled -= 1;
      }
    });

  return counts;
}

function arrangeWaniKaniSession<T extends OrderableLessonItem>(
  sessionByType: Map<LessonTypeOrderSetting, T[]>,
  batchSize: number
): T[] {
  const remainingByType = emptyWaniKaniTypeCounts();
  WANIKANI_TYPE_GROUPS.forEach((type) => {
    remainingByType[type] = sessionByType.get(type)?.length ?? 0;
  });
  const arranged: T[] = [];

  for (;;) {
    const remainingTotal = WANIKANI_TYPE_GROUPS.reduce(
      (total, type) => total + remainingByType[type],
      0
    );
    if (remainingTotal === 0) break;

    const batchCounts = getWaniKaniBatchTypeCounts(
      remainingByType,
      Math.min(batchSize, remainingTotal)
    );
    const batch: T[] = [];
    WANIKANI_TYPE_GROUPS.forEach((type) => {
      batch.push(...(sessionByType.get(type) ?? []).splice(0, batchCounts[type]));
      remainingByType[type] -= batchCounts[type];
    });
    // Space types out within the batch, avoiding neighbours of the same type.
    arranged.push(
      ...interleaveItemsBySubjectType(batch, [...WANIKANI_TYPE_GROUPS])
    );
  }

  return arranged;
}

/**
 * Orders lessons the way WaniKani's Today's Lessons does: sort by level, type
 * and lesson position, take each type's share of the session, then mix the
 * types within each batch. Lessons beyond the session follow in further
 * sessions of the same size, as they would on later days.
 */
export function sortLessonItemsLikeWaniKani<T extends OrderableLessonItem>(
  items: T[],
  options: { lessonBatchSize?: number; lessonSessionLimit?: number } = {}
): T[] {
  const batchSize =
    options.lessonBatchSize && options.lessonBatchSize > 0
      ? Math.floor(options.lessonBatchSize)
      : WANIKANI_DEFAULT_LESSON_BATCH_SIZE;
  const sessionLimit =
    options.lessonSessionLimit !== undefined &&
    Number.isFinite(options.lessonSessionLimit) &&
    options.lessonSessionLimit > 0
      ? Math.floor(options.lessonSessionLimit)
      : batchSize * WANIKANI_SESSION_BATCHES_WITHOUT_LIMIT;

  const groups = new Map<LessonTypeOrderSetting, T[]>(
    WANIKANI_TYPE_GROUPS.map((type) => [type, []])
  );
  [...items].sort(compareByWaniKaniLessonOrder).forEach((item) => {
    groups.get(getTypeOrderBucket(item))?.push(item);
  });

  const ordered: T[] = [];
  for (;;) {
    const available = emptyWaniKaniTypeCounts();
    WANIKANI_TYPE_GROUPS.forEach((type) => {
      available[type] = groups.get(type)?.length ?? 0;
    });
    if (WANIKANI_TYPE_GROUPS.every((type) => available[type] === 0)) break;
    const sessionCounts = getWaniKaniSessionTypeCounts(available, sessionLimit);
    const session = new Map<LessonTypeOrderSetting, T[]>(
      WANIKANI_TYPE_GROUPS.map((type) => [
        type,
        (groups.get(type) ?? []).splice(0, sessionCounts[type]),
      ])
    );
    ordered.push(...arrangeWaniKaniSession(session, batchSize));
  }

  return ordered;
}

export function sortLessonItemsForQueue<T extends OrderableLessonItem>(
  items: T[],
  options: SortLessonItemsOptions = {}
): T[] {
  // This order reproduces WaniKani's own mixing, so the type-order,
  // interleaving, batch-minimum and critical-item settings don't apply.
  if (options.lessonOrder === "wanikaniOrder") {
    return sortLessonItemsLikeWaniKani(items, {
      lessonBatchSize: options.lessonBatchSize,
      lessonSessionLimit: options.lessonSessionLimit,
    });
  }

  const {
    lessonOrder = DEFAULT_LESSON_ORDER,
    lessonTypeOrderEnabled = false,
    lessonTypeOrder = DEFAULT_LESSON_TYPE_ORDER,
    interleaveLessonTypesEnabled = false,
    minimumRadicalKanjiPerBatchEnabled = false,
    lessonBatchSize = 0,
    prioritizeCriticalItems = false,
    userLevel = 1,
    randomFn = Math.random,
  } = options;

  const normalizedTypeOrder = normalizeLessonTypeOrder(lessonTypeOrder);
  const typeOrderMap = new Map<LessonTypeOrderSetting, number>();
  normalizedTypeOrder.forEach((subjectType, index) => {
    typeOrderMap.set(subjectType, index);
  });

  const shuffledItems = shuffleArray(items, randomFn);
  const shuffledIndex = new Map<number, number>();
  shuffledItems.forEach((item, index) => {
    shuffledIndex.set(item.id, index);
  });

  let sortedItems: T[];

  if (interleaveLessonTypesEnabled && !lessonTypeOrderEnabled) {
    const baseSorted = [...shuffledItems].sort((left, right) =>
      compareByConfiguredOrder(left, right, {
        lessonOrder,
        prioritizeCriticalItems,
        userLevel,
        shuffledIndex,
        includeSubjectTypeFallback: false,
      })
    );

    if (!prioritizeCriticalItems) {
      sortedItems = interleaveLessonOrderGroupsBySubjectType(
        baseSorted,
        lessonOrder,
        normalizedTypeOrder
      );
    } else {
      const criticalItems: T[] = [];
      const nonCriticalItems: T[] = [];

      baseSorted.forEach((item) => {
        if (isCriticalLesson(item, userLevel)) {
          criticalItems.push(item);
          return;
        }
        nonCriticalItems.push(item);
      });

      sortedItems = [
        ...interleaveLessonOrderGroupsBySubjectType(
          criticalItems,
          lessonOrder,
          normalizedTypeOrder
        ),
        ...interleaveLessonOrderGroupsBySubjectType(
          nonCriticalItems,
          lessonOrder,
          normalizedTypeOrder
        ),
      ];
    }
  } else {
    sortedItems = [...shuffledItems].sort((left, right) => {
      if (prioritizeCriticalItems) {
        const leftIsCritical = isCriticalLesson(left, userLevel);
        const rightIsCritical = isCriticalLesson(right, userLevel);
        if (leftIsCritical && !rightIsCritical) return -1;
        if (!leftIsCritical && rightIsCritical) return 1;
      }

      if (lessonOrder === "random" && !lessonTypeOrderEnabled) {
        return (
          (shuffledIndex.get(left.id) ?? 0) - (shuffledIndex.get(right.id) ?? 0)
        );
      }

      if (lessonTypeOrderEnabled) {
        const leftTypeOrder = typeOrderMap.get(getTypeOrderBucket(left)) ?? 0;
        const rightTypeOrder = typeOrderMap.get(getTypeOrderBucket(right)) ?? 0;
        const typeOrderComparison = leftTypeOrder - rightTypeOrder;

        if (lessonOrder === "random") {
          if (typeOrderComparison !== 0) return typeOrderComparison;
          return (
            (shuffledIndex.get(left.id) ?? 0) -
            (shuffledIndex.get(right.id) ?? 0)
          );
        }

        if (typeOrderComparison !== 0) return typeOrderComparison;

        const lessonOrderComparison = compareByLessonOrder(
          left,
          right,
          lessonOrder
        );
        if (lessonOrderComparison !== 0) return lessonOrderComparison;

        return (
          (shuffledIndex.get(left.id) ?? 0) -
          (shuffledIndex.get(right.id) ?? 0)
        );
      }
      return compareByConfiguredOrder(left, right, {
        lessonOrder,
        prioritizeCriticalItems,
        userLevel,
        shuffledIndex,
        includeSubjectTypeFallback: true,
      });
    });
  }

  if (minimumRadicalKanjiPerBatchEnabled) {
    return ensureMinimumTypesPerBatch(sortedItems, lessonBatchSize, [
      "radical",
      "kanji",
    ]);
  }

  return sortedItems;
}
