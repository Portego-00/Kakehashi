import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import React from "react";
import { FlatList, Platform, StyleSheet, View } from "react-native";

import { withTiming } from "react-native-reanimated";
import SubjectSearchScreen from "../SubjectSearchScreen";

const mockRouter = { push: jest.fn() };
const mockDashboardData = { assignments: [] };
let mockDimensions = { width: 390, height: 844, scale: 3, fontScale: 1 };
let mockInsets = { top: 0, bottom: 0, left: 0, right: 0 };
let mockSupportsNativeTabs = false;
let mockIsDark = false;

jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true, default: () => mockDimensions,
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => mockInsets,
}));
jest.mock("react-native-reanimated", () => ({
  __esModule: true,
  default: { View: jest.requireActual("react-native").View },
  Easing: { bezier: () => undefined },
  ReduceMotion: { System: "system" },
  useSharedValue: (value: number) => jest.requireActual("react").useRef({ value }).current,
  useAnimatedStyle: (callback: () => object) => callback(),
  withTiming: jest.fn((value: number) => value),
}));
const mockSubjects = [
  { id: 1010, object: "radical", data: { level: 1, characters: "木", meanings: [{ meaning: "Tree", primary: true }] } },
  { id: 1011, object: "kanji", data: { level: 4, characters: "休", meanings: [{ meaning: "Rest", primary: true }], component_subject_ids: [1010] } },
  ...Array.from({ length: 220 }, (_, index) => ({
    id: index + 1,
    object: "vocabulary",
    data: {
      level: 1,
      characters: "場所",
      meanings: [{ meaning: "Place", primary: true }],
      readings: [],
      parts_of_speech: ["noun"],
    },
  })),
  {
    id: 500,
    object: "vocabulary",
    data: {
      level: 10,
      characters: "日本",
      meanings: [{ meaning: "Place in Japan", primary: true }],
      readings: [],
      parts_of_speech: ["proper noun"],
    },
  },
  {
    id: 9232,
    object: "kana_vocabulary",
    data: {
      level: 21,
      characters: "ドキドキ",
      meanings: [{ meaning: "Pounding Heart", primary: true }],
      parts_of_speech: ["adverb"],
    },
  },
];

jest.mock("expo-router", () => {
  const React = jest.requireActual("react");
  return {
    useRouter: () => mockRouter,
    useLocalSearchParams: () => ({}),
    useFocusEffect: (callback: () => void) => React.useEffect(callback, [callback]),
  };
});

jest.mock("../../hooks/useDashboardData", () => ({
  useDashboardData: () => ({ dashboardData: mockDashboardData }),
}));
jest.mock("../../utils/store", () => ({ useAuthStore: () => ({ apiToken: "token" }) }));
jest.mock("../../utils/cache", () => ({
  getAllSubjects: jest.fn(() => Promise.resolve(mockSubjects)),
  saveToCache: jest.fn(),
}));
jest.mock("../../utils/api", () => ({
  getAllAssignmentsCached: jest.fn(() => Promise.resolve({ data: [] })),
}));
jest.mock("../../utils/nativeTabs", () => ({ supportsNativeTabs: () => mockSupportsNativeTabs }));
jest.mock("../../utils/fonts", () => ({ fontStyles: {} }));
jest.mock("../../utils/radicalSvg", () => ({
  pickBestImage: () => null,
  useRemoteSvg: () => null,
}));
jest.mock("expo-blur", () => {
  const { View } = jest.requireActual("react-native");
  return { BlurView: View };
});
jest.mock("@expo/vector-icons", () => {
  const React = jest.requireActual("react");
  const { Text } = jest.requireActual("react-native");
  return {
    Ionicons: ({ name, color }: { name: string; color?: string }) =>
      React.createElement(Text, { style: color ? { color } : undefined }, name),
  };
});
jest.mock("../../components/GlassButton", () => {
  const React = jest.requireActual("react");
  const { Text, TouchableOpacity } = jest.requireActual("react-native");
  return {
    GlassButton: ({
      children,
      iconName,
      iconColor,
      onPress,
    }: {
      children?: React.ReactNode;
      iconName?: string;
      iconColor?: string;
      onPress?: () => void;
    }) =>
      React.createElement(
        TouchableOpacity,
        {
          onPress,
          testID: iconName ? `glass-button-${iconName}` : undefined,
        },
        children ??
          (iconName
            ? React.createElement(
                Text,
                { style: iconColor ? { color: iconColor } : undefined },
                iconName,
              )
            : null),
      ),
  };
});
jest.mock("../../utils/subjectColors", () => ({
  getSubjectTypeColor: () => "#8800cc",
  useSubjectColors: () => ({ radical: "#0088cc", kanji: "#cc0088", vocabulary: "#8800cc" }),
}));
jest.mock("../../utils/theme", () => ({
  useTheme: () => ({
    theme: {
      isDark: mockIsDark,
      primary: "#6d28d9",
      textColor: mockIsDark ? "#f5f5f5" : "#111111",
      textSecondary: mockIsDark ? "#b0b0b0" : "#666666",
      textLight: "#888888",
      border: mockIsDark ? "#333333" : "#dddddd",
      cardBackground: mockIsDark ? "#1e1e1e" : "#ffffff",
      backgroundColor: mockIsDark ? "#121212" : "#f5f5f5",
      headerText: "#ffffff",
      error: "#dc2626",
    },
  }),
}));

