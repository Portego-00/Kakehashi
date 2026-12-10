import { loadReviewOutbox, reviewOutboxKey, type ReviewOutboxEntry } from "./review-outbox";

type Grade = Omit<ReviewOutboxEntry, "attempts" | "lastError">;
const activeDrafts = new Set<string>();
const draftPrefix = (username: string) => reviewOutboxKey(username) + ":undo:";

function draftKeys(storage: Storage, username: string) {
  const prefix = draftPrefix(username);
  try { return Object.keys(storage).filter(key => key.startsWith(prefix)); }
  catch { return []; }
}

export function hasDeferredAnkiGrades(storage: Storage, username: string) {
  return draftKeys(storage, username).length > 0 || loadReviewOutbox(storage, username).some(row => row.deferredAnki);
}

// Web Locks survive while a tab owns the grade and disappear on a crash.
// Older browsers use an expiring lease, renewed while the grade is available.
const leaseMs = 120_000;

export function holdAnkiGrade(storage: Storage, username: string, grade: Grade, enqueue: (grade: Grade) => void) {
  const key = draftPrefix(username) + crypto.randomUUID();
  const locks = navigator.locks;
  const save = () => storage.setItem(key, JSON.stringify({ grade, expiresAt: Date.now() + leaseMs }));
  save();
  activeDrafts.add(key);

  let unlock: (() => void) | undefined;
  let heartbeat: number | undefined;
  if (locks) {
    const lifetime = new Promise<void>(resolve => { unlock = resolve; });
    void locks.request(key, () => lifetime).catch(() => undefined);
  } else {
    heartbeat = window.setInterval(() => {
      try { if (storage.getItem(key)) save(); } catch { /* The original grade is already stored. */ }
    }, leaseMs / 4);
  }

  function finish(submit: boolean) {
    if (!activeDrafts.delete(key)) return false;
    try {
      if (!storage.getItem(key)) return false;
      if (submit) enqueue({ ...grade, deferredAnki: true });
      storage.removeItem(key);
      return true;
    } finally {
      window.clearInterval(heartbeat);
      unlock?.();
    }
  }

  return { release: () => finish(true), cancel: () => finish(false) };
}

export function recoverHeldAnkiGrades(storage: Storage, username: string, enqueue: (grade: Grade) => void) {
  for (const key of draftKeys(storage, username)) {
    if (activeDrafts.has(key)) continue;
    const recover = () => {
      const raw = storage.getItem(key);
      if (!raw) return;
      const { grade, expiresAt } = JSON.parse(raw);
      if (!navigator.locks && expiresAt > Date.now()) return;
      if (!grade || !Number.isInteger(grade.assignmentId) || !Number.isInteger(grade.incorrectMeaningAnswers) ||
          !Number.isInteger(grade.incorrectReadingAnswers) || typeof grade.createdAt !== "string" || grade.operation) return;
      enqueue({ ...grade, deferredAnki: true });
      storage.removeItem(key);
    };
    if (navigator.locks) {
      void navigator.locks.request(key, { ifAvailable: true }, lock => { if (lock) recover(); }).catch(() => undefined);
    } else {
      try { recover(); } catch { /* Keep the draft for the next retry. */ }
    }
  }
}
