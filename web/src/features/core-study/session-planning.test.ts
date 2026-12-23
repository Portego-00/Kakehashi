import { describe, expect, it } from "vitest";
import { DEFAULT_WEB_SETTINGS, type WebStudyPreferences } from "@/features/settings/settings";
import type { Assignment, Subject, SubjectType } from "@/types/wanikani";
import { coreSessionKey, lessonsStartedToday, orderCoreAssignments, recordLessonStarted, selectCoreAssignments } from "./session-planning";
import { applyReviewPreset, getEnabledReviewPreset } from "../../../../src/utils/review-presets";

function assignment(id: number, type: Assignment["data"]["subject_type"], stage = 1, availableAt = "2026-03-05T08:00:00.000Z"): Assignment {
  return { id, object: "assignment", url: "", data_updated_at: "", data: { subject_id: id, subject_type: type, srs_stage: stage, available_at: availableAt, started_at: "2026-01-01T00:00:00Z", unlocked_at: `2026-01-${String(Math.min(id, 28)).padStart(2, "0")}T00:00:00Z`, passed_at: null, burned_at: null, resurrected_at: null, hidden: false, created_at: "" } };
}
function subject(id: number, level: number, object: SubjectType = "kanji"): Subject {
  return { id, object, url: "", data_updated_at: "", data: { level, created_at: "", slug: String(id), document_url: "", hidden_at: null, characters: "字", meanings: [], auxiliary_meanings: [], readings: object === "radical" ? undefined : [] } };
}
function memoryStorage() {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) || null, setItem: (key: string, value: string) => values.set(key, value) };
}

