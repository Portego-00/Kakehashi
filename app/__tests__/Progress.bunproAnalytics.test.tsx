import React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import ProgressTab from "../(app)/(tabs)/progress";
import AnalyticsTab from "../(app)/(tabs)/analytics";

jest.mock("@expo/ui/community/menu", () => ({ MenuView: "MenuView" }));

function selectSource(screen: ReturnType<typeof render>, event: string) {
  fireEvent(screen.getByTestId("analytics-source-menu"), "pressAction", { nativeEvent: { event } });
}

const mockAuth = { userData: { id: "1", username: "Learner", level: 7 } };
jest.mock("../../src/utils/bunproApi", () => ({
  getStoredBunproApiToken: async () => mockAuth.userData.id === "1" ? "local-key" : null,
}));
const mockSettings = { customTabOrder: ["home", "progress", "news"], homeSrsBreakdownDisplayMode: "combined" };
jest.mock("../../src/utils/store", () => ({
  useAuthStore: (selector?: (state: typeof mockAuth) => unknown) => selector ? selector(mockAuth) : mockAuth,
  useSettingsStore: (selector?: (state: typeof mockSettings) => unknown) => selector ? selector(mockSettings) : mockSettings,
}));
jest.mock("../../src/utils/theme", () => ({ useTheme: () => ({ theme: { primary: "#a00", textColor: "#111", textSecondary: "#555", border: "#ddd", cardBackground: "#fff" } }) }));
jest.mock("../../src/utils/subjectColors", () => ({ useSubjectColors: () => ({ radical: "red", kanji: "green", vocabulary: "blue" }), withAlpha: (color: string) => color }));
jest.mock("../../src/utils/cache", () => ({ getAllSubjects: async () => [] }));
jest.mock("../../src/utils/nativeTabs", () => ({ supportsNativeTabs: () => false }));
jest.mock("../../src/hooks/useDashboardData", () => ({ useDashboardData: () => ({ dashboardData: { currentLevel: 7, levelTimeRemaining: { timeText: "Tomorrow" }, subjects: [], assignments: [] }, isLoading: false, refreshData: jest.fn() }) }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("expo-status-bar", () => ({ StatusBar: () => null }));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-reanimated", () => ({
  __esModule: true,
  default: { View: jest.requireActual("react-native").View },
  useSharedValue: (value: number) => jest.requireActual("react").useRef({ value }).current,
  useAnimatedStyle: (callback: () => object) => callback(),
  withSpring: (value: number) => value,
  withTiming: (value: number, _options?: unknown, callback?: (finished: boolean) => void) => { callback?.(true); return value; },
  runOnJS: (callback: unknown) => callback,
}));
jest.mock("@react-native-segmented-control/segmented-control", () => {
  const React = jest.requireActual("react");
  const { Pressable, Text, View } = jest.requireActual("react-native");
  return function MockSegmentedControl({ values, onChange }: { values: string[]; onChange: (event: unknown) => void }) { return React.createElement(View, {}, values.map((value, index) => React.createElement(Pressable, { key: value, onPress: () => onChange({ nativeEvent: { selectedSegmentIndex: index } }) }, React.createElement(Text, {}, value)))); };
});
jest.mock("../../src/components/GlassButton", () => ({
  GlassButton: () => null,
  getHeaderGlassIconColor: (theme: { headerText?: string }) => theme?.headerText ?? "#fff",
}));
jest.mock("../../src/components/IncompleteLevelsProgress", () => () => null);
jest.mock("../../src/components/LevelProgress", () => () => null);
jest.mock("../../src/features/level-goals/level-goal-panel", () => ({ LevelGoalPanel: () => null }));
jest.mock("../../src/components/LevelTimingChart", () => () => null);
jest.mock("../../src/components/LoadingProgressBar", () => () => null);
jest.mock("../../src/components/ReviewStatsTable", () => () => null);
jest.mock("../../src/components/SrsBreakdown", () => () => null);
jest.mock("../../src/components/StudyTimeCard", () => () => null);
jest.mock("../../src/components/UnlocksAndCritical", () => ({ BurnedItems: () => null, CriticalItems: () => null, RecentUnlocks: () => null }));
jest.mock("../../src/components/ReviewHeatmap", () => {
  const React = jest.requireActual("react");
  return function MockReviewHeatmap() { return React.createElement(jest.requireActual("react-native").Text, {}, "WaniKani review heatmap"); };
});
jest.mock("../../src/components/bunpro/BunproAnalytics", () => {
  const React = jest.requireActual("react");
  return function MockBunproAnalytics({ mode }: { mode: string }) { return React.createElement(jest.requireActual("react-native").Text, {}, "Bunpro analytics " + mode); };
});

