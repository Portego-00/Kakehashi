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

it.each(["carousel", "grid"] as const)(
  "shares mode preferences and destinations in the %s",
  (layout) => {
    const screen = render(
      <ExtraStudyCards
        layout={layout}
        recentLessonsWindow="7d"
        recentLessonCountForWindow={12}
      />,
    );
    if (layout === "grid") {
      fireEvent(screen.getByTestId("extra-study-grid"), "layout", {
        nativeEvent: { layout: { width: 360 } },
      });
    }
    const buttons = screen.getAllByRole("button");
    expect(buttons[0].props.accessibilityLabel).toBe("Audio Vocab");
    expect(screen.getByText("Resume")).toBeTruthy();
    expect(screen.getByText("12")).toBeTruthy();
    expect(screen.queryByText("Random Test")).toBeNull();
    expect(screen.queryByText("Kana Wordle")).toBeNull();

    fireEvent.press(buttons[0]);
    expect(router.push).toHaveBeenLastCalledWith("/audio-vocab");
    fireEvent.press(screen.getByLabelText("Recent Lessons"));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: "/recent-lessons-review",
      params: { window: "7d" },
    });
  },
);