describe("core session planning", () => {
  it("uses a preset's cap and order while retaining the saved default preferences", () => {
    const preferences = { ...DEFAULT_WEB_SETTINGS.study, reviewBatchSizeEnabled: true, reviewBatchSize: 50, reviewOrder: "descendingSrsStage" as const, reviewPresetsEnabled: true, reviewPresets: [{ id: "quick", name: "Quick", batchSize: 5, reviewOrder: "ascendingSrsStage" as const }] };
    const rows = Array.from({ length: 8 }, (_, index) => assignment(index + 1, "kanji", 8 - index));
    const effective = applyReviewPreset(preferences, getEnabledReviewPreset(preferences, "quick"));
    const selected = selectCoreAssignments(rows, [], "reviews", effective, effective.reviewBatchSize);
    expect(selected.map((row) => row.data.srs_stage)).toEqual([1, 2, 3, 4, 5]);
    expect(preferences.reviewBatchSize).toBe(50);
    expect(preferences.reviewOrder).toBe("descendingSrsStage");
  });
  it.each([
    ["random", [2, 3, 1]],
    ["currentLevelFirst", [1, 3, 2]],
    ["lowestLevelFirst", [2, 3, 1]],
    ["newestUnlockedFirst", [3, 2, 1]],
    ["oldestUnlockedFirst", [1, 2, 3]],
    ["ascendingSubjectId", [2, 3, 1]],
    ["descendingSubjectId", [1, 3, 2]],
  ] as const)("supports mobile lesson order %s independently of Extra Study shuffle", (lessonOrder, ids) => {
    const rows = [assignment(1, "vocabulary"), assignment(2, "radical"), assignment(3, "kanji")];
    rows.forEach((row) => { row.data.available_at = null; });
    rows[0].data.subject_id = 30;
    rows[1].data.subject_id = 10;
    rows[2].data.subject_id = 20;
    const subjects = [subject(30, 3, "vocabulary"), subject(10, 1, "radical"), subject(20, 2)];
    for (const shuffleSubjects of [false, true]) {
      expect(orderCoreAssignments(rows, subjects, "lessons", { ...DEFAULT_WEB_SETTINGS.study, lessonOrder, shuffleSubjects }, { randomFn: () => 0 }).map((row) => row.id)).toEqual([...ids]);
    }
  });

  it("match wanikani's lessons by level, then lesson position", () => {
    const rows = [1, 2, 3, 4].map((id) => assignment(id, "kanji"));
    const subjects = [subject(1, 2), subject(2, 1), subject(3, 1), subject(4, 1)];
    [0, 30, 10, undefined].forEach((position, index) => { subjects[index].data.lesson_position = position; });
    expect(orderCoreAssignments(rows, subjects, "lessons", { ...DEFAULT_WEB_SETTINGS.study, lessonOrder: "wanikaniOrder" }, { randomFn: () => 0 }).map((row) => row.id)).toEqual([3, 2, 4, 1]);
  });

  it("starts a match wanikani session with wanikani's first batch", () => {
    const rows = [
      ...[1, 2, 3, 4, 5, 6, 7].map((id) => assignment(id, "vocabulary")),
      ...[8, 9].map((id) => assignment(id, "kanji")),
      assignment(10, "radical"),
    ];
    const subjects = rows.map((row) => subject(row.id, row.data.subject_type === "vocabulary" ? 1 : 2, row.data.subject_type));
    subjects.forEach((item) => { item.data.lesson_position = item.id; });
    const settings = { ...DEFAULT_WEB_SETTINGS.study, lessonOrder: "wanikaniOrder" as const, lessonsBatchSize: 5, minimumRadicalKanjiPerBatchEnabled: true };
    expect(selectCoreAssignments(rows, subjects, "lessons", settings, 5, { lessonSessionLimit: 10 }).map((row) => row.id)).toEqual([1, 2, 8, 3, 4]);
  });

  it("keeps the WaniKani plan in order, skips unavailable lessons and fills only vacant slots", () => {
    const rows = [1, 2, 3, 4].map((id) => assignment(id, "kanji"));
    const subjects = rows.map((row) => subject(row.id, 1));
    const settings = { ...DEFAULT_WEB_SETTINGS.study, lessonOrder: "wanikaniOrder" as const };
    const queued = { plannedLessonIds: [4, 5, 2] };
    expect(selectCoreAssignments(rows, subjects, "lessons", settings, 3, queued).map((row) => row.id))
      .toEqual([4, 2, 1]);
    expect(selectCoreAssignments(rows, subjects, "lessons", settings, 1, queued).map((row) => row.id))
      .toEqual([4]);
  });

  it("mixes available types proportionally before applying the lesson cap only when enabled", () => {
    const rows = [assignment(1, "radical"), assignment(2, "kanji"), assignment(3, "kanji"),
      ...[4, 5, 6, 7, 8, 9].map((id) => assignment(id, "vocabulary"))];
    const settings = { ...DEFAULT_WEB_SETTINGS.study, lessonOrder: "ascendingSubjectId" as const };
    const mixed = { ...settings, interleaveLessonTypesEnabled: true };
    expect(selectCoreAssignments(rows, [], "lessons", settings, 5).map((row) => row.id)).toEqual([1, 2, 3, 4, 5]);
    expect(selectCoreAssignments(rows, [], "lessons", mixed, 5).map((row) => row.id)).toEqual([4, 2, 5, 6, 1]);
  });

  it("interleaves within each level without pulling newer lessons into the batch", () => {
    const rows = [assignment(1, "radical"), assignment(2, "kanji"), assignment(3, "kanji"),
      assignment(4, "vocabulary"), assignment(5, "vocabulary")];
    const subjects = rows.map((row) => subject(row.id, row.id === 1 ? 2 : 1, row.data.subject_type));
    const settings = { ...DEFAULT_WEB_SETTINGS.study, lessonOrder: "lowestLevelFirst" as const, interleaveLessonTypesEnabled: true };
    expect(selectCoreAssignments(rows, subjects, "lessons", settings, 4).map((row) => row.id)).toEqual([2, 4, 3, 5]);
  });

  it("prioritizes current-level radicals and kanji before applying the lesson cap", () => {
    const rows = [assignment(1, "vocabulary"), assignment(2, "radical"), assignment(3, "kanji"), assignment(4, "radical")];
    const subjects = [subject(1, 5, "vocabulary"), subject(2, 5, "radical"), subject(3, 5), subject(4, 1, "radical")];
    const settings = { ...DEFAULT_WEB_SETTINGS.study, lessonOrder: "ascendingSubjectId" as const, prioritizeCriticalItems: true };
    expect(selectCoreAssignments(rows, subjects, "lessons", settings, 2, { userLevel: 5 }).map((row) => row.id)).toEqual([2, 3]);
  });

  it("excludes kana-only vocabulary before selecting lessons without excluding reviews", () => {
    const rows = [assignment(1, "kana_vocabulary"), assignment(2, "vocabulary")];
    const settings = { ...DEFAULT_WEB_SETTINGS.study, excludeKanaVocabularyFromLessons: true };
    expect(selectCoreAssignments(rows, [], "lessons", settings, 1)).toEqual([rows[1]]);
    expect(selectCoreAssignments(rows, [], "reviews", settings, Infinity)).toHaveLength(2);
  });

  it.each(["oldestUnlockedFirst", "subject-type", "lowestLevelFirst"] as const)("includes minimum types in every %s lesson batch", (lessonOrder) => {
    const rows = [assignment(1, "vocabulary"), assignment(2, "vocabulary"), assignment(3, "vocabulary"), assignment(4, "vocabulary"), assignment(5, "radical"), assignment(6, "radical"), assignment(7, "kanji"), assignment(8, "kanji"), assignment(9, "radical"), assignment(10, "kanji")];
    rows.forEach((row) => { row.data.available_at = null; });
    const settings = { ...DEFAULT_WEB_SETTINGS.study, lessonOrder, lessonsBatchSize: 3, minimumRadicalKanjiPerBatchEnabled: true };
    const ordered = selectCoreAssignments(rows, [], "lessons", settings, Infinity);
    for (const offset of [0, 3]) {
      expect(ordered.slice(offset, offset + 3).map((row) => row.data.subject_type)).toEqual(expect.arrayContaining(["radical", "kanji"]));
    }
    expect(ordered.map((row) => row.id).sort()).toEqual(rows.map((row) => row.id).sort());
    expect(selectCoreAssignments(rows, [], "lessons", { ...settings, minimumRadicalKanjiPerBatchEnabled: false }, Infinity)).toEqual(orderCoreAssignments(rows, [], "lessons", { ...settings, minimumRadicalKanjiPerBatchEnabled: false }));
  });

  it("respects a reduced daily allowance and unavailable lesson types", () => {
    const rows = [assignment(1, "vocabulary"), assignment(2, "vocabulary"), assignment(3, "vocabulary"), assignment(4, "radical"), assignment(5, "kanji")];
    const settings = { ...DEFAULT_WEB_SETTINGS.study, lessonOrder: "ascendingSubjectId" as const, minimumRadicalKanjiPerBatchEnabled: true };
    expect(selectCoreAssignments(rows, [], "lessons", settings, 2).map((row) => row.data.subject_type)).toEqual(expect.arrayContaining(["radical", "kanji"]));
    expect(selectCoreAssignments(rows, [], "lessons", settings, 1)).toEqual([rows[0]]);
    expect(selectCoreAssignments(rows, [], "lessons", settings, 0)).toEqual([]);
    expect(selectCoreAssignments(rows.slice(0, 3), [], "lessons", settings, 5)).toEqual(rows.slice(0, 3));
  });

  it("orders lessons by subject level and reviews by SRS stage", () => {
    const rows = [assignment(1, "vocabulary", 4), assignment(2, "radical", 1)];
    expect(orderCoreAssignments(rows, [subject(1, 3), subject(2, 1)], "lessons", { ...DEFAULT_WEB_SETTINGS.study, lessonOrder: "lowestLevelFirst" }).map((row) => row.id)).toEqual([2, 1]);
    expect(orderCoreAssignments(rows, [], "reviews", { ...DEFAULT_WEB_SETTINGS.study, reviewOrder: "ascendingSrsStage" }).map((row) => row.id)).toEqual([2, 1]);
  });

  it("orders the complete eligible review set before applying the batch cap", () => {
    const rows = Array.from({ length: 300 }, (_, index) => assignment(index + 1, "kanji", index === 299 ? 1 : 7));
    const selected = selectCoreAssignments(rows, [], "reviews", { ...DEFAULT_WEB_SETTINGS.study, reviewOrder: "ascendingSrsStage", reviewBatchSizeEnabled: true }, 10);
    expect(selected).toHaveLength(10);
    expect(selected[0].id).toBe(300);
  });

  it.each([
    ["random", [2, 3, 1]],
    ["ascendingSrsStage", [1, 3, 2]],
    ["descendingSrsStage", [2, 3, 1]],
    ["currentLevelFirst", [1, 3, 2]],
    ["lowestLevelFirst", [2, 3, 1]],
    ["newestAvailableFirst", [2, 1, 3]],
    ["oldestAvailableFirst", [3, 1, 2]],
    ["longestRelativeWait", [1, 3, 2]],
  ] as const)("supports the %s mobile review order", (reviewOrder, expectedIds) => {
    const rows = [
      assignment(1, "radical", 2, "2026-03-05T08:00:00.000Z"),
      assignment(2, "kanji", 6, "2026-03-05T10:00:00.000Z"),
      assignment(3, "vocabulary", 4, "2026-03-05T06:00:00.000Z"),
    ];
    const subjects = [subject(1, 5, "radical"), subject(2, 2), subject(3, 4, "vocabulary")];

    const ordered = orderCoreAssignments(rows, subjects, "reviews", { ...DEFAULT_WEB_SETTINGS.study, reviewOrder }, {
      now: new Date("2026-03-05T12:00:00.000Z"),
      randomFn: () => 0,
      userLevel: 5,
    });

    expect(ordered.map((row) => row.id)).toEqual([...expectedIds]);
  });

  it.each([
    ["ascendingSrsStage", false, [2, 3, 4, 5, 6, 1, 7, 8, 9, 10, 11, 12]],
    ["descendingSrsStage", false, [7, 8, 9, 10, 11, 12, 2, 3, 4, 5, 6, 1]],
    ["ascendingSrsStage", true, [2, 4, 6, 8, 10, 12, 3, 1, 7, 9, 5, 11]],
    ["descendingSrsStage", true, [8, 10, 12, 2, 4, 6, 7, 9, 3, 1, 11, 5]],
  ] as const)("shuffles ties in %s unless item type grouping is enabled (%s)", (reviewOrder, reviewTypeOrderEnabled, expectedIds) => {
    const types: SubjectType[] = ["kanji", "vocabulary", "kanji", "vocabulary", "radical", "kana_vocabulary"];
    const rows = [1, 5].flatMap((stage, stageIndex) => types.map((type, index) => assignment(stageIndex * types.length + index + 1, type, stage)));
    const subjects = rows.map((row) => subject(row.data.subject_id, 1, row.data.subject_type));
    const settings: WebStudyPreferences = {
      ...DEFAULT_WEB_SETTINGS.study,
      reviewOrder,
      reviewTypeOrderEnabled,
      reviewTypeOrder: ["vocabulary", "kanji", "radical"],
      prioritizeCriticalItems: false,
      reviewBatchSizeEnabled: true,
    };

    const ordered = orderCoreAssignments(rows, subjects, "reviews", settings, { randomFn: () => 0 });
    const selected = selectCoreAssignments(rows, subjects, "reviews", settings, 3, { randomFn: () => 0 });

    expect(ordered.map((row) => row.id)).toEqual([...expectedIds]);
    expect(selected.map((row) => row.id)).toEqual(expectedIds.slice(0, 3));
  });

  it("groups reviews by the custom subject-type order before sorting within each group", () => {
    const rows = [
      assignment(1, "kanji", 1),
      assignment(2, "radical", 2),
      assignment(3, "vocabulary", 4),
      assignment(4, "kana_vocabulary", 1),
      assignment(5, "vocabulary", 2),
    ];
    const subjects = [subject(1, 1), subject(2, 1, "radical"), subject(3, 1, "vocabulary"), subject(4, 1, "kana_vocabulary"), subject(5, 1, "vocabulary")];

    const ordered = orderCoreAssignments(rows, subjects, "reviews", {
      ...DEFAULT_WEB_SETTINGS.study,
      reviewOrder: "ascendingSrsStage",
      reviewTypeOrderEnabled: true,
      reviewTypeOrder: ["vocabulary", "radical", "kanji"],
    });

    expect(ordered.map((row) => row.id)).toEqual([4, 5, 3, 2, 1]);
  });

  it("prioritizes current-level apprentice radicals and kanji before the selected order", () => {
    const rows = [
      assignment(1, "radical", 1),
      assignment(2, "radical", 2),
      assignment(3, "kanji", 4),
      assignment(4, "kanji", 5),
      assignment(5, "vocabulary", 1),
    ];
    const subjects = [subject(1, 9, "radical"), subject(2, 10, "radical"), subject(3, 10), subject(4, 10), subject(5, 10, "vocabulary")];

    const ordered = orderCoreAssignments(rows, subjects, "reviews", {
      ...DEFAULT_WEB_SETTINGS.study,
      reviewOrder: "lowestLevelFirst",
      prioritizeCriticalItems: true,
    }, { userLevel: 10 });

    expect(ordered.map((row) => row.id)).toEqual([2, 3, 1, 4, 5]);
  });

  it("uses a shuffled rank as the final tie-break after the review order", () => {
    const rows = [assignment(1, "kanji"), assignment(2, "kanji"), assignment(3, "kanji")];
    const subjects = [subject(1, 1), subject(2, 1), subject(3, 1)];

    const ordered = orderCoreAssignments(rows, subjects, "reviews", { ...DEFAULT_WEB_SETTINGS.study, reviewOrder: "ascendingSrsStage" }, { randomFn: () => 0 });

    expect(ordered.map((row) => row.id)).toEqual([2, 3, 1]);
  });

  it("loads every eligible review when review batch sizing is disabled", () => {
    const rows = Array.from({ length: 60 }, (_, index) => assignment(index + 1, "kanji"));

    expect(selectCoreAssignments(rows, [], "reviews", { ...DEFAULT_WEB_SETTINGS.study, reviewBatchSizeEnabled: false }, 10)).toHaveLength(60);
    expect(selectCoreAssignments(rows, [], "reviews", { ...DEFAULT_WEB_SETTINGS.study, reviewBatchSizeEnabled: true }, 10)).toHaveLength(10);
  });

  it("scopes resumable core sessions to the account", () => {
    expect(coreSessionKey("User One", "reviews")).not.toBe(coreSessionKey("User Two", "reviews"));
    expect(coreSessionKey(" User One ", "reviews")).toBe(coreSessionKey("user one", "reviews"));
  });

  it("counts lessons from other devices and local completions once per assignment", () => {
    const storage = memoryStorage();
    const now = new Date("2026-09-21T12:00:00");
    recordLessonStarted(storage, "tester", 1, now);
    recordLessonStarted(storage, "tester", 3, now);
    const rows: Assignment[] = [1, 2].map((id) => ({ ...assignment(id, "kanji"), data: { ...assignment(id, "kanji").data, started_at: new Date("2026-09-21T08:00:00").toISOString() } }));
    rows.push(assignment(4, "kanji"));
    expect(lessonsStartedToday(storage, "tester", now, rows)).toBe(3);
    expect(lessonsStartedToday(storage, "tester", new Date("2026-09-22T00:00:00"), rows)).toBe(0);
  });

  it("tracks the local daily lesson limit without double-counting", () => {
    const storage = memoryStorage();
    const now = new Date("2026-01-03T12:00:00");
    recordLessonStarted(storage, "Pozab", 1, now);
    recordLessonStarted(storage, "Pozab", 1, now);
    recordLessonStarted(storage, "Pozab", 2, now);
    expect(lessonsStartedToday(storage, "pozab", now)).toBe(2);
  });
});
