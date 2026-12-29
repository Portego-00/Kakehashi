import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import React from "react";
import { Alert, AppState } from "react-native";

import type ReviewQuestionScreen from "../../src/components/ReviewQuestionScreen";
import type ReviewResultsScreen from "../../src/components/ReviewResultsScreen";
import ReviewScreen from "../(app)/reviews";

let mockQuestionProps: React.ComponentProps<
  typeof ReviewQuestionScreen
> | null = null;
const mockQueueProgress = jest.fn();
const mockPersistProgress = jest.fn(
  async (_payload: unknown): Promise<void> => {},
);
const mockGetReviewCount = jest.fn(async (_apiToken: string) => 1);
const mockGetSubjects = jest.fn(
  async (
    _apiToken: string,
    _params?: { ids?: number[] },
  ): Promise<{ data: unknown[] }> => ({ data: [] }),
);
const mockMarkReviewSubmittedInAssignmentCaches = jest.fn(
  async (..._args: unknown[]) => {},
);
const mockRefresh = jest.fn(async () => {});
let mockHonorReviewExclusions = false;
let mockReviewOrder = "lowestLevelFirst";
let mockBackToBackQuestions = true;
let mockWrapUpTarget = 10;
let mockAnkiCardMode = false;
let mockAnkiGroupQuestions = false;
let mockAnkiUndoEnabled = false;
let mockSrsDisplayMode = "hidden";
let mockRequireTypingBeforeBurn = false;
let mockAnkiScope = "both";
const mockCancelGrade = jest.fn(async () => true);
const mockReleaseGrade = jest.fn(async () => true);
const mockHoldAnkiReview = jest.fn(async (_payload: unknown) => ({
  cancel: mockCancelGrade, release: mockReleaseGrade,
}));
let mockReviewBatchSizeEnabled = false;
let mockReviewBatchSize = 5;
let mockReviewPresetId: string | undefined;
let mockReviewPresetsEnabled = false;
let mockReviewPresets: import("../../src/utils/review-presets").ReviewPreset[] = [];
let mockLearningPageId: string | undefined;
let mockLearningPages: import("../../src/utils/learningPages").LearningPage[] = [];
const mockSubject = {
  id: 1,
  object: "vocabulary",
  data: {
    characters: "学校",
    level: 1,
    meanings: [{ meaning: "school", primary: true, accepted_answer: true }],
    readings: [{ reading: "がっこう", primary: true, accepted_answer: true }],
  },
};
const mockDashboard = {
  currentLevel: 1,
  subjects: [mockSubject],
  assignments: [
    {
      id: 10,
      data: {
        subject_id: 1,
        srs_stage: 3,
        available_at: "2020-01-01T00:00:00Z",
      },
    },
  ],
};
const mockGetAvailableReviews = jest.fn(async (_apiToken: string) => ({
  data: mockDashboard.assignments,
}));
const mockGetCachedAvailableReviews = jest.fn(
  async () =>
    null as {
      data: typeof mockDashboard.assignments;
    } | null,
);
const mockGetLiveAvailableReviews = jest.fn(async (_apiToken: string) => ({
  data: mockDashboard.assignments,
}));
const mockGetPendingProgressAssignmentIds = jest.fn(async () => ({
  lesson: new Set<number>(),
  review: new Set<number>(),
}));
const mockGetStudyMaterials = jest.fn(async (..._args: unknown[]): Promise<{ data: unknown[] }> => ({ data: [] }));
const mockGetCachedStudyMaterials = jest.fn(async (_subjectIds: number[]): Promise<{ data: { subject_id: number; meaning_synonyms: string[]; meaning_note: string; reading_note: string } }[] | null> => []);
let mockAcceptUserSynonymsAsAnswers = false;
let mockAllowMarkingCorrectAnswersWrong = false;

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({
    reviewPresetId: mockReviewPresetId,
    learningPageId: mockLearningPageId,
  }),
  router: { back: jest.fn(), replace: jest.fn(), dismissAll: jest.fn() },
}));
jest.mock("expo-router/react-navigation", () => ({ useIsFocused: () => true }));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("../../src/contexts/AuthContext", () => ({
  useSession: () => ({ isLoading: false }),
}));
jest.mock("../../src/hooks/useDashboardData", () => ({
  useDashboardData: () => ({
    dashboardData: mockDashboard,
    refreshLessonsAndReviews: mockRefresh,
    refreshRecentMistakes: mockRefresh,
  }),
}));
jest.mock("../../src/hooks/useBluetoothAudioKeepAlive", () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock("../../src/hooks/useActivityTracking", () => ({
  useActivityTracking: jest.fn(),
}));
jest.mock("../../src/utils/store", () => ({
  useAuthStore: () => ({ apiToken: "test-token" }),
  useSettingsStore: Object.assign(() => ({
    ankiCardMode: mockAnkiCardMode,
    ankiGroupQuestions: mockAnkiGroupQuestions,
    ankiCardModeScope: mockAnkiScope,
    ankiUndoEnabled: mockAnkiUndoEnabled,
    requireTypingBeforeBurn: mockRequireTypingBeforeBurn,
    reviewOrder: mockReviewOrder,
    reviewTypeOrderEnabled: false,
    prioritizeCriticalItems: false,
    acceptUserSynonymsAsAnswers: mockAcceptUserSynonymsAsAnswers,
    backToBackQuestions: mockBackToBackQuestions,
    reviewQuestionOrderEnabled: true,
    meaningFirst: true,
    srsProgressionCardDisplayMode: mockSrsDisplayMode,
    backToBackImmediateRetryIncorrect: true,
    reviewBatchSizeEnabled: mockReviewBatchSizeEnabled,
    reviewBatchSize: mockReviewBatchSize,
    reviewPresetsEnabled: mockReviewPresetsEnabled,
    reviewPresets: mockReviewPresets,
    learningPages: mockLearningPages,
    reviewWrapUpTargetSubjects: mockWrapUpTarget,
    autoplayVocabularyAudio: false,
    showAnswerStopSubjectDetails: false,
    showVocabContextSentencesInReviews: false,
    allowMarkingCorrectAnswersWrong: mockAllowMarkingCorrectAnswersWrong,
  }), { getState: () => ({ honorReviewExclusions: mockHonorReviewExclusions }) }),
}));
jest.mock("../../src/utils/theme", () => ({
  useTheme: () => ({
    theme: { backgroundColor: "#fff", textColor: "#111", secondary: "#666" },
  }),
}));
jest.mock("../../src/utils/api", () => ({
  ApiError: Error,
  getAvailableReviews: (apiToken: string) => mockGetAvailableReviews(apiToken),
  getCachedAvailableReviews: () => mockGetCachedAvailableReviews(),
  getLiveAvailableReviews: (apiToken: string) =>
    mockGetLiveAvailableReviews(apiToken),
  getReviewCount: (apiToken: string) => mockGetReviewCount(apiToken),
  getSubjects: (apiToken: string, params?: { ids?: number[] }) =>
    mockGetSubjects(apiToken, params),
  getStudyMaterials: (...args: unknown[]) => mockGetStudyMaterials(...args),
  isAssignmentInReviewQueueState: () => true,
  isRateLimitError: () => false,
  isUnauthorizedError: () => false,
}));
jest.mock("../../src/utils/cache", () => ({
  getAllSubjects: jest.fn(),
  getStudyMaterialsFromPermanentCache: (subjectIds: number[]) =>
    mockGetCachedStudyMaterials(subjectIds),
}));
jest.mock("../../src/services/errorService", () => ({
  errorService: { logError: jest.fn() },
}));
jest.mock("../../src/services/offlineStudyProgressService", () => ({
  attemptPendingProgressSend: (...args: unknown[]) =>
    mockQueueProgress(...args),
  getPendingProgressAssignmentIds: () => mockGetPendingProgressAssignmentIds(),
  getPendingProgressCounts: jest.fn(async () => ({ lesson: 0, review: 0 })),
  holdAnkiReview: (_token: string, payload: unknown) => mockHoldAnkiReview(payload),
  queueProgress: (_token: string, payload: unknown) =>
    mockPersistProgress(payload),
  queueProgressAndAttemptSend: (...args: unknown[]) =>
    mockQueueProgress(...args),
  syncPendingProgress: jest.fn(async () => ({ sent: 0 })),
}));
jest.mock("../../src/services/studyProgressAssignmentCacheService", () => ({
  markReviewSubmittedInAssignmentCaches: (...args: unknown[]) =>
    mockMarkReviewSubmittedInAssignmentCaches(...args),
}));
jest.mock("../../src/components/ReviewQuestionScreen", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { Text } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return {
    __esModule: true,
    default: (props: typeof mockQuestionProps) => {
      mockQuestionProps = props;
      return <Text testID="accounting-question">{props?.questionType}</Text>;
    },
  };
});
jest.mock("../../src/components/ReviewResultsScreen", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { Text, TouchableOpacity, View } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return {
    __esModule: true,
    default: ({ submittingResults, onRedo, onUndoLastAnswer }: React.ComponentProps<typeof ReviewResultsScreen>) => (
      <View>
        <Text>{submittingResults ? "Submitting" : "Results"}</Text>
        {onUndoLastAnswer && <Text onPress={onUndoLastAnswer}>Undo last answer</Text>}
        {!submittingResults ? <TouchableOpacity onPress={onRedo} accessibilityLabel="Redo"><Text>Redo</Text></TouchableOpacity> : null}
      </View>
    ),
  };
});

