import { act, render } from "@testing-library/react-native";
import React from "react";
import { Animated, Text } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import ExtraStudyCompletionTransition, {
  ExtraStudyQuiz,
  useExtraStudyResultsReveal,
} from "../ExtraStudyCompletionTransition";

jest.mock("react-native-reanimated", () => ({ useReducedMotion: jest.fn() }));

jest.mock("../../utils/theme", () => ({
  useTheme: () => ({
    theme: {
      backgroundColor: "#ffffff",
      primary: "#7c3aed",
      textColor: "#111111",
      textSecondary: "#555555",
    },
  }),
}));

function CompletionHarness({ isComplete }: { isComplete: boolean }) {
  const shouldRevealResults = useExtraStudyResultsReveal(isComplete);

  if (!isComplete) {
    return <Text>Question</Text>;
  }

  if (!shouldRevealResults) {
    return <ExtraStudyCompletionTransition />;
  }

  return <Text>Results</Text>;
}

describe("ExtraStudyCompletionTransition", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.mocked(useReducedMotion).mockReturnValue(false);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  it("keeps the grade underneath the summary until the crossfade finishes", () => {
    const start = jest.fn();
    const timing = jest.spyOn(Animated, "timing").mockReturnValue({
      start, stop: jest.fn(), reset: jest.fn(),
    });
    const screen = render(
      <ExtraStudyQuiz complete question={<Text>Graded</Text>} results={<Text>Results</Text>} />,
    );
    act(() => jest.advanceTimersByTime(1000));
    expect(timing).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ toValue: 1, duration: 167, useNativeDriver: true }),
    );
    expect(screen.getByText("Graded")).toBeTruthy();
    expect(screen.getByText("Results")).toBeTruthy();
    act(() => start.mock.calls[0][0]({ finished: true }));
    expect(screen.queryByText("Graded")).toBeNull();
    expect(screen.getByText("Results")).toBeTruthy();
  });

  it("keeps the reading time but skips the crossfade with reduced motion", () => {
    jest.mocked(useReducedMotion).mockReturnValue(true);
    const timing = jest.spyOn(Animated, "timing");
    const screen = render(
      <ExtraStudyQuiz complete question={<Text>Graded</Text>} results={<Text>Results</Text>} />,
    );
    act(() => jest.advanceTimersByTime(999));
    expect(screen.getByText("Graded")).toBeTruthy();
    act(() => jest.advanceTimersByTime(1));
    expect(screen.getByText("Results")).toBeTruthy();
    expect(screen.queryByText("Graded")).toBeNull();
    expect(timing).not.toHaveBeenCalled();
  });

  it("cancels the pending summary when a quiz restarts during feedback", () => {
    const quiz = (complete: boolean) => (
      <ExtraStudyQuiz
        complete={complete}
        question={<Text>{complete ? "Graded" : "Question"}</Text>}
        results={<Text>Results</Text>}
      />
    );
    const screen = render(quiz(true));
    act(() => jest.advanceTimersByTime(600));
    screen.rerender(quiz(false));
    act(() => jest.advanceTimersByTime(400));
    expect(screen.getByText("Question")).toBeTruthy();
    expect(screen.queryByText("Results")).toBeNull();

    screen.rerender(quiz(true));
    act(() => jest.advanceTimersByTime(999));
    expect(screen.getByText("Graded")).toBeTruthy();
    act(() => jest.advanceTimersByTime(1));
    expect(screen.getByText("Results")).toBeTruthy();
    act(() => jest.advanceTimersByTime(200));
    expect(screen.queryByText("Graded")).toBeNull();
  });

  it("replaces the question immediately before revealing results", () => {
    const { getByText, queryByText, rerender } = render(
      <CompletionHarness isComplete={false} />,
    );

    expect(getByText("Question")).toBeTruthy();

    rerender(<CompletionHarness isComplete />);

    expect(queryByText("Question")).toBeNull();
    expect(getByText("Complete!")).toBeTruthy();
    expect(queryByText("Results")).toBeNull();

    act(() => {
      jest.advanceTimersByTime(700);
    });

    expect(getByText("Results")).toBeTruthy();
  });
});
