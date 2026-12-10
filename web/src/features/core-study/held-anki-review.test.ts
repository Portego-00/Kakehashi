import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hasDeferredAnkiGrades, holdAnkiGrade, recoverHeldAnkiGrades } from "./held-anki-review";
import { enqueueReview, reviewOutboxKey } from "./review-outbox";

const grade = { assignmentId: 13, incorrectMeaningAnswers: 1, incorrectReadingAnswers: 0, createdAt: "2026-09-10T12:00:00Z" };
const key = reviewOutboxKey("Alice") + ":undo:fixture";

describe("held Anki grades", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("protects the active grade from retries and cancels without submitting", () => {
    const enqueue = vi.fn();
    const held = holdAnkiGrade(localStorage, "Alice", grade, enqueue);
    recoverHeldAnkiGrades(localStorage, "Alice", enqueue);
    expect(held.cancel()).toBe(true);
    expect(held.release()).toBe(false);
    expect(enqueue).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
  });

  it("releases the original timestamp and mistake counts once", () => {
    const enqueue = vi.fn();
    const held = holdAnkiGrade(localStorage, "Alice", grade, enqueue);
    expect(held.release()).toBe(true);
    expect(held.release()).toBe(false);
    recoverHeldAnkiGrades(localStorage, "Alice", enqueue);
    expect(enqueue.mock.calls).toEqual([[{ ...grade, deferredAnki: true }]]);
  });

  it("recovers an abandoned grade only for its owner and keeps it through a failed write", () => {
    const enqueue = vi.fn().mockImplementationOnce(() => { throw Error("offline storage"); });
    localStorage.setItem(key, JSON.stringify({ grade, expiresAt: 0 }));
    recoverHeldAnkiGrades(localStorage, "Bob", enqueue);
    expect(enqueue).not.toHaveBeenCalled();
    recoverHeldAnkiGrades(localStorage, "Alice", enqueue);
    expect(localStorage.getItem(key)).toBeTruthy();
    recoverHeldAnkiGrades(localStorage, "Alice", enqueue);
    expect(enqueue.mock.calls).toEqual(Array(2).fill([{ ...grade, deferredAnki: true }]));
    expect(localStorage.getItem(key)).toBeNull();
  });

  it("respects another tab’s lock and claims the grade after that tab disappears", () => {
    let owned = true;
    const request = vi.fn(async (_key, _options, callback) => callback(owned ? null : {}));
    vi.stubGlobal("navigator", { locks: { request } });
    localStorage.setItem(key, JSON.stringify({ grade, expiresAt: Date.now() + 120000 }));
    const enqueue = vi.fn();
    recoverHeldAnkiGrades(localStorage, "Alice", enqueue);
    expect(enqueue).not.toHaveBeenCalled();
    owned = false;
    recoverHeldAnkiGrades(localStorage, "Alice", enqueue);
    expect(request).toHaveBeenCalledWith(key, { ifAvailable: true }, expect.any(Function));
    expect(enqueue.mock.calls).toEqual([[{ ...grade, deferredAnki: true }]]);
  });

  it("activates dashboard recovery only for accounts with a held or released Anki grade", () => {
    enqueueReview(localStorage, "Alice", grade);
    expect(hasDeferredAnkiGrades(localStorage, "Alice")).toBe(false);
    const held = holdAnkiGrade(localStorage, "Alice", { ...grade, assignmentId: 16 }, row => enqueueReview(localStorage, "Alice", row));
    expect(hasDeferredAnkiGrades(localStorage, "Alice")).toBe(true);
    held.release();
    expect(hasDeferredAnkiGrades(localStorage, "Alice")).toBe(true);
    expect(hasDeferredAnkiGrades(localStorage, "Bob")).toBe(false);
  });

  it("respects an unexpired lease on browsers without Web Locks", () => {
    const enqueue = vi.fn();
    localStorage.setItem(key, JSON.stringify({ grade, expiresAt: Date.now() + 120000 }));
    recoverHeldAnkiGrades(localStorage, "Alice", enqueue);
    expect(enqueue).not.toHaveBeenCalled();
  });
});
