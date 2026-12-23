import { describe, it, expect } from "@jest/globals";
import {
  DEFAULT_LESSON_ORDER,
  LESSON_ORDER_OPTIONS,
  LESSON_TYPE_ORDER_VALUES,
  normalizeLessonTypeOrder,
  sortLessonItemsForQueue,
  type OrderableLessonItem,
} from "../lessonOrdering";

type SubjectType = "radical" | "kanji" | "vocabulary" | "kana_vocabulary";

interface TestLessonItem extends OrderableLessonItem {
  id: number;
  subjectId: number;
  availableAt: string;
  subject: {
    id: number;
    object: SubjectType;
    data: {
      level: number;
      lessonPosition?: number;
    };
  };
}

function createTestItem({
  id,
  subjectType = "kanji",
  level = 1,
  availableAt = "2026-03-05T08:00:00.000Z",
  subjectId,
  lessonPosition,
}: {
  id: number;
  subjectType?: SubjectType;
  level?: number;
  availableAt?: string;
  subjectId?: number;
  lessonPosition?: number;
}): TestLessonItem {
  return {
    id,
    subjectId: subjectId ?? id,
    availableAt,
    subject: {
      id: subjectId ?? id,
      object: subjectType,
      data: { level, lessonPosition },
    },
  };
}

function constantRandom(value: number): () => number {
  return () => value;
}

