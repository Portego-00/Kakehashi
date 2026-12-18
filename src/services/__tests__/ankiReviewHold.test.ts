import { createHash } from "crypto";
import type { SQLInputValue } from "node:sqlite";

// Exercise the same transactions and SQL used by Expo against a real SQLite
// database. Reloading the service drops all JS state but preserves the rows.
const { DatabaseSync } = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");
const payload = {
  assignmentId: 105, subjectId: 22, progressType: "review" as const,
  meaningIncorrectCount: 1, readingIncorrectCount: 0, createdAt: "2026-03-01T10:00:00Z",
};

function createSession() {
  const sqlite = new DatabaseSync(":memory:");
  const db = {
    execAsync: async (sql: string) => sqlite.exec(sql),
    runAsync: async (sql: string, ...args: SQLInputValue[]) => {
      const result = sqlite.prepare(sql).run(...args);
      return { lastInsertRowId: Number(result.lastInsertRowid), changes: Number(result.changes) };
    },
    getFirstAsync: async (sql: string, ...args: SQLInputValue[]) => sqlite.prepare(sql).get(...args) ?? null,
    getAllAsync: async (sql: string, ...args: SQLInputValue[]) => sqlite.prepare(sql).all(...args),
    withTransactionAsync: async (task: () => Promise<void>) => {
      sqlite.exec("BEGIN");
      try { await task(); sqlite.exec("COMMIT"); }
      catch (error) { sqlite.exec("ROLLBACK"); throw error; }
    },
  };
  const submitReview = jest.fn(async () => ({ data: {} }));
  function launch(): typeof import("../offlineStudyProgressService") {
    jest.resetModules();
    jest.doMock("expo-sqlite", () => ({ openDatabaseAsync: async () => db }));
    jest.doMock("expo-crypto", () => ({
      CryptoDigestAlgorithm: { SHA256: "SHA-256" },
      digestStringAsync: async (_: string, input: string) => createHash("sha256").update(input).digest("hex"),
    }));
    jest.doMock("../../utils/api", () => ({ submitReview }));
    return jest.requireActual("../offlineStudyProgressService");
  }
  return { launch, sqlite, submitReview };
}

it("isolates a held grade from sync and permanently removes an undone grade", async () => {
  const { launch, sqlite, submitReview } = createSession();
  try {
    const service = launch();
    await service.registerPendingProgressAccount("token", "learner");
    const grade = await service.holdAnkiReview("token", payload);
    await service.syncPendingProgress("token");
    await service.attemptPendingProgressSend("token", 105, "review");
    expect(submitReview).not.toHaveBeenCalled();
    expect(await grade.cancel()).toBe(true);
    await grade.release();
    await launch().syncPendingProgress("token");
    expect(submitReview).not.toHaveBeenCalled();
  } finally { sqlite.close(); }
});

it("recovers an interrupted handoff after relaunch and delivers only to the original account", async () => {
  const { launch, sqlite, submitReview } = createSession();
  try {
    const first = launch();
    const grade = await first.holdAnkiReview("offline-token", payload);
    await first.registerPendingProgressAccount("offline-token", "learner");
    sqlite.exec("CREATE TRIGGER fail_promotion BEFORE INSERT ON pending_progress_by_account BEGIN SELECT RAISE(ABORT, 'out of space'); END");
    await expect(grade.release()).rejects.toThrow("out of space");
    sqlite.exec("DROP TRIGGER fail_promotion");

    const next = launch();
    await next.registerPendingProgressAccount("other-token", "other-learner");
    await next.syncPendingProgress("other-token");
    expect(submitReview).not.toHaveBeenCalled();
    await next.registerPendingProgressAccount("replacement-token", "learner");
    await next.syncPendingProgress("replacement-token");
    await next.syncPendingProgress("replacement-token");
    expect(submitReview).toHaveBeenCalledTimes(1);
    expect(submitReview).toHaveBeenCalledWith("replacement-token", 105, 1, 0, payload.createdAt);
  } finally { sqlite.close(); }
});

it("retries a failed handoff on the next sync without requiring an app restart", async () => {
  const { launch, sqlite, submitReview } = createSession();
  try {
    const service = launch();
    await service.registerPendingProgressAccount("token", "learner");
    const grade = await service.holdAnkiReview("token", payload);
    sqlite.exec("CREATE TRIGGER fail_once BEFORE INSERT ON pending_progress_by_account BEGIN SELECT RAISE(ABORT, 'out of space'); END");
    await expect(grade.release()).rejects.toThrow("out of space");
    sqlite.exec("DROP TRIGGER fail_once");
    await service.syncPendingProgress("token");
    expect(submitReview).toHaveBeenCalledTimes(1);
    expect(await grade.cancel()).toBe(false);
  } finally { sqlite.close(); }
});

it("releases a grade once and makes subsequent Undo and release harmless", async () => {
  const { launch, sqlite, submitReview } = createSession();
  try {
    const service = launch();
    await service.registerPendingProgressAccount("token", "learner");
    const grade = await service.holdAnkiReview("token", payload);
    await Promise.all([grade.release(), grade.release()]);
    expect(await grade.cancel()).toBe(false);
    await service.syncPendingProgress("token");
    expect(submitReview).toHaveBeenCalledTimes(1);
    expect(submitReview).toHaveBeenCalledWith("token", 105, 1, 0, payload.createdAt);
  } finally { sqlite.close(); }
});
