import type { ScrollViewInstance } from "react-native";
import React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import SegmentedControl from "@react-native-segmented-control/segmented-control";
import { ScrollView } from "react-native";

import ReviewForecast from "../ReviewForecast";
import type { DayForecast } from "../../types/wanikani";

import BunproForecast from "../bunpro/BunproForecast";
import { useBunproDashboard } from "../../hooks/useBunproDashboard";
import { useBunproApiKeyAdded } from "../../hooks/use-bunpro-api-key-added";

jest.mock("../../hooks/useBunproDashboard", () => ({ useBunproDashboard: jest.fn() }));
jest.mock("../../hooks/use-bunpro-api-key-added", () => ({ useBunproApiKeyAdded: jest.fn() }));

jest.mock("@expo/ui/community/menu", () => ({ MenuView: "MenuView" }));
jest.mock("@expo/vector-icons", () => ({
  Ionicons: "Icon",
  MaterialCommunityIcons: "Icon",
}));
jest.mock("@react-native-segmented-control/segmented-control", () =>
  "SegmentedControl",
);
jest.mock("react-native-reanimated", () => {
  const { View } = jest.requireActual("react-native");
  const animation = {
    delay: () => animation,
    duration: () => animation,
    easing: () => animation,
  };
  return {
    __esModule: true,
    default: { View },
    Easing: { ease: jest.fn() },
    Layout: animation,
    FadeInDown: animation,
    FadeOutUp: animation,
  };
});
jest.mock("../../utils/api", () => ({
  isAssignmentInReviewQueueState: jest.fn(),
}));

const mockSettings = {
  appTextSizeScale: 1,
  forecastShowSubjectColors: false,
  setForecastShowSubjectColors: jest.fn(),
};
jest.mock("../../utils/store", () => ({
  useSettingsStore: () => mockSettings,
}));
jest.mock("../../utils/subjectColors", () => ({
  useSubjectColors: () => ({
    radical: "#0088cc",
    kanji: "#cc0088",
    vocabulary: "#8800cc",
  }),
  withAlpha: (color: string) => color,
}));
jest.mock("../../utils/theme", () => ({
  useTheme: () => ({
    theme: {
      isDark: false,
      cardBackground: "#ffffff",
      border: "#dddddd",
      primary: "#6d28d9",
      textColor: "#111111",
      textSecondary: "#666666",
      textLight: "#888888",
    },
  }),
}));

const forecast: DayForecast[] = Array.from({ length: 7 }, (_, index) => ({
  day: [
    "Today",
    "Tomorrow",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
  ][index],
  totalCount: 24,
  cumulativeCount: (index + 1) * 24,
  hours: Array.from({ length: 24 }, (_, hour) => ({
    hour,
    count: 1,
    cumulativeCount: hour + 1,
  })),
}));

describe("ReviewForecast chart scroll state", () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date("2026-10-19T12:00:00Z"));
    jest.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it.each([1, 2])(
    "starts each time scale at the origin with text scale %s",
    async (textScale) => {
      mockSettings.appTextSizeScale = textScale;
      // Native scroll position belongs to the ScrollView instance. Model it
      // separately because Jest does not perform Android scrolling or layout.
      const offsets = new WeakMap<ScrollViewInstance, number>();
      jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(function (
        this: ScrollViewInstance,
        options,
      ) {
        offsets.set(this, options && typeof options === "object" && "x" in options && typeof options.x === "number" ? options.x : 0);
      });

      const screen = render(<ReviewForecast forecast={forecast} />);
      await act(async () => {});
      const chart = () =>
        screen.UNSAFE_getByType(ScrollView).instance as ScrollViewInstance;
      const offset = () => offsets.get(chart()) ?? 0;
      const switchScale = (selectedSegmentIndex: number) =>
        fireEvent(screen.UNSAFE_getByType(SegmentedControl), "change", {
          nativeEvent: { selectedSegmentIndex },
        });

      offsets.set(chart(), 600);
      switchScale(1);
      expect(screen.getByText("Today")).toBeTruthy();
      expect(offset()).toBe(0);

      // Large-text daily charts can scroll too; their position must not leak
      // back into the hourly chart on the reverse transition.
      if (textScale > 1) offsets.set(chart(), 120);
      switchScale(0);
      expect(screen.getByText("Now")).toBeTruthy();
      expect(offset()).toBe(0);

      // Ordinary forecast refreshes should preserve the user's position.
      offsets.set(chart(), 300);
      screen.rerender(
        <ReviewForecast forecast={forecast} currentReviewCount={5} />,
      );
      expect(offset()).toBe(300);
    },
  );
});

describe("Bunpro forecast switcher", () => {
  beforeEach(() => {
    jest.spyOn(console, "log").mockImplementation(() => {});
    jest.mocked(useBunproApiKeyAdded).mockReturnValue(true);
    jest.mocked(useBunproDashboard).mockReturnValue({
      status: "ready", eligible: true, token: null, due: null, queue: null, analytics: null,
      error: null, needsReconnect: false, refreshing: false, refresh: jest.fn(),
      forecast: {
        loadedAt: Date.now(),
        daily: { grammar: { tomorrow: 2 }, vocab: { tomorrow: 5 } },
        hourly: { grammar: {}, vocab: {} },
        due: { total_due_grammar: 3, total_due_vocab: 5 },
      },
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it("preserves the original chart without a connection", () => {
    jest.mocked(useBunproApiKeyAdded).mockReturnValue(false);
    const screen = render(<BunproForecast forecast={forecast} />);
    expect(screen.queryByTestId("forecast-source-menu")).toBeNull();
    expect(useBunproDashboard).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false }));
  });

  it("loads on demand and keeps the selected source and track in a daily list", () => {
    const screen = render(<BunproForecast forecast={forecast} currentReviewCount={11} />);
    expect(useBunproDashboard).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false }));
    const menu = () => screen.getByTestId("forecast-source-menu");
    const select = (event: string) => fireEvent(menu(), "pressAction", { nativeEvent: { event } });
    expect(menu().props.actions.map((action: { title: string }) => action.title)).toEqual([
      "WaniKani", "Bunpro", "Combined",
    ]);
    expect(screen.queryByText("All Bunpro")).toBeNull();
    select("Combined");
    expect(menu().props.actions[3].subactions[0]).toMatchObject({ id: "all", state: "on" });
    expect(useBunproDashboard).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true, scope: "forecast" }));
    expect(screen.getByText("19")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Forecast list"));
    fireEvent(screen.UNSAFE_getByType(SegmentedControl), "change", { nativeEvent: { selectedSegmentIndex: 1 } });
    expect(screen.getByText("Next 7 days")).toBeTruthy();
    expect(screen.getByText("WaniKani 24 · Grammar 2 · Vocabulary 5")).toBeTruthy();
    select("grammar");
    expect(menu().props.actions[3].subactions[1]).toMatchObject({ id: "grammar", state: "on" });
    expect(screen.getByText("Combined · Grammar")).toBeTruthy();
    expect(screen.getByText("WaniKani 11 · Grammar 3")).toBeTruthy();
    select("Bunpro");
    expect(screen.getByText("Grammar 3")).toBeTruthy();
    select("WaniKani");
    expect(screen.queryByText("Next 7 days")).toBeNull();
    expect(screen.getByLabelText("Forecast breakdown")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Forecast chart"));
    expect(screen.getByLabelText("Forecast list")).toBeTruthy();
  });
});