function currentQuestion() {
  if (!mockQuestionProps) throw new Error("Review question has not loaded");
  return mockQuestionProps;
}

async function answerCurrent(isCorrect: boolean, wasIncorrect = false) {
  const question = currentQuestion();
  await act(async () => {
    question.onAnswer(
      question.item,
      question.questionType,
      isCorrect,
      wasIncorrect,
      false,
    );
  });
}

async function answerCurrentAndWaitForNextQuestion() {
  const previousQuestionKey = `${currentQuestion().item.id}:${currentQuestion().questionType}`;
  await answerCurrent(true);
  await waitFor(() => {
    const nextQuestionKey = `${currentQuestion().item.id}:${currentQuestion().questionType}`;
    expect(nextQuestionKey).not.toBe(previousQuestionKey);
  });
}

function addCachedReviews(totalCount: number) {
  for (let index = 1; index < totalCount; index += 1) {
    mockDashboard.subjects.push({
      ...mockSubject,
      id: index + 1,
      data: { ...mockSubject.data, characters: `subject-${index + 1}` },
    });
    mockDashboard.assignments.push({
      id: 10 + index,
      data: {
        subject_id: index + 1,
        srs_stage: 3,
        available_at: "2020-01-01T00:00:00Z",
      },
    });
  }
}

