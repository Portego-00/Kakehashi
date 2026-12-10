import { applyReviewExclusions } from "../../src/utils/loadReviewExclusions";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useIsFocused } from "expo-router/react-navigation";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import ReviewQuestionScreen from "../../src/components/ReviewQuestionScreen";
import ReviewResultsScreen from "../../src/components/ReviewResultsScreen";
import { useSession } from "../../src/contexts/AuthContext";
import { useDashboardData } from "../../src/hooks/useDashboardData";
import useBluetoothAudioKeepAlive from "../../src/hooks/useBluetoothAudioKeepAlive";
import { useAnkiReviewUndo } from "../../src/hooks/useAnkiReviewUndo";
import { useActivityTracking } from "../../src/hooks/useActivityTracking";
import {
  attemptPendingProgressSend,
  getPendingProgressAssignmentIds,
  getPendingProgressCounts,
  holdAnkiReview,
  queueProgress,
  syncPendingProgress,
} from "../../src/services/offlineStudyProgressService";
import { markReviewSubmittedInAssignmentCaches } from "../../src/services/studyProgressAssignmentCacheService";
import {
  ApiError,
  getAvailableReviews,
  getCachedAvailableReviews,
  getLiveAvailableReviews,
  getSubjects,
  getStudyMaterials,
  isAssignmentInReviewQueueState,
  isRateLimitError,
  isUnauthorizedError,
  Subject,
} from "../../src/utils/api";
import { errorService } from "../../src/services/errorService";
import {
  getAllSubjects,
  getStudyMaterialsFromPermanentCache,
} from "../../src/utils/cache";
import {
  buildReviewQuestionQueue,
  DEFAULT_MAX_QUESTION_GAP,
  generateReviewQuestions,
  rebuildReviewQueueAfterSkip,
  sortReviewItemsForQueue,
  type ReviewQueueQuestion,
} from "../../src/utils/reviewOrdering";
import { useAuthStore, useSettingsStore } from "../../src/utils/store";
import { useTheme } from "../../src/utils/theme";
import type { MixedReviewBridge } from "../../src/types/mixedReviews";
import { reorderPendingReviewSession } from "../../src/utils/review-session-ordering";
import { trimMixedWaniKaniQueue } from "../../src/utils/mixedReviews";
import { getEnabledReviewPreset } from "../../src/utils/review-presets";
import {
  createLearningPageSubjectMatcher,
  getLearningPage,
} from "../../src/utils/learningPages";

type ReviewSubject = Subject & {
  object: "radical" | "kanji" | "vocabulary" | "kana_vocabulary";
};

type ReviewStudyMaterials = {
  meaning_synonyms?: string[];
  meaning_note?: string;
  reading_note?: string;
};

// Define interface for review items
interface ReviewItem {
  id: number;
  assignmentId: number;
  subjectId: number;
  subject: ReviewSubject;
  meaningDone: boolean;
  readingDone: boolean;
  meaningIncorrect: number;
  readingIncorrect: number;
  submitted?: boolean; // Add this field to track submission status
  submissionFailed?: boolean; // Track if submission failed
  progressCounted?: boolean;
  meaningCorrectlyAnswered?: boolean;
  readingCorrectlyAnswered?: boolean;
  meaningIncorrectCounted?: boolean;
  readingIncorrectCounted?: boolean;
  srsStage?: number; // Add SRS stage for sorting
  availableAt?: string | null;
}

// Define interface for failed submission
interface FailedSubmission {
  assignmentId: number;
  subjectId?: number;
  meaningIncorrect: number;
  readingIncorrect: number;
  createdAt?: string | null;
  availableAt?: string | null;
  currentSrsStage?: number;
  retryCount: number;
  isPermissionError?: boolean; // Track if failure was due to missing permissions (401)
  statusCode?: number | null;
  failureReason?: string;
}

const REVIEW_PERMISSION_WARNING_TITLE = "Review Permission Required";
const REVIEW_PERMISSION_WARNING_MESSAGE =
  "Your API token does not have review write permission (reviews:create). Open WaniKani Personal Access Tokens, enable review write access, then log in again with the updated token.";