beforeEach(() => {
  jest.useFakeTimers();
  mockDimensions = { width: 390, height: 844, scale: 3, fontScale: 1 };
  mockInsets = { top: 0, bottom: 0, left: 0, right: 0 };
  mockSupportsNativeTabs = false;
  mockIsDark = false;
});
afterEach(() => jest.useRealTimers());

it("finds ドキドキ by romaji and opens its subject details", async () => {
  const screen = render(<SubjectSearchScreen />);
  await waitFor(() => expect(screen.UNSAFE_getByType(FlatList).props.data).toHaveLength(200));

  fireEvent.changeText(screen.getByPlaceholderText("Kanji, vocab, meanings, or radicals"), "Dokidoki");
  await act(async () => { jest.advanceTimersByTime(400); });

  await screen.findByText("Pounding Heart");
  expect(screen.UNSAFE_getByType(FlatList).props.data.map((item: { id: number }) => item.id)).toEqual([9232]);
  fireEvent.press(screen.getByText("ドキドキ"));
  expect(mockRouter.push).toHaveBeenCalledWith("/subject/9232");
});

it("filters browsing and ranked search before result limits, and restores results when cleared", async () => {
  const screen = render(<SubjectSearchScreen />);
  await waitFor(() => expect(screen.UNSAFE_getByType(FlatList).props.data).toHaveLength(200));

  fireEvent.press(screen.getByLabelText("Search filters"));
  await act(async () => { jest.advanceTimersByTime(350); });
  fireEvent.press(screen.getByLabelText("Vocab type: All"));
  fireEvent.press(screen.getByLabelText("Proper noun vocabulary type"));
  expect(screen.getByLabelText("Proper noun vocabulary type").props.accessibilityState.checked).toBe(true);
  fireEvent.press(screen.getByRole("button", { name: "Apply Filters" }));
  expect(screen.getByLabelText("Search filters, 1 active")).toBeTruthy();

  await waitFor(() => {
    expect(screen.UNSAFE_getByType(FlatList).props.data.map((item: { id: number }) => item.id)).toEqual([500]);
  });
  expect(screen.getByLabelText("Search filters, 1 active")).toBeTruthy();

  fireEvent.changeText(screen.getByPlaceholderText("Kanji, vocab, meanings, or radicals"), "place");
  await act(async () => { jest.advanceTimersByTime(400); });
  await screen.findByText("Place in Japan");
  await waitFor(() => {
    expect(screen.UNSAFE_getByType(FlatList).props.data.map((item: { id: number }) => item.id)).toEqual([500]);
  });

  fireEvent.press(screen.getByLabelText("Search filters, 1 active"));
  await act(async () => { jest.advanceTimersByTime(350); });
  const collapsedType = screen.getByLabelText("Vocab type: Proper noun");
  if (!collapsedType.props.accessibilityState.expanded) fireEvent.press(collapsedType);
  fireEvent.press(screen.getByLabelText("Clear vocabulary types"));
  fireEvent.press(screen.getByRole("button", { name: "Apply Filters" }));

  await waitFor(() => expect(screen.UNSAFE_getByType(FlatList).props.data.length).toBeGreaterThan(1));
  expect(screen.getByLabelText("Search filters")).toBeTruthy();
}, 20000);

