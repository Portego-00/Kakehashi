import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { router } from "expo-router";
import ExtraStudyCards from "../ExtraStudyCards";

const mockSettings = {
  homeExtraStudyModeOrder: ["audio-vocab", "recent-lessons"],
  homeExtraStudyHiddenModeIds: ["random-test"],
};

jest.mock("../../utils/store", () => ({
  useSettingsStore: (select: (state: typeof mockSettings) => unknown) =>
    select(mockSettings),
  useAuthStore: (select: (state: object) => unknown) =>
    select({ userData: { username: "learner" } }),
}));
jest.mock("../../utils/theme", () => ({
  useTheme: () => ({
    theme: {
      primary: "#0088ff",
      secondary: "#ff4488",
      accent: "#ffaa00",
      error: "#ff0000",
    },
  }),
}));
jest.mock("../../hooks/useExtraStudySessions", () => ({
  useExtraStudySessions: () => ["audio-vocab"],
}));
jest.mock("../../utils/haptics", () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: "light" },
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

it.each([
  ["carousel", "Audio Vocab", "Recent Lessons", "Random Test"],
  ["list", "Identify a word", "Review recent lessons", "Take a random test"],
] as const)(
  "shares hidden modes, sessions and destinations in the %s",
  (layout, audio, recent, random) => {
    const screen = render(
      <ExtraStudyCards
        layout={layout}
        recentLessonsWindow="7d"
        recentLessonCountForWindow={12}
      />,
    );
    expect(screen.getByText("Resume")).toBeTruthy();
    expect(screen.getByText("12")).toBeTruthy();
    expect(screen.queryByText(random)).toBeNull();
    expect(screen.queryByText("Kana Wordle")).toBeNull();
    const buttons = screen.getAllByRole("button");
    expect(buttons[0].props.accessibilityLabel).toBe(
      layout === "carousel" ? audio : "Recall the reading",
    );

    fireEvent.press(screen.getByLabelText("Immersion"));
    expect(router.push).toHaveBeenLastCalledWith("/immersion");
    fireEvent.press(screen.getByLabelText(audio));
    expect(router.push).toHaveBeenLastCalledWith("/audio-vocab");
    fireEvent.press(screen.getByLabelText(recent));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: "/recent-lessons-review",
      params: { window: "7d" },
    });
  },
);

it("distinguishes the reading and meaning exercises in the grouped tab", () => {
  const screen = render(
    <ExtraStudyCards
      layout="list"
      recentLessonsWindow="apprentice"
      recentLessonCountForWindow={0}
    />,
  );
  expect(screen.getAllByRole("header")).toHaveLength(7);
  expect(screen.getByText("English word → kana reading")).toBeTruthy();
  expect(screen.getByText("Hiragana → English meaning")).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Recall the reading"));
  expect(router.push).toHaveBeenLastCalledWith("/meaning-reading-config");
  fireEvent.press(screen.getByLabelText("Recall the meaning"));
  expect(router.push).toHaveBeenLastCalledWith("/hiragana-vocab-meaning-config");
});