beforeEach(() => { mockAuth.userData = { id: "1", username: "Learner", level: 7 }; mockSettings.customTabOrder = ["home", "progress", "news"]; });

it("exposes Bunpro in the default Level > Analytics navigation and restores WaniKani", async () => {
  const screen = render(<ProgressTab />);
  await act(async () => {});
  expect(screen.queryByTestId("analytics-source-menu")).toBeNull();
  fireEvent.press(screen.getByText("Analytics"));
  expect(screen.getByText("WaniKani review heatmap")).toBeTruthy();
  expect(screen.getByText("WaniKani")).toBeTruthy();
  expect(screen.queryByRole("tablist")).toBeNull();
  selectSource(screen, "all");
  expect(screen.getByText("Bunpro analytics all")).toBeTruthy();
  expect(screen.queryByText("WaniKani review heatmap")).toBeNull();
  selectSource(screen, "vocab");
  expect(screen.getByText("Bunpro analytics vocab")).toBeTruthy();
  expect(screen.getByText("Bunpro · Vocabulary")).toBeTruthy();
  expect(screen.getByTestId("analytics-source-menu").props.actions.filter(
    (action: { state: string }) => action.state === "on"
  )).toEqual([expect.objectContaining({ id: "vocab" })]);
  selectSource(screen, "wanikani");
  expect(screen.getByText("WaniKani review heatmap")).toBeTruthy();
});

it("keeps the default analytics segment unchanged without a Bunpro key", async () => {
  mockAuth.userData = { id: "2", username: "SomeoneElse", level: 7 };
  const screen = render(<ProgressTab />);
  await act(async () => {});
  fireEvent.press(screen.getByText("Analytics"));
  expect(screen.queryByTestId("analytics-source-menu")).toBeNull();
  expect(screen.queryByText("Bunpro analytics all")).toBeNull();
  expect(screen.getByText("WaniKani review heatmap")).toBeTruthy();
});

it("removes Bunpro analytics immediately when the signed-in account changes", async () => {
  const screen = render(<ProgressTab />);
  await act(async () => {});
  fireEvent.press(screen.getByText("Analytics"));
  selectSource(screen, "all");
  mockAuth.userData = { id: "2", username: "SomeoneElse", level: 7 };
  screen.rerender(<ProgressTab />);
  expect(screen.queryByText("Bunpro analytics all")).toBeNull();
  expect(screen.getByText("WaniKani review heatmap")).toBeTruthy();
});

it.each(["SomeoneElse", ""])("keeps standalone analytics available without Bunpro access for %s", async (username) => {
  mockAuth.userData = { id: username ? "2" : "", username, level: 7 };
  const screen = render(<AnalyticsTab />);
  await act(async () => {});
  expect(screen.queryByTestId("analytics-source-menu")).toBeNull();
  expect(screen.queryByText("Bunpro analytics all")).toBeNull();
  expect(screen.getByText("WaniKani review heatmap")).toBeTruthy();
  expect(screen.getByText("SRS Breakdown")).toBeTruthy();
  expect(screen.getByText("Open Kanji Grid Heatmap")).toBeTruthy();
  fireEvent.press(screen.getByText("Jōyō"));
  expect(screen.getByText("WaniKani review heatmap")).toBeTruthy();
});

it("offers Bunpro in the dedicated Analytics tab without a duplicate Level segment", async () => {
  mockSettings.customTabOrder = ["home", "progress", "analytics"];
  const level = render(<ProgressTab />);
  await act(async () => {});
  expect(level.queryByText("Analytics")).toBeNull();
  expect(level.queryByTestId("analytics-source-menu")).toBeNull();
  level.unmount();

  const analytics = render(<AnalyticsTab />);
  await act(async () => {});
  selectSource(analytics, "all");
  expect(analytics.getByText("Bunpro analytics all")).toBeTruthy();
  selectSource(analytics, "grammar");
  expect(analytics.getByText("Bunpro analytics grammar")).toBeTruthy();
  selectSource(analytics, "wanikani");
  expect(analytics.getByText("WaniKani review heatmap")).toBeTruthy();
});

it("restores standalone WaniKani analytics when switching to an unconnected learner", async () => {
  const screen = render(<AnalyticsTab />);
  await act(async () => {});
  selectSource(screen, "all");
  expect(screen.getByText("Bunpro analytics all")).toBeTruthy();
  mockAuth.userData = { id: "2", username: "SomeoneElse", level: 7 };
  screen.rerender(<AnalyticsTab />);
  await act(async () => {});
  expect(screen.queryByTestId("analytics-source-menu")).toBeNull();
  expect(screen.queryByText("Bunpro analytics all")).toBeNull();
  expect(screen.getByText("WaniKani review heatmap")).toBeTruthy();
});
