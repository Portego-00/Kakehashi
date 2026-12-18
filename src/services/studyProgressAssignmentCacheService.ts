import { predictedReviewIntervalHours, predictedReviewStage } from "../../shared/wanikani-srs";
import type {
  Assignment,
  CollectionResponse,
} from "../utils/api";
import { getFromCache, saveToCache } from "../utils/cache";
import {
  getFromPermanentStorage,
  PERMANENT_KEYS,
  saveAssignmentsToPermanentStorage,
} from "../utils/permanentStorage";
import {
  reserveAssignmentCacheMutation,
  withAssignmentCacheLock,
} from "./assignmentCacheCoordinator";

const ASSIGNMENTS_CACHE_KEY = "assignments_all";
const LESSON_FIRST_REVIEW_INTERVAL_HOURS = 4;

type AssignmentCacheMutation = {
  assignmentId: number;
  mutate: (assignment: Assignment) => Assignment;
};

function addHours(dateIso: string, hours: number): string {
  const baseMs = Date.parse(dateIso);
  const normalizedBaseMs = Number.isFinite(baseMs) ? baseMs : Date.now();
  return new Date(normalizedBaseMs + hours * 60 * 60 * 1000).toISOString();
}

function getNextReviewAvailableAt(
  srsStage: number,
  completedAt: string,
  subjectLevel?: number
): string | null {
  const intervalHours = predictedReviewIntervalHours(srsStage, subjectLevel);
  if (intervalHours === null) {
    return null;
  }
  return addHours(completedAt, intervalHours);
}

function updateAssignmentsArray(
  assignments: Assignment[],
  mutation: AssignmentCacheMutation
): { assignments: Assignment[]; changed: boolean } {
  let changed = false;
  const updatedAssignments = assignments.map((assignment) => {
    if (assignment.id !== mutation.assignmentId) {
      return assignment;
    }

    changed = true;
    return mutation.mutate(assignment);
  });

  return { assignments: updatedAssignments, changed };
}

async function updateAssignmentCachesUnlocked(
  mutation: AssignmentCacheMutation
): Promise<void> {
  let latestAssignments: Assignment[] | null = null;

  const cachedCollection = await getFromCache<CollectionResponse<Assignment>>(
    ASSIGNMENTS_CACHE_KEY,
    undefined,
    { ignoreTTL: true }
  );

  if (cachedCollection?.data?.data) {
    const updated = updateAssignmentsArray(
      cachedCollection.data.data,
      mutation
    );

    if (updated.changed) {
      latestAssignments = updated.assignments;
      await saveToCache(
        ASSIGNMENTS_CACHE_KEY,
        {
          ...cachedCollection.data,
          data: updated.assignments,
        },
        cachedCollection.data.data_updated_at
      );
    }
  }

  const permanentEntry = await getFromPermanentStorage<Assignment[]>(
    PERMANENT_KEYS.ALL_ASSIGNMENTS,
    { ignoreTTL: true }
  );

  if (permanentEntry?.data) {
    const updated = updateAssignmentsArray(
      permanentEntry.data,
      mutation
    );

    if (updated.changed) {
      latestAssignments = updated.assignments;
      await saveAssignmentsToPermanentStorage(
        updated.assignments,
        permanentEntry.dataUpdatedAt
      );
    }
  } else if (latestAssignments) {
    await saveAssignmentsToPermanentStorage(
      latestAssignments,
      cachedCollection?.data?.data_updated_at ?? new Date().toISOString()
    );
  }
}

async function updateAssignmentCaches(
  mutation: AssignmentCacheMutation
): Promise<void> {
  reserveAssignmentCacheMutation(mutation.assignmentId);
  await withAssignmentCacheLock(async () => {
    await updateAssignmentCachesUnlocked(mutation);
  });
}

export async function markLessonStartedInAssignmentCaches({
  assignmentId,
  startedAt,
}: {
  assignmentId: number;
  startedAt: string;
}): Promise<void> {
  await updateAssignmentCaches({
    assignmentId,
    mutate: (assignment) => {
      const effectiveStartedAt = assignment.data.started_at ?? startedAt;
      return {
        ...assignment,
        data: {
          ...assignment.data,
          started_at: effectiveStartedAt,
          srs_stage: Math.max(assignment.data.srs_stage ?? 0, 1),
          available_at: addHours(
            effectiveStartedAt,
            LESSON_FIRST_REVIEW_INTERVAL_HOURS
          ),
        },
      };
    },
  });
}

export async function markReviewSubmittedInAssignmentCaches({
  assignmentId,
  subjectLevel,
  meaningIncorrectCount,
  readingIncorrectCount,
  completedAt,
  currentSrsStage,
  endingSrsStage,
  nextReviewAt,
}: {
  assignmentId: number;
  subjectLevel?: number;
  meaningIncorrectCount: number;
  readingIncorrectCount: number;
  completedAt: string;
  currentSrsStage?: number;
  endingSrsStage?: number;
  nextReviewAt?: string | null;
}): Promise<void> {
  await updateAssignmentCaches({
    assignmentId,
    mutate: (assignment) => {
      const endingStage =
        endingSrsStage ??
        predictedReviewStage(
          currentSrsStage ?? assignment.data.srs_stage ?? 1,
          meaningIncorrectCount,
          readingIncorrectCount
        );
      const resolvedNextReviewAt =
        nextReviewAt ?? getNextReviewAvailableAt(endingStage, completedAt, subjectLevel);

      return {
        ...assignment,
        data: {
          ...assignment.data,
          srs_stage: endingStage,
          available_at: resolvedNextReviewAt,
          passed_at:
            !assignment.data.passed_at && endingStage >= 5
              ? completedAt
              : assignment.data.passed_at,
          burned_at:
            !assignment.data.burned_at && endingStage >= 9
              ? completedAt
              : assignment.data.burned_at,
        },
      };
    },
  });
}
