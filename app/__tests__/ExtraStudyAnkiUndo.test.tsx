import { act, render } from "@testing-library/react-native";
import React from "react";
import type ReviewQuestionScreen from "../../src/components/ReviewQuestionScreen";
import type ReviewResultsScreen from "../../src/components/ReviewResultsScreen";
import { loadExtraStudySessionState } from "../../src/utils/extraStudySessionPersistence";
import KanaKanjiSession from "../(app)/kana-kanji-session";
import MeaningReadingSession from "../(app)/meaning-reading-session";

let mockCard: React.ComponentProps<typeof ReviewQuestionScreen>;
let mockResults: React.ComponentProps<typeof ReviewResultsScreen>;
const mockSettings = { ankiCardMode: true, ankiUndoEnabled: true, ankiCardModeScope: "reading" };

jest.mock("expo-router", () => ({ router: {}, useLocalSearchParams: () => ({ resume: "true" }) }));
jest.mock("../../src/utils/store", () => ({ useAuthStore: () => ({ apiToken: "fixture" }), useSettingsStore: () => mockSettings }));
jest.mock("../../src/contexts/AuthContext", () => ({ useSession: () => ({ isLoading: false }) }));
jest.mock("../../src/hooks/useActivityTracking", () => ({ useActivityTracking: jest.fn() }));
jest.mock("../../src/utils/theme", () => ({ useTheme: () => ({ theme: {} }) }));
jest.mock("../../src/features/translation-packages/use-practice-subjects", () => ({ usePracticeSubjects: () => new Map() }));
afterEach(() => { jest.useRealTimers(); });
jest.mock("../../src/components/ReviewQuestionScreen", () => {
  const { Text } = jest.requireActual("react-native");
  return function PracticeCard(props: typeof mockCard) { mockCard = props; return <Text>Practice card</Text>; };
});
jest.mock("../../src/components/ReviewResultsScreen", () => (props: typeof mockResults) => { mockResults = props; return null; });
jest.mock("../../src/utils/extraStudySessionPersistence", () => ({
  ...jest.requireActual("../../src/utils/extraStudySessionPersistence"),
  loadExtraStudySessionState: jest.fn(), clearExtraStudySessionState: jest.fn(),
}));

it.each([["Meaning to Reading", MeaningReadingSession], ["Kana to Kanji", KanaKanjiSession]] as const)(
  "undoes a final %s grade in a resumed session", async (_mode, Screen) => {
    jest.useFakeTimers();
    const subject = { id: 21, object: "vocabulary", data: { characters: "学校", meanings: [{ meaning: "school", primary: true }], readings: [{ reading: "がっこう", primary: true }] } };
    jest.mocked(loadExtraStudySessionState).mockResolvedValue({
      config: {}, questions: [{ id: 2, subject, questionType: "reading" }], currentIndex: 0,
      reviewItems: [{ id: 2, subject, subjectId: 21, meaningIncorrect: 0, readingIncorrect: 0 }], progress: { total: 1 },
    });
    const screen = render(<Screen />);
    await screen.findByText("Practice card");
    const grade = (correct: boolean) => act(() => mockCard.onAnswer(mockCard.item, "reading", correct, !correct));
    grade(false);
    expect(mockCard.extraStudyComplete).toBe(true);
    act(() => jest.advanceTimersByTime(1000));
    expect(mockResults.reviewItems[0].readingIncorrect).toBe(1);
    expect(mockResults.onUndoLastAnswer).toBeDefined();
    await act(async () => mockResults.onUndoLastAnswer?.());
    expect(mockCard.currentItem).toBe(0);
    expect(mockCard.onUndoLastAnswer).toBeUndefined();
    grade(true);
    act(() => jest.advanceTimersByTime(1000));
    expect(mockResults.reviewItems[0].readingIncorrect).toBe(0);
    expect(mockResults.progress).toMatchObject({ answeredCount: 1, correctAnswersCount: 1 });
  },
);