it("keeps native search actions reachable as the window opens, closes, and moves its rail", async () => {
  mockSupportsNativeTabs = true;
  const screen = render(<SubjectSearchScreen />);
  await waitFor(() => expect(screen.UNSAFE_getByType(FlatList).props.data).toHaveLength(200));

  const floatingControls = () => screen.UNSAFE_getAllByType(View).find((view) =>
    StyleSheet.flatten(view.props.style)?.position === "absolute"
    && StyleSheet.flatten(view.props.style)?.borderRadius === 30);
  expect(floatingControls()).toBeUndefined();

  mockDimensions = { ...mockDimensions, width: 1040, height: 730 };
  mockInsets = { ...mockInsets, right: 84 };
  screen.rerender(<SubjectSearchScreen />);
  expect(StyleSheet.flatten(floatingControls()!.props.style)).toMatchObject({ right: 108 });
  expect(screen.getAllByLabelText("Search filters")).toHaveLength(1);

  mockInsets = { ...mockInsets, left: 84, right: 0 };
  screen.rerender(<SubjectSearchScreen />);
  expect(StyleSheet.flatten(floatingControls()!.props.style)).toMatchObject({ right: 24 });
  expect(StyleSheet.flatten(screen.UNSAFE_getAllByType(View)[0].props.style)).toMatchObject({ paddingLeft: 84, paddingRight: 0 });

  mockDimensions = { ...mockDimensions, width: 390, height: 844 };
  screen.rerender(<SubjectSearchScreen />);
  expect(floatingControls()).toBeUndefined();
  expect(screen.getAllByLabelText("Search filters")).toHaveLength(1);
});

it("keeps native search actions in the bottom floating bar on iPad mini portrait", async () => {
  const originalIsPadDescriptor = Object.getOwnPropertyDescriptor(Platform, "isPad");
  Object.defineProperty(Platform, "isPad", { value: true, configurable: true });
  mockSupportsNativeTabs = true;
  mockDimensions = { ...mockDimensions, width: 756, height: 1158 };
  mockInsets = { top: 32, right: 0, bottom: 20, left: 0 };
  try {
    const screen = render(<SubjectSearchScreen />);
    await waitFor(() => expect(screen.UNSAFE_getByType(FlatList).props.data).toHaveLength(200));
    const floatingControls = screen.UNSAFE_getAllByType(View).find((view) =>
      StyleSheet.flatten(view.props.style)?.position === "absolute"
      && StyleSheet.flatten(view.props.style)?.borderRadius === 30);
    expect(floatingControls).toBeDefined();
    expect(StyleSheet.flatten(screen.UNSAFE_getAllByType(View)[0].props.style)).toMatchObject({
      paddingTop: 60,
    });

    // Compact iPad Split View / Slide Over (< 678pt) switches back to top inline buttons
    mockDimensions = { ...mockDimensions, width: 375, height: 834 };
    screen.rerender(<SubjectSearchScreen />);
    const compactFloatingControls = screen.UNSAFE_getAllByType(View).find((view) =>
      StyleSheet.flatten(view.props.style)?.position === "absolute"
      && StyleSheet.flatten(view.props.style)?.borderRadius === 30);
    expect(compactFloatingControls).toBeUndefined();
  } finally {
    if (originalIsPadDescriptor) {
      Object.defineProperty(Platform, "isPad", originalIsPadDescriptor);
    } else {
      delete (Platform as { isPad?: boolean }).isPad;
    }
  }
});