describe("review parent manual-correction accounting", () => {
  it("does not start or submit a vocabulary item excluded in cached notes", async () => {
    mockHonorReviewExclusions = true;
    const original = mockDashboard.assignments[0];
    mockDashboard.assignments[0] = { ...original, data: { ...original.data, subject_type: "vocabulary" } } as typeof original;
    mockGetCachedStudyMaterials.mockResolvedValue([{ data: { subject_id: 1, meaning_note: "#tsurukameExclude", reading_note: "", meaning_synonyms: [] } }]);
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    try {
      render(<ReviewScreen />);
      await waitFor(() => expect(alert).toHaveBeenCalledWith("No Reviews Available", expect.any(String), expect.any(Array)));
      expect(mockQuestionProps).toBeNull();
      expect(mockPersistProgress).not.toHaveBeenCalled();
      expect(mockQueueProgress).not.toHaveBeenCalled();
    } finally {
      mockDashboard.assignments[0] = original;
      alert.mockRestore();
    }
  });

  beforeEach(() => {
    mockDashboard.subjects.splice(1);
    mockDashboard.assignments.splice(1);
    mockReviewOrder = "lowestLevelFirst";
    mockBackToBackQuestions = true;
    mockWrapUpTarget = 10;
    mockAnkiCardMode = false;
    mockAnkiGroupQuestions = false;
    mockAnkiUndoEnabled = false;
    mockSrsDisplayMode = "hidden";
    mockRequireTypingBeforeBurn = false;
    mockAnkiScope = "both";
    mockHoldAnkiReview.mockClear();
    mockReleaseGrade.mockClear();
    mockCancelGrade.mockClear();
    mockReviewBatchSizeEnabled = false;
    mockReviewBatchSize = 5;
    mockReviewPresetId = undefined;
    mockReviewPresetsEnabled = false;
    mockReviewPresets = [];
    mockLearningPageId = undefined;
    mockLearningPages = [];
    mockAcceptUserSynonymsAsAnswers = false;
    mockAllowMarkingCorrectAnswersWrong = false;
    mockHonorReviewExclusions = false;
    mockQuestionProps = null;
    mockQueueProgress.mockReset();
    mockPersistProgress.mockReset();
    mockPersistProgress.mockResolvedValue(undefined);
    mockGetReviewCount.mockReset();
    mockGetReviewCount.mockResolvedValue(1);
    mockGetSubjects.mockReset();
    mockGetSubjects.mockResolvedValue({ data: [] });
    mockGetStudyMaterials.mockReset();
    mockGetStudyMaterials.mockResolvedValue({ data: [] });
    mockGetCachedStudyMaterials.mockReset();
    mockGetCachedStudyMaterials.mockResolvedValue([]);
    mockMarkReviewSubmittedInAssignmentCaches.mockReset();
    mockMarkReviewSubmittedInAssignmentCaches.mockResolvedValue(undefined);
    mockGetAvailableReviews.mockReset();
    mockGetAvailableReviews.mockResolvedValue({
      data: mockDashboard.assignments,
    });
    mockGetCachedAvailableReviews.mockReset();
    mockGetCachedAvailableReviews.mockResolvedValue(null);
    mockGetLiveAvailableReviews.mockReset();
    mockGetLiveAvailableReviews.mockResolvedValue({
      data: mockDashboard.assignments,
    });
    mockGetPendingProgressAssignmentIds.mockReset();
    mockGetPendingProgressAssignmentIds.mockResolvedValue({
      lesson: new Set<number>(),
      review: new Set<number>(),
    });
    mockQueueProgress.mockResolvedValue({
      queued: false,
      response: {
        data: { starting_srs_stage: 3, ending_srs_stage: 4 },
        resources_updated: {
          assignment: {
            data: { srs_stage: 4, available_at: "2030-01-01T00:00:00Z" },
          },
        },
      },
    });
  });

  it("wraps up every half-answered subject when retries push the session over the target", async () => {
    mockBackToBackQuestions = false;
    mockWrapUpTarget = 5;
    addCachedReviews(7);
    // Space readings four questions apart, then send missed readings to the back.
    const random = jest.spyOn(Math, "random").mockReturnValue(0.6);
    try {
      const screen = render(<ReviewScreen />);
      await waitFor(() => expect(currentQuestion().isWrapUpAvailable).toBe(true));
      random.mockReturnValue(0.99);

      const started = new Set<number>();
      for (let i = 0; i < 9; i++) {
        const { item, questionType } = currentQuestion();
        if (questionType === "meaning") started.add(item.id);
        await answerCurrent(questionType === "meaning", questionType === "reading");
      }
      expect(started.size).toBe(5);
      expect(mockPersistProgress).not.toHaveBeenCalled();
      const current = currentQuestion().item.id;
      expect(started.has(current)).toBe(false);

      act(() => currentQuestion().onWrapUp!());
      expect(currentQuestion().item.id).toBe(current);
      expect(currentQuestion().remainingSubjectsCount).toBe(6);
      // Five pending readings and both sides of the current subject.
      for (let i = 0; i < 7; i++) await answerCurrent(true);
      expect(screen.getByText("Results")).toBeTruthy();
      const saved = mockPersistProgress.mock.calls.map(([payload]) =>
        (payload as { assignmentId: number }).assignmentId,
      );
      expect(saved).toHaveLength(6);
      expect(new Set(saved)).toEqual(new Set([...started, current]));
    } finally {
      random.mockRestore();
    }
  });

  describe("opt-in Anki undo", () => {
    beforeEach(() => {
      mockAnkiUndoEnabled = true;
      mockAnkiCardMode = true;
    });

    const undo = async () => {
      expect(currentQuestion().onUndoLastAnswer).toBeDefined();
      await act(async () => { await currentQuestion().onUndoLastAnswer!(); });
    };

    const grouped = async (meaning: boolean, reading: boolean) => {
      const q = currentQuestion();
      await act(async () => {
        q.onAnswer(q.item, "meaning", meaning, !meaning, true);
        q.onAnswer(q.item, "reading", reading, !reading, true);
      });
    };

    it.each([true, false])("does not show a green SRS popup after an incorrect Anki grade with undo %s", async (enabled) => {
      mockAnkiUndoEnabled = enabled;
      mockAnkiGroupQuestions = true;
      mockSrsDisplayMode = "compact";
      mockReviewOrder = "ascendingSrsStage";
      addCachedReviews(2);
      mockDashboard.assignments[1].data.srs_stage = 1;
      mockQueueProgress.mockResolvedValueOnce({
        queued: false,
        response: {
          data: { starting_srs_stage: 1, ending_srs_stage: 2 },
          resources_updated: { assignment: { data: { srs_stage: 2, available_at: null } } },
        },
      });
      const screen = render(<ReviewScreen />);
      await screen.findByTestId("accounting-question");
      const first = currentQuestion().item.id;
      await grouped(true, true);
      expect(currentQuestion().item.id).not.toBe(first);
      const second = currentQuestion().item.id;
      expect(mockQueueProgress).toHaveBeenCalledTimes(enabled ? 0 : 1);
      expect(currentQuestion().srsProgression).toMatchObject({
        isCorrect: true, newLevel: "Apprentice II", nextReviewInterval: "4h",
      });

      await grouped(false, true);
      expect(currentQuestion().srsProgression).toBeUndefined();
      expect(mockQueueProgress).toHaveBeenCalledTimes(1);
      expect(mockQueueProgress.mock.calls[0][1]).toBe(first);
      expect(currentQuestion()).toMatchObject({ currentItem: 2, correctAnswersCount: 1, completedCount: 1 });
      await grouped(true, true);
      await screen.findByText("Results");
      expect(enabled ? mockHoldAnkiReview : mockPersistProgress).toHaveBeenLastCalledWith(
        expect.objectContaining({ assignmentId: second, meaningIncorrectCount: 1, readingIncorrectCount: 0 }),
      );
    });

    it("shows Burned immediately and replaces it on the next correct Anki grade", async () => {
      mockAnkiGroupQuestions = true;
      mockSrsDisplayMode = "normal";
      mockReviewOrder = "descendingSrsStage";
      addCachedReviews(3);
      mockDashboard.assignments[1].data.srs_stage = 8;
      mockQueueProgress.mockResolvedValueOnce({
        queued: false,
        response: {
          data: { starting_srs_stage: 8, ending_srs_stage: 9 },
          resources_updated: { assignment: { data: { srs_stage: 9, available_at: null } } },
        },
      });
      const screen = render(<ReviewScreen />);
      await screen.findByTestId("accounting-question");
      const burnId = currentQuestion().item.id;
      expect(currentQuestion().item.srsStage).toBe(8);

      await grouped(true, true);
      expect(mockQueueProgress).not.toHaveBeenCalled();
      expect(currentQuestion().srsProgression).toMatchObject({
        newLevel: "Burned", newStage: 9, isCorrect: true,
      });

      await grouped(true, true);
      expect(mockQueueProgress).toHaveBeenCalledTimes(1);
      expect(mockQueueProgress.mock.calls[0][1]).toBe(burnId);
      expect(currentQuestion().srsProgression).toMatchObject({
        newLevel: "Apprentice IV", newStage: 4, isCorrect: true,
      });
    });

    it("keeps a late confirmation from replacing the red SRS popup for a retried card", async () => {
      mockSrsDisplayMode = "normal";
      addCachedReviews(3);
      let confirm!: (result: unknown) => void;
      mockQueueProgress.mockImplementationOnce(() => new Promise(resolve => { confirm = resolve; }));
      const screen = render(<ReviewScreen />);
      await screen.findByTestId("accounting-question");
      await answerCurrent(true);
      await answerCurrent(true);
      expect(currentQuestion().srsProgression).toMatchObject({ isCorrect: true, newStage: 4 });

      const second = currentQuestion().item.id;
      await answerCurrent(false);
      expect(currentQuestion().srsProgression).toBeUndefined();
      await answerCurrent(true);
      await answerCurrent(true);
      expect(mockHoldAnkiReview).toHaveBeenLastCalledWith(
        expect.objectContaining({ assignmentId: second, meaningIncorrectCount: 1, readingIncorrectCount: 0 }),
      );
      const retryPopup = currentQuestion().srsProgression;
      expect(retryPopup).toMatchObject({ isCorrect: false, newLevel: "Apprentice II", newStage: 2 });
      await act(async () => {
        confirm({
          queued: false,
          response: {
            data: { starting_srs_stage: 3, ending_srs_stage: 4 },
            resources_updated: { assignment: { data: { srs_stage: 4, available_at: null } } },
          },
        });
      });
      expect(currentQuestion().srsProgression).toBe(retryPopup);
      await undo();
      expect(currentQuestion().item.id).toBe(second);
      expect(currentQuestion().srsProgression).toBeUndefined();
    });

    it("does not reopen dismissed SRS feedback when an offline held review is released", async () => {
      mockSrsDisplayMode = "normal";
      mockQueueProgress.mockResolvedValueOnce({ queued: true, response: null });
      addCachedReviews(2);
      const screen = render(<ReviewScreen />);
      await screen.findByTestId("accounting-question");
      await answerCurrent(true);
      await answerCurrent(true);
      act(() => currentQuestion().onSRSCardDismiss!());
      await answerCurrent(true);
      expect(mockQueueProgress).toHaveBeenCalledTimes(1);
      expect(currentQuestion().srsProgression).toBeUndefined();
    });

    it("restores a wrong answer and its retry queue without retaining a penalty", async () => {
      const screen = render(<ReviewScreen />);
      await screen.findByTestId("accounting-question");
      expect(currentQuestion().onUndoLastAnswer).toBeUndefined();
      await answerCurrent(false);
      await undo();
      expect(currentQuestion()).toMatchObject({ questionType: "meaning", currentItem: 0, correctAnswersCount: 0 });
      expect(currentQuestion().onUndoLastAnswer).toBeUndefined();
      await answerCurrent(true);
      await answerCurrent(true);
      await screen.findByText("Results");
      expect(mockHoldAnkiReview).toHaveBeenCalledWith(expect.objectContaining({ meaningIncorrectCount: 0 }));
      expect(mockQueueProgress).not.toHaveBeenCalled();
      await act(async () => { fireEvent.press(screen.getByText("Undo last answer")); });
      expect(mockCancelGrade).toHaveBeenCalledTimes(1);
      expect(currentQuestion()).toMatchObject({ questionType: "reading", completedCount: 0, currentItem: 1 });
      screen.unmount();
      expect(mockReleaseGrade).not.toHaveBeenCalled();
    });

    it("requires both typed answers before burn and keeps the other Anki cards grouped", async () => {
      mockAnkiGroupQuestions = true;
      mockRequireTypingBeforeBurn = true;
      mockReviewOrder = "descendingSrsStage";
      addCachedReviews(2);
      mockDashboard.assignments[1].data.srs_stage = 8;
      const screen = render(<ReviewScreen />);
      await screen.findByTestId("accounting-question");
      expect(currentQuestion()).toMatchObject({ forceTypedAnswer: true, questionType: "meaning" });
      await answerCurrent(true);
      expect(mockPersistProgress).not.toHaveBeenCalled();
      expect(currentQuestion()).toMatchObject({ forceTypedAnswer: true, questionType: "reading" });
      expect(currentQuestion().onUndoLastAnswer).toBeUndefined();
      await answerCurrent(true);
      expect(mockPersistProgress).toHaveBeenCalledTimes(1);
      expect(mockHoldAnkiReview).not.toHaveBeenCalled();
      expect(currentQuestion()).toMatchObject({ forceTypedAnswer: false, item: { srsStage: 3 } });
      await grouped(true, true);
      await screen.findByText("Results");
      expect(mockHoldAnkiReview).toHaveBeenCalledTimes(1);
    });

    it("undoes both parts of a grouped grade together and releases only the preceding card", async () => {
      mockAnkiGroupQuestions = true;
      addCachedReviews(2);
      const screen = render(<ReviewScreen />);
      await screen.findByTestId("accounting-question");
      const first = currentQuestion().item.id;
      await grouped(false, true);
      await undo();
      expect(currentQuestion().item.id).toBe(first);
      expect(currentQuestion().currentItem).toBe(0);
      await grouped(true, true);
      expect(currentQuestion().item.id).not.toBe(first);
      expect(mockQueueProgress).not.toHaveBeenCalled();
      await grouped(true, true);
      await screen.findByText("Results");
      expect(mockHoldAnkiReview).toHaveBeenCalledTimes(2);
      expect(mockReleaseGrade).toHaveBeenCalledTimes(1);
      expect(mockQueueProgress).toHaveBeenCalledTimes(1);
      expect(mockQueueProgress.mock.calls[0][1]).toBe(first);
      screen.unmount();
      await waitFor(() => expect(mockQueueProgress).toHaveBeenCalledTimes(2));
    });

    it("keeps Undo on a cancelled exit and commits the grade when exit is confirmed", async () => {
      mockAnkiGroupQuestions = true;
      addCachedReviews(2);
      const screen = render(<ReviewScreen />);
      await screen.findByTestId("accounting-question");
      await grouped(true, true);
      const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
      try {
        act(() => currentQuestion().onExit?.());
        const buttons = alert.mock.calls[0][2]!;
        expect(buttons.find(button => button.text === "Cancel")?.style).toBe("cancel");
        expect(currentQuestion().onUndoLastAnswer).toBeDefined();
        expect(mockQueueProgress).not.toHaveBeenCalled();
        await act(async () => { buttons.find(button => button.text === "Exit")!.onPress!(); });
        expect(mockQueueProgress).toHaveBeenCalledTimes(1);
        expect(currentQuestion().onUndoLastAnswer).toBeUndefined();
      } finally { alert.mockRestore(); screen.unmount(); }
    });

    it("keeps live queue additions when undoing an Anki grade", async () => {
      let finishRefresh!: (value: { data: typeof mockDashboard.assignments }) => void;
      mockGetLiveAvailableReviews.mockImplementation(() => new Promise(resolve => { finishRefresh = resolve; }));
      const screen = render(<ReviewScreen />);
      await screen.findByTestId("accounting-question");
      await answerCurrent(true);
      await act(async () => { finishRefresh({ data: [
        mockDashboard.assignments[0], { ...mockDashboard.assignments[0], id: 11 },
      ] }); });
      await undo();
      expect(currentQuestion()).toMatchObject({ questionType: "meaning", totalItems: 2, currentItem: 0 });
      await answerCurrent(true);
      await answerCurrent(true);
      expect(currentQuestion().item.id).toBe(11);
      screen.unmount();
    });

    it("delivers a completed card when the screen closes during its local write", async () => {
      let finishWrite!: (value: Awaited<ReturnType<typeof mockHoldAnkiReview>>) => void;
      mockHoldAnkiReview.mockImplementationOnce(() => new Promise(resolve => { finishWrite = resolve; }));
      mockAnkiGroupQuestions = true;
      const screen = render(<ReviewScreen />);
      await screen.findByTestId("accounting-question");
      await grouped(true, true);
      expect(mockHoldAnkiReview).toHaveBeenCalledTimes(1);
      screen.unmount();
      await act(async () => { finishWrite({ cancel: mockCancelGrade, release: mockReleaseGrade }); });
      expect(mockReleaseGrade).toHaveBeenCalledTimes(1);
      expect(mockQueueProgress).toHaveBeenCalledTimes(1);
    });

    it("closes undo on background and does not send the grade twice on exit", async () => {
      mockAnkiGroupQuestions = true;
      addCachedReviews(2);
      const listener = jest.mocked(AppState.addEventListener);
      listener.mockClear();
      const screen = render(<ReviewScreen />);
      await screen.findByTestId("accounting-question");
      await grouped(true, true);
      await act(async () => {
        for (const [event, fn] of listener.mock.calls) if (event === "change") fn("background");
      });
      expect(currentQuestion().onUndoLastAnswer).toBeUndefined();
      expect(mockQueueProgress).toHaveBeenCalledTimes(1);
      screen.unmount();
      expect(mockReleaseGrade).toHaveBeenCalledTimes(1);
    });

    it.each(["disabled", "typing", "meanings only"])("keeps normal submission for %s", async mode => {
      if (mode === "disabled") mockAnkiUndoEnabled = false;
      if (mode === "typing") mockAnkiCardMode = false;
      if (mode === "meanings only") mockAnkiScope = "meaning";
      const screen = render(<ReviewScreen />);
      await screen.findByTestId("accounting-question");
      await answerCurrent(true);
      expect(Boolean(currentQuestion().onUndoLastAnswer)).toBe(mode === "meanings only");
      await answerCurrent(true);
      await screen.findByText("Results");
      expect(screen.queryByText("Undo last answer")).toBeNull();
      expect(mockHoldAnkiReview).not.toHaveBeenCalled();
      expect(mockPersistProgress).toHaveBeenCalledTimes(1);
      screen.unmount();
    });
  });

  describe("marking the previous correct answer wrong", () => {
    const markPrevious = (
      item: { id: number; subject: any },
      questionType: "meaning" | "reading",
    ) => {
      let changed: boolean | undefined;
      act(() => {
        changed = currentQuestion().onMarkPreviousAnswerWrong?.(item, questionType);
      });
      return changed;
    };
    const answerAndRemember = async (isCorrect = true) => {
      const { item, questionType } = currentQuestion();
      await answerCurrent(isCorrect);
      return { item, questionType };
    };
    const payloadFor = (assignmentId: number) =>
      mockPersistProgress.mock.calls
        .map(([payload]) => payload as { assignmentId: number; meaningIncorrectCount: number; readingIncorrectCount: number })
        .filter((payload) => payload.assignmentId === assignmentId);

    beforeEach(() => {
      mockAllowMarkingCorrectAnswersWrong = true;
    });

    it("is not offered when the setting is off", async () => {
      mockAllowMarkingCorrectAnswersWrong = false;
      addCachedReviews(2);
      const screen = render(<ReviewScreen />);
      await screen.findByTestId("accounting-question");
      expect(currentQuestion().onMarkPreviousAnswerWrong).toBeDefined();
      const first = await answerAndRemember();
      const second = await answerAndRemember();
      expect(first.item.id).toBe(second.item.id);
      // Without the setting the completed item is saved immediately.
      expect(mockPersistProgress).toHaveBeenCalledTimes(1);
      expect(markPrevious(second.item, second.questionType)).toBe(false);
      screen.unmount();
    });

    it("holds a completed item until the next answer, then saves it unchanged", async () => {
      addCachedReviews(2);
      const screen = render(<ReviewScreen />);
      await screen.findByTestId("accounting-question");
      const meaning = await answerAndRemember();
      const reading = await answerAndRemember();
      expect([meaning.questionType, reading.questionType]).toEqual(["meaning", "reading"]);
      expect(mockPersistProgress).not.toHaveBeenCalled();
      expect(currentQuestion().item.id).not.toBe(reading.item.id);

      await answerAndRemember();
      expect(payloadFor(reading.item.id)).toEqual([
        expect.objectContaining({ meaningIncorrectCount: 0, readingIncorrectCount: 0 }),
      ]);
      // Once saved, the earlier answer can no longer be changed.
      expect(markPrevious(reading.item, "reading")).toBe(false);
      screen.unmount();
    });

    it("turns a held completion into a wrong answer and asks it again", async () => {
      mockSrsDisplayMode = "normal";
      addCachedReviews(2);
      const screen = render(<ReviewScreen />);
      await screen.findByTestId("accounting-question");
      await answerAndRemember();
      const reading = await answerAndRemember();
      expect(currentQuestion().srsProgression).toMatchObject({ isCorrect: true, newStage: 4 });
      expect(markPrevious(reading.item, "reading")).toBe(true);
      expect(currentQuestion().srsProgression).toBeUndefined();
      expect(currentQuestion().correctAnswersCount).toBe(1);

      // Finish the session; the undone reading must come back before results.
      const asked: string[] = [];
      for (let guard = 0; guard < 10 && !screen.queryByText("Results"); guard += 1) {
        const { item, questionType } = currentQuestion();
        asked.push(`${item.id}:${questionType}`);
        await answerCurrent(true);
      }
      await screen.findByText("Results");
      expect(asked).toContain(`${reading.item.id}:reading`);
      expect(payloadFor(reading.item.id)).toEqual([
        expect.objectContaining({ meaningIncorrectCount: 0, readingIncorrectCount: 1 }),
      ]);
      screen.unmount();
    });

    it("reverts an answer whose item is not finished yet", async () => {
      addCachedReviews(2);
      const screen = render(<ReviewScreen />);
      await screen.findByTestId("accounting-question");
      const meaning = await answerAndRemember();
      expect(meaning.questionType).toBe("meaning");
      expect(markPrevious(meaning.item, "meaning")).toBe(true);
      expect(markPrevious(meaning.item, "meaning")).toBe(false);

      for (let guard = 0; guard < 10 && !screen.queryByText("Results"); guard += 1) {
        await answerCurrent(true);
      }
      await screen.findByText("Results");
      expect(payloadFor(meaning.item.id)).toEqual([
        expect.objectContaining({ meaningIncorrectCount: 1, readingIncorrectCount: 0 }),
      ]);
      screen.unmount();
    });

    it("saves the last item of the session right away", async () => {
      const screen = render(<ReviewScreen />);
      await screen.findByTestId("accounting-question");
      await answerAndRemember();
      const reading = await answerAndRemember();
      await screen.findByText("Results");
      expect(payloadFor(reading.item.id)).toHaveLength(1);
      screen.unmount();
    });

    it("saves a held completion when the review screen closes", async () => {
      addCachedReviews(2);
      const screen = render(<ReviewScreen />);
      await screen.findByTestId("accounting-question");
      await answerAndRemember();
      const reading = await answerAndRemember();
      expect(mockPersistProgress).not.toHaveBeenCalled();
      screen.unmount();
      await waitFor(() => expect(payloadFor(reading.item.id)).toHaveLength(1));
    });
  });

  it("submits a meaning-only Enlightened item after one typed answer", async () => {
    mockAnkiCardMode = true;
    mockAnkiGroupQuestions = true;
    mockRequireTypingBeforeBurn = true;
    mockReviewOrder = "descendingSrsStage";
    addCachedReviews(2);
    mockDashboard.assignments[1].data.srs_stage = 8;
    mockDashboard.subjects[1].object = "kana_vocabulary";
    mockDashboard.subjects[1].data.readings = [];
    const screen = render(<ReviewScreen />);
    await screen.findByTestId("accounting-question");
    expect(currentQuestion()).toMatchObject({ forceTypedAnswer: true, questionType: "meaning" });
    await answerCurrent(true);
    expect(mockPersistProgress).toHaveBeenCalledWith(expect.objectContaining({ assignmentId: 11, readingIncorrectCount: 0 }));
    expect(currentQuestion().item.id).toBe(10);
  });

  it("regroups a cached Enlightened item if the live assignment is now Master", async () => {
    mockAnkiCardMode = true;
    mockAnkiGroupQuestions = true;
    mockRequireTypingBeforeBurn = true;
    mockReviewOrder = "descendingSrsStage";
    addCachedReviews(2);
    mockDashboard.assignments[1].data.srs_stage = 8;
    let finishRefresh!: (value: { data: typeof mockDashboard.assignments }) => void;
    mockGetLiveAvailableReviews.mockImplementation(() => new Promise(resolve => { finishRefresh = resolve; }));
    const screen = render(<ReviewScreen />);
    await screen.findByTestId("accounting-question");
    expect(currentQuestion().forceTypedAnswer).toBe(true);
    const [other, cached] = mockDashboard.assignments;
    await act(async () => finishRefresh({ data: [other, { ...cached, data: { ...cached.data, srs_stage: 7 } }] }));
    const card = currentQuestion();
    expect(card.forceTypedAnswer).toBe(false);
    await act(async () => {
      card.onAnswer(card.item, "meaning", true, false, true);
      card.onAnswer(card.item, "reading", true, false, true);
    });
    expect(currentQuestion().item.id).toBe(10);
  });

  it("renders cached assignments while live reconciliation is still pending", async () => {
    mockGetLiveAvailableReviews.mockImplementation(() => new Promise(() => {}));

    const screen = render(<ReviewScreen />);

    await screen.findByTestId("accounting-question", {}, { timeout: 500 });
    expect(currentQuestion().item.id).toBe(10);
    expect(mockGetLiveAvailableReviews).toHaveBeenCalledWith("test-token");
    screen.unmount();
  });

  it("repeats regular reviews as custom practice without submitting them again", async () => {
    addCachedReviews(2);
    const screen = render(<ReviewScreen />);
    await screen.findByTestId("accounting-question");
    for (let index = 0; index < 4; index += 1) {
      await answerCurrent(true);
    }
    await screen.findByText("Results");
    expect(mockPersistProgress).toHaveBeenCalledTimes(2);
    fireEvent.press(screen.getByLabelText("Redo"));
    const replay = jest.mocked(router.replace).mock.calls.at(-1)?.[0];
    expect(replay).toMatchObject({ pathname: "/custom-review", params: { resume: "false" } });
    expect(typeof replay === "object" && replay.params?.subjectIds?.toString().split(",").sort()).toEqual(["1", "2"]);
    expect(mockPersistProgress).toHaveBeenCalledTimes(2);
    screen.unmount();
  });

  it("loads the chosen preset's size and order without changing the defaults", async () => {
    addCachedReviews(6);
    mockDashboard.assignments.forEach((assignment, index) => { assignment.data.srs_stage = index + 1; });
    mockReviewBatchSizeEnabled = true;
    mockReviewBatchSize = 50;
    mockReviewPresetsEnabled = true;
    mockReviewPresetId = "quick";
    mockReviewPresets = [{ id: "quick", name: "Quick", batchSize: 5, reviewOrder: "descendingSrsStage" }];
    const screen = render(<ReviewScreen />);
    await screen.findByTestId("accounting-question");
    expect(currentQuestion().totalItems).toBe(5);
    expect(currentQuestion().item.id).toBe(15);
    expect(mockReviewBatchSize).toBe(50);
    expect(mockReviewOrder).toBe("lowestLevelFirst");
    mockDashboard.assignments[0].data.srs_stage = 3;
    screen.unmount();
  });

  it("only queues reviews that match the launch learning page", async () => {
    addCachedReviews(3);
    mockDashboard.subjects[1] = { ...mockDashboard.subjects[1], object: "kanji" };
    mockLearningPageId = "kanji-page";
    mockLearningPages = [{
      id: "kanji-page",
      name: "Kanji",
      filter: { subjectTypes: ["kanji"], minLevel: null, maxLevel: null, jlptLevels: [], srsGroups: [], criticalOnly: false },
    }];
    const screen = render(<ReviewScreen />);
    await screen.findByTestId("accounting-question");
    expect(currentQuestion().totalItems).toBe(1);
    expect(currentQuestion().item.id).toBe(11);
    screen.unmount();
  });

  it.each([
    { label: "without a batch limit", batchSize: undefined },
    { label: "with a 1-item batch", batchSize: 1 },
    { label: "with a 5-item batch", batchSize: 5 },
  ])(
    "keeps the first visible question when an unchanged live queue refreshes $label",
    async ({ batchSize }) => {
      mockReviewBatchSizeEnabled = batchSize !== undefined;
      mockReviewBatchSize = batchSize ?? 5;
      const availableCount = (batchSize ?? 5) + 1;
      const expectedBatchCount = batchSize ?? availableCount;
      addCachedReviews(availableCount);
      let finishLiveReviews:
        | ((response: { data: typeof mockDashboard.assignments }) => void)
        | undefined;
      mockGetLiveAvailableReviews.mockImplementation(
        () =>
          new Promise((resolve) => {
            finishLiveReviews = resolve;
          }),
      );
      const randomSpy = jest.spyOn(Math, "random").mockReturnValue(0.99);
      const screen = render(<ReviewScreen />);

      try {
        await screen.findByTestId("accounting-question");
        expect(currentQuestion().item.id).toBe(10);
        const firstQuestionType = currentQuestion().questionType;
        expect(currentQuestion().totalItems).toBe(expectedBatchCount);

        // The response contains exactly the same due reviews. Only the random
        // tie-break order changes between the cached and live preparations.
        randomSpy.mockReturnValue(0);
        await act(async () => {
          finishLiveReviews?.({ data: [...mockDashboard.assignments] });
        });

        expect(mockGetLiveAvailableReviews).toHaveBeenCalledTimes(1);
        expect(mockGetPendingProgressAssignmentIds).toHaveBeenCalledTimes(2);
        expect(currentQuestion().item.id).toBe(10);
        expect(currentQuestion().questionType).toBe(firstQuestionType);
        expect(currentQuestion().totalItems).toBe(expectedBatchCount);
        expect(mockPersistProgress).not.toHaveBeenCalled();

        // The rest of the selected batch must stay stable as well.
        for (let index = 0; index < expectedBatchCount; index += 1) {
          expect(currentQuestion().item.id).toBe(10 + index);
          await answerCurrent(true);
          expect(currentQuestion().item.id).toBe(10 + index);
          await answerCurrent(true);
        }
        await screen.findByText("Results");
        expect(mockPersistProgress).toHaveBeenCalledTimes(expectedBatchCount);
      } finally {
        screen.unmount();
        randomSpy.mockRestore();
      }
    },
  );

  it.each([10, 11])(
    "replaces stale assignment %i without replacing eligible members of the batch",
    async (staleAssignmentId) => {
      mockReviewBatchSizeEnabled = true;
      addCachedReviews(7);
      let finishLiveReviews:
        | ((response: { data: typeof mockDashboard.assignments }) => void)
        | undefined;
      mockGetLiveAvailableReviews.mockImplementation(
        () =>
          new Promise((resolve) => {
            finishLiveReviews = resolve;
          }),
      );
      const randomSpy = jest.spyOn(Math, "random").mockReturnValue(0.99);
      const screen = render(<ReviewScreen />);

      try {
        await screen.findByTestId("accounting-question");
        expect(currentQuestion().item.id).toBe(10);
        randomSpy.mockReturnValue(0);
        await act(async () => {
          finishLiveReviews?.({
            data: mockDashboard.assignments.filter(
              (assignment) => assignment.id !== staleAssignmentId,
            ),
          });
        });

        const expectedAssignmentIds = [10, 11, 12, 13, 14, 15].filter(
          (id) => id !== staleAssignmentId,
        );
        expect(currentQuestion().totalItems).toBe(5);
        for (const assignmentId of expectedAssignmentIds) {
          expect(currentQuestion().item.id).toBe(assignmentId);
          await answerCurrent(true);
          expect(currentQuestion().item.id).toBe(assignmentId);
          await answerCurrent(true);
        }
        await screen.findByText("Results");
        expect(mockPersistProgress).toHaveBeenCalledTimes(5);
        expectedAssignmentIds.forEach((assignmentId, index) => {
          expect(mockPersistProgress).toHaveBeenNthCalledWith(
            index + 1,
            expect.objectContaining({ assignmentId }),
          );
        });
      } finally {
        screen.unmount();
        randomSpy.mockRestore();
      }
    },
  );

  it("starts from durable assignments while the dashboard provider is still cold", async () => {
    const originalAssignments = [...mockDashboard.assignments];
    mockDashboard.assignments.splice(0);
    mockGetCachedAvailableReviews.mockResolvedValue({
      data: originalAssignments,
    });
    mockGetLiveAvailableReviews.mockImplementation(() => new Promise(() => {}));

    const screen = render(<ReviewScreen />);

    try {
      await screen.findByTestId("accounting-question", {}, { timeout: 500 });
      expect(currentQuestion().item.id).toBe(10);
      expect(mockGetCachedAvailableReviews).toHaveBeenCalledTimes(1);
      expect(mockGetAvailableReviews).not.toHaveBeenCalled();
      expect(mockGetLiveAvailableReviews).toHaveBeenCalledWith("test-token");
    } finally {
      screen.unmount();
      mockDashboard.assignments.splice(0, 0, ...originalAssignments);
    }
  });

  it("keeps the cached queue when live reconciliation fails", async () => {
    mockDashboard.assignments.push({
      id: 12,
      data: {
        subject_id: 1,
        srs_stage: 3,
        available_at: "2020-01-01T00:00:00Z",
      },
    });
    mockGetLiveAvailableReviews.mockRejectedValue(new Error("offline"));
    mockGetAvailableReviews.mockResolvedValue({
      data: [mockDashboard.assignments[0]],
    });

    const screen = render(<ReviewScreen />);
    await screen.findByTestId("accounting-question");
    await waitFor(() =>
      expect(mockGetLiveAvailableReviews).toHaveBeenCalledWith("test-token"),
    );

    const firstAssignmentId = currentQuestion().item.id;
    expect([10, 12]).toContain(firstAssignmentId);

    await answerCurrentAndWaitForNextQuestion();
    expect(currentQuestion().item.id).toBe(firstAssignmentId);
    await answerCurrentAndWaitForNextQuestion();
    const remainingAssignmentId = firstAssignmentId === 10 ? 12 : 10;
    await waitFor(() =>
      expect(currentQuestion().item.id).toBe(remainingAssignmentId),
    );
    expect(mockGetAvailableReviews).not.toHaveBeenCalled();
    screen.unmount();
  });

  it("renders cached assignments while fresh user synonyms are still loading", async () => {
    mockAcceptUserSynonymsAsAnswers = true;
    mockGetStudyMaterials.mockImplementation(() => new Promise(() => {}));

    const screen = render(<ReviewScreen />);

    await screen.findByTestId("accounting-question", {}, { timeout: 500 });
    expect(currentQuestion().item.id).toBe(10);
    expect(mockGetCachedStudyMaterials).toHaveBeenCalledWith([1]);
    expect(mockGetStudyMaterials).toHaveBeenCalledWith(
      "test-token",
      { subject_ids: [1] },
      { skipCache: true },
    );
    screen.unmount();
  });

  it("keeps cached synonyms without a false alert when freshness fails", async () => {
    mockAcceptUserSynonymsAsAnswers = true;
    mockGetCachedStudyMaterials.mockResolvedValue([
      {
        data: {
          subject_id: 1,
          meaning_synonyms: ["academy"],
          meaning_note: "",
          reading_note: "",
        },
      },
    ]);
    mockGetStudyMaterials.mockRejectedValue(new Error("offline"));
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});

    try {
      const screen = render(<ReviewScreen />);
      await screen.findByTestId("accounting-question");
      await waitFor(() => expect(mockGetStudyMaterials).toHaveBeenCalled());
      expect(currentQuestion().studyMaterials?.meaning_synonyms).toEqual([
        "academy",
      ]);
      expect(alertSpy).not.toHaveBeenCalledWith(
        "User Synonyms Unavailable",
        expect.any(String),
      );
      screen.unmount();
    } finally {
      alertSpy.mockRestore();
    }
  });

  it("waits for fresh synonyms before exposing reviews when the durable cache is incomplete", async () => {
    mockAcceptUserSynonymsAsAnswers = true;
    mockGetCachedStudyMaterials.mockResolvedValue(null);
    mockGetLiveAvailableReviews.mockImplementation(() => new Promise(() => {}));
    let finishFreshMaterials:
      ((response: { data: unknown[] }) => void) | undefined;
    mockGetStudyMaterials.mockImplementation(
      () =>
        new Promise((resolve) => {
          finishFreshMaterials = resolve;
        }),
    );

    const screen = render(<ReviewScreen />);

    await waitFor(() => expect(mockGetStudyMaterials).toHaveBeenCalled());
    expect(screen.queryByTestId("accounting-question")).toBeNull();

    await act(async () => {
      finishFreshMaterials?.({
        data: [
          {
            data: {
              subject_id: 1,
              meaning_synonyms: ["academy"],
              meaning_note: "",
              reading_note: "",
            },
          },
        ],
      });
      await Promise.resolve();
    });

    await screen.findByTestId("accounting-question");
    expect(currentQuestion().studyMaterials?.meaning_synonyms).toEqual([
      "academy",
    ]);
    screen.unmount();
  });

  it("keeps study-material edits made while background freshness is loading", async () => {
    mockAcceptUserSynonymsAsAnswers = true;
    mockGetCachedStudyMaterials.mockResolvedValue([
      {
        data: {
          subject_id: 1,
          meaning_synonyms: ["cached synonym"],
          meaning_note: "",
          reading_note: "",
        },
      },
    ]);
    let finishFreshMaterials:
      ((response: { data: unknown[] }) => void) | undefined;
    mockGetStudyMaterials.mockImplementation(
      () =>
        new Promise((resolve) => {
          finishFreshMaterials = resolve;
        }),
    );

    const screen = render(<ReviewScreen />);
    await screen.findByTestId("accounting-question");
    await waitFor(() =>
      expect(currentQuestion().studyMaterials?.meaning_synonyms).toEqual([
        "cached synonym",
      ]),
    );

    act(() => {
      currentQuestion().onSynonymAdded?.(1, ["new local synonym"]);
    });
    await waitFor(() =>
      expect(currentQuestion().studyMaterials?.meaning_synonyms).toEqual([
        "new local synonym",
      ]),
    );

    await act(async () => {
      finishFreshMaterials?.({
        data: [
          {
            data: {
              subject_id: 1,
              meaning_synonyms: ["older server synonym"],
              meaning_note: "",
              reading_note: "",
            },
          },
        ],
      });
      await Promise.resolve();
    });

    expect(currentQuestion().studyMaterials?.meaning_synonyms).toEqual([
      "new local synonym",
    ]);
    screen.unmount();
  });

  it("keeps materials loaded for a review added while initial freshness is pending", async () => {
    mockAcceptUserSynonymsAsAnswers = true;
    mockDashboard.subjects.push({
      ...mockSubject,
      id: 2,
      data: { ...mockSubject.data, characters: "先生" },
    });
    mockGetLiveAvailableReviews.mockResolvedValue({
      data: [
        mockDashboard.assignments[0],
        {
          id: 11,
          data: {
            subject_id: 2,
            srs_stage: 3,
            available_at: "2020-01-01T00:00:00Z",
          },
        },
      ],
    });

    const materialResolvers: ((response: { data: unknown[] }) => void)[] = [];
    mockGetStudyMaterials.mockImplementation(
      () =>
        new Promise((resolve) => {
          materialResolvers.push(resolve);
        }),
    );

    const screen = render(<ReviewScreen />);
    await screen.findByTestId("accounting-question");
    await waitFor(() => expect(mockGetStudyMaterials).toHaveBeenCalledTimes(2));
    expect(currentQuestion().totalItems).toBe(1);

    await act(async () => {
      materialResolvers[1]?.({
        data: [
          {
            data: {
              subject_id: 2,
              meaning_synonyms: ["teacher"],
              meaning_note: "live material",
              reading_note: "",
            },
          },
        ],
      });
      await Promise.resolve();
    });
    await waitFor(() => expect(currentQuestion().totalItems).toBe(2));
    await act(async () => {
      materialResolvers[0]?.({
        data: [
          {
            data: {
              subject_id: 1,
              meaning_synonyms: ["academy"],
              meaning_note: "initial material",
              reading_note: "",
            },
          },
          {
            data: {
              subject_id: 2,
              meaning_synonyms: ["stale teacher"],
              meaning_note: "stale initial material",
              reading_note: "",
            },
          },
        ],
      });
      await Promise.resolve();
    });

    await answerCurrentAndWaitForNextQuestion();
    await answerCurrentAndWaitForNextQuestion();
    await waitFor(() => expect(currentQuestion().item.id).toBe(11));
    expect(currentQuestion().studyMaterials?.meaning_synonyms).toEqual([
      "teacher",
    ]);
    screen.unmount();
  });

  it("replaces unanswered stale cached work with the live queue", async () => {
    mockDashboard.assignments.push({
      id: 12,
      data: {
        subject_id: 1,
        srs_stage: 3,
        available_at: "2020-01-01T00:00:00Z",
      },
    });
    mockGetLiveAvailableReviews.mockResolvedValue({
      data: [
        {
          id: 11,
          data: {
            subject_id: 1,
            srs_stage: 4,
            available_at: "2020-01-01T00:00:00Z",
          },
        },
      ],
    });

    const screen = render(<ReviewScreen />);
    await screen.findByTestId("accounting-question");
    await waitFor(() => expect(currentQuestion().item.id).toBe(11));
    await answerCurrent(true);
    await answerCurrent(true);
    await waitFor(() => expect(screen.getByText("Results")).toBeTruthy());

    expect(
      mockPersistProgress.mock.calls.map(
        ([payload]) => (payload as { assignmentId: number }).assignmentId,
      ),
    ).toEqual([11]);
    screen.unmount();
  });

  it("preserves an answer made while a new live subject is loading", async () => {
    const newSubject = {
      ...mockSubject,
      id: 2,
      data: { ...mockSubject.data, characters: "先生" },
    };
    let finishSubjectFetch:
      ((response: { data: unknown[] }) => void) | undefined;
    mockGetLiveAvailableReviews.mockResolvedValue({
      data: [
        mockDashboard.assignments[0],
        {
          id: 11,
          data: {
            subject_id: 2,
            srs_stage: 3,
            available_at: "2020-01-01T00:00:00Z",
          },
        },
      ],
    });
    mockGetSubjects.mockImplementation(
      () =>
        new Promise((resolve) => {
          finishSubjectFetch = resolve;
        }),
    );

    const screen = render(<ReviewScreen />);
    await screen.findByTestId("accounting-question");
    await waitFor(() => expect(mockGetSubjects).toHaveBeenCalled());

    await answerCurrent(true);
    expect(currentQuestion().questionType).toBe("reading");

    await act(async () => {
      finishSubjectFetch?.({ data: [newSubject] });
      await Promise.resolve();
    });
    await answerCurrent(true);

    await waitFor(() => expect(currentQuestion().item.id).toBe(11));
    expect(mockPersistProgress).toHaveBeenCalledWith(
      expect.objectContaining({
        assignmentId: 10,
        meaningIncorrectCount: 0,
        readingIncorrectCount: 0,
      }),
    );
    screen.unmount();
  });

  it("keeps live queue additions when a completed answer is still being saved", async () => {
    let finishLiveRefresh:
      | ((response: { data: typeof mockDashboard.assignments }) => void)
      | undefined;
    let finishPersistence: (() => void) | undefined;
    mockGetLiveAvailableReviews.mockImplementation(
      () =>
        new Promise((resolve) => {
          finishLiveRefresh = resolve;
        }),
    );
    mockPersistProgress.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishPersistence = resolve;
        }),
    );

    const screen = render(<ReviewScreen />);
    await screen.findByTestId("accounting-question");
    await answerCurrent(true);

    const completionQuestion = currentQuestion();
    act(() => {
      completionQuestion.onAnswer(
        completionQuestion.item,
        completionQuestion.questionType,
        true,
        false,
        false,
      );
    });
    await waitFor(() => expect(mockPersistProgress).toHaveBeenCalledTimes(1));

    await act(async () => {
      finishLiveRefresh?.({
        data: [
          mockDashboard.assignments[0],
          {
            id: 11,
            data: {
              subject_id: 1,
              srs_stage: 3,
              available_at: "2020-01-01T00:00:00Z",
            },
          },
        ],
      });
      await Promise.resolve();
    });
    expect(currentQuestion().item.id).toBe(10);
    expect(currentQuestion().questionType).toBe("reading");

    await act(async () => {
      finishPersistence?.();
      await Promise.resolve();
    });

    await waitFor(() => expect(currentQuestion().item.id).toBe(11));
    expect(currentQuestion().questionType).toBe("meaning");
    await answerCurrent(true);
    await answerCurrent(true);
    await waitFor(() => expect(screen.getByText("Results")).toBeTruthy());
    expect(
      mockPersistProgress.mock.calls.map(
        ([payload]) => (payload as { assignmentId: number }).assignmentId,
      ),
    ).toEqual([10, 11]);
    screen.unmount();
  });

  it("keeps an in-flight question retryable when persistence fails after live reconciliation", async () => {
    const alertSpy = jest
      .spyOn(Alert, "alert")
      .mockImplementation(() => undefined);
    const consoleErrorSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    let finishLiveRefresh:
      | ((response: { data: typeof mockDashboard.assignments }) => void)
      | undefined;
    let rejectPersistence: ((reason: Error) => void) | undefined;
    mockGetLiveAvailableReviews.mockImplementation(
      () =>
        new Promise((resolve) => {
          finishLiveRefresh = resolve;
        }),
    );
    mockPersistProgress.mockImplementationOnce(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectPersistence = reject;
        }),
    );

    const screen = render(<ReviewScreen />);
    await screen.findByTestId("accounting-question");
    await answerCurrent(true);

    const completionQuestion = currentQuestion();
    act(() => {
      void completionQuestion.onAnswer(
        completionQuestion.item,
        completionQuestion.questionType,
        true,
        false,
        false,
      );
    });
    await waitFor(() => expect(mockPersistProgress).toHaveBeenCalledTimes(1));

    await act(async () => {
      finishLiveRefresh?.({
        data: [
          mockDashboard.assignments[0],
          {
            id: 11,
            data: {
              subject_id: 1,
              srs_stage: 3,
              available_at: "2020-01-01T00:00:00Z",
            },
          },
        ],
      });
      await Promise.resolve();
    });
    expect(currentQuestion().item.id).toBe(10);
    expect(currentQuestion().questionType).toBe("reading");

    await act(async () => {
      rejectPersistence?.(new Error("database unavailable"));
      await Promise.resolve();
    });
    const retryAlert = await waitFor(() => {
      const alert = alertSpy.mock.calls.find(
        ([title]) => title === "Couldn't Save Review",
      );
      expect(alert).toBeDefined();
      return alert;
    });
    expect(currentQuestion().item.id).toBe(10);
    expect(currentQuestion().questionType).toBe("reading");

    await act(async () => {
      await Promise.resolve();
      retryAlert?.[2]?.[0]?.onPress?.();
    });

    await waitFor(() => expect(mockPersistProgress).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(currentQuestion().item.id).toBe(11));
    expect(mockQueueProgress).toHaveBeenCalledTimes(1);

    consoleErrorSpy.mockRestore();
    alertSpy.mockRestore();
    screen.unmount();
  });

  it("checks the live queue when every cached review is already pending", async () => {
    mockGetPendingProgressAssignmentIds.mockResolvedValue({
      lesson: new Set<number>(),
      review: new Set([10]),
    });
    mockGetLiveAvailableReviews.mockResolvedValue({
      data: [
        {
          id: 11,
          data: {
            subject_id: 1,
            srs_stage: 3,
            available_at: "2020-01-01T00:00:00Z",
          },
        },
      ],
    });

    const screen = render(<ReviewScreen />);

    await screen.findByTestId("accounting-question");
    expect(mockGetReviewCount).not.toHaveBeenCalled();
    expect(mockGetLiveAvailableReviews).toHaveBeenCalledWith("test-token");
    expect(currentQuestion().item.id).toBe(11);
    screen.unmount();
  });

  it("shows an empty queue rather than a generic error when pending reviews cannot refresh offline", async () => {
    const alertSpy = jest
      .spyOn(Alert, "alert")
      .mockImplementation(() => undefined);
    const consoleWarnSpy = jest
      .spyOn(console, "warn")
      .mockImplementation(() => {});
    mockGetPendingProgressAssignmentIds.mockResolvedValue({
      lesson: new Set<number>(),
      review: new Set([10]),
    });
    mockGetLiveAvailableReviews.mockRejectedValue(new Error("offline"));

    const screen = render(<ReviewScreen />);

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith(
        "No Reviews Available",
        "You don't have any reviews available right now.",
        expect.any(Array),
      );
    });
    expect(screen.queryByTestId("accounting-question")).toBeNull();
    expect(mockGetReviewCount).not.toHaveBeenCalled();
    expect(alertSpy.mock.calls.some(([title]) => title === "Error")).toBe(
      false,
    );

    consoleWarnSpy.mockRestore();
    alertSpy.mockRestore();
    screen.unmount();
  });

  it("shows usable results while queued delivery is still pending", async () => {
    mockDashboard.subjects.push({
      ...mockSubject,
      id: 2,
      data: { ...mockSubject.data, characters: "先生" },
    });
    mockDashboard.assignments.push({
      id: 11,
      data: {
        subject_id: 2,
        srs_stage: 3,
        available_at: "2020-01-01T00:00:00Z",
      },
    });
    const finishDeliveries: ((value: unknown) => void)[] = [];
    mockQueueProgress.mockImplementation(
      () => new Promise((resolve) => finishDeliveries.push(resolve)),
    );
    const screen = render(<ReviewScreen />);
    await screen.findByTestId("accounting-question");

    for (let answerIndex = 0; answerIndex < 4; answerIndex += 1) {
      await answerCurrent(true);
    }

    await waitFor(() => expect(screen.getByText("Results")).toBeTruthy(), {
      timeout: 500,
    });
    await act(async () => {
      finishDeliveries.forEach((resolve) =>
        resolve({ response: null, queued: true }),
      );
      await Promise.resolve();
    });
    screen.unmount();
  });

  it("does not advance or double-submit while durable persistence is pending", async () => {
    let finishPersistence: (() => void) | undefined;
    mockPersistProgress.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishPersistence = resolve;
        }),
    );
    const screen = render(<ReviewScreen />);
    await screen.findByTestId("accounting-question");
    await answerCurrent(true);

    const readingQuestion = currentQuestion();
    act(() => {
      readingQuestion.onAnswer(
        readingQuestion.item,
        readingQuestion.questionType,
        true,
        false,
        false,
      );
      readingQuestion.onAnswer(
        readingQuestion.item,
        readingQuestion.questionType,
        true,
        false,
        false,
      );
    });

    await waitFor(() => expect(mockPersistProgress).toHaveBeenCalledTimes(1));
    expect(currentQuestion().questionType).toBe("reading");
    expect(screen.queryByText("Results")).toBeNull();

    await act(async () => {
      finishPersistence?.();
      await Promise.resolve();
    });

    await waitFor(() => expect(screen.getByText("Results")).toBeTruthy());
    expect(mockQueueProgress).toHaveBeenCalledTimes(1);
    screen.unmount();
  });

  it("advances after the durable write without waiting for assignment-cache maintenance", async () => {
    let finishCacheUpdate: (() => void) | undefined;
    mockMarkReviewSubmittedInAssignmentCaches.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishCacheUpdate = resolve;
        }),
    );
    const screen = render(<ReviewScreen />);
    await screen.findByTestId("accounting-question");
    await answerCurrent(true);
    await answerCurrent(true);

    await waitFor(() => expect(screen.getByText("Results")).toBeTruthy(), {
      timeout: 500,
    });
    expect(mockPersistProgress).toHaveBeenCalledTimes(1);
    expect(mockQueueProgress).not.toHaveBeenCalled();

    await act(async () => {
      finishCacheUpdate?.();
      await Promise.resolve();
    });
    await waitFor(() => expect(mockQueueProgress).toHaveBeenCalledTimes(1));
    screen.unmount();
  });

  it.each([
    [false, true, 1, 0],
    [true, false, 0, 1],
    [false, false, 1, 1],
  ])("persists grouped Anki mistake counts independently (%s/%s) (#111)", async (meaningCorrect, readingCorrect, meaningIncorrectCount, readingIncorrectCount) => {
    mockAnkiCardMode = true;
    mockAnkiGroupQuestions = true;
    const screen = render(<ReviewScreen />);
    await screen.findByTestId("accounting-question");
    const first = currentQuestion();
    await act(async () => {
      first.onAnswer(first.item, "meaning", meaningCorrect, !meaningCorrect, true);
      first.onAnswer(first.item, "reading", readingCorrect, !readingCorrect, true);
    });
    const retry = currentQuestion();
    await act(async () => {
      retry.onAnswer(retry.item, "meaning", true, false, true);
      retry.onAnswer(retry.item, "reading", true, false, true);
    });
    await waitFor(() => expect(mockPersistProgress).toHaveBeenCalledTimes(1));
    expect(mockPersistProgress).toHaveBeenCalledWith(expect.objectContaining({ meaningIncorrectCount, readingIncorrectCount }));
    await screen.findByText("Results");
    screen.unmount();
  });

  it("allows a grouped meaning and reading pair while blocking duplicate callbacks", async () => {
    mockAnkiCardMode = true;
    mockAnkiGroupQuestions = true;
    const screen = render(<ReviewScreen />);
    await screen.findByTestId("accounting-question");
    const groupedQuestion = currentQuestion();

    act(() => {
      groupedQuestion.onAnswer(
        groupedQuestion.item,
        "meaning",
        true,
        false,
        true,
      );
      groupedQuestion.onAnswer(
        groupedQuestion.item,
        "reading",
        true,
        false,
        true,
      );
      groupedQuestion.onAnswer(
        groupedQuestion.item,
        "meaning",
        true,
        false,
        true,
      );
      groupedQuestion.onAnswer(
        groupedQuestion.item,
        "reading",
        true,
        false,
        true,
      );
    });

    await waitFor(() => expect(mockPersistProgress).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByText("Results")).toBeTruthy());
    expect(mockQueueProgress).toHaveBeenCalledTimes(1);
    screen.unmount();
  });

  it("waits for a fully correct grouped card after alternating mistakes (#111)", async () => {
    mockAnkiCardMode = true;
    mockAnkiGroupQuestions = true;
    const screen = render(<ReviewScreen />);
    await screen.findByTestId("accounting-question");
    for (const [meaningCorrect, readingCorrect] of [[false, true], [true, false]]) {
      const question = currentQuestion();
      await act(async () => {
        question.onAnswer(question.item, "meaning", meaningCorrect, !meaningCorrect, true);
        question.onAnswer(question.item, "reading", readingCorrect, !readingCorrect, true);
      });
      expect(mockPersistProgress).not.toHaveBeenCalled();
      expect(screen.queryByText("Results")).toBeNull();
    }
    const finalQuestion = currentQuestion();
    await act(async () => {
      finalQuestion.onAnswer(finalQuestion.item, "meaning", true, false, true);
      finalQuestion.onAnswer(finalQuestion.item, "reading", true, false, true);
    });
    await screen.findByText("Results");
    expect(mockPersistProgress).toHaveBeenCalledTimes(1);
    expect(mockPersistProgress).toHaveBeenCalledWith(expect.objectContaining({ meaningIncorrectCount: 1, readingIncorrectCount: 1 }));
    screen.unmount();
  });

  it("retains a completed answer and offers retry when local persistence fails", async () => {
    const alertSpy = jest
      .spyOn(Alert, "alert")
      .mockImplementation(() => undefined);
    const consoleErrorSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    mockPersistProgress.mockRejectedValueOnce(
      new Error("database unavailable"),
    );
    const screen = render(<ReviewScreen />);
    await screen.findByTestId("accounting-question");
    await answerCurrent(true);
    await answerCurrent(true);

    expect(currentQuestion().questionType).toBe("reading");
    expect(screen.queryByText("Results")).toBeNull();
    expect(mockQueueProgress).not.toHaveBeenCalled();
    const retryAlert = alertSpy.mock.calls.find(
      ([title]) => title === "Couldn't Save Review",
    );
    expect(retryAlert).toBeDefined();

    act(() => {
      retryAlert?.[2]?.[0]?.onPress?.();
    });

    await waitFor(() => expect(mockPersistProgress).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByText("Results")).toBeTruthy());
    expect(mockQueueProgress).toHaveBeenCalledTimes(1);
    consoleErrorSpy.mockRestore();
    alertSpy.mockRestore();
    screen.unmount();
  });

  it.each([false, true])(
    "submits no mistakes for two correct overrides (retry flag %s)",
    async (wasIncorrect) => {
      const screen = render(<ReviewScreen />);
      await screen.findByTestId("accounting-question");
      await answerCurrent(true, wasIncorrect);
      await answerCurrent(true, wasIncorrect);

      await waitFor(() => expect(mockPersistProgress).toHaveBeenCalledTimes(1));
      expect(mockPersistProgress).toHaveBeenCalledWith(
        expect.objectContaining({
          assignmentId: 10,
          meaningIncorrectCount: 0,
          readingIncorrectCount: 0,
        }),
      );
      screen.unmount();
    },
  );

  it("retains an earlier recorded mistake without adding one for a later correct override", async () => {
    const screen = render(<ReviewScreen />);
    await screen.findByTestId("accounting-question");
    expect(currentQuestion().questionType).toBe("meaning");
    await answerCurrent(false, true);
    await answerCurrent(true);
    await answerCurrent(true);

    await waitFor(() => expect(mockPersistProgress).toHaveBeenCalledTimes(1));
    expect(mockPersistProgress).toHaveBeenCalledWith(
      expect.objectContaining({
        assignmentId: 10,
        meaningIncorrectCount: 1,
        readingIncorrectCount: 0,
      }),
    );
    screen.unmount();
  });
  it("keeps the current question and progress when review ordering changes during the session", async () => {
    const screen = render(<ReviewScreen />);
    await waitFor(() => expect(currentQuestion().questionType).toBe("meaning"));
    await answerCurrent(true);
    await waitFor(() => expect(currentQuestion().questionType).toBe("reading"));
    const before = currentQuestion().currentItem;
    const liveCalls = mockGetLiveAvailableReviews.mock.calls.length;
    mockReviewOrder = "ascendingSrsStage";
    screen.rerender(<ReviewScreen />);
    await act(async () => {});
    expect(currentQuestion().questionType).toBe("reading");
    expect(currentQuestion().currentItem).toBe(before);
    expect(mockGetLiveAvailableReviews).toHaveBeenCalledTimes(liveCalls);
  });

});
