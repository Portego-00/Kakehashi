import React from "react";
import { render } from "@testing-library/react-native";
import LessonOrderSettings from "../../../app/(app)/lesson-order-settings";
import { useSettingsStore } from "../../utils/store";

jest.mock("expo-router", () => ({ router: { back: jest.fn() } }));
jest.mock("expo-status-bar", () => ({ StatusBar: () => null }));
jest.mock("react-native-draggable-flatlist", () => () => null);
jest.mock("../../ui/settings/settings-icon", () => ({ SettingsIcon: () => null }));
jest.mock("../../utils/theme", () => ({ useTheme: () => ({ theme: { primary: "#123456" } }) }));
jest.mock("react-native-reanimated", () => ({
  __esModule: true,
  default: { View: jest.requireActual("react-native").View },
  LinearTransition: { duration: () => ({ easing: () => undefined }) },
  Easing: { inOut: jest.fn() },
}));
jest.mock("../../hooks/useDashboardData", () => ({
  useDashboardData: () => ({ dashboardData: mockDashboard }),
}));

const subjects = [
  ...Array.from({ length: 9 }, (_, i) => ["vocabulary", `Word ${i + 1}`, 10 - i] as const),
  ["radical", "Ground", 1],
  ["kanji", "River", 1],
  ["kana_vocabulary", "Hotel", 0],
] as const;
const mockDashboard = {
  currentLevel: 2,
  subjects: subjects.map(([object, characters, lesson_position], id) => ({
    id: id + 1, object, data: { level: 2, characters, lesson_position },
  })),
  assignments: [
    ...subjects.map((_, id) => ({
      id: id + 100, data: { subject_id: id + 1, unlocked_at: "2025-01-01T00:00:00Z", srs_stage: 0 },
    })),
    { id: 200, data: { started_at: new Date().toISOString() } },
  ],
};

afterEach(() => useSettingsStore.setState(useSettingsStore.getInitialState(), true));

it("previews the remaining daily slots using all eligible lessons before truncation", () => {
  useSettingsStore.setState({
    lessonOrder: "wanikaniOrder", lessonBatchSize: 5, dailyLessonLimit: 4, excludeKanaVocabularyFromLessons: true,
  });
  const screen = render(<LessonOrderSettings />);
  const labels = screen.getAllByText(/^(Ground|River|Hotel|Word \d+)$/);
  expect(labels.map((label) => label.props.children)).toEqual(["Ground", "River", "Word 9"]);
});

it("shows eight items from the ordered queue when the daily limit is off", () => {
  useSettingsStore.setState({ lessonOrder: "wanikaniOrder", lessonBatchSize: 5, dailyLessonLimit: 0 });
  const screen = render(<LessonOrderSettings />);
  const labels = screen.getAllByText(/^(Ground|River|Hotel|Word \d+)$/);
  expect(labels).toHaveLength(8);
  expect(labels[0].props.children).toBe("Hotel");
  expect(screen.queryByText("Word 1")).toBeNull();
});

it("shows that the daily limit is reached instead of previewing another batch", () => {
  useSettingsStore.setState({ lessonOrder: "wanikaniOrder", dailyLessonLimit: 1 });
  const screen = render(<LessonOrderSettings />);
  expect(screen.getByText("You've reached your daily lesson limit.")).toBeTruthy();
  expect(screen.queryByText(/^(Ground|River|Hotel|Word \d+)$/)).toBeNull();
});