it("does not double-apply horizontal safe-area insets on RadicalFilters inside SubjectSearchScreen", async () => {
  mockDimensions = { width: 466, height: 678, scale: 3, fontScale: 1 };
  mockInsets = { top: 0, bottom: 18, left: 0, right: 84 };
  const screen = render(<SubjectSearchScreen />);
  const input = await screen.findByPlaceholderText("Kanji, vocab, meanings, or radicals");
  fireEvent.changeText(input, "tree");
  await act(async () => { jest.advanceTimersByTime(400); });
  const chip = await screen.findByText("By radical · 1");
  let row = chip.parent;
  while (row && StyleSheet.flatten(row.props.style)?.flexDirection !== "row") {
    row = row.parent;
  }
  expect(row).toBeTruthy();
  const rowStyle = StyleSheet.flatten(row!.props.style);
  expect(rowStyle.paddingRight).toBeUndefined();
  expect(rowStyle.paddingHorizontal).toBe(16);
});

it("can isolate radical matches and returns to all results when the query changes", async () => {
  const screen = render(<SubjectSearchScreen />);
  const input = await screen.findByPlaceholderText("Kanji, vocab, meanings, or radicals");
  fireEvent.changeText(input, "tre");
  await act(async () => { jest.advanceTimersByTime(400); });
  expect(screen.queryByText("All results")).toBeNull();
  fireEvent.changeText(input, "tree");
  await act(async () => { jest.advanceTimersByTime(400); });
  const badge = await screen.findByLabelText("木 Tree radical");
  expect(StyleSheet.flatten(badge.props.style)).toMatchObject({ position: "absolute", right: 0 });
  expect(screen.queryByText("木 Tree radical")).toBeNull();
  expect(screen.getByText("Tree")).toBeTruthy();
  fireEvent.press(screen.getByText("By radical · 1"));
  expect(screen.getByText("Rest")).toBeTruthy();
  expect(screen.queryByText("Tree")).toBeNull();
  jest.mocked(withTiming).mockClear();
  fireEvent.changeText(input, "dokidoki");
  expect(screen.queryByText("By radical · 1")).toBeNull();
  await act(async () => { jest.advanceTimersByTime(400); });
  expect(await screen.findByText("Pounding Heart")).toBeTruthy();
  expect(screen.queryByText("By radical · 1")).toBeNull();
  // Finishing the debounce must not reopen the chips for stale matches.
  expect(withTiming).toHaveBeenCalledWith(0, expect.anything());
  expect(withTiming).not.toHaveBeenCalledWith(1, expect.anything());
});

it("renders dark #000000 search action icons in Light mode on Android and iOS < 26 and headerText in Dark mode", async () => {
  const originalOSDescriptor = Object.getOwnPropertyDescriptor(Platform, "OS");
  try {
    for (const os of ["android", "ios"] as const) {
      Object.defineProperty(Platform, "OS", { value: os, configurable: true });
      mockIsDark = false;
      mockSupportsNativeTabs = false;
      const screen = render(<SubjectSearchScreen />);
      await waitFor(() => expect(screen.UNSAFE_getByType(FlatList).props.data).toHaveLength(200));
      expect(StyleSheet.flatten(screen.getByText("options").props.style)).toMatchObject({ color: "#000000" });
      expect(StyleSheet.flatten(screen.getByText("language").props.style)).toMatchObject({ color: "#000000" });
      expect(StyleSheet.flatten(screen.getByText("camera").props.style)).toMatchObject({ color: "#000000" });
      screen.unmount();
    }

    Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
    mockIsDark = true;
    const darkScreen = render(<SubjectSearchScreen />);
    await waitFor(() => expect(darkScreen.UNSAFE_getByType(FlatList).props.data).toHaveLength(200));
    expect(StyleSheet.flatten(darkScreen.getByText("options").props.style)).toMatchObject({ color: "#ffffff" });
    expect(StyleSheet.flatten(darkScreen.getByText("language").props.style)).toMatchObject({ color: "#ffffff" });
    expect(StyleSheet.flatten(darkScreen.getByText("camera").props.style)).toMatchObject({ color: "#ffffff" });
    darkScreen.unmount();
  } finally {
    if (originalOSDescriptor) {
      Object.defineProperty(Platform, "OS", originalOSDescriptor);
    }
  }
});