describe("lessonOrdering", () => {
  it("defaults to random lesson order", () => {
    expect(DEFAULT_LESSON_ORDER).toBe("random");
  });

  it("includes the expected lesson-order options", () => {
    expect(LESSON_ORDER_OPTIONS.map((option) => option.value)).toEqual([
      "random",
      "wanikaniOrder",
      "currentLevelFirst",
      "lowestLevelFirst",
      "newestUnlockedFirst",
      "oldestUnlockedFirst",
      "ascendingSubjectId",
      "descendingSubjectId",
    ]);
  });

  describe("match wanikani's lessons", () => {
    let nextId = 1;
    const lessons = (
      count: number,
      subjectType: SubjectType,
      level: number,
      firstPosition: number
    ) =>
      Array.from({ length: count }, (_, index) => {
        const id = nextId;
        nextId += 1;
        return createTestItem({
          id,
          subjectType,
          level,
          lessonPosition: firstPosition + index,
        });
      });
    const sortLikeWaniKani = (
      items: TestLessonItem[],
      options: Parameters<typeof sortLessonItemsForQueue>[1] = {}
    ) =>
      sortLessonItemsForQueue(items, {
        lessonOrder: "wanikaniOrder",
        lessonBatchSize: 5,
        randomFn: constantRandom(0),
        ...options,
      });
    const typeCounts = (items: TestLessonItem[]) =>
      items.reduce<Record<string, number>>((counts, item) => {
        counts[item.subject.object] = (counts[item.subject.object] ?? 0) + 1;
        return counts;
      }, {});
    const types = (items: TestLessonItem[]) =>
      items.map((item) => item.subject.object[0]).join("");

    it.each([
      // Worked examples from WaniKani staff's description of Today's Lessons.
      [[10, 10, 10], 9, { radical: 3, kanji: 3, vocabulary: 3 }],
      [[5, 5, 40], 9, { radical: 1, kanji: 1, vocabulary: 7 }],
      [[10, 10, 30], 9, { radical: 2, kanji: 2, vocabulary: 5 }],
      // At least one of each type when there's room for it.
      [[1, 1, 100], 3, { radical: 1, kanji: 1, vocabulary: 1 }],
    ] as const)(
      "splits %j available lessons across a session of %i like WaniKani",
      ([radicals, kanji, vocabulary], lessonSessionLimit, expected) => {
        const items = [
          ...lessons(vocabulary, "vocabulary", 1, 100),
          ...lessons(kanji, "kanji", 1, 50),
          ...lessons(radicals, "radical", 1, 0),
        ];

        const session = sortLikeWaniKani(items, { lessonSessionLimit }).slice(
          0,
          lessonSessionLimit
        );

        expect(typeCounts(session)).toEqual(expected);
      }
    );

    it("takes each type's lessons in level, then lesson position order", () => {
      const items = [
        createTestItem({ id: 1, level: 3, lessonPosition: 30 }),
        createTestItem({ id: 2, level: 2, lessonPosition: 99 }),
        createTestItem({ id: 3, level: 3, lessonPosition: 10 }),
        createTestItem({ id: 4, level: 3 }),
        createTestItem({ id: 5, level: 3, lessonPosition: 20 }),
      ];

      expect(sortLikeWaniKani(items).map((item) => item.id)).toEqual([
        2, 3, 5, 1, 4,
      ]);
    });

    it("uses lesson position across kana and regular vocabulary within a level", () => {
      const items = [
        createTestItem({ id: 1, subjectType: "vocabulary", lessonPosition: 20 }),
        createTestItem({ id: 2, subjectType: "kana_vocabulary", lessonPosition: 10 }),
        createTestItem({ id: 3, subjectType: "kana_vocabulary", lessonPosition: 30 }),
      ];

      expect(sortLikeWaniKani(items, { lessonSessionLimit: 1 }).map((item) => item.id))
        .toEqual([2, 1, 3]);
    });

    it("matches a real Today's Lessons session", () => {
      // A level 22 learner with leftover level 21 vocabulary and a limit of 15.
      const vocabulary = lessons(24, "vocabulary", 21, 128);
      const items = [
        ...lessons(44, "vocabulary", 22, 40),
        ...lessons(24, "kanji", 22, 18),
        ...vocabulary,
        ...lessons(6, "radical", 22, 4),
      ];
      const kanji = items.find(
        (item) =>
          item.subject.object === "kanji" && item.subject.data.lessonPosition === 18
      );

      const session = sortLikeWaniKani(items, { lessonSessionLimit: 15 }).slice(
        0,
        15
      );

      expect(typeCounts(session)).toEqual({ radical: 1, kanji: 4, vocabulary: 10 });
      expect(session.slice(0, 5).map((item) => item.id)).toEqual([
        vocabulary[0].id,
        vocabulary[1].id,
        kanji?.id,
        vocabulary[2].id,
        vocabulary[3].id,
      ]);
    });

    it("spreads each type across batches", () => {
      const items = [...lessons(8, "vocabulary", 1, 10), ...lessons(2, "radical", 1, 0)];

      const ordered = sortLikeWaniKani(items, { lessonSessionLimit: 10 });

      expect(types(ordered)).toBe("vvrvvvvrvv");
    });

    it("uses three batches per session when there's no daily limit", () => {
      const items = [
        ...lessons(30, "vocabulary", 1, 100),
        ...lessons(10, "kanji", 1, 50),
        ...lessons(10, "radical", 1, 0),
      ];

      expect(sortLikeWaniKani(items).map((item) => item.id)).toEqual(
        sortLikeWaniKani(items, { lessonSessionLimit: 15 }).map((item) => item.id)
      );
      expect(
        typeCounts(sortLikeWaniKani(items, { lessonBatchSize: 3 }).slice(0, 9))
      ).toEqual({ radical: 2, kanji: 2, vocabulary: 5 });
    });

    it("puts lessons beyond the session into later sessions of the same size", () => {
      const items = [
        ...lessons(20, "vocabulary", 1, 100),
        ...lessons(2, "kanji", 1, 50),
        ...lessons(8, "radical", 2, 0),
      ];

      const ordered = sortLikeWaniKani(items, { lessonSessionLimit: 10 });

      expect(new Set(ordered.map((item) => item.id)).size).toBe(items.length);
      expect(typeCounts(ordered.slice(10, 20))).toEqual(
        typeCounts(
          sortLikeWaniKani(
            items.filter((item) => !ordered.slice(0, 10).includes(item)),
            { lessonSessionLimit: 10 }
          ).slice(0, 10)
        )
      );
    });

    it("ignores the other lesson ordering settings", () => {
      const items = [
        ...lessons(12, "vocabulary", 21, 128),
        ...lessons(4, "kanji", 22, 18),
        ...lessons(2, "radical", 22, 4),
      ];
      const expected = sortLikeWaniKani(items, { lessonSessionLimit: 10 }).map(
        (item) => item.id
      );

      expect(
        sortLikeWaniKani(items, {
          lessonSessionLimit: 10,
          lessonTypeOrderEnabled: true,
          lessonTypeOrder: ["vocabulary", "kanji", "radical"],
          interleaveLessonTypesEnabled: true,
          minimumRadicalKanjiPerBatchEnabled: true,
          prioritizeCriticalItems: true,
          userLevel: 22,
        }).map((item) => item.id)
      ).toEqual(expected);
    });
  });

  it("sorts by current level first when configured", () => {
    const items = [
      createTestItem({ id: 1, level: 5 }),
      createTestItem({ id: 2, level: 10 }),
      createTestItem({ id: 3, level: 7 }),
    ];

    const sorted = sortLessonItemsForQueue(items, {
      lessonOrder: "currentLevelFirst",
      randomFn: constantRandom(0),
    });

    expect(sorted.map((item) => item.id)).toEqual([2, 3, 1]);
  });

  it("sorts by lowest level first when configured", () => {
    const items = [
      createTestItem({ id: 1, level: 5 }),
      createTestItem({ id: 2, level: 10 }),
      createTestItem({ id: 3, level: 7 }),
    ];

    const sorted = sortLessonItemsForQueue(items, {
      lessonOrder: "lowestLevelFirst",
      randomFn: constantRandom(0),
    });

    expect(sorted.map((item) => item.id)).toEqual([1, 3, 2]);
  });

  it("uses WaniKani subject order as the tie-breaker for lowest level first", () => {
    const items = [
      createTestItem({ id: 1, level: 5, subjectId: 30 }),
      createTestItem({ id: 2, level: 5, subjectId: 10 }),
      createTestItem({ id: 3, level: 5, subjectId: 20 }),
      createTestItem({ id: 4, level: 6, subjectId: 1 }),
    ];

    const sorted = sortLessonItemsForQueue(items, {
      lessonOrder: "lowestLevelFirst",
      randomFn: constantRandom(0),
    });

    expect(sorted.map((item) => item.id)).toEqual([2, 3, 1, 4]);
  });

  it("prioritizes critical (current level radical/kanji) items", () => {
    const items = [
      createTestItem({ id: 1, subjectType: "vocabulary", level: 10 }),
      createTestItem({ id: 2, subjectType: "radical", level: 10 }),
      createTestItem({ id: 3, subjectType: "kanji", level: 10 }),
      createTestItem({ id: 4, subjectType: "kanji", level: 5 }),
    ];

    const sorted = sortLessonItemsForQueue(items, {
      lessonOrder: "random",
      prioritizeCriticalItems: true,
      userLevel: 10,
      randomFn: constantRandom(0),
    });

    const criticalIds = sorted.slice(0, 2).map((item) => item.id).sort();
    expect(criticalIds).toEqual([2, 3]);
  });

  it("groups by type order when enabled", () => {
    const items = [
      createTestItem({ id: 1, subjectType: "vocabulary", level: 5 }),
      createTestItem({ id: 2, subjectType: "kanji", level: 5 }),
      createTestItem({ id: 3, subjectType: "radical", level: 5 }),
    ];

    const sorted = sortLessonItemsForQueue(items, {
      lessonOrder: "random",
      lessonTypeOrderEnabled: true,
      lessonTypeOrder: ["radical", "kanji", "vocabulary"],
      randomFn: constantRandom(0),
    });

    expect(sorted.map((item) => item.subject.object)).toEqual([
      "radical",
      "kanji",
      "vocabulary",
    ]);
  });

  it("interleaves lesson types in a balanced cycle when counts are even", () => {
    const items = [
      createTestItem({ id: 1, subjectType: "vocabulary" }),
      createTestItem({ id: 2, subjectType: "radical" }),
      createTestItem({ id: 3, subjectType: "kanji" }),
      createTestItem({ id: 4, subjectType: "vocabulary" }),
      createTestItem({ id: 5, subjectType: "radical" }),
      createTestItem({ id: 6, subjectType: "kanji" }),
    ];

    const sorted = sortLessonItemsForQueue(items, {
      lessonOrder: "random",
      interleaveLessonTypesEnabled: true,
      randomFn: constantRandom(0),
    });

    expect(sorted.map((item) => item.subject.object)).toEqual([
      "radical",
      "kanji",
      "vocabulary",
      "radical",
      "kanji",
      "vocabulary",
    ]);
  });

  it("interleaves lesson types proportionally when counts are uneven", () => {
    const items = [
      createTestItem({ id: 1, subjectType: "vocabulary" }),
      createTestItem({ id: 2, subjectType: "vocabulary" }),
      createTestItem({ id: 3, subjectType: "kanji" }),
      createTestItem({ id: 4, subjectType: "vocabulary" }),
      createTestItem({ id: 5, subjectType: "radical" }),
      createTestItem({ id: 6, subjectType: "vocabulary" }),
      createTestItem({ id: 7, subjectType: "kanji" }),
      createTestItem({ id: 8, subjectType: "vocabulary" }),
      createTestItem({ id: 9, subjectType: "vocabulary" }),
    ];

    const sorted = sortLessonItemsForQueue(items, {
      lessonOrder: "random",
      interleaveLessonTypesEnabled: true,
      randomFn: constantRandom(0),
    });

    expect(sorted.map((item) => item.subject.object)).toEqual([
      "vocabulary",
      "kanji",
      "vocabulary",
      "vocabulary",
      "radical",
      "vocabulary",
      "vocabulary",
      "kanji",
      "vocabulary",
    ]);
  });

  it("keeps critical current-level radicals/kanji at the top when interleaving", () => {
    const items = [
      createTestItem({ id: 1, subjectType: "vocabulary", level: 10 }),
      createTestItem({ id: 2, subjectType: "radical", level: 10 }),
      createTestItem({ id: 3, subjectType: "kanji", level: 10 }),
      createTestItem({ id: 4, subjectType: "vocabulary", level: 9 }),
      createTestItem({ id: 5, subjectType: "vocabulary", level: 8 }),
    ];

    const sorted = sortLessonItemsForQueue(items, {
      lessonOrder: "random",
      interleaveLessonTypesEnabled: true,
      prioritizeCriticalItems: true,
      userLevel: 10,
      randomFn: constantRandom(0),
    });

    const topTwoIds = sorted.slice(0, 2).map((item) => item.id).sort();
    expect(topTwoIds).toEqual([2, 3]);
  });

  it("keeps lower-level lessons ahead of new-level items when interleaving", () => {
    const items = [
      createTestItem({
        id: 1,
        subjectType: "radical",
        level: 11,
        subjectId: 100,
      }),
      createTestItem({
        id: 2,
        subjectType: "kanji",
        level: 11,
        subjectId: 200,
      }),
      createTestItem({
        id: 3,
        subjectType: "vocabulary",
        level: 10,
        subjectId: 3000,
      }),
      createTestItem({
        id: 4,
        subjectType: "vocabulary",
        level: 10,
        subjectId: 3001,
      }),
      createTestItem({
        id: 5,
        subjectType: "vocabulary",
        level: 10,
        subjectId: 3002,
      }),
    ];

    const sorted = sortLessonItemsForQueue(items, {
      lessonOrder: "lowestLevelFirst",
      interleaveLessonTypesEnabled: true,
      randomFn: constantRandom(0),
    });

    expect(sorted.map((item) => item.subject.data.level)).toEqual([
      10, 10, 10, 11, 11,
    ]);
    expect(sorted.map((item) => item.id)).toEqual([3, 4, 5, 1, 2]);
  });

  it("pulls radicals and kanji into each batch when minimum type coverage is enabled", () => {
    const items = [
      createTestItem({ id: 1, subjectType: "vocabulary", subjectId: 1 }),
      createTestItem({ id: 2, subjectType: "vocabulary", subjectId: 2 }),
      createTestItem({ id: 3, subjectType: "vocabulary", subjectId: 3 }),
      createTestItem({ id: 4, subjectType: "vocabulary", subjectId: 4 }),
      createTestItem({ id: 5, subjectType: "vocabulary", subjectId: 5 }),
      createTestItem({ id: 6, subjectType: "radical", subjectId: 6 }),
      createTestItem({ id: 7, subjectType: "kanji", subjectId: 7 }),
      createTestItem({ id: 8, subjectType: "vocabulary", subjectId: 8 }),
      createTestItem({ id: 9, subjectType: "radical", subjectId: 9 }),
      createTestItem({ id: 10, subjectType: "kanji", subjectId: 10 }),
    ];

    const sorted = sortLessonItemsForQueue(items, {
      lessonOrder: "ascendingSubjectId",
      minimumRadicalKanjiPerBatchEnabled: true,
      lessonBatchSize: 5,
      randomFn: constantRandom(0),
    });

    const firstBatchTypes = sorted
      .slice(0, 5)
      .map((item) => item.subject.object);
    const secondBatchTypes = sorted
      .slice(5, 10)
      .map((item) => item.subject.object);

    expect(firstBatchTypes).toContain("radical");
    expect(firstBatchTypes).toContain("kanji");
    expect(secondBatchTypes).toContain("radical");
    expect(secondBatchTypes).toContain("kanji");
    expect(sorted.map((item) => item.id).sort((a, b) => a - b)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
  });

  it("only pulls item types that are available for minimum batch coverage", () => {
    const items = [
      createTestItem({ id: 1, subjectType: "vocabulary", subjectId: 1 }),
      createTestItem({ id: 2, subjectType: "vocabulary", subjectId: 2 }),
      createTestItem({ id: 3, subjectType: "vocabulary", subjectId: 3 }),
      createTestItem({ id: 4, subjectType: "vocabulary", subjectId: 4 }),
      createTestItem({ id: 5, subjectType: "kanji", subjectId: 5 }),
      createTestItem({ id: 6, subjectType: "vocabulary", subjectId: 6 }),
    ];

    const sorted = sortLessonItemsForQueue(items, {
      lessonOrder: "ascendingSubjectId",
      minimumRadicalKanjiPerBatchEnabled: true,
      lessonBatchSize: 4,
      randomFn: constantRandom(0),
    });

    const firstBatchTypes = sorted
      .slice(0, 4)
      .map((item) => item.subject.object);

    expect(firstBatchTypes).toContain("kanji");
    expect(firstBatchTypes).not.toContain("radical");
  });

  it("keeps explicit type grouping as the higher-priority mode", () => {
    const items = [
      createTestItem({ id: 1, subjectType: "vocabulary" }),
      createTestItem({ id: 2, subjectType: "kanji" }),
      createTestItem({ id: 3, subjectType: "radical" }),
    ];

    const sorted = sortLessonItemsForQueue(items, {
      lessonOrder: "random",
      lessonTypeOrderEnabled: true,
      lessonTypeOrder: ["kanji", "vocabulary", "radical"],
      interleaveLessonTypesEnabled: true,
      randomFn: constantRandom(0),
    });

    expect(sorted.map((item) => item.subject.object)).toEqual([
      "kanji",
      "vocabulary",
      "radical",
    ]);
  });

  it("normalizes a custom type order with missing values", () => {
    const normalized = normalizeLessonTypeOrder(["vocabulary"]);
    expect(normalized).toEqual([
      "vocabulary",
      ...LESSON_TYPE_ORDER_VALUES.filter((v) => v !== "vocabulary"),
    ]);
  });

  it("sorts by ascending subject id", () => {
    const items = [
      createTestItem({ id: 1, subjectId: 30 }),
      createTestItem({ id: 2, subjectId: 10 }),
      createTestItem({ id: 3, subjectId: 20 }),
    ];

    const sorted = sortLessonItemsForQueue(items, {
      lessonOrder: "ascendingSubjectId",
      randomFn: constantRandom(0),
    });

    expect(sorted.map((item) => item.subjectId)).toEqual([10, 20, 30]);
  });

  it("sorts by newest unlocked first", () => {
    const items = [
      createTestItem({ id: 1, availableAt: "2026-03-01T00:00:00.000Z" }),
      createTestItem({ id: 2, availableAt: "2026-03-05T00:00:00.000Z" }),
      createTestItem({ id: 3, availableAt: "2026-03-03T00:00:00.000Z" }),
    ];

    const sorted = sortLessonItemsForQueue(items, {
      lessonOrder: "newestUnlockedFirst",
      randomFn: constantRandom(0),
    });

    expect(sorted.map((item) => item.id)).toEqual([2, 3, 1]);
  });
});
