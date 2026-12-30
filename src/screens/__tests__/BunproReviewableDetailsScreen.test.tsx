import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { Dimensions, StyleSheet } from "react-native";
import BunproReviewableDetailsScreen from "../BunproReviewableDetailsScreen";
import { getBunproReviewableDetails } from "../../utils/bunproApi";

let mockHideTranslations = false;
let mockKind = "grammar";
let mockTab: string | undefined;
let mockFocused = true;
const mockStop = jest.fn(async () => undefined);
const mockPlay = jest.fn(async () => undefined);
let mockPlayingKey: string | null = null;
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("expo-router", () => ({ useRouter: () => ({ back: jest.fn() }), useLocalSearchParams: () => ({ kind: mockKind, slug: "test", tab: mockTab }) }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("expo-status-bar", () => ({ StatusBar: () => null }));
jest.mock("react-native-pager-view", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  return { __esModule: true, default: React.forwardRef(function TestPager(props: any, ref: any) {
    const [page, setPage] = React.useState(props.initialPage);
    React.useImperativeHandle(ref, () => ({ setPage, setPageWithoutAnimation: setPage }));
    // The native pager clones every page. Children.toArray silently drops null
    // and used to mask a crash when the lesson-only advance page was absent.
    const pages = React.Children.map(props.children, (child: React.ReactElement) => React.cloneElement(child));
    return React.createElement(jest.requireActual("react-native").View, null, pages[page]);
  }) };
});
jest.mock("react-native-reanimated", () => ({
  __esModule: true,
  default: { View: jest.requireActual("react-native").View },
  useReducedMotion: () => false,
}));
jest.mock("../../utils/store", () => ({ useSettingsStore: (selector: (state: { bunproHideExampleTranslations: boolean }) => boolean) => selector({ bunproHideExampleTranslations: mockHideTranslations }), useAuthStore: () => ({ userData: { username: "Portego" } }) }));
jest.mock("../../utils/theme", () => ({ useTheme: () => ({ theme: { textColor: "black", textSecondary: "gray", headerText: "white", headerBackground: "black", backgroundColor: "white", cardBackground: "white", border: "gray" }, isDark: false }) }));
jest.mock("../../utils/bunproApi", () => ({ BunproApiError: class extends Error {}, getBunproReviewableDetails: jest.fn() }));
jest.mock("../../hooks/useBunproAudio", () => ({ useBunproAudio: () => ({ stop: mockStop, play: mockPlay, playingKey: mockPlayingKey, loadingKey: null, error: null }) }));
jest.mock("../../utils/navigation-focus", () => ({ useOptionalScreenIsFocused: () => mockFocused }));
jest.mock("../../components/bunpro/BunproContext", () => ({ BunproContext: ({ query }: { query: string }) => { const React = jest.requireActual("react"); return React.createElement(jest.requireActual("react-native").Text, null, `Context for ${query}`); } }));

beforeEach(() => {
  mockPlayingKey = null;
  jest.clearAllMocks(); mockHideTranslations = false; mockTab = undefined; mockFocused = true;
  jest.mocked(getBunproReviewableDetails).mockResolvedValue({ data: { id: "1", type: "grammar_point", attributes: { id: 1, slug: "test", title: "Test subject", meaning: "A test", casual_structure: "Standard structure", polite_structure: "Polite structure", nuance_translation: "A useful nuance", level: "JLPT5" } }, included: [{ id: "q1", type: "study_question", attributes: { id: 1, content: "Sentence ____.", answer: "です", translation: "Example translation" } }] });
});

it.each(["grammar", "vocab"])("restores the native %s information layout and tabs", async kind => {
  mockKind = kind;
  const view = render(<BunproReviewableDetailsScreen />);
  await waitFor(() => expect(view.getByText("Test subject")).toBeTruthy());
  expect(view.getByText("Standard structure")).toBeTruthy();
  fireEvent.press(view.getByText("Polite"));
  expect(view.getByText("Polite structure")).toBeTruthy();
  expect(view.getByText("A useful nuance")).toBeTruthy();
  fireEvent.press(view.getByText("Examples"));
  expect(view.getByText("Example translation")).toBeTruthy();
  if (kind === "vocab") { fireEvent.press(view.getByText("Context")); expect(view.getByText("Context for Test subject")).toBeTruthy(); }
  else expect(view.queryByText("Context")).toBeNull();
  expect(view.queryByText("Resources")).toBeNull();
  expect(view.queryByText("Standard structure")).toBeNull();
  expect(getBunproReviewableDetails).toHaveBeenCalledWith(expect.objectContaining({ kind, slug: "test" }));
});

it("resizes lesson text and examples in place when the window opens up", async () => {
  const original = Dimensions.get("window");
  mockKind = "grammar";
  const resize = (width: number, height: number) => {
    act(() => Dimensions.set({ window: { ...original, width, height } }));
  };
  try {
    resize(402, 874);
    const view = render(<BunproReviewableDetailsScreen />);
    const title = await view.findByText("Test subject");
    fireEvent.press(view.getByText("Examples"));
    const example = view.getByText("です");
    const titleSize = StyleSheet.flatten(title.props.style).fontSize;
    const exampleSize = StyleSheet.flatten(example.props.style).fontSize;
    resize(669, 951);
    expect(StyleSheet.flatten(title.props.style).fontSize).toBeGreaterThan(titleSize);
    expect(StyleSheet.flatten(example.props.style).fontSize).toBeGreaterThan(exampleSize);
    expect(getBunproReviewableDetails).toHaveBeenCalledTimes(1);
  } finally {
    act(() => Dimensions.set({ window: original }));
  }
});

it("opens requested vocabulary context and stops audio when leaving the details page", async () => {
  mockKind = "vocab"; mockTab = "Context";
  const view = render(<BunproReviewableDetailsScreen />);
  await waitFor(() => expect(view.getByText("Context for Test subject")).toBeTruthy());
  mockFocused = false;
  view.rerender(<BunproReviewableDetailsScreen />);
  expect(mockStop).toHaveBeenCalled();
  expect(view.queryByText("Context for Test subject")).toBeNull();
});

it("cancels a pending details request when the page is closed", async () => {
  mockKind = "grammar";
  jest.mocked(getBunproReviewableDetails).mockReturnValue(new Promise(() => {}));
  const view = render(<BunproReviewableDetailsScreen />);
  await waitFor(() => expect(getBunproReviewableDetails).toHaveBeenCalledTimes(1));
  const signal = jest.mocked(getBunproReviewableDetails).mock.calls[0][0].signal;
  view.unmount();
  expect(signal?.aborted).toBe(true);
});

it("aligns example readings to the intended word and lets learners hide translations", async () => {
  mockKind = "grammar";
  jest.mocked(getBunproReviewableDetails).mockResolvedValue({
    data: { id: "1", type: "grammar_point", attributes: { id: 1, title: "〜ている", slug: "teiru" } },
    included: [{
      id: "q1", type: "study_question", attributes: {
        id: 1, content: "私（わたし）は<ruby>本<rt>ほん</rt></ruby>を読（よ）ん____。",
        answer: "でいます", translation: "I am reading a book.", extra_info: "Ongoing action",
      },
    }],
  });
  const view = render(<BunproReviewableDetailsScreen />);
  fireEvent.press(await view.findByRole("tab", { name: "Examples" }));
  expect(view.getByText("本")).toBeTruthy();
  expect(view.getByText("読")).toBeTruthy();
  expect(view.getByText("でいます")).toBeTruthy();
  expect(view.getByText("Ongoing action")).toBeTruthy();
  fireEvent.press(view.getByRole("button", { name: "Hide translations" }));
  expect(view.queryByText("I am reading a book.")).toBeNull();
  expect(view.getByText("I am reading a book.", { includeHiddenElements: true })).not.toBeVisible();
  expect(view.getByText("でいます")).toBeTruthy();
  fireEvent.press(view.getByRole("button", { name: "Show translations" }));
  expect(view.getByText("I am reading a book.")).toBeTruthy();
  expect(view.queryByRole("tab", { name: "Resources" })).toBeNull();
});

it("keeps audio controls icon-only and skips examples without a recording", async () => {
  mockKind = "grammar";
  const clip = "https://example.com/sentence.mp3";
  jest.mocked(getBunproReviewableDetails).mockResolvedValueOnce({
    data: { id: "1", type: "grammar_point", attributes: { id: 1, title: "です", slug: "desu" } },
    included: [
      { id: "q1", type: "study_question", attributes: {
        id: 1, content: "私(わたし)は学生(がくせい)____。", answer: "です",
        translation: "I am a student.", level: "JLPT5", male_audio_url: clip,
      } },
      { id: "q2", type: "study_question", attributes: {
        id: 2, content: "明日(あした)は休(やす)み____。", answer: "です",
        translation: "Tomorrow is a day off.", female_audio_url: " ",
      } },
    ],
  });
  const view = render(<BunproReviewableDetailsScreen />);
  fireEvent.press(await view.findByRole("tab", { name: "Examples" }));
  const play = view.getByRole("button", { name: "Play example audio" });
  expect(view.queryByText("Play")).toBeNull();
  expect(view.getByText("Tomorrow is a day off.")).toBeVisible();
  fireEvent.press(play);
  expect(mockPlay).toHaveBeenCalledWith("example-q1", [clip]);

  mockPlayingKey = "example-q1";
  view.rerender(<BunproReviewableDetailsScreen />);
  expect(view.queryByText("Stop")).toBeNull();
  expect(view.getByText("N5")).toBeVisible();
  fireEvent.press(view.getByRole("button", { name: "Stop example audio" }));
  expect(mockPlay).toHaveBeenCalledTimes(2);
  expect(mockPlay).toHaveBeenLastCalledWith("example-q1", [clip]);
});

it("keeps a back button available if fetching details fails", async () => {
  mockKind = "grammar";
  jest.mocked(getBunproReviewableDetails).mockRejectedValueOnce(new Error("Network unavailable"));
  const view = render(<BunproReviewableDetailsScreen />);
  expect(view.getByRole("button", { name: "Back" })).toBeTruthy();
  expect(await view.findByText("Network unavailable")).toBeTruthy();
  expect(view.getByRole("button", { name: "Back" })).toBeTruthy();
  fireEvent.press(view.getByRole("button", { name: "Retry" }));
  expect(await view.findByText("Test subject")).toBeTruthy();
});

it("starts each item with the saved translation preference and keeps a reveal local", async () => {
  mockKind = "grammar";
  mockHideTranslations = true;
  const view = render(<BunproReviewableDetailsScreen />);
  fireEvent.press(await view.findByRole("tab", { name: "Examples" }));
  expect(view.queryByText("Example translation")).toBeNull();
  fireEvent.press(view.getByLabelText("Show translations"));
  expect(view.getByText("Example translation")).toBeVisible();
  view.unmount();
  const next = render(<BunproReviewableDetailsScreen />);
  fireEvent.press(await next.findByRole("tab", { name: "Examples" }));
  expect(next.queryByText("Example translation")).toBeNull();
});

it("keeps answers, metadata and the discussion link available without an extra tab", async () => {
  mockKind = "grammar";
  jest.mocked(getBunproReviewableDetails).mockResolvedValueOnce({
    data: { id: "1", type: "grammar_point", attributes: {
      id: 1, slug: "test", title: "Test", accepted_answers: "です,だ", metadata: "Formal", discourse_link: "https://community.bunpro.jp/",
    } },
  });
  const view = render(<BunproReviewableDetailsScreen />);
  expect(await view.findByText("です")).toBeVisible();
  expect(view.getByText("Formal")).toBeVisible();
  expect(view.getByLabelText("Open Bunpro discussion")).toBeTruthy();
  expect(view.queryByText("Resources")).toBeNull();
});
