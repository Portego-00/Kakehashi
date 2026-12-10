"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Assignment, ReviewCreateResponse } from "@/types/wanikani";
import { wkRequest } from "@/lib/wanikani/client";
import { deliverLesson, deliverReview, type ReviewOutboxEntry, type StudySubmissionKind } from "./review-outbox";
import { hasDeferredAnkiGrades, holdAnkiGrade, recoverHeldAnkiGrades } from "./held-anki-review";
import { createReviewSync, REVIEW_PERMISSION_MESSAGE } from "./review-sync";

export type ReviewConfirmation = { stage?: number; availableAt?: string | null; assignment?: Assignment };

export function useReviewSync(username: string, enabled: boolean, onConfirmed: (entry: ReviewOutboxEntry, confirmation: ReviewConfirmation) => void, lane: StudySubmissionKind | "deferred-anki" = "review") {
  const kind = lane === "deferred-anki" ? "review" : lane;
  const [pendingCount, setPendingCount] = useState(0);
  const [permissionError, setPermissionError] = useState("");
  const callback = useRef(onConfirmed);
  useEffect(() => { callback.current = onConfirmed; }, [onConfirmed]);
  const worker = useRef<ReturnType<typeof createReviewSync<ReviewConfirmation>> | null>(null);

  useEffect(() => {
    if (!enabled || (lane === "deferred-anki" && !hasDeferredAnkiGrades(window.localStorage, username))) return;
    const sync = createReviewSync<ReviewConfirmation>({
      storage: window.localStorage,
      username,
      kind,
      onChange: setPendingCount,
      onPermissionError: (entry) => setPermissionError(entry.operation === "lesson" ? "Your API token cannot start lessons. Enable assignments:start permission in WaniKani, then sign in again. Completed lessons are saved on this device." : REVIEW_PERMISSION_MESSAGE),
      onConfirmed: (entry, confirmation) => callback.current(entry, confirmation),
      deliver: async (entry, signal) => {
        let response: ReviewCreateResponse | undefined;
        let assignment: Assignment | undefined;
        const requestSignal = () => AbortSignal.any([signal, AbortSignal.timeout(15_000)]);
        if (entry.operation === "lesson") {
          await deliverLesson(entry, {
            readAssignment: (id) => wkRequest<Assignment>(`assignments/${id}`, { cache: "no-store", fresh: true, signal: requestSignal() }),
            startLesson: async (row) => {
              await wkRequest<Assignment>(`assignments/${row.assignmentId}/start`, { signal: requestSignal(), method: "PUT", body: { assignment: { started_at: row.createdAt } } });
            },
          });
          return { stage: 1 };
        }
        await deliverReview(entry, {
          readAssignment: async (id) => {
            signal.throwIfAborted();
            assignment = await wkRequest<Assignment>(`assignments/${id}`, { cache: "no-store", fresh: true, retryRateLimit: false, signal: requestSignal() });
            return assignment;
          },
          submitReview: async (row) => {
            signal.throwIfAborted();
            response = await wkRequest<ReviewCreateResponse>("reviews", { signal: requestSignal(), retryRateLimit: false, method: "POST", body: { review: { assignment_id: row.assignmentId, incorrect_meaning_answers: row.incorrectMeaningAnswers, incorrect_reading_answers: row.incorrectReadingAnswers, created_at: row.createdAt } } });
          },
        });
        return { assignment: response ? response.resources_updated?.assignment : assignment, stage: response?.data.ending_srs_stage ?? assignment?.data.srs_stage, availableAt: response?.resources_updated?.assignment?.data.available_at ?? assignment?.data.available_at };
      },
    });
    worker.current = sync;
    const online = () => {
      if (kind === "review") recoverHeldAnkiGrades(window.localStorage, username, sync.enqueue);
      sync.retryPending();
    };
    online();
    window.addEventListener("online", online);
    const retryTimer = window.setInterval(online, 30_000);
    return () => { window.clearInterval(retryTimer); worker.current = null; sync.dispose(); window.removeEventListener("online", online); };
  }, [enabled, username, kind, lane]);

  const enqueue = useCallback((entry: Omit<ReviewOutboxEntry, "attempts" | "lastError">) => {
    if (!worker.current) throw new Error("Review saving is not ready. Please try again.");
    worker.current.enqueue(entry);
  }, []);
  const hold = useCallback((entry: Omit<ReviewOutboxEntry, "attempts" | "lastError">) => {
    const sync = worker.current;
    if (!sync) throw new Error("Review saving is not ready. Please try again.");
    return holdAnkiGrade(window.localStorage, username, entry, sync.enqueue);
  }, [username]);
  const finish = useCallback(() => worker.current?.finish(), []);
  return { pendingCount, permissionError, enqueue, hold, finish };
}