export default function ReviewScreen({ mixed }: { mixed?: MixedReviewBridge } = {}) {
  const { reviewPresetId, learningPageId } = useLocalSearchParams<{
    reviewPresetId?: string;
    learningPageId?: string;
  }>();
  const retainedMixedQuestionRef = useRef<React.ReactElement<{ reviewActive?: boolean }> | null>(null);
  const mixedRef = useRef(mixed);
  mixedRef.current = mixed;
  const [mixedLoadError, setMixedLoadError] = useState<string | null>(null);
  const [questionOccurrence, setQuestionOccurrence] = useState(0);
  const lastAdvancedItemIdRef = useRef<number | null>(null);
  const isFocused = useIsFocused();
  const { apiToken } = useAuthStore();
  const { isLoading: isAuthLoading } = useSession();
  const { theme } = useTheme();
  const { dashboardData, refreshLessonsAndReviews, refreshRecentMistakes } =
    useDashboardData();
  // Use a ref so loadReviews can read the latest dashboard data without
  // having it as a dependency (which would re-trigger the load effect).
  const dashboardDataRef = useRef(dashboardData);
  dashboardDataRef.current = dashboardData;
  // Track whether any reviews were submitted so we can refresh on unmount
  const hasSubmittedReviewsRef = useRef(false);
  // Guard to ensure end-of-session submission check runs only once
  const hasCheckedFinalSubmissionsRef = useRef(false);
  // Track async review submissions still in-flight when session ends
  const pendingSubmissionCountRef = useRef(0);
  const hasShownReviewPermissionWarningRef = useRef(false);
  const answerInFlightKeysRef = useRef(new Set<string>());
  const groupedMeaningResultRef = useRef(new Map<number, boolean>());
  const skippedItemIdsRef = useRef<number[]>([]);
  const wrapUpDeferredQuestionsRef = useRef<ReviewQueueQuestion[]>([]);
  const {
    ankiUndoEnabled,
    ankiCardMode,
    ankiGroupQuestions,
    ankiCardModeScope,
    reviewOrder: defaultReviewOrder,
    reviewTypeOrderEnabled,
    reviewTypeOrder,
    prioritizeCriticalItems,
    acceptUserSynonymsAsAnswers,
    backToBackQuestions,
    reviewQuestionOrderEnabled,
    meaningFirst,
    srsProgressionCardDisplayMode,
    backToBackImmediateRetryIncorrect,
    reviewBatchSizeEnabled: defaultReviewBatchSizeEnabled,
    reviewBatchSize: defaultReviewBatchSize,
    reviewPresetsEnabled,
    reviewPresets,
    learningPages,
    reviewWrapUpTargetSubjects,
    autoplayVocabularyAudio,
    showAnswerStopSubjectDetails,
    showVocabContextSentencesInReviews,
    allowMarkingCorrectAnswersWrong,
  } = useSettingsStore();
  // Capture the launch preset for this session; defaults remain independently editable.
  const [sessionPreset] = useState(() => mixed ? null : getEnabledReviewPreset({
    reviewBatchSizeEnabled: defaultReviewBatchSizeEnabled, reviewPresetsEnabled, reviewPresets,
  }, reviewPresetId));
  const [sessionLearningPage] = useState(() =>
    mixed ? null : getLearningPage(learningPages, learningPageId),
  );
  const getLearningPageMatcher = useCallback(
    () =>
      sessionLearningPage &&
      createLearningPageSubjectMatcher(
        sessionLearningPage.filter,
        dashboardDataRef.current.reviewStatistics,
      ),
    [sessionLearningPage],
  );
  const reviewOrder = sessionPreset?.reviewOrder ?? defaultReviewOrder;
  const reviewBatchSize = sessionPreset?.batchSize ?? defaultReviewBatchSize;
  const reviewBatchSizeEnabled = Boolean(sessionPreset) || defaultReviewBatchSizeEnabled;
  const shouldShowSrsProgression = srsProgressionCardDisplayMode !== "hidden";
  const effectiveAnkiGrouping =
    ankiCardMode && ankiGroupQuestions && ankiCardModeScope === "both";
  const preferredQuestionType: "meaning" | "reading" = meaningFirst
    ? "meaning"
    : "reading";
  const [isLoading, setIsLoading] = useState(true);
  const [reviewItems, setReviewItems] = useState<ReviewItem[]>([]); // Master queue
  const [activeQueue, setActiveQueue] = useState<ReviewQueueQuestion[]>([]); // Active queue
  const [currentQuestion, setCurrentQuestion] =
    useState<ReviewQueueQuestion | null>(null); // Currently displayed question
  const [masterQueue, setMasterQueue] = useState<ReviewQueueQuestion[]>([]); // Full queue of questions
  const [, setFailedSubmissions] = useState<FailedSubmission[]>([]);
  const [progress, setProgress] = useState({
    current: 0,
    total: 0,
    meaningCorrect: 0,
    readingCorrect: 0,
    totalItems: 0,
    answeredCount: 0,
    completedItems: 0,
    meaningAttempts: 0,
    readingAttempts: 0,
    correctAnswersCount: 0,
  });
  const [isFinished, setIsFinished] = useState(false);
  const [submittingResults, setSubmittingResults] = useState(false);
  const [pendingReviewCount, setPendingReviewCount] = useState(0);
  const [reviewPermissionWarning, setReviewPermissionWarning] = useState<
    string | null
  >(null);
  const [srsProgression, setSrsProgression] = useState<{
    newLevel: string;
    newStage: number;
    isCorrect: boolean;
    show: boolean;
    nextReviewInterval: string;
  } | null>(null);
  const reviewItemsRef = useRef(reviewItems);
  const activeQueueRef = useRef(activeQueue);
  const masterQueueRef = useRef(masterQueue);
  const currentQuestionRef = useRef(currentQuestion);
  const isFinishedRef = useRef(isFinished);
  const loadGenerationRef = useRef(0);
  const isMountedRef = useRef(true);

  reviewItemsRef.current = reviewItems;
  activeQueueRef.current = activeQueue;
  masterQueueRef.current = masterQueue;
  currentQuestionRef.current = currentQuestion;
  isFinishedRef.current = isFinished;

  // Wrap up mode state
  const [isWrapUpMode, setIsWrapUpMode] = useState(false);
  const isWrapUpModeRef = useRef(isWrapUpMode);
  isWrapUpModeRef.current = isWrapUpMode;
  const WRAP_UP_TARGET_SUBJECTS = Math.min(
    20,
    Math.max(5, reviewWrapUpTargetSubjects),
  );
  const REVIEW_MAX_QUESTION_GAP = Math.min(
    WRAP_UP_TARGET_SUBJECTS,
    DEFAULT_MAX_QUESTION_GAP,
  );

  const orderingKey = JSON.stringify({ reviewOrder, reviewTypeOrderEnabled, reviewTypeOrder, prioritizeCriticalItems, backToBackQuestions, reviewQuestionOrderEnabled, preferredQuestionType, effectiveAnkiGrouping });
  const undoEnabled = Boolean(ankiUndoEnabled && ankiCardMode && !mixed && apiToken);
  const ankiUndo = useAnkiReviewUndo(undoEnabled, isFocused, orderingKey + ankiCardModeScope, apiToken);
  const closeAnkiUndo = ankiUndo.close;
  // Remount the restored card so its reveal, previous answer and input guards reset.
  const [undoRevision, setUndoRevision] = useState(0);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      loadGenerationRef.current += 1;
    };
  }, []);

  // With "Allow Marking Correct Answers Wrong", the most recent correct answer
  // that completes an item is held here instead of being saved right away, so
  // it can still be marked wrong from the previous-answer card. It is saved as
  // soon as anything else happens: the next answer, a skip, leaving the
  // session, or the app going to the background.
  const deferredCompletionRef = useRef<{
    itemId: number;
    questionType: "meaning" | "reading";
    commit: () => Promise<void>;
  } | null>(null);
  const flushDeferredCompletion = useCallback((): Promise<void> => {
    const deferred = deferredCompletionRef.current;
    if (!deferred) return Promise.resolve();
    deferredCompletionRef.current = null;
    return deferred.commit();
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") void flushDeferredCompletion();
    });
    return () => {
      subscription.remove();
      void flushDeferredCompletion();
    };
  }, [flushDeferredCompletion]);

  useEffect(() => {
    if (isFinished) void flushDeferredCompletion();
  }, [isFinished, flushDeferredCompletion]);

  // Study materials for answer checking and embedded pause details.
  const [studyMaterialsMap, setStudyMaterialsMap] = useState<
    Map<number, ReviewStudyMaterials>
  >(new Map());
  const locallyModifiedStudyMaterialIdsRef = useRef(new Set<number>());

  const shouldKeepReviewAudioWarm =
    autoplayVocabularyAudio && !isLoading && !isFinished && isFocused && (!mixed || mixed.active);
  useBluetoothAudioKeepAlive(shouldKeepReviewAudioWarm, "Reviews");

  // Counts as review time from mount until the results screen, including time
  // on screens pushed on top (subject details, search) while the flow is open.
  useActivityTracking("reviews", { enabled: !isFinished && (!mixed || mixed.active) });

  const refreshPendingReviewCount = useCallback(async () => {
    if (!apiToken) {
      setPendingReviewCount(0);
      return;
    }

    try {
      const counts = await getPendingProgressCounts(apiToken);
      setPendingReviewCount(counts.review);
    } catch (error) {
      console.warn(
        "[Reviews] Failed to load pending review queue count:",
        error,
      );
    }
  }, [apiToken]);

  // Handler for when a synonym is added from the review screen
  const handleSynonymAdded = useCallback(
    (subjectId: number, newSynonyms: string[]) => {
      locallyModifiedStudyMaterialIdsRef.current.add(subjectId);
      setStudyMaterialsMap((prev) => {
        const updated = new Map(prev);
        updated.set(subjectId, {
          ...(updated.get(subjectId) || {}),
          meaning_synonyms: newSynonyms,
        });
        return updated;
      });
    },
    [],
  );

  const handleStudyMaterialNoteUpdated = useCallback(
    (subjectId: number, noteType: "meaning" | "reading", noteText: string) => {
      locallyModifiedStudyMaterialIdsRef.current.add(subjectId);
      setStudyMaterialsMap((prev) => {
        const updated = new Map(prev);
        updated.set(subjectId, {
          ...(updated.get(subjectId) || {}),
          [noteType === "meaning" ? "meaning_note" : "reading_note"]: noteText,
        });
        return updated;
      });
    },
    [],
  );

  // Active queue settings
  const ACTIVE_QUEUE_SIZE = 10; // Number of questions to keep in active queue
  const REFILL_THRESHOLD = 3; // Refill active queue when it has this many items left

  const resolveProgressCreatedAt = useCallback(
    (
      availableAt: string | null | undefined,
      fallbackCreatedAt?: string | null,
    ): string | null => {
      const now = new Date();
      const baseDate =
        fallbackCreatedAt && !Number.isNaN(Date.parse(fallbackCreatedAt))
          ? new Date(fallbackCreatedAt)
          : now;
      const availableAtMs = availableAt ? Date.parse(availableAt) : NaN;

      // Match Tsurukame semantics: only include created_at when completion is
      // strictly after assignment.available_at.
      if (
        Number.isFinite(availableAtMs) &&
        baseDate.getTime() <= availableAtMs
      ) {
        return null;
      }

      return baseDate.toISOString();
    },
    [],
  );

  // Helper function to get remaining subjects count
  const getRemainingSubjectsCount = useCallback(() => {
    const allRemainingQuestions = [...activeQueue, ...masterQueue];
    const uniqueSubjectIds = new Set(
      allRemainingQuestions.map((q) => q.itemId),
    );
    return uniqueSubjectIds.size;
  }, [activeQueue, masterQueue]);

  // Check if wrap up is available (more than target subjects remaining)
  const isWrapUpAvailable =
    getRemainingSubjectsCount() > WRAP_UP_TARGET_SUBJECTS;

  // Helper function to get SRS level name
  const getSRSLevelName = (stage: number): string => {
    switch (stage) {
      case 1:
        return "Apprentice I";
      case 2:
        return "Apprentice II";
      case 3:
        return "Apprentice III";
      case 4:
        return "Apprentice IV";
      case 5:
        return "Guru I";
      case 6:
        return "Guru II";
      case 7:
        return "Master";
      case 8:
        return "Enlightened";
      case 9:
        return "Burned";
      default:
        return "Apprentice I";
    }
  };

  // SRS stage intervals in hours (WaniKani's default intervals)
  const SRS_INTERVALS_HOURS: Record<number, number> = {
    1: 4, // 4 hours
    2: 8, // 8 hours
    3: 23, // ~1 day
    4: 47, // ~2 days
    5: 167, // ~1 week
    6: 335, // ~2 weeks
    7: 719, // ~1 month
    8: 2879, // ~4 months
    9: 0, // Burned - no more reviews
  };

  // Format interval for display (fallback when API response unavailable)
  const formatSRSInterval = (stage: number): string => {
    if (stage >= 9) return "Burned!";
    const hours = SRS_INTERVALS_HOURS[stage] || 4;

    if (hours < 24) {
      return `${hours}h`;
    } else if (hours < 168) {
      const days = Math.round(hours / 24);
      return days === 1 ? "1 day" : `${days} days`;
    } else if (hours < 720) {
      const weeks = Math.round(hours / 168);
      return weeks === 1 ? "1 week" : `${weeks} weeks`;
    } else {
      const months = Math.round(hours / 720);
      return months === 1 ? "1 month" : `${months} months`;
    }
  };

  // Format next review time from API response's available_at timestamp
  const formatNextReviewTime = (
    availableAt: string | null,
    srsStage: number,
  ): string => {
    // If burned, no more reviews
    if (srsStage >= 9) return "Burned!";

    // If no available_at, fall back to interval-based display
    if (!availableAt) return formatSRSInterval(srsStage);

    const reviewDate = new Date(availableAt);
    const now = new Date();
    const diffMs = reviewDate.getTime() - now.getTime();

    // If in the past or very soon, it's available now
    if (diffMs <= 5 * 60 * 1000) return "Now";

    const diffHours = diffMs / (1000 * 60 * 60);

    if (diffHours < 1) {
      const minutes = Math.ceil(diffMs / (1000 * 60));
      return `${minutes}m`;
    } else if (diffHours < 24) {
      const hours = Math.round(diffHours);
      return `${hours}h`;
    } else if (diffHours < 168) {
      const days = Math.round(diffHours / 24);
      return days === 1 ? "1 day" : `${days} days`;
    } else if (diffHours < 720) {
      const weeks = Math.round(diffHours / 168);
      return weeks === 1 ? "1 week" : `${weeks} weeks`;
    } else {
      const months = Math.round(diffHours / 720);
      return months === 1 ? "1 month" : `${months} months`;
    }
  };

  // Helper function to calculate SRS progression using WaniKani's algorithm
  const calculateSRSProgression = (
    currentStage: number,
    meaningIncorrect: number,
    readingIncorrect: number,
    isRadical: boolean,
    isVocabWithoutReading: boolean,
  ): { newStage: number; isCorrect: boolean; nextReviewInterval: string } => {
    // Count incorrect adjustment count (number of question types with at least 1 wrong)
    // For radicals and kana vocab, only meaning matters
    const meaningWrong = meaningIncorrect > 0 ? 1 : 0;
    const readingWrong =
      !isRadical && !isVocabWithoutReading && readingIncorrect > 0 ? 1 : 0;
    const incorrectAdjustmentCount = meaningWrong + readingWrong;

    if (incorrectAdjustmentCount === 0) {
      // All correct - level up by 1 (max 9)
      const newStage = Math.min(currentStage + 1, 9);
      return {
        newStage,
        isCorrect: true,
        nextReviewInterval: formatSRSInterval(newStage),
      };
    } else {
      // WaniKani's penalty formula:
      // new_srs_stage = current_srs_stage - (incorrect_adjustment_count / 2) - ceil(current_srs_stage / 2)
      // But we simplify: for most cases, any wrong answer drops the stage
      // The actual formula penalizes higher stages more severely
      const penalty =
        Math.floor(incorrectAdjustmentCount / 2) + Math.ceil(currentStage / 2);
      const newStage = Math.max(currentStage - penalty, 1);

      return {
        newStage,
        isCorrect: false,
        nextReviewInterval: formatSRSInterval(newStage),
      };
    }
  };

  const reconcileLiveReviewAssignments = useCallback(
    async (loadGeneration: number, userLevel: number) => {
      if (!apiToken) {
        return;
      }

      try {
        const assignmentsResponse = await getLiveAvailableReviews(apiToken);
        const pendingProgressAssignmentIds =
          await getPendingProgressAssignmentIds(apiToken).catch(() => ({
            lesson: new Set<number>(),
            review: new Set<number>(),
          }));

        if (
          !isMountedRef.current ||
          loadGenerationRef.current !== loadGeneration ||
          isFinishedRef.current
        ) {
          return;
        }

        const nowMs = Date.now();
        const eligibleAssignments = await applyReviewExclusions(apiToken, assignmentsResponse.data, true);
        const liveAssignments = eligibleAssignments.filter(
          (assignment: any) => {
            const assignmentData = assignment?.data;
            if (!isAssignmentInReviewQueueState(assignmentData)) {
              return false;
            }

            const availableAtMs = Date.parse(assignmentData.available_at);
            return (
              Number.isFinite(availableAtMs) &&
              availableAtMs <= nowMs &&
              !pendingProgressAssignmentIds.review.has(assignment.id)
            );
          },
        );

        const subjectMap = new Map<number, Subject>();
        (dashboardDataRef.current.subjects || []).forEach(
          (subject: Subject) => {
            subjectMap.set(subject.id, subject);
          },
        );
        reviewItemsRef.current.forEach((item) => {
          subjectMap.set(item.subjectId, item.subject);
        });

        const missingSubjectIds = [
          ...new Set(
            liveAssignments
              .map((assignment: any) => assignment?.data?.subject_id)
              .filter(
                (subjectId: unknown): subjectId is number =>
                  typeof subjectId === "number" && !subjectMap.has(subjectId),
              ),
          ),
        ];

        if (missingSubjectIds.length > 0) {
          const SUBJECT_RECOVERY_BATCH_SIZE = 500;
          try {
            for (
              let startIndex = 0;
              startIndex < missingSubjectIds.length;
              startIndex += SUBJECT_RECOVERY_BATCH_SIZE
            ) {
              const subjectsResponse = await getSubjects(apiToken, {
                ids: missingSubjectIds.slice(
                  startIndex,
                  startIndex + SUBJECT_RECOVERY_BATCH_SIZE,
                ),
              });
              subjectsResponse.data.forEach((subject) => {
                subjectMap.set(subject.id, subject);
              });
            }
          } catch (error) {
            console.warn(
              "[Reviews] Could not load subjects added during live reconciliation:",
              error,
            );
          }
        }

        if (
          !isMountedRef.current ||
          loadGenerationRef.current !== loadGeneration ||
          isFinishedRef.current
        ) {
          return;
        }

        const liveItems = liveAssignments.flatMap((assignment: any) => {
          const subject = subjectMap.get(assignment.data.subject_id);
          if (!subject) {
            return [];
          }

          return [
            {
              id: assignment.id,
              assignmentId: assignment.id,
              subjectId: assignment.data.subject_id,
              subject: subject as ReviewSubject,
              meaningDone: false,
              readingDone: false,
              meaningIncorrect: 0,
              readingIncorrect: 0,
              submitted: false,
              progressCounted: false,
              meaningCorrectlyAnswered: false,
              readingCorrectlyAnswered: false,
              meaningIncorrectCounted: false,
              readingIncorrectCounted: false,
              srsStage: assignment.data.srs_stage,
              availableAt: assignment.data.available_at,
            } satisfies ReviewItem,
          ];
        });

        const matchesLearningPage = getLearningPageMatcher();
        const pageLiveItems = matchesLearningPage
          ? liveItems.filter((item: ReviewItem) =>
              matchesLearningPage(item.subject, item.srsStage),
            )
          : liveItems;

        const sortedLiveItems = sortReviewItemsForQueue(pageLiveItems, {
          reviewOrder,
          reviewTypeOrderEnabled,
          reviewTypeOrder,
          prioritizeCriticalItems,
          userLevel,
        });
        const existingItemIdsAtMaterialLoad = new Set(
          reviewItemsRef.current.map((item) => item.id),
        );
        const addedItems = sortedLiveItems.filter(
          (item) => !existingItemIdsAtMaterialLoad.has(item.id),
        );
        const addedSubjectIds = [
          ...new Set(addedItems.map((item) => item.subjectId)),
        ];
        const blockedAddedItemIds = new Set<number>();

        if (
          addedSubjectIds.length > 0 &&
          (acceptUserSynonymsAsAnswers || showAnswerStopSubjectDetails)
        ) {
          const loadAddedStudyMaterials = async (): Promise<boolean> => {
            try {
              const studyMaterialsResponse = await getStudyMaterials(
                apiToken,
                { subject_ids: addedSubjectIds },
                acceptUserSynonymsAsAnswers ? { skipCache: true } : undefined,
              );
              if (
                !isMountedRef.current ||
                loadGenerationRef.current !== loadGeneration
              ) {
                return false;
              }
              setStudyMaterialsMap((currentMaterials) => {
                const nextMaterials = new Map(currentMaterials);
                studyMaterialsResponse.data.forEach((material: any) => {
                  if (material.data?.subject_id) {
                    if (
                      locallyModifiedStudyMaterialIdsRef.current.has(
                        material.data.subject_id,
                      )
                    ) {
                      return;
                    }
                    nextMaterials.set(material.data.subject_id, {
                      meaning_synonyms: material.data.meaning_synonyms || [],
                      meaning_note: material.data.meaning_note || "",
                      reading_note: material.data.reading_note || "",
                    });
                  }
                });
                return nextMaterials;
              });
              return true;
            } catch (error) {
              console.warn(
                "[Reviews] Could not load study materials added during live reconciliation:",
                error,
              );
              return false;
            }
          };

          if (acceptUserSynonymsAsAnswers) {
            // Do not make newly discovered questions answerable until every
            // requested subject has either fresh or explicitly cached material.
            // Otherwise a valid user synonym could be graded as incorrect.
            if (!(await loadAddedStudyMaterials())) {
              addedItems.forEach((item) => blockedAddedItemIds.add(item.id));
            }
          } else {
            void loadAddedStudyMaterials();
          }
        }

        if (
          !isMountedRef.current ||
          loadGenerationRef.current !== loadGeneration ||
          isFinishedRef.current
        ) {
          return;
        }

        // Read session state only after the last awaited preparation step. An
        // answer may have completed while a newly referenced subject or its
        // answer-checking material was loading.
        const currentItems = reviewItemsRef.current;
        const currentQuestion = currentQuestionRef.current;
        const protectedIds = new Set<number>();

        currentItems.forEach((item) => {
          const hasLocalProgress =
            item.meaningDone ||
            item.readingDone ||
            item.meaningIncorrect > 0 ||
            item.readingIncorrect > 0 ||
            item.submitted === true ||
            item.progressCounted === true ||
            item.submissionFailed === true ||
            answerInFlightKeysRef.current.has(`${item.id}:meaning`) ||
            answerInFlightKeysRef.current.has(`${item.id}:reading`);

          if (hasLocalProgress) {
            protectedIds.add(item.id);
          }
        });

        const liveItemById = new Map(liveItems.map((item) => [item.id, item]));
        const desiredIds = new Set(protectedIds);
        // Keep the selected batch stable while it is being shown. Sorting the
        // live pool randomizes ties again, so applying the cap to that new order
        // could replace an eligible question before the user answers it.
        currentItems.forEach((item) => {
          if (liveItemById.has(item.id)) {
            desiredIds.add(item.id);
          }
        });

        for (const item of sortedLiveItems) {
          if (blockedAddedItemIds.has(item.id)) {
            continue;
          }
          if (reviewBatchSizeEnabled && desiredIds.size >= reviewBatchSize) {
            break;
          }
          desiredIds.add(item.id);
        }

        const nextItems = currentItems
          .filter((item) => desiredIds.has(item.id))
          .map((item) => {
            const liveItem = liveItemById.get(item.id);
            return liveItem
              ? {
                  ...item,
                  assignmentId: liveItem.assignmentId,
                  subjectId: liveItem.subjectId,
                  subject: liveItem.subject,
                  srsStage: liveItem.srsStage,
                  availableAt: liveItem.availableAt,
                }
              : item;
          });
        const trackedIds = new Set(nextItems.map((item) => item.id));
        sortedLiveItems.forEach((item) => {
          if (desiredIds.has(item.id) && !trackedIds.has(item.id)) {
            nextItems.push(item);
            trackedIds.add(item.id);
          }
        });

        const nextItemById = new Map(nextItems.map((item) => [item.id, item]));
        const canStillAsk = (question: ReviewQueueQuestion) => {
          const item = nextItemById.get(question.itemId);
          if (!item) {
            return false;
          }

          const isCurrentQuestionAwaitingPersistence =
            currentQuestion?.itemId === question.itemId &&
            currentQuestion.type === question.type &&
            (answerInFlightKeysRef.current.has(`${question.itemId}:meaning`) ||
              answerInFlightKeysRef.current.has(`${question.itemId}:reading`));
          if (isCurrentQuestionAwaitingPersistence) {
            return true;
          }

          if (item.submitted || item.progressCounted) {
            return false;
          }
          return question.type === "meaning"
            ? !item.meaningDone
            : !item.readingDone;
        };
        const existingQueue = [
          ...activeQueueRef.current,
          ...masterQueueRef.current,
        ].filter(canStillAsk);
        const deferredQueue =
          wrapUpDeferredQuestionsRef.current.filter(canStillAsk);
        const queuedKeys = new Set(
          [...existingQueue, ...deferredQueue].map(
            (question) => `${question.itemId}:${question.type}`,
          ),
        );
        const useBackToBack = backToBackQuestions && !effectiveAnkiGrouping;
        const missingQuestions = buildReviewQuestionQueue(nextItems, {
          groupQuestions: effectiveAnkiGrouping,
          backToBack: useBackToBack,
          questionTypeOrderEnabled: reviewQuestionOrderEnabled,
          questionTypeOrder: preferredQuestionType,
          maxQuestionGap: REVIEW_MAX_QUESTION_GAP,
        }).filter((question) => {
          const key = `${question.itemId}:${question.type}`;
          return canStillAsk(question) && !queuedKeys.has(key);
        });

        let nextQueue = existingQueue;
        if (isWrapUpModeRef.current) {
          wrapUpDeferredQuestionsRef.current = [
            ...deferredQueue,
            ...missingQuestions,
          ];
        } else {
          nextQueue = [...nextQueue, ...missingQuestions];
          wrapUpDeferredQuestionsRef.current = deferredQueue;
        }

        if (
          currentQuestion &&
          canStillAsk(currentQuestion) &&
          nextQueue[0]?.itemId !== currentQuestion.itemId
        ) {
          nextQueue = [
            currentQuestion,
            ...nextQueue.filter(
              (question) =>
                question.itemId !== currentQuestion.itemId ||
                question.type !== currentQuestion.type,
            ),
          ];
        }

        const nextActiveQueue = nextQueue.slice(0, ACTIVE_QUEUE_SIZE);
        const nextMasterQueue = nextQueue.slice(ACTIVE_QUEUE_SIZE);
        const nextCurrentQuestion = nextActiveQueue[0] ?? null;

        reviewItemsRef.current = nextItems;
        activeQueueRef.current = nextActiveQueue;
        masterQueueRef.current = nextMasterQueue;
        currentQuestionRef.current = nextCurrentQuestion;
        setReviewItems(nextItems);
        setActiveQueue(nextActiveQueue);
        setMasterQueue(nextMasterQueue);
        setCurrentQuestion(nextCurrentQuestion);
        setProgress((previousProgress) => ({
          ...previousProgress,
          totalItems: nextItems.length,
          total: effectiveAnkiGrouping
            ? nextItems.length
            : generateReviewQuestions(nextItems, {
                groupQuestions: false,
              }).length / 2,
        }));

        if (nextCurrentQuestion) {
          isFinishedRef.current = false;
          setIsFinished(false);
        }

        console.log(
          `[Reviews] Reconciled cached queue with ${liveItems.length} live reviews`,
        );
      } catch (error) {
        // Cached reviews remain fully usable when the live check times out or the
        // device is offline. A future dashboard refresh will reconcile again.
        console.warn(
          "[Reviews] Live assignment reconciliation unavailable; continuing with cached reviews:",
          error,
        );
      }
    },
    [
      REVIEW_MAX_QUESTION_GAP,
      acceptUserSynonymsAsAnswers,
      apiToken,
      backToBackQuestions,
      effectiveAnkiGrouping,
      preferredQuestionType,
      prioritizeCriticalItems,
      reviewBatchSize,
      reviewBatchSizeEnabled,
      reviewOrder,
      reviewQuestionOrderEnabled,
      reviewTypeOrder,
      reviewTypeOrderEnabled,
      showAnswerStopSubjectDetails,
      getLearningPageMatcher,
    ],
  );

  // Load reviews when the component mounts. Cached assignments make the first
  // question available immediately; a live request then reconciles stale and new
  // queue entries without replacing work the user has already started.
  const loadReviews = useCallback(async () => {
    if (isAuthLoading) {
      return;
    }

    if (!apiToken) {
      if (mixedRef.current) setMixedLoadError("Sign in to WaniKani to start mixed reviews.");
      setIsLoading(false);
      return;
    }

    const loadGeneration = loadGenerationRef.current + 1;
    loadGenerationRef.current = loadGeneration;

    try {
      setIsLoading(true);
      setMixedLoadError(null);
      hasCheckedFinalSubmissionsRef.current = false;
      pendingSubmissionCountRef.current = 0;
      hasShownReviewPermissionWarningRef.current = false;
      skippedItemIdsRef.current = [];
      wrapUpDeferredQuestionsRef.current = [];
      setIsWrapUpMode(false);
      setFailedSubmissions([]);
      setSubmittingResults(false);
      setReviewPermissionWarning(null);
      setStudyMaterialsMap(new Map());
      locallyModifiedStudyMaterialIdsRef.current.clear();

      const now = new Date();
      // Snapshot dashboard data before doing any network work. A cached queue is
      // immediately usable offline and avoids gating study on a connectivity check.
      const cachedDashboard = dashboardDataRef.current;
      const userLevel = cachedDashboard.currentLevel || 1;
      const dashboardAssignments = cachedDashboard.assignments || [];
      let cachedAvailableReviews = dashboardAssignments.filter(
        (assignment: any) => {
          const assignmentData = assignment?.data;
          if (!isAssignmentInReviewQueueState(assignmentData)) {
            return false;
          }

          const availableAtMs = Date.parse(assignmentData.available_at);
          if (Number.isNaN(availableAtMs)) {
            return false;
          }

          return availableAtMs <= now.getTime();
        },
      );

      // Dashboard inflation can lag behind navigation on a cold launch. Read the
      // durable assignment snapshot before asking WaniKani so those reviews can
      // start through the same immediate-local/background-reconciliation path.
      if (
        cachedAvailableReviews.length === 0 &&
        dashboardAssignments.length === 0
      ) {
        const persistedReviews = await getCachedAvailableReviews();
        if (persistedReviews?.data.length) {
          cachedAvailableReviews = persistedReviews.data;
          console.log(
            `[Reviews] Recovered ${cachedAvailableReviews.length} reviews from the local assignment snapshot`,
          );
        }
      }

      const cachedReviewCount = cachedAvailableReviews.length;
      let availableReviewAssignments: any[];
      let currentReviewCount = cachedReviewCount;
      let fetchedAssignments = false;

      if (cachedReviewCount > 0) {
        console.log(
          `[Reviews] Starting immediately with ${cachedReviewCount} cached reviews`,
        );
        availableReviewAssignments = cachedAvailableReviews;
      } else {
        // With no dashboard queue, make one assignment request. Its fallback
        // reads local storage directly after the request deadline instead of
        // retrying the same endpoint through a separate count request.
        console.log("[Reviews] No cached reviews, checking WaniKani...");
        const assignmentsResponse = await getAvailableReviews(apiToken);
        availableReviewAssignments = assignmentsResponse.data;
        currentReviewCount = availableReviewAssignments.length;
        fetchedAssignments = true;
        console.log(
          `[Reviews] Fetched ${availableReviewAssignments.length} fresh assignments`,
        );
      }

      // Defensive normalization: keep queue eligibility aligned with local
      // review-state logic even if API-side filters evolve.
      availableReviewAssignments = availableReviewAssignments.filter(
        (assignment: any) => {
          const assignmentData = assignment?.data;
          if (!isAssignmentInReviewQueueState(assignmentData)) {
            return false;
          }

          const availableAtMs = Date.parse(assignmentData.available_at);
          return (
            Number.isFinite(availableAtMs) && availableAtMs <= now.getTime()
          );
        },
      );
      const pendingProgressAssignmentIds =
        await getPendingProgressAssignmentIds(apiToken).catch(() => ({
          lesson: new Set<number>(),
          review: new Set<number>(),
        }));
      availableReviewAssignments = availableReviewAssignments.filter(
        (assignment: any) =>
          !pendingProgressAssignmentIds.review.has(assignment.id),
      );

      if (
        availableReviewAssignments.length === 0 &&
        cachedReviewCount > 0 &&
        !fetchedAssignments
      ) {
        // The cached rows may all be completions waiting to upload. Ask the live
        // API for assignments that the dashboard cache does not know about yet.
        console.log(
          "[Reviews] Cached reviews are already pending delivery, checking WaniKani for additional reviews...",
        );
        try {
          const assignmentsResponse = await getLiveAvailableReviews(apiToken);
          currentReviewCount = assignmentsResponse.data.length;
          availableReviewAssignments = assignmentsResponse.data.filter(
            (assignment: any) => {
              const assignmentData = assignment?.data;
              if (!isAssignmentInReviewQueueState(assignmentData)) {
                return false;
              }

              const availableAtMs = Date.parse(assignmentData.available_at);
              return (
                Number.isFinite(availableAtMs) &&
                availableAtMs <= now.getTime() &&
                !pendingProgressAssignmentIds.review.has(assignment.id)
              );
            },
          );
          fetchedAssignments = true;
        } catch (error) {
          // Every locally known review is already durable and awaiting
          // delivery. Being offline does not make that valid state a load
          // error; there is simply no additional usable review queue.
          console.warn(
            "[Reviews] Could not check for reviews beyond the pending offline queue:",
            error,
          );
          availableReviewAssignments = [];
        }
      }

      availableReviewAssignments = await applyReviewExclusions(apiToken, availableReviewAssignments);
      currentReviewCount = availableReviewAssignments.length;

      if (availableReviewAssignments.length === 0) {
        if (mixedRef.current) {
          setIsFinished(true);
          setCurrentQuestion(null);
          return;
        }
        Alert.alert(
          "No Reviews Available",
          "You don't have any reviews available right now.",
          [{ text: "OK", onPress: () => router.back() }],
        );
        return;
      }

      // Step 4: Use cached subjects (subjects rarely change, safe to cache)
      // Create a map of subjects from cached dashboard data for quick lookup
      let subjectsList: Subject[] = cachedDashboard.subjects || [];

      // If dashboard state has no subjects (race condition: cache was minified
      // and inflation/refresh hasn't completed yet), fall back to permanent storage
      if (subjectsList.length === 0) {
        console.log(
          "[Reviews] Dashboard subjects empty, loading from permanent cache...",
        );
        subjectsList = await getAllSubjects();
        console.log(
          `[Reviews] Loaded ${subjectsList.length} subjects from permanent cache`,
        );
      }

      // If permanent cache is also empty (fresh install, cache cleared),
      // fetch the specific subjects we need from the API
      if (subjectsList.length === 0) {
        console.log(
          "[Reviews] Permanent cache also empty, fetching subjects from API...",
        );
        const neededIds = availableReviewAssignments.map(
          (a: any) => a.data.subject_id,
        );
        const response = await getSubjects(apiToken, { ids: neededIds });
        subjectsList = response.data;
        console.log(
          `[Reviews] Fetched ${subjectsList.length} subjects from API`,
        );
      }

      const subjectMap = new Map<number, Subject>(
        subjectsList.map((s: Subject) => [s.id, s]),
      );

      // If assignments reference subject IDs that are missing locally (e.g. newly
      // added WaniKani content before the next full subject-cache refresh),
      // recover by fetching only those IDs.
      const missingSubjectIds = [
        ...new Set(
          availableReviewAssignments
            .map((assignment: any) => assignment?.data?.subject_id)
            .filter(
              (subjectId: unknown): subjectId is number =>
                typeof subjectId === "number" && !subjectMap.has(subjectId),
            ),
        ),
      ];

      if (missingSubjectIds.length > 0) {
        console.warn(
          `[Reviews] ${missingSubjectIds.length} assignment subjects missing from local cache, fetching missing IDs from API...`,
        );

        const SUBJECT_RECOVERY_BATCH_SIZE = 500;

        try {
          for (
            let startIndex = 0;
            startIndex < missingSubjectIds.length;
            startIndex += SUBJECT_RECOVERY_BATCH_SIZE
          ) {
            const subjectIdBatch = missingSubjectIds.slice(
              startIndex,
              startIndex + SUBJECT_RECOVERY_BATCH_SIZE,
            );
            if (subjectIdBatch.length === 0) {
              continue;
            }

            const subjectsResponse = await getSubjects(apiToken, {
              ids: subjectIdBatch,
            });

            subjectsResponse.data.forEach((subject) => {
              subjectMap.set(subject.id, subject);
            });
          }

          const unresolvedSubjectIds = missingSubjectIds.filter(
            (subjectId) => !subjectMap.has(subjectId),
          );

          if (unresolvedSubjectIds.length > 0) {
            console.warn(
              `[Reviews] Failed to recover ${unresolvedSubjectIds.length} missing subjects after API fetch`,
            );
          } else {
            console.log(
              `[Reviews] Recovered ${missingSubjectIds.length} missing subjects from API`,
            );
          }
        } catch (missingSubjectFetchError) {
          console.warn(
            "[Reviews] Failed to fetch missing subjects from API, continuing with cached subset:",
            missingSubjectFetchError,
          );
        }
      }

      const matchesLearningPage = getLearningPageMatcher();
      if (matchesLearningPage) {
        availableReviewAssignments = availableReviewAssignments.filter(
          (assignment: any) =>
            matchesLearningPage(
              subjectMap.get(assignment.data.subject_id),
              assignment.data.srs_stage,
            ),
        );

        if (availableReviewAssignments.length === 0) {
          Alert.alert(
            "No Reviews Available",
            `You don't have any reviews available on “${sessionLearningPage?.name}” right now.`,
            [{ text: "OK", onPress: () => router.back() }],
          );
          return;
        }
      }

      // Extract subject IDs for study materials
      const subjectIds = availableReviewAssignments.map(
        (assignment: any) => assignment.data.subject_id,
      );

      // Fetch study materials when answer checking or embedded pause details need them.
      if (acceptUserSynonymsAsAnswers || showAnswerStopSubjectDetails) {
        const mapStudyMaterials = (materials: any[]) => {
          const materialsMap = new Map<number, ReviewStudyMaterials>();
          materials.forEach((material: any) => {
            if (material.data?.subject_id) {
              materialsMap.set(material.data.subject_id, {
                meaning_synonyms: material.data.meaning_synonyms || [],
                meaning_note: material.data.meaning_note || "",
                reading_note: material.data.reading_note || "",
              });
            }
          });
          return materialsMap;
        };

        const loadFreshStudyMaterials = async (
          reportRequiredFailure: boolean,
        ) => {
          try {
            const studyMaterialsResponse = await getStudyMaterials(
              apiToken,
              { subject_ids: subjectIds },
              acceptUserSynonymsAsAnswers ? { skipCache: true } : undefined,
            );

            if (
              !isMountedRef.current ||
              loadGenerationRef.current !== loadGeneration
            ) {
              return;
            }

            const materialsMap = mapStudyMaterials(
              studyMaterialsResponse?.data ?? [],
            );
            setStudyMaterialsMap((currentMaterials) => {
              const mergedMaterials = new Map(currentMaterials);
              const refreshedSubjectIds = new Set(subjectIds);

              // Clear only the subjects covered by this request. A live queue
              // reconciliation may have added other subjects and loaded their
              // materials while this request was still in flight.
              refreshedSubjectIds.forEach((subjectId) => {
                if (
                  !locallyModifiedStudyMaterialIdsRef.current.has(subjectId)
                ) {
                  mergedMaterials.delete(subjectId);
                }
              });

              materialsMap.forEach((material, subjectId) => {
                if (
                  refreshedSubjectIds.has(subjectId) &&
                  !locallyModifiedStudyMaterialIdsRef.current.has(subjectId)
                ) {
                  mergedMaterials.set(subjectId, material);
                }
              });
              return mergedMaterials;
            });
            console.log(
              `[Study Materials] Loaded study materials for ${materialsMap.size} subjects`,
            );
          } catch (error) {
            console.warn(
              "[Study Materials] Failed to load study materials:",
              error,
            );
            if (
              !isMountedRef.current ||
              loadGenerationRef.current !== loadGeneration
            ) {
              return;
            }

            if (acceptUserSynonymsAsAnswers && reportRequiredFailure) {
              const studyMaterialsError =
                error instanceof Error ? error : new Error(String(error));
              void errorService.logError(studyMaterialsError, {
                extra: {
                  context: "reviews_load",
                  step: "load_study_materials",
                  subjectCount: subjectIds.length,
                  errorName: studyMaterialsError.name,
                  errorMessage: studyMaterialsError.message,
                },
              });
              Alert.alert(
                "User Synonyms Unavailable",
                "Your reviews will continue, but user synonyms could not be loaded and will not be accepted in this session. Reopen reviews to try loading them again.",
              );
            }
            // Notes/details can gracefully degrade when they are the only consumer.
          }
        };

        if (cachedReviewCount > 0 && !fetchedAssignments) {
          // The permanent cache records explicit misses, so a non-null result
          // proves every requested subject is covered. Only then can the queue
          // become answerable while freshness is checked in the background.
          const cachedStudyMaterials =
            await getStudyMaterialsFromPermanentCache(subjectIds).catch(
              () => null,
            );
          if (cachedStudyMaterials !== null) {
            const materialsMap = mapStudyMaterials(cachedStudyMaterials);
            setStudyMaterialsMap(materialsMap);
            void loadFreshStudyMaterials(false);
          } else {
            await loadFreshStudyMaterials(true);
          }
        } else {
          await loadFreshStudyMaterials(true);
        }
      }

      // Create review items by combining assignment and subject data
      const items: ReviewItem[] = [];
      let missingSubjectCount = 0;

      availableReviewAssignments.forEach((assignment: any) => {
        const subject = subjectMap.get(assignment.data.subject_id);

        if (!subject) {
          // Subject not in cache - this shouldn't happen often
          missingSubjectCount++;
          console.warn(
            `[Reviews] Subject ${assignment.data.subject_id} not in cache for assignment ${assignment.id}`,
          );
          return;
        }

        items.push({
          id: assignment.id,
          assignmentId: assignment.id,
          subjectId: assignment.data.subject_id,
          subject: subject as ReviewSubject,
          meaningDone: false,
          readingDone: false,
          meaningIncorrect: 0,
          readingIncorrect: 0,
          submitted: false,
          progressCounted: false,
          meaningCorrectlyAnswered: false,
          readingCorrectlyAnswered: false,
          meaningIncorrectCounted: false,
          readingIncorrectCounted: false,
          srsStage: assignment.data.srs_stage,
          availableAt: assignment.data.available_at,
        });
      });

      if (missingSubjectCount > 0) {
        console.warn(
          `[Reviews] ${missingSubjectCount} subjects were missing from cache`,
        );
      }

      if (items.length === 0) {
        if (mixedRef.current) {
          setMixedLoadError("WaniKani review subjects could not be loaded. Please try again.");
          return;
        }
        const prepError = new Error(
          "Failed to prepare review items: all subjects missing from cache",
        );
        errorService.logError(prepError, {
          extra: {
            context: "reviews_load",
            step: "prepare_items",
            missingSubjectCount,
            availableAssignments: availableReviewAssignments.length,
            cachedSubjectsCount: subjectMap.size,
            currentReviewCount,
            userLevel,
          },
        });
        Alert.alert("Error", "Failed to prepare review items.", [
          { text: "OK", onPress: () => router.back() },
        ]);
        return;
      }

      console.log(
        `[Reviews] Prepared ${items.length} review items (${fetchedAssignments ? "network assignments" : "local assignments"}${acceptUserSynonymsAsAnswers || showAnswerStopSubjectDetails ? " + study materials" : ""})`,
      );

      // Sort items using the selected review-order strategy.
      const sortedItems = sortReviewItemsForQueue(items, {
        reviewOrder,
        reviewTypeOrderEnabled,
        reviewTypeOrder,
        prioritizeCriticalItems,
        userLevel,
      });

      // Apply review batch size cap if enabled.
      const cappedItems = reviewBatchSizeEnabled
        ? sortedItems.slice(0, reviewBatchSize)
        : sortedItems;

      if (reviewBatchSizeEnabled && sortedItems.length > reviewBatchSize) {
        console.log(
          `[Reviews] Batch size cap applied: ${reviewBatchSize} of ${sortedItems.length} items`,
        );
      }

      const allQuestions = generateReviewQuestions(cappedItems, {
        groupQuestions: effectiveAnkiGrouping,
      });

      // Determine the final question order based on settings.
      // Back-to-back mode keeps paired questions consecutive while preserving
      // the selected item ordering.
      const useBackToBack = backToBackQuestions && !effectiveAnkiGrouping;
      const orderedQuestions = buildReviewQuestionQueue(cappedItems, {
        groupQuestions: effectiveAnkiGrouping,
        backToBack: useBackToBack,
        questionTypeOrderEnabled: reviewQuestionOrderEnabled,
        questionTypeOrder: preferredQuestionType,
        maxQuestionGap: REVIEW_MAX_QUESTION_GAP,
      });

      const initialMasterQueue = orderedQuestions.slice(ACTIVE_QUEUE_SIZE);
      const initialActiveQueue = orderedQuestions.slice(0, ACTIVE_QUEUE_SIZE);
      const initialCurrentQuestion = initialActiveQueue[0] ?? null;

      reviewItemsRef.current = cappedItems;
      activeQueueRef.current = initialActiveQueue;
      masterQueueRef.current = initialMasterQueue;
      currentQuestionRef.current = initialCurrentQuestion;
      isFinishedRef.current = false;

      // Initialize the active and overflow queues.
      setMasterQueue(initialMasterQueue);
      setActiveQueue(initialActiveQueue);
      setCurrentQuestion(initialCurrentQuestion);
      setIsFinished(false);
      setReviewItems(cappedItems);
      setProgress({
        current: 0,
        total: effectiveAnkiGrouping
          ? cappedItems.length
          : allQuestions.length / 2, // In grouped mode, 1 question per item, otherwise divide by 2 since each item has meaning+reading
        meaningCorrect: 0,
        readingCorrect: 0,
        totalItems: cappedItems.length,
        answeredCount: 0,
        completedItems: 0,
        meaningAttempts: 0,
        readingAttempts: 0,
        correctAnswersCount: 0,
      });

      if (cachedReviewCount > 0 && !fetchedAssignments) {
        // Paint the local queue first, then reconcile it with WaniKani without
        // putting connectivity on the critical path for starting a review.
        void reconcileLiveReviewAssignments(loadGeneration, userLevel);
      }
    } catch (error) {
      console.error("Error loading reviews:", error);

      // Log the error to Supabase with context
      const errorObj =
        error instanceof Error ? error : new Error(String(error));
      const isRateLimit = isRateLimitError(error);
      errorService.logError(errorObj, {
        extra: {
          context: "reviews_load",
          step: "load_reviews_catch",
          isRateLimit,
          userLevel: dashboardDataRef.current.currentLevel || null,
          cachedAssignmentsCount: (dashboardDataRef.current.assignments || [])
            .length,
          cachedSubjectsCount: (dashboardDataRef.current.subjects || []).length,
          errorName: errorObj.name,
          errorMessage: errorObj.message,
        },
      });

      if (mixedRef.current) {
        setMixedLoadError(isRateLimit ? "WaniKani is receiving too many requests. Wait a moment, then retry." : "WaniKani reviews could not be loaded. Please try again.");
      } else if (isRateLimit) {
        Alert.alert(
          "Too Many Requests",
          "You've made too many requests to WaniKani. The rate limit resets every minute. Please wait a moment and try again.",
          [{ text: "OK", onPress: () => router.back() }],
        );
      } else {
        Alert.alert("Error", "Failed to load reviews. Please try again.", [
          { text: "OK", onPress: () => router.back() },
        ]);
      }
    } finally {
      setIsLoading(false);
    }
  }, [
    apiToken,
    isAuthLoading,
    reviewOrder,
    reviewTypeOrderEnabled,
    reviewTypeOrder,
    prioritizeCriticalItems,
    acceptUserSynonymsAsAnswers,
    showAnswerStopSubjectDetails,
    backToBackQuestions,
    reviewQuestionOrderEnabled,
    preferredQuestionType,
    effectiveAnkiGrouping,
    reviewBatchSizeEnabled,
    reviewBatchSize,
    REVIEW_MAX_QUESTION_GAP,
    reconcileLiveReviewAssignments,
    getLearningPageMatcher,
    sessionLearningPage,
  ]);

  // Wrap up mode: toggle between the trimmed wrap-up queue and the full pool.
  const handleWrapUp = useCallback(() => {
    closeAnkiUndo();
    if (isWrapUpMode) {
      const remainingInActive = currentQuestion
        ? activeQueue.slice(1)
        : activeQueue.slice();
      const restoredQuestions = [
        ...remainingInActive,
        ...masterQueue,
        ...wrapUpDeferredQuestionsRef.current,
      ];
      const restoredActiveQueue = currentQuestion
        ? [
            currentQuestion,
            ...restoredQuestions.slice(0, ACTIVE_QUEUE_SIZE - 1),
          ]
        : restoredQuestions.slice(0, ACTIVE_QUEUE_SIZE);
      const restoredMasterQueue = restoredQuestions.slice(
        currentQuestion ? ACTIVE_QUEUE_SIZE - 1 : ACTIVE_QUEUE_SIZE,
      );

      wrapUpDeferredQuestionsRef.current = [];
      setIsWrapUpMode(false);
      setActiveQueue(restoredActiveQueue);
      setMasterQueue(restoredMasterQueue);
      return;
    }

    setIsWrapUpMode(true);

    // Build a list of all remaining questions, excluding the current one
    const remainingInActive = currentQuestion
      ? activeQueue.slice(1)
      : activeQueue.slice();
    const questionsAfterCurrent = [...remainingInActive, ...masterQueue];

    // Ordered unique subject ids as they appear in the queue
    const orderedSubjectIds: number[] = [];
    for (const q of questionsAfterCurrent) {
      if (!orderedSubjectIds.includes(q.itemId))
        orderedSubjectIds.push(q.itemId);
    }

    // Helper to determine if a subject is in a partial state (one part done, other pending)
    const isSubjectPartial = (subjectId: number): boolean => {
      const reviewItem = reviewItems.find((item) => item.id === subjectId);
      if (!reviewItem) return false;
      const isRadical = reviewItem.subject.object === "radical";
      const isVocabWithoutReading =
        (reviewItem.subject.object === "vocabulary" ||
          reviewItem.subject.object === "kana_vocabulary") &&
        !reviewItem.subject.data.readings;
      if (isRadical || isVocabWithoutReading) return false; // single-part items cannot be partial
      return (
        (reviewItem.meaningDone && !reviewItem.readingDone) ||
        (!reviewItem.meaningDone && reviewItem.readingDone)
      );
    };

    // Helper to determine if a subject has not been started
    const isSubjectNotStarted = (subjectId: number): boolean => {
      const reviewItem = reviewItems.find((item) => item.id === subjectId);
      if (!reviewItem) return false;
      const isRadical = reviewItem.subject.object === "radical";
      const isVocabWithoutReading =
        (reviewItem.subject.object === "vocabulary" ||
          reviewItem.subject.object === "kana_vocabulary") &&
        !reviewItem.subject.data.readings;
      if (isRadical || isVocabWithoutReading) {
        return !reviewItem.meaningDone;
      }
      return !reviewItem.meaningDone && !reviewItem.readingDone;
    };

    // Build the set of target subject ids (max WRAP_UP_TARGET_SUBJECTS)
    const targetSubjectIds: number[] = [];
    const pushTarget = (sid: number) => {
      if (
        !targetSubjectIds.includes(sid) &&
        targetSubjectIds.length < WRAP_UP_TARGET_SUBJECTS
      ) {
        targetSubjectIds.push(sid);
      }
    };

    // Always include the current subject first if present
    if (currentQuestion) pushTarget(currentQuestion.itemId);

    // Prioritize partially completed subjects in queue order
    for (const sid of orderedSubjectIds) {
      if (isSubjectPartial(sid)) pushTarget(sid);
      if (targetSubjectIds.length >= WRAP_UP_TARGET_SUBJECTS) break;
    }

    // Fill remaining slots with not-started subjects in queue order
    for (const sid of orderedSubjectIds) {
      if (!isSubjectPartial(sid) && isSubjectNotStarted(sid)) pushTarget(sid);
      if (targetSubjectIds.length >= WRAP_UP_TARGET_SUBJECTS) break;
    }

    // As a final fallback, include any other pending subjects by queue order
    for (const sid of orderedSubjectIds) {
      if (!targetSubjectIds.includes(sid)) pushTarget(sid);
      if (targetSubjectIds.length >= WRAP_UP_TARGET_SUBJECTS) break;
    }

    // Filter remaining questions to only include those belonging to the target subjects
    const filteredRemainingQuestions = questionsAfterCurrent.filter((q) =>
      targetSubjectIds.includes(q.itemId),
    );
    wrapUpDeferredQuestionsRef.current = questionsAfterCurrent.filter(
      (q) => !targetSubjectIds.includes(q.itemId),
    );

    // Rebuild the queues: keep current question, then only filtered remaining
    const newActiveQueue = currentQuestion
      ? [
          currentQuestion,
          ...filteredRemainingQuestions.slice(0, ACTIVE_QUEUE_SIZE - 1),
        ]
      : filteredRemainingQuestions.slice(0, ACTIVE_QUEUE_SIZE);
    const newMasterQueue = filteredRemainingQuestions.slice(
      currentQuestion ? ACTIVE_QUEUE_SIZE - 1 : ACTIVE_QUEUE_SIZE,
    );

    setActiveQueue(newActiveQueue);
    setMasterQueue(newMasterQueue);
  }, [
    isWrapUpMode,
    activeQueue,
    masterQueue,
    reviewItems,
    currentQuestion,
    WRAP_UP_TARGET_SUBJECTS,
    closeAnkiUndo,
  ]);

  // Move to the next question
  const moveToNextQuestion = (
    answeredQuestion: ReviewQueueQuestion | null = currentQuestionRef.current,
  ) => {
    lastAdvancedItemIdRef.current = answeredQuestion?.itemId ?? null;
    setQuestionOccurrence((value) => value + 1);
    // Reconciliation may update the queue while a completed answer is being
    // written locally. Remove only the question that actually completed from
    // the latest queue so newly added live work cannot be skipped.
    const latestActiveQueue = activeQueueRef.current;
    const latestMasterQueue = masterQueueRef.current;
    const answeredQuestionIndex = answeredQuestion
      ? latestActiveQueue.findIndex(
          (question) =>
            question.itemId === answeredQuestion.itemId &&
            question.type === answeredQuestion.type,
        )
      : 0;
    const updatedActiveQueue =
      answeredQuestionIndex >= 0
        ? [
            ...latestActiveQueue.slice(0, answeredQuestionIndex),
            ...latestActiveQueue.slice(answeredQuestionIndex + 1),
          ]
        : [...latestActiveQueue];

    // Check if the queue needs refilling BEFORE updating the state
    if (
      updatedActiveQueue.length <= REFILL_THRESHOLD &&
      latestMasterQueue.length > 0
    ) {
      // Calculate how many items to add
      const remaining = ACTIVE_QUEUE_SIZE - updatedActiveQueue.length;
      const itemsToAdd = Math.min(remaining, latestMasterQueue.length);

      if (itemsToAdd > 0) {
        // Take the next batch of questions from the master queue
        const newItems = latestMasterQueue.slice(0, itemsToAdd);
        const updatedMasterQueue = latestMasterQueue.slice(itemsToAdd);

        // Create the new active queue with the added items
        const newActiveQueue = [...updatedActiveQueue, ...newItems];

        // Update the states
        activeQueueRef.current = newActiveQueue;
        masterQueueRef.current = updatedMasterQueue;
        setActiveQueue(newActiveQueue);
        setMasterQueue(updatedMasterQueue);

        // Set the new current question
        if (newActiveQueue.length > 0) {
          currentQuestionRef.current = newActiveQueue[0];
          setCurrentQuestion(newActiveQueue[0]);
        } else {
          currentQuestionRef.current = null;
          isFinishedRef.current = true;
          setIsFinished(true);
          checkForUnsubmittedItems();
        }

        return; // Exit early as we've already updated everything
      }
    }

    // If we didn't need to refill or couldn't refill, just update normally
    activeQueueRef.current = updatedActiveQueue;
    setActiveQueue(updatedActiveQueue);

    // Set new current question
    if (updatedActiveQueue.length > 0) {
      currentQuestionRef.current = updatedActiveQueue[0];
      setCurrentQuestion(updatedActiveQueue[0]);
    } else if (latestMasterQueue.length > 0) {
      // If active queue is empty but master queue has questions, refill and try again
      // Take items from master queue
      const itemsToAdd = Math.min(ACTIVE_QUEUE_SIZE, latestMasterQueue.length);
      const newItems = latestMasterQueue.slice(0, itemsToAdd);
      const updatedMasterQueue = latestMasterQueue.slice(itemsToAdd);

      // Update states
      activeQueueRef.current = newItems;
      masterQueueRef.current = updatedMasterQueue;
      setActiveQueue(newItems);
      setMasterQueue(updatedMasterQueue);

      // Set current question
      if (newItems.length > 0) {
        currentQuestionRef.current = newItems[0];
        setCurrentQuestion(newItems[0]);
      } else {
        currentQuestionRef.current = null;
        isFinishedRef.current = true;
        setIsFinished(true);
        checkForUnsubmittedItems();
      }
    } else {
      // No more questions!
      currentQuestionRef.current = null;
      isFinishedRef.current = true;
      setIsFinished(true);
      checkForUnsubmittedItems();
    }
  };

  // Refill the active queue if it's getting low
  const refillActiveQueueIfNeeded = (currentQueue: ReviewQueueQuestion[]) => {
    if (currentQueue.length <= REFILL_THRESHOLD && masterQueue.length > 0) {
      const remaining = ACTIVE_QUEUE_SIZE - currentQueue.length;
      const itemsToAdd = Math.min(remaining, masterQueue.length);

      if (itemsToAdd <= 0) return;

      // Take the next batch of questions from the master queue
      const newItems = masterQueue.slice(0, itemsToAdd);
      const updatedMasterQueue = masterQueue.slice(itemsToAdd);

      // Update the queues
      const newQueue = [...currentQueue, ...newItems];
      setActiveQueue(newQueue);
      setMasterQueue(updatedMasterQueue);

      // If we don't have a current question, set it to the first item in the new queue
      if (!currentQuestion && newQueue.length > 0) {
        setCurrentQuestion(newQueue[0]);
      }

      return newQueue; // Return the new queue for callers to use
    }

    return currentQueue; // Return the unchanged queue if no refill was needed
  };

  // Add a question back to the queue (used when answered incorrectly)
  const requeueQuestion = (question: ReviewQueueQuestion) => {
    lastAdvancedItemIdRef.current = question.itemId;
    setQuestionOccurrence((value) => value + 1);
    // Remove current question from the active queue
    const queueWithoutCurrent = activeQueue.slice(1);
    const useBackToBack = backToBackQuestions && !effectiveAnkiGrouping;
    const useLegacyImmediateBackToBackRetry =
      useBackToBack && backToBackImmediateRetryIncorrect;

    // Original requeue logic (random position)
    // Only insert at position 0 if there are no other positions available
    if (queueWithoutCurrent.length === 0) {
      // If no other positions, we have to put it at position 0
      const newActiveQueue = [question];
      setActiveQueue(newActiveQueue);
      setCurrentQuestion(question); // Set as current to force component reset
    } else {
      if (useLegacyImmediateBackToBackRetry) {
        const pairedType = question.type === "meaning" ? "reading" : "meaning";
        const pairedQuestionIndex = queueWithoutCurrent.findIndex(
          (q) => q.itemId === question.itemId && q.type === pairedType,
        );

        let newActiveQueue: ReviewQueueQuestion[];

        if (pairedQuestionIndex !== -1) {
          // Keep legacy order: paired question first, then the failed one.
          const pairedQuestion = queueWithoutCurrent[pairedQuestionIndex];
          const queueWithoutPaired = [
            ...queueWithoutCurrent.slice(0, pairedQuestionIndex),
            ...queueWithoutCurrent.slice(pairedQuestionIndex + 1),
          ];
          newActiveQueue = [pairedQuestion, question, ...queueWithoutPaired];
        } else {
          // If there's no pair left, retry this failed question immediately.
          newActiveQueue = [question, ...queueWithoutCurrent];
        }

        setActiveQueue(newActiveQueue);
        setCurrentQuestion(newActiveQueue[0]);
        return;
      }

      let insertPosition = 1;

      if (useBackToBack) {
        // In back-to-back mode, only insert between subjects (not between
        // adjacent questions that belong to the same subject).
        const allowedInsertPositions: number[] = [];
        for (
          let position = 1;
          position <= queueWithoutCurrent.length;
          position += 1
        ) {
          const leftQuestion = queueWithoutCurrent[position - 1];
          const rightQuestion = queueWithoutCurrent[position];
          const splitsSameSubjectPair =
            !!rightQuestion && leftQuestion.itemId === rightQuestion.itemId;

          if (!splitsSameSubjectPair) {
            allowedInsertPositions.push(position);
          }
        }

        if (allowedInsertPositions.length > 0) {
          insertPosition =
            allowedInsertPositions[
              Math.floor(Math.random() * allowedInsertPositions.length)
            ];
        } else {
          insertPosition = queueWithoutCurrent.length;
        }
      } else {
        // Position to insert the question (avoiding position 0)
        // Random position between 1 and length of queue (inclusive)
        const min = 1;
        const max = queueWithoutCurrent.length + 1;
        insertPosition = Math.floor(Math.random() * (max - min)) + min;
      }

      // Create a new queue with the question reinserted
      const newActiveQueue = [
        queueWithoutCurrent[0],
        ...queueWithoutCurrent.slice(1, insertPosition),
        question,
        ...queueWithoutCurrent.slice(insertPosition),
      ];

      // Update the active queue
      setActiveQueue(newActiveQueue);

      // Make sure we have the first question set as current
      setCurrentQuestion(newActiveQueue[0]);
    }
  };

  useEffect(() => {
    if (isAuthLoading || !apiToken) {
      setPendingReviewCount(0);
      return;
    }

    void syncPendingProgress(apiToken)
      .catch((error) => {
        console.warn("[Reviews] Failed to sync pending study progress:", error);
      })
      .finally(() => {
        void refreshPendingReviewCount();
      });
  }, [apiToken, isAuthLoading, refreshPendingReviewCount]);

  useEffect(() => {
    if (isAuthLoading || !apiToken) {
      setPendingReviewCount(0);
      return;
    }

    void refreshPendingReviewCount();
    const intervalId = setInterval(() => {
      void refreshPendingReviewCount();
    }, 10_000);

    return () => clearInterval(intervalId);
  }, [apiToken, isAuthLoading, refreshPendingReviewCount]);

  const loadReviewsRef = useRef(loadReviews);
  loadReviewsRef.current = loadReviews;
  useEffect(() => {
    if (!apiToken || isAuthLoading) return;
    // A preference update must never restart a session or clear its progress.
    void loadReviewsRef.current();
  }, [apiToken, isAuthLoading]);


  const appliedOrderingKey = useRef(orderingKey);
  useEffect(() => {
    if (isLoading || appliedOrderingKey.current === orderingKey) return;
    appliedOrderingKey.current = orderingKey;
    const current = currentQuestionRef.current;
    if (!current || isFinishedRef.current) return;
    const queue = reorderPendingReviewSession([...activeQueueRef.current, ...masterQueueRef.current], reviewItemsRef.current, current,
      { reviewOrder, reviewTypeOrderEnabled, reviewTypeOrder, prioritizeCriticalItems, userLevel: dashboardDataRef.current.currentLevel || 1 },
      { groupQuestions: effectiveAnkiGrouping, backToBack: backToBackQuestions && !effectiveAnkiGrouping, questionTypeOrderEnabled: reviewQuestionOrderEnabled, questionTypeOrder: preferredQuestionType, maxQuestionGap: REVIEW_MAX_QUESTION_GAP });
    activeQueueRef.current = queue.slice(0, ACTIVE_QUEUE_SIZE);
    masterQueueRef.current = queue.slice(ACTIVE_QUEUE_SIZE);
    setActiveQueue(activeQueueRef.current); setMasterQueue(masterQueueRef.current);
  }, [isLoading, orderingKey, reviewOrder, reviewTypeOrderEnabled, reviewTypeOrder, prioritizeCriticalItems, effectiveAnkiGrouping, backToBackQuestions, reviewQuestionOrderEnabled, preferredQuestionType, REVIEW_MAX_QUESTION_GAP]);

  const materialPreferencesKey = `${acceptUserSynonymsAsAnswers}:${showAnswerStopSubjectDetails}`;
  const previousMaterialPreferences = useRef(materialPreferencesKey);
  useEffect(() => {
    if (isLoading || previousMaterialPreferences.current === materialPreferencesKey) return;
    previousMaterialPreferences.current = materialPreferencesKey;
    if (!apiToken || (!acceptUserSynonymsAsAnswers && !showAnswerStopSubjectDetails)) return;
    const generation = loadGenerationRef.current;
    const ids = reviewItemsRef.current.filter(item => !item.submitted).map(item => item.subjectId);
    if (!ids.length) return;
    let cancelled = false;
    getStudyMaterials(apiToken, { subject_ids: ids }, acceptUserSynonymsAsAnswers ? { skipCache: true } : undefined).then(response => {
      if (cancelled || generation !== loadGenerationRef.current) return;
      setStudyMaterialsMap(current => {
        const next = new Map(current);
        for (const id of ids) if (!locallyModifiedStudyMaterialIdsRef.current.has(id)) next.delete(id);
        for (const material of response.data) {
          const id = material.data.subject_id;
          if (!locallyModifiedStudyMaterialIdsRef.current.has(id)) next.set(id, { meaning_synonyms: material.data.meaning_synonyms || [], meaning_note: material.data.meaning_note || "", reading_note: material.data.reading_note || "" });
        }
        return next;
      });
    }).catch(error => { if (!cancelled) console.warn("[Reviews] Could not refresh study materials after settings changed:", error); });
    return () => { cancelled = true; };
  }, [apiToken, isLoading, materialPreferencesKey, acceptUserSynonymsAsAnswers, showAnswerStopSubjectDetails]);


  // Refresh dashboard counts when leaving the screen (e.g. swipe-back gesture)
  // This ensures the review/lesson counts are up-to-date even if the user
  // didn't finish reviews or use the explicit exit button.
  useEffect(() => {
    return () => {
      if (
        !hasSubmittedReviewsRef.current &&
        pendingSubmissionCountRef.current === 0
      ) {
        return;
      }

      void (async () => {
        const MAX_WAIT_MS = 5000;
        const POLL_INTERVAL_MS = 100;
        let waitedMs = 0;

        while (
          pendingSubmissionCountRef.current > 0 &&
          waitedMs < MAX_WAIT_MS
        ) {
          await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
          waitedMs += POLL_INTERVAL_MS;
        }

        try {
          await Promise.all([
            refreshLessonsAndReviews(),
            refreshRecentMistakes(),
          ]);
        } catch (error) {
          console.error(
            "[Reviews] Failed to refresh lessons/reviews on flow exit:",
            error,
          );
        }
      })();
    };
  }, [refreshLessonsAndReviews, refreshRecentMistakes]);

  // Define the shape of the API response for type safety
  interface ReviewSubmissionResponse {
    data: {
      starting_srs_stage: number;
      ending_srs_stage: number;
    };
    resources_updated: {
      assignment: {
        data: {
          srs_stage: number;
          available_at: string | null;
        };
      };
    };
  }

  interface SubmissionAttemptResult {
    response: ReviewSubmissionResponse | null;
    failure?: FailedSubmission;
  }

  const clearSubmissionFailure = useCallback((assignmentId: number) => {
    setFailedSubmissions((prev) =>
      prev.filter((fs) => fs.assignmentId !== assignmentId),
    );
    setReviewItems((prevItems) =>
      prevItems.map((ri) =>
        ri.assignmentId === assignmentId
          ? { ...ri, submissionFailed: false, submitted: true }
          : ri,
      ),
    );
  }, []);

  const upsertFailedSubmission = useCallback((submission: FailedSubmission) => {
    setFailedSubmissions((prev) => {
      const existingIndex = prev.findIndex(
        (fs) => fs.assignmentId === submission.assignmentId,
      );

      if (existingIndex === -1) {
        return [...prev, submission];
      }

      const next = [...prev];
      next[existingIndex] = { ...next[existingIndex], ...submission };
      return next;
    });

    setReviewItems((prevItems) =>
      prevItems.map((ri) =>
        ri.assignmentId === submission.assignmentId
          ? { ...ri, submissionFailed: true }
          : ri,
      ),
    );
  }, []);

  const showReviewPermissionWarning = useCallback(() => {
    setReviewPermissionWarning(REVIEW_PERMISSION_WARNING_MESSAGE);

    if (hasShownReviewPermissionWarningRef.current) {
      return;
    }

    hasShownReviewPermissionWarningRef.current = true;
    Alert.alert(
      REVIEW_PERMISSION_WARNING_TITLE,
      REVIEW_PERMISSION_WARNING_MESSAGE,
    );
  }, []);

  const sendQueuedReview = async (
    apiToken: string,
    assignmentId: number,
    meaningIncorrect: number,
    readingIncorrect: number,
    options: {
      subjectId?: number;
      availableAt?: string | null;
      createdAt?: string | null;
      currentSrsStage?: number;
    } = {},
  ): Promise<SubmissionAttemptResult> => {
    try {
      const createdAt = resolveProgressCreatedAt(
        options.availableAt,
        options.createdAt,
      );
      const queueResult = await attemptPendingProgressSend(
        apiToken,
        assignmentId,
        "review",
      );
      const response = queueResult.response as ReviewSubmissionResponse | null;

      if (response || queueResult.queued) {
        await markReviewSubmittedInAssignmentCaches({
          assignmentId,
          meaningIncorrectCount: meaningIncorrect,
          readingIncorrectCount: readingIncorrect,
          completedAt: createdAt ?? new Date().toISOString(),
          currentSrsStage: options.currentSrsStage,
          endingSrsStage: response?.data?.ending_srs_stage,
          nextReviewAt:
            response?.resources_updated?.assignment?.data?.available_at ??
            undefined,
        }).catch((cacheError) => {
          console.warn(
            "[Reviews] Failed to update local assignment review time:",
            cacheError,
          );
        });
      }

      if (!response) {
        if (queueResult.queued) {
          hasSubmittedReviewsRef.current = true;
        }
        if (queueResult.failure?.isPermissionError) {
          showReviewPermissionWarning();
        }

        if (!queueResult.failure) {
          return { response: null };
        }

        return {
          response: null,
          failure: {
            assignmentId,
            subjectId: options.subjectId,
            meaningIncorrect,
            readingIncorrect,
            createdAt,
            availableAt: options.availableAt ?? null,
            currentSrsStage: options.currentSrsStage,
            retryCount: 0,
            isPermissionError: queueResult.failure?.isPermissionError,
            statusCode: queueResult.failure?.statusCode ?? null,
            failureReason:
              queueResult.failure?.message ?? "Unknown review submission error",
          },
        };
      }

      // Mark that at least one review was submitted (for unmount refresh).
      hasSubmittedReviewsRef.current = true;
      return { response };
    } catch (error) {
      const errorObj =
        error instanceof Error ? error : new Error(String(error));
      const statusCode = error instanceof ApiError ? error.statusCode : null;
      const apiErrorDetails = error instanceof ApiError ? error.details : null;
      const isPermissionError = isUnauthorizedError(error);
      const failureReason =
        errorObj.message || "Unknown review submission error";
      const isRateLimit = isRateLimitError(error);

      console.error(
        `[Reviews] Error submitting assignment ${assignmentId}:`,
        errorObj,
      );

      errorService.logError(errorObj, {
        extra: {
          context: "reviews_submit",
          step: "submit_review_attempt",
          assignmentId,
          meaningIncorrect,
          readingIncorrect,
          statusCode,
          failureReason,
          apiErrorDetails,
          isPermissionError,
          isRateLimit,
          errorName: errorObj.name,
          errorMessage: errorObj.message,
        },
      });

      if (isPermissionError) {
        showReviewPermissionWarning();
      }

      return {
        response: null,
        failure: {
          assignmentId,
          subjectId: options.subjectId,
          meaningIncorrect,
          readingIncorrect,
          createdAt: options.createdAt ?? null,
          availableAt: options.availableAt ?? null,
          currentSrsStage: options.currentSrsStage,
          retryCount: 0,
          isPermissionError,
          statusCode,
          failureReason,
        },
      };
    } finally {
      void refreshPendingReviewCount();
    }
  };

  const beginAnkiGrade = (itemId: number) => {
    const original = reviewItemsRef.current.find(review => review.id === itemId);
    const question = currentQuestionRef.current;
    if (!original || !question || question.itemId !== itemId) return null;
    const active = activeQueueRef.current;
    const master = masterQueueRef.current;
    const skipped = skippedItemIdsRef.current;
    const generation = loadGenerationRef.current;
    return ankiUndo.begin(() => {
      if (!isMountedRef.current || generation !== loadGenerationRef.current) return;
      const latest = reviewItemsRef.current.find(review => review.id === itemId);
      if (!latest) return;
      const items = reviewItemsRef.current.map(review => review.id === itemId
        ? { ...original, subject: latest.subject, availableAt: latest.availableAt, srsStage: latest.srsStage }
        : review);
      reviewItemsRef.current = items;
      setReviewItems(items);

      // Live reconciliation may have added or removed unrelated work while
      // this grade was undoable. Restore its queue position and keep those edits.
      const currentQueue = [...activeQueueRef.current, ...masterQueueRef.current];
      const key = (q: ReviewQueueQuestion) => `${q.itemId}:${q.type}`;
      const liveKeys = new Set(currentQueue.map(key));
      const wasPending = (q: ReviewQueueQuestion) => q.itemId === itemId || liveKeys.has(key(q));
      const restoredActive = active.filter(wasPending);
      const restoredMaster = master.filter(wasPending);
      const originalKeys = new Set([...active, ...master].map(key));
      const added = currentQueue.filter(q => q.itemId !== itemId && !originalKeys.has(key(q)));
      activeQueueRef.current = restoredActive;
      masterQueueRef.current = [...restoredMaster, ...added];
      currentQuestionRef.current = question;
      skippedItemIdsRef.current = skipped;
      setActiveQueue(restoredActive);
      setMasterQueue(masterQueueRef.current);
      setCurrentQuestion(question);
      const completed = latest.progressCounted && !original.progressCounted ? 1 : 0;
      setProgress(now => ({
        ...progress, total: now.total, totalItems: now.totalItems,
        current: now.current - completed, completedItems: now.completedItems - completed,
      }));
      setSrsProgression(null);
      isFinishedRef.current = false;
      setIsFinished(false);
      hasCheckedFinalSubmissionsRef.current = false;
      setUndoRevision(value => value + 1);
    });
  };

  // Handle answer from ReviewQuestionScreen
  const handleAnswer = async (
    item: { id: number; subject: any },
    questionType: "meaning" | "reading",
    isCorrect: boolean,
    _wasIncorrect: boolean,
    isGroupedAnswer: boolean = false,
  ) => {
    if (mixedRef.current && (!mixedRef.current.active || currentQuestionRef.current?.itemId !== item.id || (!isGroupedAnswer && currentQuestionRef.current?.type !== questionType))) return;
    const answerKey = `${item.id}:${questionType}`;
    if (answerInFlightKeysRef.current.has(answerKey)) {
      return;
    }

    if (ankiUndo.cancelling.current) return;
    let checkpoint = ankiUndo.grade.current;
    if (!isGroupedAnswer || questionType === "meaning") {
      closeAnkiUndo();
      const ankiQuestion = undoEnabled && (ankiCardModeScope === "both" || ankiCardModeScope === questionType);
      checkpoint = ankiQuestion && isFocused && AppState.currentState !== "background"
        ? beginAnkiGrade(item.id) : null;
    }

    answerInFlightKeysRef.current.add(answerKey);
    // Save any held completion before this answer changes the queue.
    await flushDeferredCompletion();
    const queueQuestionBeingAnswered =
      currentQuestionRef.current?.itemId === item.id
        ? currentQuestionRef.current
        : { itemId: item.id, type: questionType };
    const releaseAnswerGuard = () => {
      // Keep the key through this event turn so duplicate keyboard and button
      // callbacks cannot both run before React has rendered the next question.
      void Promise.resolve().then(() => {
        answerInFlightKeysRef.current.delete(answerKey);
        if (answerInFlightKeysRef.current.size === 0) mixedRef.current?.reportSaving?.(false);
      });
    };

    // Find the review item
    const updatedItems = reviewItemsRef.current.map((reviewItem) =>
      reviewItem.id === item.id ? { ...reviewItem } : reviewItem,
    );
    const itemIndex = updatedItems.findIndex((ri) => ri.id === item.id);

    if (itemIndex === -1) {
      releaseAnswerGuard();
      return;
    }
    if (isGroupedAnswer && questionType === "meaning") {
      groupedMeaningResultRef.current.set(item.id, isCorrect);
    }
    const groupedCorrect = isCorrect && groupedMeaningResultRef.current.get(item.id) === true;
    if (isGroupedAnswer && questionType === "reading") {
      groupedMeaningResultRef.current.delete(item.id);
    }
    mixedRef.current?.reportSaving?.(true);
    if (!isGroupedAnswer || questionType === "reading") {
      mixedRef.current?.onAnswer({
        id: `wanikani:${item.id}`,
        source: "wanikani",
        meaning: item.subject.data.meanings?.find((value: { primary: boolean; meaning: string }) => value.primary)?.meaning,
        reading: item.subject.data.readings?.filter((value: { primary: boolean; reading: string }) => value.primary).map((value: { reading: string }) => value.reading).join("・"),
        title: item.subject.data.characters || item.subject.data.slug || "WaniKani",
        subjectId: item.subject.id,
        subjectType: item.subject.object,
        correct: isGroupedAnswer ? groupedCorrect : isCorrect,
      });
    }
    const shouldAdvanceAfterAnswer =
      isGroupedAnswer ? questionType === "reading" && groupedCorrect : isCorrect;
    skippedItemIdsRef.current = skippedItemIdsRef.current.filter(
      (itemId) => itemId !== item.id,
    );

    // For accuracy calculation: count every answer submission
    // For grouped answers (Anki mode with meaning+reading), only count once
    if (!isGroupedAnswer || questionType === "reading") {
      setProgress((prev) => ({
        ...prev,
        answeredCount: prev.answeredCount + 1,
        // If correct, also increment correct count
        correctAnswersCount: (isGroupedAnswer ? groupedCorrect : isCorrect)
          ? prev.correctAnswersCount
            ? prev.correctAnswersCount + 1
            : 1
          : prev.correctAnswersCount,
      }));
    }

    // Track attempts by question type (for detailed stats)
    if (questionType === "meaning") {
      setProgress((prev) => ({
        ...prev,
        meaningAttempts: prev.meaningAttempts + 1,
      }));
    } else {
      setProgress((prev) => ({
        ...prev,
        readingAttempts: prev.readingAttempts + 1,
      }));
    }

    // If correct, mark this part as done
    if (isCorrect) {
      // Update item status based on question type
      if (questionType === "meaning") {
        updatedItems[itemIndex].meaningDone = true;

        // Only increment meaning correct count if this is the first time getting it right
        if (!updatedItems[itemIndex].meaningCorrectlyAnswered) {
          updatedItems[itemIndex].meaningCorrectlyAnswered = true;
          setProgress((prev) => ({
            ...prev,
            meaningCorrect: prev.meaningCorrect + 1,
          }));
        }
      } else {
        updatedItems[itemIndex].readingDone = true;

        // Only increment reading correct count if this is the first time getting it right
        if (!updatedItems[itemIndex].readingCorrectlyAnswered) {
          updatedItems[itemIndex].readingCorrectlyAnswered = true;
          setProgress((prev) => ({
            ...prev,
            readingCorrect: prev.readingCorrect + 1,
          }));
        }
      }
    } else {
      // If incorrect, increment the incorrect count (but only once)
      if (
        questionType === "meaning" &&
        !updatedItems[itemIndex].meaningIncorrectCounted
      ) {
        updatedItems[itemIndex].meaningIncorrect += 1;
        updatedItems[itemIndex].meaningIncorrectCounted = true;
      } else if (
        questionType === "reading" &&
        !updatedItems[itemIndex].readingIncorrectCounted
      ) {
        updatedItems[itemIndex].readingIncorrect += 1;
        updatedItems[itemIndex].readingIncorrectCounted = true;
      }

      // Create a new question with the same type and item ID
      const newQuestion: ReviewQueueQuestion = {
        type: questionType,
        itemId: item.id,
      };

      // Add this question back to the queue and move to next question
      if (!isGroupedAnswer) requeueQuestion(newQuestion);
    }
    // A grouped card is one queue occurrence. Wait for both grades before
    // requeueing so a correct reading cannot advance past a wrong meaning.
    if (isGroupedAnswer && questionType === "reading" && !groupedCorrect) {
      requeueQuestion({ type: "meaning", itemId: item.id });
    }

    // Check if this item is now completely done (meaning and reading if applicable)
    const isRadical = updatedItems[itemIndex].subject.object === "radical";
    // Check if it's vocabulary that only has meaning (no reading)
    const isVocabWithoutReading =
      (updatedItems[itemIndex].subject.object === "vocabulary" ||
        updatedItems[itemIndex].subject.object === "kana_vocabulary") &&
      !updatedItems[itemIndex].subject.data.readings;

    // Item is complete if:
    // - For radicals and vocab without reading: meaning is done
    // - For everything else: both meaning and reading are done
    const isItemComplete =
      (!isGroupedAnswer || (questionType === "reading" && groupedCorrect)) &&
      updatedItems[itemIndex].meaningDone &&
      (updatedItems[itemIndex].readingDone ||
        isRadical ||
        isVocabWithoutReading);

    // Publish answer progress to the reconciliation path before any durable
    // write can yield. This keeps an in-flight completion protected.
    reviewItemsRef.current = updatedItems;
    setReviewItems(updatedItems);

    // A completed item must be durable locally before the queue can advance.
    if (isItemComplete && !updatedItems[itemIndex].submitted && apiToken) {
      const currentSRSStage = updatedItems[itemIndex].srsStage || 1;
      const createdAt = resolveProgressCreatedAt(
        updatedItems[itemIndex].availableAt,
        new Date().toISOString(),
      );
      const readingIncorrect =
        isRadical || isVocabWithoutReading
          ? 0
          : updatedItems[itemIndex].readingIncorrect;
      const queuedReview = {
        assignmentId: updatedItems[itemIndex].assignmentId,
        subjectId: updatedItems[itemIndex].subjectId,
        progressType: "review" as const,
        meaningIncorrectCount: updatedItems[itemIndex].meaningIncorrect,
        readingIncorrectCount: readingIncorrect,
        createdAt,
        availableAt: updatedItems[itemIndex].availableAt ?? null,
      };

      let advanceAfterPersist = shouldAdvanceAfterAnswer;
      const persistCompletedReview = async (): Promise<void> => {
        let held: Awaited<ReturnType<typeof holdAnkiReview>> | undefined;
        try {
          if (checkpoint) held = await holdAnkiReview(apiToken, queuedReview);
          else await queueProgress(apiToken, queuedReview);
        } catch (error) {
          const latestItems = reviewItemsRef.current.map((reviewItem) =>
            reviewItem.id === item.id
              ? {
                  ...reviewItem,
                  submitted: false,
                }
              : reviewItem,
          );
          reviewItemsRef.current = latestItems;
          setReviewItems(latestItems);
          console.error(
            "[Reviews] Failed to save completed review locally:",
            error,
          );
          errorService.logError(
            error instanceof Error ? error : new Error(String(error)),
            {
              extra: {
                context: "reviews_submit",
                step: "persist_completed_review",
                assignmentId: queuedReview.assignmentId,
              },
            },
          );

          Alert.alert(
            "Couldn't Save Review",
            "Your answer is still on this question, but it could not be saved on this device. Try again before continuing.",
            [
              {
                text: "Try Again",
                onPress: () => {
                  if (answerInFlightKeysRef.current.has(answerKey)) {
                    return;
                  }
                  answerInFlightKeysRef.current.add(answerKey);
                  mixedRef.current?.reportSaving?.(true);
                  void persistCompletedReview().finally(releaseAnswerGuard);
                },
              },
            ],
            { cancelable: false },
          );
          return;
        }

        updatedItems[itemIndex].submitted = true;
        updatedItems[itemIndex].progressCounted = true;
        hasSubmittedReviewsRef.current = true;
        const latestItems = reviewItemsRef.current.map((reviewItem) =>
          reviewItem.id === item.id
            ? { ...reviewItem, submitted: true, progressCounted: true }
            : reviewItem,
        );
        reviewItemsRef.current = latestItems;
        setReviewItems(latestItems);
        setProgress((prev) => ({
          ...prev,
          completedItems: prev.completedItems + 1,
          current: prev.current + 1,
        }));

        if (held && checkpoint) {
          const { release, cancel } = held;
          ankiUndo.offer(checkpoint, {
            cancel,
            commit: async () => {
              pendingSubmissionCountRef.current += 1;
              try {
                if (await release()) deliverCompletedReview(apiToken);
              } finally {
                pendingSubmissionCountRef.current -= 1;
              }
            },
          });
        } else {
          deliverCompletedReview(apiToken);
        }

        if (advanceAfterPersist) {
          moveToNextQuestion(queueQuestionBeingAnswered);
        }
      };

      function deliverCompletedReview(token: string) {
        // The pending-progress row is already durable. Keep this derived cache
        // update off the answer path so it cannot delay the next question.
        const assignmentCacheUpdate = markReviewSubmittedInAssignmentCaches({
          assignmentId: queuedReview.assignmentId,
          meaningIncorrectCount: queuedReview.meaningIncorrectCount,
          readingIncorrectCount: queuedReview.readingIncorrectCount,
          completedAt: createdAt ?? new Date().toISOString(),
          currentSrsStage: currentSRSStage,
        }).catch((cacheError) => {
          console.warn(
            "[Reviews] Failed to update local assignment review time:",
            cacheError,
          );
        });

        // Network delivery runs separately and can retry after the results screen.
        pendingSubmissionCountRef.current += 1;
        assignmentCacheUpdate
          .then(() =>
            sendQueuedReview(
              token,
              queuedReview.assignmentId,
              queuedReview.meaningIncorrectCount,
              queuedReview.readingIncorrectCount,
              {
                subjectId: updatedItems[itemIndex].subjectId,
                availableAt: updatedItems[itemIndex].availableAt ?? null,
                createdAt,
                currentSrsStage: currentSRSStage,
              },
            ),
          )
          .then(({ response, failure }) => {
            if (response) {
              clearSubmissionFailure(updatedItems[itemIndex].assignmentId);

              const startingStage = response.data.starting_srs_stage;
              const endingStage = response.data.ending_srs_stage;
              const availableAt =
                response.resources_updated.assignment.data.available_at;
              const progressionIsCorrect = endingStage > startingStage;
              const nextReviewInterval = formatNextReviewTime(
                availableAt,
                endingStage,
              );

              if (shouldShowSrsProgression && (!mixedRef.current || (mixedRef.current.active && mixedRef.current.previous?.id === `wanikani:${updatedItems[itemIndex].id}`))) {
                setSrsProgression({
                  newLevel: getSRSLevelName(endingStage),
                  newStage: endingStage,
                  isCorrect: progressionIsCorrect,
                  show: true,
                  nextReviewInterval,
                });
              }
            } else {
              if (failure) {
                upsertFailedSubmission(failure);
              }

              if (shouldShowSrsProgression && (!mixedRef.current || (mixedRef.current.active && mixedRef.current.previous?.id === `wanikani:${updatedItems[itemIndex].id}`))) {
                const progression = calculateSRSProgression(
                  currentSRSStage,
                  updatedItems[itemIndex].meaningIncorrect,
                  updatedItems[itemIndex].readingIncorrect,
                  isRadical,
                  isVocabWithoutReading,
                );

                setSrsProgression({
                  newLevel: getSRSLevelName(progression.newStage),
                  newStage: progression.newStage,
                  isCorrect: progression.isCorrect,
                  show: true,
                  nextReviewInterval: progression.nextReviewInterval,
                });
              }
            }
          })
          .catch((error) => {
            console.error("Error in submission process:", error);
          })
          .finally(() => {
            pendingSubmissionCountRef.current = Math.max(
              0,
              pendingSubmissionCountRef.current - 1,
            );
          });
      }

      const hasQuestionsAfterThisOne = [
        ...activeQueueRef.current,
        ...masterQueueRef.current,
      ].some(
        (question) =>
          question.itemId !== queueQuestionBeingAnswered.itemId ||
          question.type !== queueQuestionBeingAnswered.type,
      );
      if (
        !checkpoint &&
        allowMarkingCorrectAnswersWrong &&
        !mixedRef.current &&
        !isGroupedAnswer &&
        isCorrect &&
        shouldAdvanceAfterAnswer &&
        hasQuestionsAfterThisOne
      ) {
        // Advance now and save later, keeping this answer correctable.
        advanceAfterPersist = false;
        deferredCompletionRef.current = {
          itemId: item.id,
          questionType,
          commit: persistCompletedReview,
        };
        moveToNextQuestion(queueQuestionBeingAnswered);
        releaseAnswerGuard();
        return;
      }

      await persistCompletedReview();
      releaseAnswerGuard();
      return;
    } else if (isItemComplete && !updatedItems[itemIndex].progressCounted) {
      // This path only applies when there is no authenticated API token.
      setProgress((prev) => ({
        ...prev,
        current: prev.current + 1,
        completedItems: prev.completedItems + 1,
      }));
      updatedItems[itemIndex].progressCounted = true;
    }

    reviewItemsRef.current = updatedItems;
    setReviewItems(updatedItems);
    if (checkpoint && (!isGroupedAnswer || questionType === "reading")) ankiUndo.offer(checkpoint);
    if (shouldAdvanceAfterAnswer) {
      moveToNextQuestion(queueQuestionBeingAnswered);
    }
    releaseAnswerGuard();
  };

  // Function to dismiss SRS progression card
  const dismissSRSCard = () => {
    setSrsProgression(null);
  };

  // Turn the most recent correct answer into a wrong one. Only possible while
  // that answer has not been saved: either its item still has an unanswered
  // part, or its completion is being held in deferredCompletionRef.
  const handleMarkPreviousAnswerWrong = (
    item: { id: number; subject: any },
    questionType: "meaning" | "reading",
  ): boolean => {
    if (mixedRef.current) return false;
    const itemIndex = reviewItemsRef.current.findIndex(
      (reviewItem) => reviewItem.id === item.id,
    );
    if (itemIndex === -1) return false;
    const target = reviewItemsRef.current[itemIndex];
    const deferred = deferredCompletionRef.current;
    const isDeferred =
      deferred?.itemId === item.id && deferred.questionType === questionType;
    if (!isDeferred && (target.submitted || target.progressCounted)) {
      return false;
    }
    const isMeaning = questionType === "meaning";
    if (!(isMeaning ? target.meaningDone : target.readingDone)) return false;
    if (isDeferred) deferredCompletionRef.current = null;

    const wasCountedCorrect = isMeaning
      ? target.meaningCorrectlyAnswered === true
      : target.readingCorrectlyAnswered === true;
    const updated: ReviewItem = { ...target };
    if (isMeaning) {
      updated.meaningDone = false;
      updated.meaningCorrectlyAnswered = false;
      if (!updated.meaningIncorrectCounted) {
        updated.meaningIncorrect += 1;
        updated.meaningIncorrectCounted = true;
      }
    } else {
      updated.readingDone = false;
      updated.readingCorrectlyAnswered = false;
      if (!updated.readingIncorrectCounted) {
        updated.readingIncorrect += 1;
        updated.readingIncorrectCounted = true;
      }
    }
    const nextItems = reviewItemsRef.current.map((reviewItem, index) =>
      index === itemIndex ? updated : reviewItem,
    );
    reviewItemsRef.current = nextItems;
    setReviewItems(nextItems);
    setProgress((prev) => ({
      ...prev,
      correctAnswersCount: Math.max(0, (prev.correctAnswersCount ?? 0) - 1),
      meaningCorrect:
        isMeaning && wasCountedCorrect
          ? Math.max(0, prev.meaningCorrect - 1)
          : prev.meaningCorrect,
      readingCorrect:
        !isMeaning && wasCountedCorrect
          ? Math.max(0, prev.readingCorrect - 1)
          : prev.readingCorrect,
    }));

    // Ask the question again later without disturbing the current question.
    const question: ReviewQueueQuestion = { type: questionType, itemId: item.id };
    const queue = activeQueueRef.current;
    const alreadyQueued = [...queue, ...masterQueueRef.current].some(
      (queued) => queued.itemId === item.id && queued.type === questionType,
    );
    if (!alreadyQueued) {
      const insertPosition =
        queue.length <= 1
          ? queue.length
          : 1 + Math.floor(Math.random() * queue.length);
      const nextQueue = [
        ...queue.slice(0, insertPosition),
        question,
        ...queue.slice(insertPosition),
      ];
      activeQueueRef.current = nextQueue;
      setActiveQueue(nextQueue);
      if (!currentQuestionRef.current) {
        currentQuestionRef.current = nextQueue[0];
        setCurrentQuestion(nextQueue[0]);
      }
    }
    return true;
  };

  // Handle Ask Again from paused-wrong state (legacy behavior).
  // This keeps the existing requeue logic and does not reset the item.
  const handleAskAgain = (
    item: { id: number; subject: any },
    questionType: "meaning" | "reading",
  ) => {
    if (mixedRef.current && (!mixedRef.current.active || currentQuestionRef.current?.itemId !== item.id)) return;
    closeAnkiUndo();
    void flushDeferredCompletion();
    const newQuestion: ReviewQueueQuestion = {
      type: questionType,
      itemId: item.id,
    };

    requeueQuestion(newQuestion);
  };

  // Handle Skip (empty-submit setting): reset item and move it to the end.
  const handleSkip = (
    item: { id: number; subject: any },
    questionType: "meaning" | "reading",
  ) => {
    if (mixedRef.current && (!mixedRef.current.active || currentQuestionRef.current?.itemId !== item.id)) return;
    closeAnkiUndo();
    void flushDeferredCompletion();
    lastAdvancedItemIdRef.current = null;
    setQuestionOccurrence((value) => value + 1);
    const reviewItem = reviewItems.find(
      (reviewItem) => reviewItem.id === item.id,
    );
    if (!reviewItem) {
      moveToNextQuestion();
      return;
    }

    const hadMeaningMarkedCorrect =
      reviewItem.meaningCorrectlyAnswered === true;
    const hadReadingMarkedCorrect =
      reviewItem.readingCorrectlyAnswered === true;

    if (hadMeaningMarkedCorrect || hadReadingMarkedCorrect) {
      setProgress((prev) => ({
        ...prev,
        meaningCorrect: Math.max(
          0,
          prev.meaningCorrect - (hadMeaningMarkedCorrect ? 1 : 0),
        ),
        readingCorrect: Math.max(
          0,
          prev.readingCorrect - (hadReadingMarkedCorrect ? 1 : 0),
        ),
      }));
    }

    // For skipped reviews:
    // 1) Remove active task
    // 2) Reset task state (both meaning/reading + wrong counters)
    // 3) Append to the end of the full review queue
    setReviewItems((prevItems) =>
      prevItems.map((existingItem) =>
        existingItem.id === item.id
          ? {
              ...existingItem,
              meaningDone: false,
              readingDone: false,
              meaningIncorrect: 0,
              readingIncorrect: 0,
              meaningCorrectlyAnswered: false,
              readingCorrectlyAnswered: false,
              meaningIncorrectCounted: false,
              readingIncorrectCounted: false,
              progressCounted: false,
              submitted: false,
              submissionFailed: false,
            }
          : existingItem,
      ),
    );

    const useBackToBack = backToBackQuestions && !effectiveAnkiGrouping;
    const remainingQuestions = [...activeQueue.slice(1), ...masterQueue];
    const { queue: reorderedQueue, skippedItemIds } =
      rebuildReviewQueueAfterSkip({
        items: reviewItems,
        remainingQuestions,
        skippedItemId: item.id,
        skippedItemIds: skippedItemIdsRef.current,
        skippedQuestionType: questionType,
        groupQuestions: effectiveAnkiGrouping,
        backToBack: useBackToBack,
        maxQuestionGap: REVIEW_MAX_QUESTION_GAP,
        questionTypeOrderEnabled: reviewQuestionOrderEnabled,
        questionTypeOrder: preferredQuestionType,
      });
    skippedItemIdsRef.current = skippedItemIds;
    const nextActiveQueue = reorderedQueue.slice(0, ACTIVE_QUEUE_SIZE);
    const nextMasterQueue = reorderedQueue.slice(ACTIVE_QUEUE_SIZE);

    setActiveQueue(nextActiveQueue);
    setMasterQueue(nextMasterQueue);

    if (nextActiveQueue.length > 0) {
      setCurrentQuestion(nextActiveQueue[0]);
      setIsFinished(false);
      return;
    }

    setCurrentQuestion(null);
    setIsFinished(true);
    checkForUnsubmittedItems();
  };

  // Completed reviews are already durable before the final question advances.
  // Let the user see results immediately while the queue retries in background.
  const checkForUnsubmittedItems = () => {
    if (!apiToken || hasCheckedFinalSubmissionsRef.current) return;

    hasCheckedFinalSubmissionsRef.current = true;
    setSubmittingResults(false);
    void syncPendingProgress(apiToken)
      .then((result) => {
        if (result.sent > 0) {
          hasSubmittedReviewsRef.current = true;
        }
      })
      .catch((error) => {
        console.warn(
          "[Reviews] Pending review delivery will retry later:",
          error,
        );
      })
      .finally(() => {
        void refreshPendingReviewCount();
      });
  };

  useEffect(() => {
    if (!mixedRef.current || isLoading) return;
    mixedRef.current.reportError(mixedLoadError);
    if (mixedLoadError) return;
    mixedRef.current.report(isFinished || !currentQuestion ? null : {
      id: `${currentQuestion.itemId}:${currentQuestion.type}:${questionOccurrence}`,
      retryKey: String(currentQuestion.itemId),
      pending: [...activeQueueRef.current, ...masterQueueRef.current].map(question => {
        const item = reviewItemsRef.current.find(item => item.id === question.itemId);
        return { id: String(question.itemId), subjectId: String(question.itemId), open: Boolean(item && (item.meaningDone || item.readingDone || item.meaningIncorrect > 0 || item.readingIncorrect > 0)) };
      }),
      activate: id => {
        const remaining = [...activeQueueRef.current, ...masterQueueRef.current];
        const selected = remaining.find(question => String(question.itemId) === id);
        if (!selected || selected === remaining[0]) return;
        const next = [selected, ...remaining.filter(question => question !== selected)];
        activeQueueRef.current = next.slice(0, ACTIVE_QUEUE_SIZE);
        masterQueueRef.current = next.slice(ACTIVE_QUEUE_SIZE);
        currentQuestionRef.current = selected;
        setActiveQueue(activeQueueRef.current); setMasterQueue(masterQueueRef.current); setCurrentQuestion(selected); setQuestionOccurrence(value => value + 1);
      },
      keepTurn: backToBackQuestions && currentQuestion.itemId === lastAdvancedItemIdRef.current,
      remaining: Math.max(1, progress.totalItems - progress.completedItems),
    });
  }, [isLoading, isFinished, currentQuestion, questionOccurrence, mixedLoadError, backToBackQuestions, progress.totalItems, progress.completedItems, activeQueue, masterQueue]);

  useEffect(() => {
    mixedRef.current?.reportProgress({ completed: progress.completedItems, total: progress.totalItems });
    mixedRef.current?.reportAccuracy({ correct: progress.correctAnswersCount, answered: progress.answeredCount });
  }, [progress.completedItems, progress.totalItems, progress.correctAnswersCount, progress.answeredCount]);

  useEffect(() => {
    mixedRef.current?.reportPending?.(pendingReviewCount);
  }, [pendingReviewCount]);

  const mixedActive = mixed?.active;
  useEffect(() => {
    if (mixedActive === false) setSrsProgression(null);
  }, [mixedActive]);

  const mixedWrapUpId = mixed?.wrapUpRequest?.id;
  useEffect(() => {
    const request = mixedRef.current?.wrapUpRequest;
    if (!request) return;
    const partialIds = reviewItemsRef.current.filter((item) =>
      !item.submitted && (item.meaningDone || item.readingDone || item.meaningIncorrect > 0 || item.readingIncorrect > 0),
    ).map((item) => item.id);
    const queue = trimMixedWaniKaniQueue([...activeQueueRef.current, ...masterQueueRef.current], request.limit, partialIds);
    const nextActive = queue.slice(0, ACTIVE_QUEUE_SIZE);
    const nextMaster = queue.slice(ACTIVE_QUEUE_SIZE);
    activeQueueRef.current = nextActive;
    masterQueueRef.current = nextMaster;
    currentQuestionRef.current = nextActive[0] ?? null;
    setActiveQueue(nextActive);
    setMasterQueue(nextMaster);
    setCurrentQuestion(nextActive[0] ?? null);
    setIsWrapUpMode(true);
    const remainingCount = new Set(queue.map((question) => question.itemId)).size;
    setProgress((previous) => ({ ...previous, totalItems: previous.completedItems + remainingCount }));
    if (queue.length === 0) {
      isFinishedRef.current = true;
      setIsFinished(true);
    }
  }, [mixedWrapUpId]);

  // Handle back to dashboard
  const handleBackToDashboard = () => {
    closeAnkiUndo();
    void flushDeferredCompletion();
    void refreshRecentMistakes();
    router.dismissAll();
    router.replace({
      pathname: "/",
      params: { refreshLessonsReviews: "true" },
    });
  };

  // Render the current question
  const renderCurrentQuestion = () => {
    // If no current question and queue is empty, check if we're finished
    if (!currentQuestion) {
      // Try to refill the queue if it's empty
      if (activeQueue.length === 0) {
        refillActiveQueueIfNeeded([]);
      }

      // If there's still no active questions, we're finished
      if (activeQueue.length === 0 && masterQueue.length === 0) {
        setIsFinished(true);
        return null;
      }

      // If we have questions in the active queue but no current question, set it
      if (activeQueue.length > 0 && !currentQuestion) {
        setCurrentQuestion(activeQueue[0]);
      }

      // If we still don't have a current question, show loading
      if (!currentQuestion) {
        return (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={theme.secondary} />
            <Text style={[styles.loadingText, { color: theme.textColor }]}>
              Loading next question...
            </Text>
          </View>
        );
      }
    }

    // Find the review item for the current question
    const item = reviewItems.find((item) => item.id === currentQuestion.itemId);
    if (!item) {
      console.error(
        "Could not find item for current question:",
        currentQuestion,
      );
      moveToNextQuestion(); // Skip this item and move to the next
      return null;
    }

    // Optional context sentence hints for vocabulary questions. Review mode
    // starts with Japanese only and lets users reveal translations manually.
    const isVocabularySubject =
      item.subject.object === "vocabulary" ||
      item.subject.object === "kana_vocabulary";
    const contextSentencesHint =
      showVocabContextSentencesInReviews && isVocabularySubject
        ? ((item.subject.data as any).context_sentences ?? [])
            .filter((sentence: any) => typeof sentence?.ja === "string")
            .map((sentence: any) => ({ ja: sentence.ja, en: sentence.en }))
        : undefined;

    return (
      <ReviewQuestionScreen
        key={undoRevision || undefined}
        onUndoLastAnswer={ankiUndo.undo}
        ankiUndoEnabled={undoEnabled}
        hidePreviousAnswer={Boolean(mixed)}
        reviewActive={mixed?.active}
        item={{
          id: item.id,
          subject: item.subject as any,
          srsStage: item.srsStage,
        }}
        questionType={currentQuestion.type}
        onAnswer={handleAnswer}
        onMarkPreviousAnswerWrong={mixed ? undefined : handleMarkPreviousAnswerWrong}
        onAskAgain={handleAskAgain}
        onSkip={handleSkip}
        reviewPermissionWarning={reviewPermissionWarning}
        onDismissReviewPermissionWarning={() =>
          setReviewPermissionWarning(null)
        }
        studyMaterials={studyMaterialsMap.get(item.subjectId)}
        onSynonymAdded={handleSynonymAdded}
        onStudyMaterialNoteUpdated={handleStudyMaterialNoteUpdated}
        contextSentencesHint={contextSentencesHint}
        contextHintDisplayMode="visible"
        contextHintTranslationMode="toggle"
        onExit={() => {
          if (mixedRef.current) {
            mixedRef.current.onExit();
            return;
          }
          const exitReviews = () => {
            closeAnkiUndo();
            void flushDeferredCompletion();
            void refreshRecentMistakes();
            router.dismissAll();
            router.replace({
              pathname: "/",
              params: { refreshLessonsReviews: "true" },
            });
          };

          if (progress.answeredCount === 0) {
            exitReviews();
            return;
          }

          Alert.alert(
            "Exit Reviews",
            undoEnabled ? "Completed reviews will be saved. Unfinished items will be available next time." : "Are you sure you want to exit? Your progress will not be saved.",
            [
              { text: "Cancel", style: "cancel" },
              {
                text: "Exit",
                onPress: exitReviews,
              },
            ],
          );
        }}
        showHeader={true}
        showBackgroundColor={true}
        totalItems={mixed?.progress.total ?? progress.totalItems}
        currentItem={mixed?.accuracy.answered ?? progress.answeredCount}
        completedCount={mixed?.progress.completed ?? progress.completedItems}
        correctAnswersCount={mixed?.accuracy.correct ?? progress.correctAnswersCount}
        srsProgression={srsProgression || undefined}
        onSRSCardDismiss={dismissSRSCard}
        // Wrap up functionality
        isWrapUpAvailable={mixed ? mixed.progress.total - mixed.progress.completed > WRAP_UP_TARGET_SUBJECTS && !mixed.wrapUpRequest : isWrapUpAvailable && !isWrapUpMode}
        isWrapUpMode={isWrapUpMode}
        wrapUpTargetSubjects={WRAP_UP_TARGET_SUBJECTS}
        remainingSubjectsCount={mixed ? mixed.progress.total - mixed.progress.completed : getRemainingSubjectsCount()}
        onWrapUp={mixed?.onWrapUp ?? handleWrapUp}
        acceptCharactersAsCorrectForReading={true}
      />
    );
  };

  const renderPendingReviewSyncBadge = () => {
    if (pendingReviewCount <= 0 || isLoading || isFinished) {
      return null;
    }

    return (
      <View style={styles.pendingSyncBadgeContainer} pointerEvents="none">
        <View
          style={[
            styles.pendingSyncBadge,
            {
              backgroundColor: theme.cardBackground,
              borderColor: theme.border,
            },
          ]}
        >
          <View style={styles.pendingSyncBadgeContent}>
            <MaterialCommunityIcons
              name="wifi-off"
              size={11}
              color={theme.textSecondary}
            />
            <Text
              style={[styles.pendingSyncBadgeText, { color: theme.textColor }]}
            >
              {pendingReviewCount} review{pendingReviewCount === 1 ? "" : "s"}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  // Keep the native answer field mounted until the next provider takes focus.
  // The mixed session hides inactive lanes; reviewActive gates input and focus.

  if (mixedLoadError && mixed) {
    return <View style={[styles.loadingContainer, { backgroundColor: theme.backgroundColor }]}>
      <Text accessibilityRole="alert" style={[styles.loadingText, { color: theme.textColor, textAlign: "center", paddingHorizontal: 24 }]}>{mixedLoadError}</Text>
      <TouchableOpacity accessibilityRole="button" onPress={() => void loadReviews()} style={{ padding: 20 }}>
        <Text style={{ color: theme.primary, fontSize: 16 }}>Retry WaniKani reviews</Text>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" onPress={mixed.onExit} style={{ padding: 16 }}>
        <Text style={{ color: theme.textSecondary }}>Back</Text>
      </TouchableOpacity>
    </View>;
  }

  if (isLoading) {
    return (
      <View
        style={[styles.container, { backgroundColor: theme.backgroundColor }]}
      >
        {mixed?.active !== false ? <StatusBar barStyle={theme.isDark ? "light-content" : "dark-content"} /> : null}
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.secondary} />
          <Text style={[styles.loadingText, { color: theme.textColor }]}>
            Loading reviews...
          </Text>
        </View>
        {renderPendingReviewSyncBadge()}
      </View>
    );
  }

  const renderedQuestion = !isFinished ? renderCurrentQuestion() : null;
  if (mixed && renderedQuestion?.type === ReviewQuestionScreen) {
    retainedMixedQuestionRef.current = renderedQuestion;
  }
  const questionContent = renderedQuestion ?? (mixed && retainedMixedQuestionRef.current
    ? React.cloneElement(retainedMixedQuestionRef.current, { reviewActive: false }) : null);

  return (
    <View
      style={[styles.container, { backgroundColor: theme.backgroundColor }]}
    >
      {mixed?.active !== false ? <StatusBar barStyle={theme.isDark ? "light-content" : "dark-content"} /> : null}

      {!isFinished || mixed ? (
        <View style={styles.reviewContainer}>{questionContent}</View>
      ) : (
        <ReviewResultsScreen
          onUndoLastAnswer={ankiUndo.undo}
          reviewItems={reviewItems as any}
          progress={progress}
          submittingResults={submittingResults}
          onBackToDashboard={handleBackToDashboard}
          onRedo={() => {
            closeAnkiUndo();
            router.replace({
              pathname: "/custom-review",
              params: {
                subjectIds: Array.from(
                  new Set(reviewItems.map((item) => item.subjectId)),
                ).join(","),
                resume: "false",
              },
            });
          }}
        />
      )}
      {renderPendingReviewSyncBadge()}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f6f6f6",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: "#333",
  },
  reviewContainer: {
    flex: 1,
  },
  pendingSyncBadgeContainer: {
    position: "absolute",
    top: 140,
    alignSelf: "center",
    zIndex: 50,
  },
  pendingSyncBadge: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 4,
    minWidth: 82,
  },
  pendingSyncBadgeContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  pendingSyncBadgeText: {
    fontSize: 10,
    fontWeight: "600",
    textAlign: "center",
  },
  progressContainer: {
    position: "absolute",
    top: Platform.OS === "ios" ? 60 : 40,
    right: 16,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
  },
  progressText: {
    color: "white",
    fontWeight: "bold",
    fontSize: 16,
  },
});
