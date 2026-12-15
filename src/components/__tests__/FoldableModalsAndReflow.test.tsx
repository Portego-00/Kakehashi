import React from "react";
import { Dimensions, KeyboardAvoidingView, Modal, Platform, StyleSheet } from "react-native";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import KanjiPracticeModal from "../KanjiPracticeModal";
import AddToSubjectListsModal from "../AddToSubjectListsModal";
import { SubjectHistoryButton } from "../../features/subject-history/SubjectHistory";

const mockInsets = { top: 82, right: 0, bottom: 20, left: 0 };

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaInsetsContext: null,
  useSafeAreaInsets: () => mockInsets,
}));

jest.mock("@expo/vector-icons", () => {
  const ReactActual = jest.requireActual<typeof import("react")>("react");
  const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    Ionicons: ({ name }: { name: string }) =>
      ReactActual.createElement(Text, { testID: `icon-${name}` }, name),
  };
});

jest.mock("react-native-gesture-handler", () => {
  const ReactActual = jest.requireActual<typeof import("react")>("react");
  const { View } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    GestureHandlerRootView: ({ children, ...props }: any) =>
      ReactActual.createElement(View, props, children),
  };
});

jest.mock("../KanjiWriterQuiz", () => {
  const ReactActual = jest.requireActual<typeof import("react")>("react");
  const { View } = jest.requireActual<typeof import("react-native")>("react-native");
  return () => ReactActual.createElement(View, { testID: "kanji-writer-quiz" });
});

jest.mock("../../utils/theme", () => ({
  useTheme: () => ({
    theme: {
      backgroundColor: "#111",
      cardBackground: "#1c1c1e",
      textColor: "#fff",
      textSecondary: "#aaa",
      textLight: "#888",
      border: "#333",
      primary: "#0a84ff",
      isDark: true,
    },
    isDark: true,
  }),
}));

jest.mock("../../utils/store", () => ({
  useSettingsStore: (selector?: (s: any) => any) => {
    const state = {
      strokeLeniency: "normal",
      showSubjectHistory: true,
    };
    return selector ? selector(state) : state;
  },
  useAuthStore: (selector?: (s: any) => any) => {
    const state = { apiToken: "test-token" };
    return selector ? selector(state) : state;
  },
}));

jest.mock("../../utils/subjectColors", () => ({
  useSubjectColors: () => ({
    radical: "#00aaff",
    kanji: "#ff00aa",
    vocabulary: "#aa00ff",
  }),
  getReadableTextColor: () => "#ffffff",
}));

jest.mock("../../utils/subjectLists", () => ({
  addSubjectsToLists: jest.fn(),
  createSubjectList: jest.fn(),
  getListIdsContainingSubject: jest.fn().mockResolvedValue([]),
  getSubjectLists: jest.fn().mockResolvedValue([]),
  setSubjectMembershipForLists: jest.fn(),
  syncSubjectListsNow: jest.fn(),
}));


function setViewport(
  platform: "ios" | "android",
  insets: Partial<typeof mockInsets>,
  dims?: { width: number; height: number },
) {
  Object.defineProperty(Platform, "OS", { configurable: true, value: platform });
  Object.assign(mockInsets, { top: 82, right: 0, bottom: 20, left: 0 }, insets);
  if (dims) {
    jest.spyOn(Dimensions, "get").mockReturnValue({
      width: dims.width,
      height: dims.height,
      scale: 3,
      fontScale: 1,
    });
  }
}

describe("iPhone Duo modal and keyboard avoidance regressions", () => {
  const originalPlatformOs = Platform.OS;

  afterEach(() => {
    jest.restoreAllMocks();
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: originalPlatformOs,
    });
    Object.assign(mockInsets, { top: 82, right: 0, bottom: 20, left: 0 });
  });

  it("KanjiPracticeModal applies Duo Unfolded Portrait top inset and drops outer side gutters on centered iOS sheets", () => {
    setViewport("ios", { top: 82, left: 0, right: 0, bottom: 20 }, { width: 669, height: 951 });

    const view = render(
      <KanjiPracticeModal visible onClose={jest.fn()} character="漢" meaning="Sino" reading="かん" />,
    );
    const modal = view.UNSAFE_getByType(Modal);
    const rootContainer = modal.findAll(
      (node) => typeof node.props.onLayout === "function" && node.props.style,
    )[0];

    // Before first onLayout, avoid a 1-frame 82 -> 10 jump on centered/top-offset pageSheets.
    expect(StyleSheet.flatten(rootContainer.props.style).paddingTop).toBe(10);

    // Full-screen Duo Unfolded Portrait presentation clears the 82pt top cutout.
    act(() => {
      rootContainer.props.onLayout({
        nativeEvent: { layout: { x: 0, y: 0, width: 669, height: 951 } },
      });
    });
    expect(StyleSheet.flatten(rootContainer.props.style).paddingTop).toBe(82);

    mockInsets.left = 84;
    mockInsets.right = 84;
    act(() => {
      rootContainer.props.onLayout({
        nativeEvent: { layout: { x: 0, y: 0, width: 540, height: 620 } },
      });
    });
    const updatedStyle = StyleSheet.flatten(rootContainer.props.style);
    expect(updatedStyle.paddingTop).toBe(10);
    expect(updatedStyle.paddingLeft).toBe(0);
    expect(updatedStyle.paddingRight).toBe(0);
  });

  it("SubjectHistory clears Duo Unfolded Portrait top cutout on iOS", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ entries: [], cursor: null, baselineAt: null }),
    }) as any;

    setViewport("ios", { top: 82 });

    const view = render(
      <SubjectHistoryButton subjectId={440} label="一" meaning="One" subjectType="kanji" />,
    );
    fireEvent.press(view.getByLabelText("Change history"));
    await waitFor(() => expect(view.getByText("No changes recorded yet.")).toBeTruthy());
  });

  it("AddToSubjectListsModal wraps its bottom sheet in iOS-enabled KeyboardAvoidingView", async () => {
    setViewport("ios", {});
    const view = render(
      <AddToSubjectListsModal visible subjectId={1} onClose={jest.fn()} />,
    );
    await waitFor(() => {
      const kav = view.UNSAFE_getByType(KeyboardAvoidingView);
      expect(kav.props.enabled).toBe(true);
    });
  });
});
