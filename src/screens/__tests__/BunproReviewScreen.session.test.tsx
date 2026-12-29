import React from "react";
import * as Font from "expo-font";
import { Audio } from "../../utils/expoAvCompat";
import * as Haptics from "../../utils/haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Dimensions, Keyboard, Platform, StyleSheet } from "react-native";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react-native";
import BunproReviewScreen from "../BunproReviewScreen";
import { getBunproReviewQuizIndex, updateBunproReview } from "../../utils/bunproApi";
import type { BunproReviewQueueItem } from "../../types/bunpro";
import { createBunproReviewSavePolicy } from "../../utils/bunproReviewSavePolicy";
import type { MixedReviewBridge } from "../../types/mixedReviews";

const mockReviewSettings = { reviewCharacterFontScale: 1, voiceReviewAnswersEnabled: false, showDetailsOnWrongAnswer: false, autoSwitchKeyboard: false, disableAutoProgressOnCorrect: true, disableAutoProgressOnWrong: true, autoplayVocabularyAudio: false, vocabularyAudioVoice: "female", allowSkippingReviews: false, ankiCardMode: false, ankiCardModeScope: "both", ankiHideAnswerCompletely: false, ankiShowOtherAcceptedAnswersAndUserSynonyms: false, ankiShowReplayAudioButton: false, ankiButtonlessMode: false, ankiGroupQuestions: false, reviewSearchButtonEnabled: false, bunproHideFurigana: false, setBunproHideFurigana: jest.fn() };
const mockPush = jest.fn();
let mockScreenFocused = true;
let mockAnimatedStyleObserver: (() => void) | undefined;
let mockReviewNativeFrame: { pageY: number; height: number } | null = null;
function mockCreateSharedValue(initialValue: number) {
  let value = initialValue;
  const observers = new Set<() => void>();
  const shared = {
    get value() {
      if (mockAnimatedStyleObserver) observers.add(mockAnimatedStyleObserver);
      return value;
    },
    set value(next: number) {
      value = next;
      for (const observer of observers) observer();
    },
    get: (): number => shared.value,
  };
  return shared;
}
const mockNativeKeyboardHeight = mockCreateSharedValue(0);
const mockNativeKeyboardState = mockCreateSharedValue(4);
jest.mock("../../contexts/ReviewKeyboardContext", () => ({
  useReviewKeyboard: () => ({ height: mockNativeKeyboardHeight, state: mockNativeKeyboardState }),
}));

it("uses Bunpro's own prompt color and keeps the typed answer when colors change", () => {
  const colors = Object.assign(mockReviewSettings, { reviewPromptTextColor: "#123456", bunproReviewPromptTextColor: "#abcdef" });
  const question = item("1");
  question.included![0].attributes.content = "私(わたし)は学生(がくせい)____。";
  const queue = [question];
  const view = render(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ね");
  expect(StyleSheet.flatten(view.getByText("学生").props.style).color).toBe("#abcdef");
  colors.bunproReviewPromptTextColor = "";
  view.rerender(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} />);
  expect(StyleSheet.flatten(view.getByText("学生").props.style).color).toBe("#000");
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("ね");
  colors.reviewPromptTextColor = "";
});

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

jest.mock("react-native-reanimated", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { View } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    __esModule: true, default: { View }, useReducedMotion: () => false,
    KeyboardState: { OPEN: 2 },
    useSharedValue: (value: number) => React.useRef(mockCreateSharedValue(value)).current,
    useAnimatedRef: () => React.useRef(null), measure: () => mockReviewNativeFrame,
    useAnimatedStyle: (factory: () => object) => {
      const style = React.useRef({});
      const update = () => {
        const previousObserver = mockAnimatedStyleObserver;
        mockAnimatedStyleObserver = update;
        try { Object.assign(style.current, factory()); }
        finally { mockAnimatedStyleObserver = previousObserver; }
      };
      update();
      return style.current;
    },
    withTiming: (value: number) => value,
  };
});
jest.mock("../../utils/haptics", () => ({ notificationAsync: jest.fn(), NotificationFeedbackType: { Success: "success", Error: "error", Warning: "warning" } }));
const mockVoiceStart = jest.fn();
const mockVoice = jest.fn((_options: { onAnswer: (text: string) => void; language: string; enabled: boolean }) => ({
  listening: false, error: "", start: mockVoiceStart, stop: jest.fn(),
}));
jest.mock("../../hooks/use-bunpro-voice-answer", () => ({ useBunproVoiceAnswer: (options: Parameters<typeof mockVoice>[0]) => mockVoice(options) }));
jest.mock("../../utils/jitaiFonts", () => ({
  ...jest.requireActual("../../utils/jitaiFonts"),
  getCachedDownloadedJitaiFonts: () => [],
  loadDownloadedJitaiFonts: async () => [],
}));
jest.mock("../../components/review-shortcuts", () => ({ ReviewShortcuts: () => null }));
jest.mock("../../components/bunpro/bunpro-details-content", () => ({ BunproDetailsContent: () => null }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("expo-router", () => ({ useRouter: () => ({ back: jest.fn(), push: mockPush }), useLocalSearchParams: () => ({}) }));
jest.mock("expo-status-bar", () => ({ StatusBar: () => null }));
let mockAdaptiveDuoReviewLayoutFlag = true;
jest.mock("../../hooks/useFeatureFlags", () => ({
  useFeatureFlag: (flagKey: string) =>
    flagKey === "adaptive_duo_review_layout" ? mockAdaptiveDuoReviewLayoutFlag : true,
}));
jest.mock("../../utils/navigation-focus", () => ({ useOptionalScreenIsFocused: () => mockScreenFocused }));
jest.mock("../../utils/store", () => ({
  useAuthStore: () => ({ userData: { username: "Portego" } }),
  useSettingsStore: (selector: (state: object) => unknown) => selector(mockReviewSettings),
}));
jest.mock("../../utils/theme", () => ({ useTheme: () => ({ theme: { textColor: "#000", textSecondary: "#666", backgroundColor: "#fff", border: "#ccc", error: "#a00" }, isDark: false }) }));
jest.mock("../../utils/bunproApi", () => ({
  BunproApiError: class extends Error {},
  getStoredBunproApiToken: jest.fn().mockResolvedValue("fixture-key"),
  getBunproReviewQuizIndex: jest.fn(),
  updateBunproReview: jest.fn(),
}));
jest.mock("../../utils/expoAvCompat", () => ({ Audio: { Sound: { createAsync: jest.fn() } } }));
jest.mock("../../components/TextToKanaInput", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { TextInput } = jest.requireActual<typeof import("react-native")>("react-native");
  return { __esModule: true, default: React.forwardRef(function TestKanaInput(props: any, ref: any) {
    const [value, setValue] = React.useState(props.initialValue ?? "");
    const valueRef = React.useRef(props.initialValue ?? "");
    React.useLayoutEffect(() => { valueRef.current = ""; setValue(""); }, [props.resetSignal]);
    React.useImperativeHandle(ref, () => ({
      flushKana: () => valueRef.current,
      clearInput: () => { valueRef.current = ""; setValue(""); },
      setInputText: (text: string) => { valueRef.current = text; setValue(text); },
      focus: jest.fn(),
    }));
    return React.createElement(TextInput, { ...props, value, testID: props.enableKanaConversion ? "kana-input" : "meaning-input", onChangeText: (text: string) => { valueRef.current = text; setValue(text); props.onKanaChange(text); } });
  }) };
});

function item(id: string, answer = "ねこ", kind = "Vocab"): BunproReviewQueueItem {
  return {
    data: { id, type: "review", attributes: { id: Number(id), ghost_count: 0, reviewable_id: Number(id), reviewable_type: kind }, relationships: { study_question: { data: { id: `q${id}`, type: "study_question" } }, reviewable: { data: { id, type: kind === "Vocab" ? "vocab" : "grammar_point" } } } },
    included: [
      { id: `q${id}`, type: "study_question", attributes: { content: `Question ${id} ____.`, answer, translation: `Translation ${id}` } },
      { id, type: kind === "Vocab" ? "vocab" : "grammar_point", attributes: { title: `Subject ${id}`, slug: `subject-${id}` } },
    ],
  };
}
function deferred<T>() { let resolve!: (value: T) => void; let reject!: (reason: Error) => void; const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
function bridge(active = true): MixedReviewBridge {
  return { active, report: jest.fn(), reportError: jest.fn(), reportProgress: jest.fn(), reportAccuracy: jest.fn(), onAnswer: jest.fn(), previous: null, progress: { completed: 0, total: 2 }, accuracy: { correct: 0, answered: 0 }, onExit: jest.fn(), onWrapUp: jest.fn() };
}

beforeEach(() => {
  mockScreenFocused = true;
  Object.assign(mockReviewSettings, {
    jitaiEnabled: false, jitaiCycleAllFonts: false, reviewSearchButtonEnabled: false,
    hideReviewWrapUpButton: false, reviewWrapUpTargetSubjects: 10,
  });
  mockNativeKeyboardHeight.value = 0;
  mockNativeKeyboardState.value = 4;
  mockReviewNativeFrame = null;
  mockReviewSettings.reviewCharacterFontScale = 1;
  mockReviewSettings.voiceReviewAnswersEnabled = false;
  mockReviewSettings.showDetailsOnWrongAnswer = false;
  mockReviewSettings.ankiShowOtherAcceptedAnswersAndUserSynonyms = false;
  mockReviewSettings.ankiHideAnswerCompletely = false;
  mockReviewSettings.autoSwitchKeyboard = false;
});

it.each(["review", "learn"] as const)("opens Bunpro search above the %s session without clearing the draft", submissionContext => {
  mockReviewSettings.reviewSearchButtonEnabled = true;
  const view = render(<BunproReviewScreen initialQueue={[item("1")]} initialReviewSessionId={42} submissionContext={submissionContext} />);
  const input = view.getByLabelText("Bunpro answer");
  fireEvent.changeText(input, "ね");
  fireEvent.press(view.getByLabelText("Search Bunpro"));
  expect(mockPush).toHaveBeenCalledWith({ pathname: "/review-search", params: { provider: "bunpro" } });
  expect(input.props.value).toBe("ね");
  expect(updateBunproReview).not.toHaveBeenCalled();
});

it("keeps the input and draft while scrolling through grammar hints", () => {
  const first = item("1", "ねこ", "GrammarPoint");
  first.included![1].attributes.nuance_translation = "Long explanation. ".repeat(50);
  const view = render(<BunproReviewScreen initialQueue={[first]} initialReviewSessionId={42} />);
  const input = view.getByLabelText("Bunpro answer");
  fireEvent.changeText(input, "ね");
  fireEvent.press(view.getByLabelText("Hint level 2 of 4"));
  const prompt = view.getByTestId("bunpro-review-prompt");
  expect(prompt.props.keyboardDismissMode).toBe("none");
  expect(prompt.props.keyboardShouldPersistTaps).toBe("always");
  expect(view.getByLabelText("Bunpro answer")).toBe(input);
  expect(input.props.value).toBe("ね");
});

it("toggles Jitai on the current question without changing the draft, then resets on skip", async () => {
  const settings = Object.assign(mockReviewSettings, {
    jitaiEnabled: true, jitaiSelectedFontIds: ["yuji-syuku"], reviewSearchButtonEnabled: true,
    allowSkippingReviews: true,
  });
  jest.mocked(Font.isLoaded).mockReturnValue(true);
  const queue = [item("1"), item("2")];
  const view = render(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} />);
  await act(async () => {});
  const input = view.getByLabelText("Bunpro answer");
  fireEvent.changeText(input, "ね");
  const family = () => StyleSheet.flatten(view.getByText("Question 1 ").props.style).fontFamily;
  expect(family()).toBe("YujiSyuku-Regular");
  fireEvent.press(view.getByLabelText("Switch to default font for this question"));
  expect(family()).toBeUndefined();
  expect(view.getByLabelText("Bunpro answer")).toBe(input);
  expect(input.props.value).toBe("ね");
  expect(settings.jitaiEnabled).toBe(true);
  fireEvent.press(view.getByLabelText("Switch to random font for this question"));
  expect(family()).toBe("YujiSyuku-Regular");
  fireEvent.press(view.getByLabelText("Switch to default font for this question"));
  fireEvent.press(view.getByLabelText("Skip Bunpro question"));
  expect(StyleSheet.flatten(view.getByText("Question 2 ").props.style).fontFamily).toBe("YujiSyuku-Regular");
  expect(view.getByLabelText("Search Bunpro")).toBeTruthy();
  settings.jitaiEnabled = false;
  view.rerender(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} />);
  expect(view.queryByLabelText(/font for this question/)).toBeNull();
});

it("cycles from the question font to the default and then each remaining Jitai family", async () => {
  Object.assign(mockReviewSettings, {
    jitaiEnabled: true, jitaiCycleAllFonts: true, jitaiSelectedFontIds: ["reggae-one", "yuji-syuku"],
  });
  jest.mocked(Font.isLoaded).mockReturnValue(true);
  const view = render(<BunproReviewScreen initialQueue={[item("1")]} initialReviewSessionId={42} />);
  await act(async () => {});
  const family = () => StyleSheet.flatten(view.getByText("Question 1 ").props.style).fontFamily;
  const next = () => fireEvent.press(view.getByLabelText("Switch to next font for this question"));
  const first = family();
  next();
  expect(family()).toBeUndefined();
  next();
  expect([first, family()].sort()).toEqual(["ReggaeOne-Regular", "YujiSyuku-Regular"]);
  next();
  expect(family()).toBe(first);
});

// Exercise iOS keyboard frames and Duo geometry even under the Android preset.
function onPlatform(os: "ios" | "android", run: () => void) {
  const original = Platform.OS;
  try {
    Object.defineProperty(Platform, "OS", { configurable: true, value: os });
    run();
  } finally {
    Object.defineProperty(Platform, "OS", { configurable: true, value: original });
  }
}

function itOnIOS(name: string, run: () => void) {
  it(name, () => onPlatform("ios", run));
}

it("keeps an Android draft through keyboard events and a window resize", () => {
  onPlatform("android", () => {
    const original = Dimensions.get("window");
    const listen = jest.spyOn(Keyboard, "addListener");
    const view = render(<BunproReviewScreen initialQueue={[item("1")]} initialReviewSessionId={42} />);
    try {
      const input = view.getByLabelText("Bunpro answer");
      fireEvent.changeText(input, "ね");
      for (const [width, height] of [[360, 800], [840, 720]]) {
        act(() => Dimensions.set({ window: { ...original, width, height } }));
        for (const event of ["keyboardDidShow", "keyboardDidHide"]) {
          const callback = [...listen.mock.calls].reverse().find(([name]) => name === event)?.[1];
          expect(callback).toBeDefined();
          act(() => callback?.({ endCoordinates: { height: 280 } } as import("react-native").KeyboardEvent));
          expect(view.getByLabelText("Bunpro answer")).toBe(input);
          expect(input.props.value).toBe("ね");
          expect(updateBunproReview).not.toHaveBeenCalled();
        }
      }
    } finally {
      view.unmount();
      listen.mockRestore();
      act(() => Dimensions.set({ window: original }));
    }
  });
});

itOnIOS("moves the Bunpro answer with native keyboard frames without remounting or losing typed text", () => {
  const view = render(<BunproReviewScreen initialQueue={[item("1")]} initialReviewSessionId={42} />);
  const input = view.getByLabelText("Bunpro answer");
  fireEvent.changeText(input, "ne");
  const pane = view.getByTestId("bunpro-review-keyboard-pane");
  for (const height of [60, 180, 300, 120, 0, 90, 300]) {
    // These native progress changes require neither a JS keyboard event nor a React render.
    mockNativeKeyboardHeight.value = height;
    expect(StyleSheet.flatten(pane.props.style).paddingBottom).toBe(height);
    expect(view.getByLabelText("Bunpro answer")).toBe(input);
    expect(input.props.value).toBe("ne");
    expect(updateBunproReview).not.toHaveBeenCalled();
  }
  mockNativeKeyboardHeight.value = Dimensions.get("window").height;
  expect(StyleSheet.flatten(pane.props.style).paddingBottom).toBe(0);
});

itOnIOS("remeasures an embedded Bunpro pane when it opens over an already visible keyboard", () => {
  mockNativeKeyboardHeight.value = 300;
  const view = render(<BunproReviewScreen initialQueue={[item("1")]} initialReviewSessionId={42} />);
  const pane = view.getByTestId("bunpro-review-keyboard-pane");
  expect(StyleSheet.flatten(pane.props.style).paddingBottom).toBe(300);
  const windowHeight = Dimensions.get("window").height;
  mockReviewNativeFrame = { pageY: 100, height: windowHeight - 300 };
  fireEvent(pane, "layout", { nativeEvent: { layout: { x: 0, y: 100, width: 400, height: windowHeight - 300 } } });
  expect(StyleSheet.flatten(pane.props.style).paddingBottom).toBe(100);
  expect(updateBunproReview).not.toHaveBeenCalled();
});

itOnIOS("only avoids the keyboard in the active mixed-review pane and keeps a partial Bunpro answer", () => {
  const queue = [item("1")];
  const mixed = bridge();
  const view = render(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} mixed={mixed} />);
  const input = view.getByLabelText("Bunpro answer");
  fireEvent.changeText(input, "ne");
  mockNativeKeyboardHeight.value = 300;
  expect(StyleSheet.flatten(view.getByTestId("bunpro-review-keyboard-pane").props.style).paddingBottom).toBe(300);
  view.rerender(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} mixed={{ ...mixed, active: false }} />);
  expect(StyleSheet.flatten(view.getByTestId("bunpro-review-keyboard-pane", { includeHiddenElements: true }).props.style).paddingBottom).toBe(0);
  view.rerender(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} mixed={mixed} />);
  expect(StyleSheet.flatten(view.getByTestId("bunpro-review-keyboard-pane").props.style).paddingBottom).toBe(300);
  expect(view.getByLabelText("Bunpro answer")).toBe(input);
  expect(input.props.value).toBe("ne");
  expect(updateBunproReview).not.toHaveBeenCalled();
});

beforeEach(() => { mockReviewSettings.bunproHideFurigana = false; mockReviewSettings.setBunproHideFurigana.mockImplementation((hidden: boolean) => { mockReviewSettings.bunproHideFurigana = hidden; }); mockReviewSettings.ankiCardMode = false; mockReviewSettings.ankiCardModeScope = "both"; mockReviewSettings.ankiButtonlessMode = false;  mockReviewSettings.autoplayVocabularyAudio = false; mockReviewSettings.allowSkippingReviews = false; mockReviewSettings.vocabularyAudioVoice = "female"; mockReviewSettings.disableAutoProgressOnCorrect = true; mockReviewSettings.disableAutoProgressOnWrong = true; jest.clearAllMocks(); jest.mocked(updateBunproReview).mockResolvedValue({}); });

it("serializes saves, ignores repeated Next taps, and clears feedback and input for the next question", async () => {
  const saving = deferred<Record<string, unknown>>();
  jest.mocked(updateBunproReview).mockReturnValue(saving.promise);
  const queue = [item("1"), item("2", "いぬ")];
  const view = render(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  const next = view.getByLabelText("Next question");
  act(() => { fireEvent.press(next); fireEvent.press(next); });
  expect(updateBunproReview).toHaveBeenCalledTimes(1);
  expect(view.getByText("Question 1 ")).toBeTruthy();
  await act(async () => saving.resolve({}));
  expect(view.getByText("Question 2 ")).toBeTruthy();
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("");
  expect(view.queryByRole("button", { name: "Undo answer", disabled: false })).toBeNull();
  expect(view.getByLabelText("Check answer")).toBeTruthy();
});

it("keeps a failed answer across focus changes and retries only on request", async () => {
  jest.mocked(updateBunproReview).mockRejectedValueOnce(new Error("Offline"));
  const queue = [item("1"), item("2")];
  const session = () => <BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} />;
  const view = render(session());
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByText(/Your answer is kept/)).toBeTruthy());
  mockScreenFocused = false;
  view.rerender(session());
  mockScreenFocused = true;
  view.rerender(session());
  expect(updateBunproReview).toHaveBeenCalledTimes(1);
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("ねこ");
  fireEvent.press(view.getByLabelText("Retry save"));
  await waitFor(() => expect(view.getByText("Question 2 ")).toBeTruthy());
  expect(updateBunproReview).toHaveBeenCalledTimes(2);
});

it("repeats a missed question with fresh state and saves the correct wrapup without counting it twice", async () => {
  const mixed = bridge();
  const view = render(<BunproReviewScreen initialQueue={[item("1")]} initialReviewSessionId={42} mixed={mixed} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "いぬ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Show answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByLabelText("Check answer")).toBeTruthy());
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("");
  expect(mixed.report).toHaveBeenLastCalledWith(expect.objectContaining({ id: "1:1:q1", remaining: 1 }));
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(mixed.report).toHaveBeenLastCalledWith(null));
  expect(updateBunproReview).toHaveBeenCalledTimes(2);
  expect(updateBunproReview).toHaveBeenLastCalledWith(expect.objectContaining({ payload: expect.objectContaining({ correct: true }) }));
  expect(updateBunproReview).toHaveBeenCalledWith(expect.objectContaining({ payload: expect.objectContaining({ correct: false }) }));
  expect(mixed.reportAccuracy).toHaveBeenLastCalledWith({ correct: 0, answered: 1 });
  expect(mixed.reportProgress).toHaveBeenLastCalledWith({ completed: 1, total: 1 });
});

it("uses English input and meaning grading for Bunpro translation vocabulary", async () => {
  const view = render(<BunproReviewScreen initialQueue={[item("1", "a cat")]} initialReviewSessionId={42} />);
  expect(view.getByTestId("meaning-input")).toBeTruthy();
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), " A   CAT! ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(updateBunproReview).toHaveBeenCalledWith(expect.objectContaining({ payload: expect.objectContaining({ correct: true }) })));
});

it("retains the active question across mixed provider switches", () => {
  const queue = [item("1"), item("2")];
  const mixed = bridge();
  const view = render(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} mixed={mixed} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ね");
  view.rerender(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} mixed={{ ...mixed, active: false }} />);
  expect(view.queryByLabelText("Bunpro answer")).toBeNull();
  view.rerender(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} mixed={mixed} />);
  expect(view.getByText("Question 1 ")).toBeTruthy();
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("ね");
  expect(updateBunproReview).not.toHaveBeenCalled();
});

it("recovers a next-page failure without submitting an already saved answer twice", async () => {
  jest.mocked(getBunproReviewQuizIndex)
    .mockResolvedValueOnce({ review_session_id: 42, pending_attempt: [item("1")], pending_wrapup: [], total_pending_attempt_count: 2, total_pending_wrapup_count: 0 })
    .mockRejectedValueOnce(new Error("Network error"))
    .mockResolvedValueOnce({ review_session_id: 43, pending_attempt: [item("2")], pending_wrapup: [], total_pending_attempt_count: 1, total_pending_wrapup_count: 0 });
  const view = render(<BunproReviewScreen />);
  await waitFor(() => expect(view.getByLabelText("Bunpro answer")).toBeTruthy());
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByText(/Your answer is kept/)).toBeTruthy());
  expect(view.getByLabelText("Bunpro answer").props.editable).toBe(false);
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByText("Question 2 ")).toBeTruthy());
  expect(updateBunproReview).toHaveBeenCalledTimes(1);
  expect(getBunproReviewQuizIndex).toHaveBeenCalledTimes(3);
});

it("does not fetch review pages while submitting a lesson quiz", async () => {
  const view = render(<BunproReviewScreen initialQueue={[item("1")]} initialReviewSessionId={42} submissionContext="learn" />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(updateBunproReview).toHaveBeenCalled());
  expect(updateBunproReview).toHaveBeenCalledWith(expect.objectContaining({ payload: expect.objectContaining({ only_review: null, loaded_review_ids: null }) }));
  expect(getBunproReviewQuizIndex).not.toHaveBeenCalled();
});


it("restores deferred questions on exiting wrap-up without rewinding or clearing the draft", async () => {
  Object.assign(mockReviewSettings, { reviewWrapUpTargetSubjects: 5, allowSkippingReviews: true });
  const queue = Array.from({ length: 8 }, (_, i) => item(String(i + 1)));
  const view = render(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} />);
  fireEvent.press(view.getByText("Wrap Up"));
  expect(view.getByText("5 left")).toBeTruthy();
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByText("4 left")).toBeTruthy());
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ね");
  fireEvent.press(view.getByLabelText(/Exit wrap up mode/));
  expect(view.getByText("2/8")).toBeTruthy();
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("ね");
  for (const id of [2, 3, 4, 5, 6, 7, 8]) {
    expect(view.getByText(`Question ${id} `)).toBeTruthy();
    fireEvent.press(view.getByLabelText("Skip Bunpro question"));
  }
  expect(view.getByText("Question 2 ")).toBeTruthy();
  expect(updateBunproReview).toHaveBeenCalledTimes(1);
});

it("offers wrap-up across server pages and fills only the remaining slots", async () => {
  Object.assign(mockReviewSettings, { reviewWrapUpTargetSubjects: 5 });
  jest.mocked(getBunproReviewQuizIndex)
    .mockResolvedValueOnce({ review_session_id: 42, pending_attempt: [item("1")], pending_wrapup: [], total_pending_attempt_count: 7, total_pending_wrapup_count: 0 })
    .mockResolvedValueOnce({ review_session_id: 43, pending_attempt: [2, 3, 4, 5, 6, 7].map(i => item(String(i))), pending_wrapup: [], total_pending_attempt_count: 6, total_pending_wrapup_count: 0 });
  const view = render(<BunproReviewScreen />);
  fireEvent.press(await view.findByLabelText("Wrap up 5 Bunpro reviews"));
  expect(view.getByText("1/5")).toBeTruthy();
  for (let i = 1; i <= 5; i++) {
    expect(await view.findByText(`${6 - i} left`)).toBeTruthy();
    fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
    fireEvent.press(view.getByLabelText("Check answer"));
    await act(async () => { fireEvent.press(view.getByLabelText("Next question")); });
  }
  expect(view.getByText("Review complete")).toBeTruthy();
  expect(updateBunproReview).toHaveBeenCalledTimes(5);
  expect(getBunproReviewQuizIndex).toHaveBeenCalledTimes(2);
});

it("respects the Wrap Up visibility preference, target size and lesson boundary", () => {
  const settings = Object.assign(mockReviewSettings, { hideReviewWrapUpButton: true });
  const queue = Array.from({ length: 11 }, (_, i) => item(String(i + 1)));
  const view = render(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} />);
  expect(view.queryByText("Wrap Up")).toBeNull();
  settings.hideReviewWrapUpButton = false;
  view.rerender(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} submissionContext="learn" />);
  expect(view.queryByText("Wrap Up")).toBeNull();
  view.rerender(<BunproReviewScreen initialQueue={queue.slice(1)} initialReviewSessionId={42} />);
  expect(view.queryByText("Wrap Up")).toBeNull();
});

it("applies a mixed wrap-up once and does not drop retained questions on later advances", async () => {
  const queue = [item("1"), item("2"), item("3")];
  const mixed = bridge();
  const view = render(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} mixed={mixed} />);
  view.rerender(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} mixed={{ ...mixed, wrapUpRequest: { id: 1, limit: 2 } }} />);
  for (const id of ["1", "2"]) {
    expect(view.getByText(`Question ${id} `)).toBeTruthy();
    fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
    fireEvent.press(view.getByLabelText("Check answer"));
    fireEvent.press(view.getByLabelText("Next question"));
    await waitFor(() => expect(mixed.report).toHaveBeenLastCalledWith(id === "1" ? expect.objectContaining({ id: "1:2:q2", remaining: 1 }) : null));
  }
  await waitFor(() => expect(mixed.report).toHaveBeenLastCalledWith(null));
  expect(mixed.reportProgress).toHaveBeenLastCalledWith({ completed: 2, total: 2 });
  expect(getBunproReviewQuizIndex).not.toHaveBeenCalled();
});


it("keeps global progress, accuracy, exit and wrap-up available on a Bunpro mixed turn", () => {
  const mixed = { ...bridge(), progress: { completed: 4, total: 20 }, accuracy: { answered: 5, correct: 4 } };
  const view = render(<BunproReviewScreen initialQueue={[item("1")]} initialReviewSessionId={42} mixed={mixed} />);
  expect(view.getByText("4/20")).toBeTruthy();
  expect(view.getByText("80%")).toBeTruthy();
  fireEvent.press(view.getByLabelText("Exit mixed reviews"));
  fireEvent.press(view.getByLabelText("Wrap up mixed reviews"));
  expect(mixed.onExit).toHaveBeenCalledTimes(1);
  expect(mixed.onWrapUp).toHaveBeenCalledTimes(1);
});

it("renders and grades a vocabulary study-question resource using its relationship type", async () => {
  const vocabularyItem = item("1", "a cat");
  vocabularyItem.data.relationships!.study_question!.data!.type = "vocab_study_question";
  vocabularyItem.included![0].type = "vocab_study_question";
  const view = render(<BunproReviewScreen initialQueue={[vocabularyItem]} initialReviewSessionId={42} />);
  expect(view.getByText("Question 1 ")).toBeTruthy();
  expect(view.queryByText("Translation 1")).toBeNull();
  expect(view.getByTestId("meaning-input")).toBeTruthy();
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "a cat");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(updateBunproReview).toHaveBeenCalledWith(expect.objectContaining({ payload: expect.objectContaining({ correct: true }) })));
});


it("cannot submit an answer when Bunpro omitted the study question", () => {
  const incomplete = item("1");
  incomplete.included = incomplete.included!.slice(1);
  const view = render(<BunproReviewScreen initialQueue={[incomplete]} initialReviewSessionId={42} />);
  expect(view.getByText(/did not provide a complete question/)).toBeTruthy();
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "anything");
  fireEvent.press(view.getByLabelText("Check answer"));
  expect(updateBunproReview).not.toHaveBeenCalled();
  expect(view.queryByLabelText("Next question")).toBeNull();
});

it("holds a failed answer until explicitly continued and marks the unsaved result", async () => {
  jest.mocked(updateBunproReview).mockRejectedValueOnce(new Error("Bunpro request failed (500)."));
  const queue = [item("1"), item("2")];
  const view = render(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByLabelText("Continue without saving")).toBeTruthy());
  expect(view.getByText("Bunpro request failed (500).")).toBeTruthy();
  expect(view.getByText("Question 1 ")).toBeTruthy();
  expect(view.queryByText("Question 2 ")).toBeNull();
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("ねこ");
  fireEvent.press(view.getByLabelText("Continue without saving"));
  await waitFor(() => expect(view.getByText("Question 2 ")).toBeTruthy());
  expect(updateBunproReview).toHaveBeenCalledTimes(1);
  expect(view.getByText(/1 answer has an unconfirmed save/)).toBeTruthy();
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByText("Bunpro Results")).toBeTruthy());
  expect(view.getByText(/1 Bunpro answer has an unconfirmed save/)).toBeTruthy();
  expect(view.getByText(/Save unconfirmed. Bunpro request failed/)).toBeTruthy();
  expect(updateBunproReview).toHaveBeenCalledTimes(2);
});

it.each([401, 403])("pauses authentication failure %i without allowing an unsaved advance", async (status) => {
  jest.mocked(updateBunproReview).mockRejectedValueOnce(Object.assign(new Error("Authentication rejected"), { status }));
  const view = render(<BunproReviewScreen initialQueue={[item("1"), item("2")]} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByLabelText("Retry save")).toBeTruthy());
  expect(view.getByText("Authentication rejected")).toBeTruthy();
  expect(view.getByText(/API key was rejected/)).toBeTruthy();
  expect(view.queryByLabelText("Continue without saving")).toBeNull();
  expect(view.getByText("Question 1 ")).toBeTruthy();
});

it("shares consecutive failures between Bunpro lanes and recovers after a saved retry", async () => {
  const policy = createBunproReviewSavePolicy();
  jest.mocked(updateBunproReview).mockRejectedValue(new Error("Offline"));
  const grammar = render(<BunproReviewScreen initialQueue={[item("1", "ねこ", "GrammarPoint")]} initialReviewSessionId={42} savePolicy={policy} />);
  fireEvent.changeText(grammar.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(grammar.getByLabelText("Check answer"));
  fireEvent.press(grammar.getByLabelText("Next question"));
  await waitFor(() => expect(grammar.getByLabelText("Continue without saving")).toBeTruthy());
  fireEvent.press(grammar.getByLabelText("Retry save"));
  await waitFor(() => expect(updateBunproReview).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(grammar.getByLabelText("Retry save").props.accessibilityState?.disabled).toBeFalsy());
  grammar.unmount();
  const vocab = render(<BunproReviewScreen initialQueue={[item("2"), item("3")]} initialReviewSessionId={42} savePolicy={policy} />);
  fireEvent.changeText(vocab.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(vocab.getByLabelText("Check answer"));
  fireEvent.press(vocab.getByLabelText("Next question"));
  await waitFor(() => expect(vocab.getByText(/3 consecutive save failures/)).toBeTruthy());
  expect(vocab.queryByLabelText("Continue without saving")).toBeNull();
  jest.mocked(updateBunproReview).mockResolvedValueOnce({});
  fireEvent.press(vocab.getByLabelText("Retry save"));
  await waitFor(() => expect(vocab.getByText("Question 3 ")).toBeTruthy());
  fireEvent.changeText(vocab.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(vocab.getByLabelText("Check answer"));
  fireEvent.press(vocab.getByLabelText("Next question"));
  await waitFor(() => expect(vocab.getByLabelText("Continue without saving")).toBeTruthy());
});

it("submits same-number normal and ghost reviews independently and labels the ghost stage", async () => {
  const normal = item("1");
  const ghost = item("1", "いぬ");
  ghost.data.type = "ghost_review";
  delete ghost.data.attributes.ghost_count;
  ghost.data.attributes.streak = 0;
  const view = render(<BunproReviewScreen initialQueue={[normal, ghost]} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByLabelText("Bunpro review progress").props.children).toBe("2/2"));
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "いぬ");
  fireEvent.press(view.getByLabelText("Check answer"));
  expect(view.getByText("Ghost 1")).toBeTruthy();
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByText("Bunpro Results")).toBeTruthy());
  expect(updateBunproReview).toHaveBeenNthCalledWith(1, expect.objectContaining({ reviewId: "1", reviewType: "review" }));
  expect(updateBunproReview).toHaveBeenNthCalledWith(2, expect.objectContaining({ reviewId: "1", reviewType: "ghost_review" }));
});

it("finishes paged reviews when Bunpro returns only an explicitly skipped item still due", async () => {
  jest.mocked(getBunproReviewQuizIndex)
    .mockResolvedValueOnce({ review_session_id: 42, pending_attempt: [item("1")], pending_wrapup: [], total_pending_attempt_count: 3, total_pending_wrapup_count: 0 })
    .mockResolvedValueOnce({ review_session_id: 43, pending_attempt: [item("1"), item("2")], pending_wrapup: [], total_pending_attempt_count: 3, total_pending_wrapup_count: 0 })
    .mockResolvedValueOnce({ review_session_id: 44, pending_attempt: [item("1")], pending_wrapup: [], total_pending_attempt_count: 1, total_pending_wrapup_count: 0 });
  jest.mocked(updateBunproReview).mockRejectedValueOnce(new Error("Offline"));
  const view = render(<BunproReviewScreen />);
  await waitFor(() => expect(view.getByLabelText("Bunpro answer")).toBeTruthy());
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByLabelText("Continue without saving")).toBeTruthy());
  fireEvent.press(view.getByLabelText("Continue without saving"));
  await waitFor(() => expect(view.getByText("Question 2 ")).toBeTruthy());
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByText("Bunpro Results")).toBeTruthy());
  expect(updateBunproReview).toHaveBeenCalledTimes(2);
  expect(getBunproReviewQuizIndex).toHaveBeenCalledTimes(3);
  expect(view.getByText(/1 Bunpro answer has an unconfirmed save/)).toBeTruthy();
});

it("uses only the custom question for a self-study review and refuses a missing custom resource", async () => {
  const custom = item("1");
  custom.data.type = "self_study_review";
  custom.data.attributes.user_study_question_id = "custom-1";
  custom.included!.push({ id: "custom-1", type: "user_study_question", attributes: { content: "Custom ____.", answer: "いぬ" } });
  const view = render(<BunproReviewScreen initialQueue={[custom]} initialReviewSessionId={42} />);
  expect(view.getByText("Custom ")).toBeTruthy();
  expect(view.queryByText("Question 1 ")).toBeNull();
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "いぬ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(updateBunproReview).toHaveBeenCalledWith(expect.objectContaining({ reviewType: "self_study_review", payload: expect.objectContaining({ correct: true }) })));
  await waitFor(() => expect(view.getByText("Bunpro Results")).toBeTruthy());
  view.unmount();
  const missing = { ...custom, included: custom.included!.filter((resource) => resource.type !== "user_study_question") };
  const unavailable = render(<BunproReviewScreen initialQueue={[missing]} initialReviewSessionId={42} />);
  expect(unavailable.getByText(/did not provide a complete question/)).toBeTruthy();
  expect(unavailable.queryByText("Question 1 ")).toBeNull();
});

it("resets local save failures when a new external lesson batch starts", async () => {
  jest.mocked(updateBunproReview).mockRejectedValue(new Error("Offline"));
  const firstBatch = [item("1")];
  const view = render(<BunproReviewScreen initialQueue={firstBatch} initialReviewSessionId={42} submissionContext="learn" />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByLabelText("Continue without saving")).toBeTruthy());
  await act(async () => { fireEvent.press(view.getByLabelText("Retry save")); });
  expect(updateBunproReview).toHaveBeenCalledTimes(2);
  view.rerender(<BunproReviewScreen initialQueue={[item("2")]} initialReviewSessionId={43} submissionContext="learn" />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByLabelText("Continue without saving")).toBeTruthy());
  expect(view.queryByText(/3 consecutive save failures/)).toBeNull();
});


it("keeps the answer input mounted and editable throughout a successful save", async () => {
  const saving = deferred<Record<string, unknown>>();
  jest.mocked(updateBunproReview).mockReturnValue(saving.promise);
  const view = render(<BunproReviewScreen initialQueue={[item("1"), item("2")]} initialReviewSessionId={42} />);
  const input = view.getByLabelText("Bunpro answer");
  fireEvent.changeText(input, "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  expect(view.getByLabelText("Bunpro answer")).toBe(input);
  expect(input.props.editable).toBe(true);
  fireEvent.changeText(input, "いぬ");
  expect(input.props.value).toBe("ねこ");
  await act(async () => saving.resolve({}));
  expect(view.getByLabelText("Bunpro answer")).toBe(input);
});

it("requires a second Return to continue a typed Bunpro lesson quiz", async () => {
  mockReviewSettings.disableAutoProgressOnCorrect = false;
  const view = render(<BunproReviewScreen initialQueue={[item("1")]} initialReviewSessionId={42} submissionContext="learn" />);
  const input = view.getByLabelText("Bunpro answer");
  fireEvent.changeText(input, "ねこ");
  const pressReturn = () => {
    fireEvent(input, "keyPress", { nativeEvent: { key: "Enter" } });
    fireEvent(input, "submitEditing", { nativeEvent: { text: "ねこ" } });
  };
  pressReturn();
  expect(view.getByText("Correct")).toBeTruthy();
  expect(updateBunproReview).not.toHaveBeenCalled();
  await act(async () => { pressReturn(); });
  expect(view.getByText("Review complete")).toBeTruthy();
  expect(updateBunproReview).toHaveBeenCalledTimes(1);
});

it("uses the web semantic success color for a correct answer", () => {
  const view = render(<BunproReviewScreen initialQueue={[item("1")]} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  expect(StyleSheet.flatten(view.getByTestId("bunpro-answer-row").props.style)).toMatchObject({ borderColor: "#017b37", backgroundColor: "#dcf2df" });
  expect(StyleSheet.flatten(view.getByLabelText("Bunpro answer").props.style).color).toBe("#017b37");
});


it("preserves the next draft while retrying a failed background save", async () => {
  mockReviewSettings.disableAutoProgressOnCorrect = false;
  const saving = deferred<Record<string, unknown>>();
  jest.mocked(updateBunproReview).mockReturnValueOnce(saving.promise);
  const view = render(<BunproReviewScreen initialQueue={[item("1"), item("2")]} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByText("Question 2 ")).toBeTruthy());
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "い");
  await act(async () => saving.reject(new Error("Offline")));
  expect(view.getByLabelText("Retry previous save")).toBeTruthy();
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("い");
  expect(updateBunproReview).toHaveBeenCalledTimes(1);
  fireEvent.press(view.getByLabelText("Retry previous save"));
  await waitFor(() => expect(view.queryByLabelText("Retry previous save")).toBeNull());
  expect(updateBunproReview).toHaveBeenLastCalledWith(expect.objectContaining({ reviewId: "1" }));
  await waitFor(() => expect(view.getByText("Question 2 ")).toBeTruthy());
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("い");
});


it("waits for Next on a miss even with WaniKani pause disabled and retains it for retry", async () => {
  mockReviewSettings.disableAutoProgressOnWrong = false;
  const view = render(<BunproReviewScreen initialQueue={[item("1"), item("2")]} initialReviewSessionId={42} />);
  jest.useFakeTimers();
  try {
    fireEvent.changeText(view.getByLabelText("Bunpro answer"), "いぬ");
    fireEvent.press(view.getByLabelText("Check answer"));
    await act(async () => { jest.advanceTimersByTime(60000); });
    expect(view.getByText("Incorrect")).toBeTruthy();
    expect(updateBunproReview).not.toHaveBeenCalled();
  } finally { jest.useRealTimers(); }
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByText("Question 2 ")).toBeTruthy());
  expect(updateBunproReview).toHaveBeenCalledWith(expect.objectContaining({ payload: expect.objectContaining({ correct: false }) }));
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByText("Question 1 ")).toBeTruthy());
});

it("shows and accepts the next answer before a slow Bunpro save finishes", async () => {
  mockReviewSettings.disableAutoProgressOnCorrect = false;
  const saving = deferred<Record<string, unknown>>();
  jest.mocked(updateBunproReview).mockReturnValueOnce(saving.promise);
  const view = render(<BunproReviewScreen initialQueue={[item("1"), item("2"), item("3")]} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByText("Question 2 ")).toBeTruthy());
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByText("Question 3 ")).toBeTruthy());
  expect(updateBunproReview).toHaveBeenCalledTimes(1);
  await act(async () => saving.resolve({}));
  await waitFor(() => expect(updateBunproReview).toHaveBeenCalledTimes(2));
});

it("retains the native Bunpro input while handing focus to another mixed provider", () => {
  const queue = [item("1"), item("2")];
  const mixed = bridge();
  const view = render(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} mixed={mixed} />);
  const input = view.getByLabelText("Bunpro answer");
  view.rerender(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} mixed={{ ...mixed, active: false }} />);
  expect(view.getByLabelText("Bunpro answer", { includeHiddenElements: true })).toBe(input);
  expect(input.props.editable).toBe(true);
});

it("waits for earlier background saves before saving the last answer and showing results", async () => {
  mockReviewSettings.disableAutoProgressOnCorrect = false;
  const saving = deferred<Record<string, unknown>>();
  jest.mocked(updateBunproReview).mockReturnValueOnce(saving.promise);
  const mixed = { ...bridge(), reportSaving: jest.fn(), onSaveSettled: jest.fn() };
  const view = render(<BunproReviewScreen initialQueue={[item("1"), item("2")]} initialReviewSessionId={42} mixed={mixed} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(mixed.onAnswer).toHaveBeenCalledWith(expect.objectContaining({ saveStatus: "pending" })));
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  expect(updateBunproReview).toHaveBeenCalledTimes(1);
  expect(mixed.report).not.toHaveBeenLastCalledWith(null);
  expect(mixed.reportSaving).toHaveBeenLastCalledWith(true);
  await act(async () => saving.resolve({}));
  await waitFor(() => expect(updateBunproReview).toHaveBeenCalledTimes(2));
  expect(updateBunproReview).toHaveBeenNthCalledWith(1, expect.objectContaining({ reviewableId: 1, reviewableKind: "vocab" }));
  expect(mixed.onSaveSettled).toHaveBeenCalledWith(expect.objectContaining({ saveStatus: "saved" }));
  expect(mixed.report).toHaveBeenLastCalledWith(null);
  expect(mixed.reportSaving).toHaveBeenLastCalledWith(false);
});


it("hands the last Bunpro turn to another provider while its save is still pending", async () => {
  mockReviewSettings.disableAutoProgressOnCorrect = false;
  const saving = deferred<Record<string, unknown>>();
  jest.mocked(updateBunproReview).mockReturnValueOnce(saving.promise);
  const mixed = bridge();
  const view = render(<BunproReviewScreen initialQueue={[item("1")]} initialReviewSessionId={42} mixed={mixed} />);
  const input = view.getByLabelText("Bunpro answer");
  fireEvent.changeText(input, "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(mixed.onAnswer).toHaveBeenCalledWith(expect.objectContaining({ saveStatus: "pending" })));
  expect(mixed.report).toHaveBeenLastCalledWith({ id: expect.stringMatching(/^saving:/), ready: false });
  expect(view.getByLabelText("Bunpro answer")).toBe(input);
  await act(async () => saving.resolve({}));
  expect(mixed.report).toHaveBeenLastCalledWith(null);
});


it.each([false, true])("holds the correct verdict until Next even when WaniKani auto-advances (mixed=%s)", async (isMixed) => {
  jest.useFakeTimers();
  try {
    mockReviewSettings.disableAutoProgressOnCorrect = false;
    const mixed = isMixed ? bridge() : undefined;
    const view = render(<BunproReviewScreen initialQueue={[item("1"), item("2")]} initialReviewSessionId={42} mixed={mixed} />);
    fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
    fireEvent.press(view.getByLabelText("Check answer"));
    expect(view.getByText("Correct")).toBeTruthy();
    expect(view.getByText("Question 1 ")).toBeTruthy();
    await act(async () => { jest.advanceTimersByTime(60000); });
    expect(view.getByText("Question 1 ")).toBeTruthy();
    expect(updateBunproReview).not.toHaveBeenCalled();
    if (mixed) expect(mixed.onAnswer).not.toHaveBeenCalled();
    await act(async () => { fireEvent.press(view.getByLabelText("Next question")); });
    expect(view.getByText("Question 2 ")).toBeTruthy();
    if (mixed) expect(mixed.onAnswer).toHaveBeenCalledWith(expect.objectContaining({ correct: true }));
    else expect(view.getByLabelText("Previous Bunpro answer: Subject 1, correct")).toBeTruthy();
    view.unmount();
  } finally { jest.useRealTimers(); }
});

it("cycles the web grammar hint levels and resets them for the next question", async () => {
  const first = item("1", "ねこ", "GrammarPoint");
  Object.assign(first.included![0].attributes, { tense: "Past tense", word_prompt: "Verb prompt", extra_info: "Extra note" });
  Object.assign(first.included![1].attributes, { nuance: "日本語の説明", nuance_translation: "English nuance" });
  const view = render(<BunproReviewScreen initialQueue={[first, item("2", "ねこ", "GrammarPoint")]} initialReviewSessionId={42} />);
  expect(view.getByText("Past tense")).toBeTruthy();
  expect(view.getByText("Translation 1")).toBeTruthy();
  expect(view.queryByText("English nuance")).toBeNull();
  fireEvent.press(view.getByLabelText("Hint level 2 of 4"));
  expect(view.getByText("English nuance")).toBeTruthy();
  expect(view.getByText("Extra note")).toBeTruthy();
  expect(view.queryByText("日本語の説明")).toBeNull();
  fireEvent.press(view.getByLabelText("Hint level 3 of 4"));
  expect(view.getByText("日本語の説明")).toBeTruthy();
  fireEvent.press(view.getByLabelText("Hint level 4 of 4"));
  expect(view.queryByText("Past tense")).toBeNull();
  expect(view.queryByText("Translation 1")).toBeNull();
  fireEvent.press(view.getByLabelText("Hint level 0 of 4"));
  expect(view.getByText("Translation 1")).toBeTruthy();
  expect(view.queryByText("Past tense")).toBeNull();
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  expect(view.getByText("Past tense")).toBeTruthy();
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByText("Question 2 ")).toBeTruthy());
  expect(view.getByLabelText("Hint level 2 of 4")).toBeTruthy();
});

it("supports correcting a missed answer and skipping without saving", async () => {
  mockReviewSettings.allowSkippingReviews = true;
  const view = render(<BunproReviewScreen initialQueue={[item("1"), item("2")]} initialReviewSessionId={42} />);
  fireEvent.press(view.getByLabelText("Skip Bunpro question"));
  expect(view.getByText("Question 2 ")).toBeTruthy();
  expect(updateBunproReview).not.toHaveBeenCalled();
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "wrong");
  fireEvent.press(view.getByLabelText("Check answer"));
  expect(view.getByText("Incorrect")).toBeTruthy();
  fireEvent.press(view.getByLabelText("Mark correct"));
  await waitFor(() => expect(view.getByText("Question 1 ")).toBeTruthy());
  expect(updateBunproReview).toHaveBeenCalledWith(expect.objectContaining({ reviewId: "2", payload: expect.objectContaining({ correct: true }) }));
});

it("keeps the answer visible after autoplay finishes until Next", async () => {
  jest.useFakeTimers();
  try {
    mockReviewSettings.autoplayVocabularyAudio = true;
    mockReviewSettings.vocabularyAudioVoice = "male";
    mockReviewSettings.disableAutoProgressOnCorrect = false;
    const clip = { unloadAsync: jest.fn(async () => {}), playAsync: jest.fn(async () => {}), setOnPlaybackStatusUpdate: jest.fn() };
    jest.mocked(Audio.Sound.createAsync).mockResolvedValue({ sound: clip } as any);
    const first = item("1");
    Object.assign(first.included![0].attributes, { female_audio_url: "https://example.com/female.mp3", male_audio_url: "https://example.com/male.mp3" });
    const view = render(<BunproReviewScreen initialQueue={[first, item("2")]} initialReviewSessionId={42} />);
    fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
    await act(async () => fireEvent.press(view.getByLabelText("Check answer")));
    expect(Audio.Sound.createAsync).toHaveBeenCalledWith({ uri: "https://example.com/male.mp3" }, { shouldPlay: false });
    act(() => jest.advanceTimersByTime(1000));
    expect(view.getByText("Question 1 ")).toBeTruthy();
    await act(async () => clip.setOnPlaybackStatusUpdate.mock.calls[0][0]({ isLoaded: true, didJustFinish: true }));
    await act(async () => { jest.advanceTimersByTime(60000); });
    expect(view.getByText("Correct")).toBeTruthy();
    expect(updateBunproReview).not.toHaveBeenCalled();
    await act(async () => { fireEvent.press(view.getByLabelText("Next question")); });
    expect(view.getByText("Question 2 ")).toBeTruthy();
    view.unmount();
  } finally { jest.useRealTimers(); }
});

it("replays the saved result's preferred voice and stops on demand", async () => {
  mockReviewSettings.vocabularyAudioVoice = "male";
  const clip = { unloadAsync: jest.fn(async () => {}), playAsync: jest.fn(async () => {}), setOnPlaybackStatusUpdate: jest.fn() };
  jest.mocked(Audio.Sound.createAsync).mockResolvedValue({ sound: clip } as any);
  const question = item("1");
  Object.assign(question.included![0].attributes, { female_audio_url: "https://example.com/female.mp3", male_audio_url: "https://example.com/male.mp3" });
  const view = render(<BunproReviewScreen initialQueue={[question]} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByText("Bunpro Results")).toBeTruthy());
  await act(async () => fireEvent.press(view.getByLabelText(/^Replay audio for/)));
  expect(Audio.Sound.createAsync).toHaveBeenCalledWith({ uri: "https://example.com/male.mp3" }, { shouldPlay: false });
  expect(clip.playAsync).toHaveBeenCalledTimes(1);
  await act(async () => fireEvent.press(view.getByLabelText(/^Stop audio for/)));
  expect(clip.unloadAsync).toHaveBeenCalledTimes(1);
  expect(view.getByLabelText(/^Replay audio for/)).toBeTruthy();
  view.unmount();
});


it("reveals and self-grades Bunpro in Anki mode, resetting the next card", async () => {
  mockReviewSettings.ankiCardMode = true;
  const view = render(<BunproReviewScreen initialQueue={[item("1"), item("2")]} initialReviewSessionId={42} />);
  expect(view.queryByLabelText("Bunpro answer")).toBeNull();
  expect(view.queryByLabelText("Mark Bunpro correct")).toBeNull();
  fireEvent.press(view.getByLabelText("Reveal Bunpro answer"));
  expect(updateBunproReview).not.toHaveBeenCalled();
  fireEvent.press(view.getByLabelText("Mark Bunpro correct"));
  await waitFor(() => expect(view.getByText("Question 2 ")).toBeTruthy());
  expect(updateBunproReview).toHaveBeenCalledWith(expect.objectContaining({ payload: expect.objectContaining({ correct: true }) }));
  expect(view.getByLabelText("Reveal Bunpro answer")).toBeTruthy();
  expect(view.queryByLabelText("Mark Bunpro correct")).toBeNull();
});

it("keeps typed reading questions when Anki is restricted to meanings", () => {
  mockReviewSettings.ankiCardMode = true;
  mockReviewSettings.ankiCardModeScope = "meaning";
  const view = render(<BunproReviewScreen initialQueue={[item("1")]} initialReviewSessionId={42} />);
  expect(view.getByLabelText("Bunpro answer")).toBeTruthy();
  expect(view.queryByLabelText("Reveal Bunpro answer")).toBeNull();
});

it("keeps a failed Anki grade available for retry without losing the verdict", async () => {
  mockReviewSettings.ankiCardMode = true;
  jest.mocked(updateBunproReview).mockRejectedValueOnce(new Error("Save failed"));
  const view = render(<BunproReviewScreen initialQueue={[item("1")]} initialReviewSessionId={42} />);
  fireEvent.press(view.getByLabelText("Reveal Bunpro answer"));
  fireEvent.press(view.getByLabelText("Mark Bunpro incorrect"));
  await waitFor(() => expect(view.getByLabelText("Retry save")).toBeTruthy());
  fireEvent.press(view.getByLabelText("Retry save"));
  await waitFor(() => expect(updateBunproReview).toHaveBeenCalledTimes(2));
  expect(jest.mocked(updateBunproReview).mock.calls[1][0].payload.correct).toBe(false);
});


it("changes the furigana setting during a review, pins individual words and resets them for the next question", async () => {
  const queue = [item("1", "です", "GrammarPoint"), item("2", "です", "GrammarPoint")];
  for (const review of queue) review.included![0].attributes.content = "私(わたし)は学生(がくせい)____。";
  const view = render(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "です");
  fireEvent.press(view.getByLabelText("Bunpro review settings"));
  fireEvent(await view.findByLabelText("Hide Bunpro furigana"), "valueChange", true);
  expect(mockReviewSettings.setBunproHideFurigana).toHaveBeenCalledWith(true);
  fireEvent.press(view.getByLabelText("Done with Bunpro review settings"));
  const word = view.getByLabelText("Furigana for 私");
  expect(StyleSheet.flatten(view.getByText("わたし", { includeHiddenElements: true }).props.style).opacity).toBe(0);
  fireEvent(word, "hoverIn");
  expect(StyleSheet.flatten(view.getByText("わたし", { includeHiddenElements: true }).props.style).opacity ?? 1).toBe(1);
  fireEvent.press(word);
  fireEvent(word, "hoverOut");
  expect(view.getByLabelText("Furigana for 私").props.accessibilityState.selected).toBe(true);
  expect(StyleSheet.flatten(view.getByText("わたし", { includeHiddenElements: true }).props.style).opacity ?? 1).toBe(1);
  expect(StyleSheet.flatten(view.getByText("がくせい", { includeHiddenElements: true }).props.style).opacity).toBe(0);
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("です");
  expect(updateBunproReview).not.toHaveBeenCalled();
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByLabelText("Bunpro review progress").props.children).toBe("2/2"));
  expect(view.getByLabelText("Furigana for 私").props.accessibilityState.selected).toBe(false);
  expect(StyleSheet.flatten(view.getByText("わたし", { includeHiddenElements: true }).props.style).opacity).toBe(0);
});

it("records a Beginner 0 vocabulary miss once and keeps it in mixed accuracy after wrap-up", async () => {
  const question = item("1");
  question.data.attributes.streak = 0;
  const mixed = bridge();
  const view = render(<BunproReviewScreen initialQueue={[question]} initialReviewSessionId={42} mixed={mixed} />);
  for (const answer of ["いぬ", "いぬ", "ねこ"]) {
    fireEvent.changeText(view.getByLabelText("Bunpro answer"), answer);
    fireEvent.press(view.getByLabelText("Check answer"));
    expect(mixed.reportAccuracy).toHaveBeenLastCalledWith({ correct: 0, answered: 1 });
    fireEvent.press(view.getByLabelText("Next question"));
    if (answer !== "ねこ") {
      await waitFor(() => expect(view.getByLabelText("Check answer")).toBeTruthy());
      expect(updateBunproReview).toHaveBeenCalledTimes(1);
    }
  }
  await waitFor(() => expect(mixed.report).toHaveBeenLastCalledWith(null));
  expect(jest.mocked(updateBunproReview).mock.calls.map(([request]) => request.payload.correct)).toEqual([false, true]);
  expect(mixed.reportAccuracy).toHaveBeenLastCalledWith({ correct: 0, answered: 1 });
});

it("keeps lesson misses local until the first correct submission", async () => {
  const question = item("1", "ねこ", "GrammarPoint");
  const view = render(<BunproReviewScreen initialQueue={[question]} initialReviewSessionId={42} submissionContext="learn" />);
  for (const answer of ["いぬ", "いぬ", "ねこ"]) {
    fireEvent.changeText(view.getByLabelText("Bunpro answer"), answer);
    fireEvent.press(view.getByLabelText("Check answer"));
    fireEvent.press(view.getByLabelText("Next question"));
    if (answer !== "ねこ") { await waitFor(() => expect(view.getByLabelText("Check answer")).toBeTruthy()); expect(updateBunproReview).not.toHaveBeenCalled(); expect(view.getByLabelText("Bunpro review progress").props.children).toBe("1/1"); }
  }
  await waitFor(() => expect(updateBunproReview).toHaveBeenCalledTimes(1));
  expect(updateBunproReview).toHaveBeenLastCalledWith(expect.objectContaining({ payload: expect.objectContaining({ correct: true }) }));
});

it("holds a failed correct wrapup for retry and preserves the original accuracy", async () => {
  const mixed = bridge();
  const view = render(<BunproReviewScreen initialQueue={[item("1")]} initialReviewSessionId={42} mixed={mixed} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "いぬ"); fireEvent.press(view.getByLabelText("Check answer")); fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByLabelText("Check answer")).toBeTruthy());
  jest.mocked(updateBunproReview).mockRejectedValueOnce(new Error("Wrapup failed"));
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ"); fireEvent.press(view.getByLabelText("Check answer")); fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByLabelText("Retry save")).toBeTruthy());
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("ねこ");
  fireEvent.press(view.getByLabelText("Retry save"));
  await waitFor(() => expect(mixed.report).toHaveBeenLastCalledWith(null));
  expect(updateBunproReview).toHaveBeenCalledTimes(3);
  expect(mixed.reportAccuracy).toHaveBeenLastCalledWith({ correct: 0, answered: 1 });
});

it("wrap-up retains every missed Bunpro item even beyond the requested budget", async () => {
  const queue = Array.from({ length: 8 }, (_, i) => item(String(i + 1)));
  const mixed = bridge();
  const view = render(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} mixed={mixed} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "いぬ"); fireEvent.press(view.getByLabelText("Check answer")); fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByLabelText("Check answer")).toBeTruthy());
  view.rerender(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} mixed={{ ...mixed, wrapUpRequest: { id: 1, limit: 1 } }} />);
  const head = jest.mocked(mixed.report).mock.calls.at(-1)?.[0];
  expect(head?.pending?.some(question => question.id === "1" && question.open)).toBe(true);
});

it("preserves typed drafts when the mixed scheduler promotes and restores pending questions", () => {
  const mixed = bridge();
  const view = render(<BunproReviewScreen initialQueue={[item("1"), item("2")]} initialReviewSessionId={42} mixed={mixed} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ね");
  act(() => jest.mocked(mixed.report).mock.calls.at(-1)?.[0]?.activate?.("2"));
  expect(view.getByText("Question 2 ")).toBeTruthy();
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "い");
  act(() => jest.mocked(mixed.report).mock.calls.at(-1)?.[0]?.activate?.("1"));
  expect(view.getByText("Question 1 ")).toBeTruthy();
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("ね");
  expect(updateBunproReview).not.toHaveBeenCalled();
});

it("fills every Bunpro cloze blank and reveals the expected answer on demand", () => {
  const question = item("1", "です", "GrammarPoint");
  question.included![0].attributes.content = "First ____ and second ____ end.";
  const view = render(<BunproReviewScreen initialQueue={[question]} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "違う"); fireEvent.press(view.getByLabelText("Check answer"));
  expect(view.getAllByText("違う")).toHaveLength(2);
  fireEvent.press(view.getByLabelText("Show answer"));
  expect(view.getAllByText("です")).toHaveLength(2);
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("違う");
});

it("refuses to grade a question whose accepted answer exists but sentence is missing", () => {
  const question = item("1"); question.included![0].attributes.content = "";
  const view = render(<BunproReviewScreen initialQueue={[question]} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ"); fireEvent.press(view.getByLabelText("Check answer"));
  expect(view.getByText(/did not provide a complete question/)).toBeTruthy();
  expect(updateBunproReview).not.toHaveBeenCalled();
});

it("shows Bunpro close-answer feedback for English translation answers without grading them", () => {
  const question = item("1", "a cat"); question.included![0].attributes.alternate_answers = { cat: "Include the article." };
  const view = render(<BunproReviewScreen initialQueue={[question]} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "cat"); fireEvent.press(view.getByLabelText("Check answer"));
  expect(view.getByText("Include the article.")).toBeTruthy();
  expect(view.queryByText("Incorrect")).toBeNull();
  expect(updateBunproReview).not.toHaveBeenCalled();
});

it("clears a wrong answer with Undo and retries locally without saving or advancing", () => {
  const view = render(<BunproReviewScreen initialQueue={[item("1"), item("2")]} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "いぬ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByText("Undo"));
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("");
  expect(view.getByText("Question 1 ")).toBeTruthy();
  expect(view.getByLabelText("Check answer")).toBeTruthy();
  expect(updateBunproReview).not.toHaveBeenCalled();
});

it("opens the Bunpro details page while preserving the submitted answer", () => {
  const view = render(<BunproReviewScreen initialQueue={[item("1")]} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "いぬ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Show details"));
  expect(mockPush).toHaveBeenCalledWith({ pathname: "/bunpro-reviewable/[kind]/[slug]", params: { kind: "vocab", slug: "subject-1" } });
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("いぬ");
  expect(updateBunproReview).not.toHaveBeenCalled();
});

it("reveals and cycles accepted answers in every sentence blank without changing the input", () => {
  const question = item("1", "です", "GrammarPoint");
  question.included![0].attributes.content = "First ____ and second ____ end.";
  question.included![0].attributes.alternate_grammar = ["である", "だ"];
  const view = render(<BunproReviewScreen initialQueue={[question]} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "違う");
  fireEvent.press(view.getByLabelText("Check answer"));
  expect(view.getAllByText("違う")).toHaveLength(2);
  fireEvent.press(view.getByLabelText("Show answer"));
  expect(view.getAllByText("です")).toHaveLength(2);
  for (const answer of ["である", "だ", "です"]) {
    fireEvent.press(view.getByLabelText("Show alternatives"));
    expect(view.getAllByText(answer)).toHaveLength(2);
    expect(view.getByLabelText("Bunpro answer").props.value).toBe("違う");
  }
  expect(view.queryByText("Accepted answers")).toBeNull();
  expect(updateBunproReview).not.toHaveBeenCalled();
});

it.each([true, false])("matches web Bunpro retry order with immediate retry set to %s", async (immediate) => {
  Object.assign(mockReviewSettings, { backToBackQuestions: true, backToBackImmediateRetryIncorrect: immediate });
  try {
    const mixed = bridge();
    const view = render(<BunproReviewScreen mixed={mixed} initialQueue={[item("1"), item("2"), item("3")]} initialReviewSessionId={42} />);
    fireEvent.changeText(view.getByLabelText("Bunpro answer"), "いぬ");
    fireEvent.press(view.getByLabelText("Check answer"));
    fireEvent.press(view.getByLabelText("Next question"));
    await waitFor(() => expect(mixed.report).toHaveBeenLastCalledWith(expect.objectContaining({
      retryKey: immediate ? "1" : "2", keepTurn: immediate,
    })));
    expect(view.getByText(immediate ? "Question 1 " : "Question 2 ")).toBeTruthy();
    fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
    fireEvent.press(view.getByLabelText("Check answer"));
    fireEvent.press(view.getByLabelText("Next question"));
    await waitFor(() => expect(view.getByText(immediate ? "Question 2 " : "Question 3 ")).toBeTruthy());
  } finally { Object.assign(mockReviewSettings, { backToBackQuestions: false, backToBackImmediateRetryIncorrect: false }); }
});

it("keeps the speaker hidden until submission and places all four controls above the input on a narrow phone", () => {
  const original = Dimensions.get("window");
  act(() => Dimensions.set({ window: { ...original, width: 402, height: 874 } }));
  try {
    const question = item("1", "です", "GrammarPoint");
    question.included![0].attributes.female_audio_url = "https://example.com/female.mp3";
    const view = render(<BunproReviewScreen initialQueue={[question]} initialReviewSessionId={42} />);
    expect(view.queryByLabelText("Play Bunpro audio")).toBeNull();
    expect(view.queryByText("Speak")).toBeNull();
    expect(view.getByTestId("bunpro-review-toolbar")).toBeTruthy();
    expect(view.getAllByRole("button").filter(button => ["Hint level 2 of 4", "Undo answer", "Show details", "Show alternatives"].includes(button.props.accessibilityLabel)).map(button => button.props.accessibilityLabel)).toEqual(["Hint level 2 of 4", "Undo answer", "Show details", "Show alternatives"]);
    fireEvent.changeText(view.getByLabelText("Bunpro answer"), "です");
    fireEvent.press(view.getByLabelText("Check answer"));
    expect(view.getByLabelText("Play Bunpro audio")).toBeTruthy();
    expect(view.queryByText("Speak")).toBeNull();
  } finally { act(() => Dimensions.set({ window: original })); }
});

it("allows Undo on a later retry without changing the saved first grade", async () => {
  const view = render(<BunproReviewScreen initialQueue={[item("1")]} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "いぬ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await waitFor(() => expect(view.getByLabelText("Check answer")).toBeTruthy());
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Undo answer"));
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("");
  expect(view.getByLabelText("Check answer")).toBeTruthy();
  expect(updateBunproReview).toHaveBeenCalledTimes(1);
});

it("advances the retry clock when continuing after correct answers", async () => {
  const random = jest.spyOn(Math, "random").mockReturnValue(0);
  mockReviewSettings.disableAutoProgressOnCorrect = false;
  try {
    const view = render(<BunproReviewScreen initialQueue={[item("1"), item("2"), item("3"), item("4")]} initialReviewSessionId={42} />);
    fireEvent.changeText(view.getByLabelText("Bunpro answer"), "いぬ");
    fireEvent.press(view.getByLabelText("Check answer"));
    fireEvent.press(view.getByLabelText("Next question"));
    for (const id of ["2", "3"]) {
      await waitFor(() => expect(view.getByText(`Question ${id} `)).toBeTruthy());
      fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
      fireEvent.press(view.getByLabelText("Check answer"));
      fireEvent.press(view.getByLabelText("Next question"));
    }
    await waitFor(() => expect(view.getByText("Question 1 ")).toBeTruthy());
  } finally { random.mockRestore(); }
});

it("loads unseen questions before immediately repeating the final miss in a loaded batch", async () => {
  jest.mocked(getBunproReviewQuizIndex)
    .mockResolvedValueOnce({ review_session_id: 42, pending_attempt: [item("1")], pending_wrapup: [], total_pending_attempt_count: 3, total_pending_wrapup_count: 0 })
    .mockResolvedValueOnce({ review_session_id: 43, pending_attempt: [item("2"), item("3")], pending_wrapup: [], total_pending_attempt_count: 2, total_pending_wrapup_count: 0 });
  const view = render(<BunproReviewScreen />);
  await act(async () => {});
  expect(view.getByLabelText("Bunpro answer")).toBeTruthy();
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "いぬ");
  fireEvent.press(view.getByLabelText("Check answer"));
  await act(async () => { fireEvent.press(view.getByLabelText("Next question")); });
  // The previous-answer card retains Question 1; the active prompt must be unseen.
  await waitFor(() => expect(view.getByText(/^Question [23]$/)).toBeTruthy());
  expect(view.getByLabelText("Check answer")).toBeTruthy();
  expect(view.getByLabelText("Bunpro review progress").props.children).toBe("1/3");
  expect(updateBunproReview).toHaveBeenCalledTimes(1);
  expect(getBunproReviewQuizIndex).toHaveBeenCalledTimes(2);
});

it("backspace removes one character and clears a submitted result without saving", () => {
  const view = render(<BunproReviewScreen initialQueue={[item("1"), item("2")]} initialReviewSessionId={42} />);
  const input = view.getByLabelText("Bunpro answer");
  fireEvent.changeText(input, "いぬ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent(input, "keyPress", { nativeEvent: { key: "Backspace" } });
  fireEvent.changeText(input, "い");
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("い");
  expect(view.queryByText("Incorrect")).toBeNull();
  expect(view.getByLabelText("Check answer")).toBeTruthy();
  expect(view.getByText("Question 1 ")).toBeTruthy();
  expect(updateBunproReview).not.toHaveBeenCalled();
  fireEvent.changeText(input, "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  expect(view.getByText("Correct")).toBeTruthy();
});

it("accepts a native keyboard deletion even without a key event", () => {
  const view = render(<BunproReviewScreen initialQueue={[item("1")]} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "いぬ");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "い");
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("い");
  expect(view.queryByText("Incorrect")).toBeNull();
  expect(view.getByLabelText("Check answer")).toBeTruthy();
  expect(updateBunproReview).not.toHaveBeenCalled();
});

it("places close-answer warnings with the translation and gives a warning haptic on every submission", () => {
  const question = item("1", "a cat");
  question.included![0].attributes.alternate_answers = { cat: "Include the article." };
  const view = render(<BunproReviewScreen initialQueue={[question]} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "cat");
  fireEvent.press(view.getByLabelText("Check answer"));
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Warning);
  expect(within(view.getByTestId("bunpro-review-footer")).queryByText("Include the article.")).toBeNull();
  expect(within(view.getByTestId("bunpro-review-prompt")).getByText("Include the article.")).toBeTruthy();
  expect(view.getByRole("alert")).toBeTruthy();
  fireEvent(view.getByLabelText("Bunpro answer"), "submitEditing", { nativeEvent: { text: "cat" } });
  expect(Haptics.notificationAsync).toHaveBeenCalledTimes(2);
  expect(view.queryByText("Incorrect")).toBeNull();
  expect(updateBunproReview).not.toHaveBeenCalled();
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "a cat");
  expect(view.queryByText("Include the article.")).toBeNull();
});

function withBunproDuoHarness(
  sessionId: number,
  initialWindow: { width: number; height: number; fontScale?: number } | null,
  run: (ctx: {
    view: ReturnType<typeof render>;
    question: BunproReviewQueueItem;
    setWindow: (width: number, height: number) => void;
    emitFrame: (
      endCoordinates: Record<string, unknown>,
      startCoordinates?: Record<string, unknown>,
    ) => void;
  }) => void,
) {
  const { Keyboard } = jest.requireActual<typeof import("react-native")>("react-native");
  const originalWindow = Dimensions.get("window");
  const addListener = jest.spyOn(Keyboard, "addListener");
  const question = item("1", "です", "GrammarPoint");
  question.included![0].attributes.content = "私(わたし)は学生(がくせい)____。";
  const setWindow = (width: number, height: number) => {
    const fontScale = initialWindow?.fontScale ?? originalWindow.fontScale;
    act(() => Dimensions.set({ window: { ...originalWindow, width, height, fontScale } }));
  };

  mockAdaptiveDuoReviewLayoutFlag = true;
  if (initialWindow) {
    setWindow(initialWindow.width, initialWindow.height);
  }
  const view = render(<BunproReviewScreen initialQueue={[question]} initialReviewSessionId={sessionId} />);

  const getFrameListener = () =>
    [...addListener.mock.calls]
      .reverse()
      .find(([name]) => name === "keyboardDidChangeFrame")?.[1];

  const emitFrame = (
    endCoordinates: Record<string, unknown>,
    startCoordinates: Record<string, unknown> = { height: 0, width: 669, screenX: 0, screenY: 951 },
  ) => {
    const onFrame = getFrameListener();
    expect(onFrame).toBeDefined();
    onFrame?.({
      duration: 250,
      easing: "keyboard",
      isEventFromThisApp: true,
      endCoordinates: endCoordinates as never,
      startCoordinates: startCoordinates as never,
    });
  };

  try {
    run({ view, question, setWindow, emitFrame });
  } finally {
    view.unmount();
    addListener.mockRestore();
    mockAdaptiveDuoReviewLayoutFlag = true;
    mockNativeKeyboardHeight.value = 0;
    mockNativeKeyboardState.value = 4;
    act(() => Dimensions.set({ window: originalWindow }));
  }
}

itOnIOS("uses the portrait keyboard overlap while studying below a video on Duo", () => {
  const screen = Dimensions.get("screen");
  try {
    withBunproDuoHarness(42, { width: 669, height: 575 }, ({ view, emitFrame, setWindow }) => {
      const input = view.getByLabelText("Bunpro answer");
      fireEvent.changeText(input, "ね");
      act(() => Dimensions.set({ window: Dimensions.get("window"), screen: { ...screen, width: 669, height: 951 } }));
      mockNativeKeyboardState.value = 2;
      mockNativeKeyboardHeight.value = 311;
      act(() => emitFrame({ height: 355, width: 669, screenX: 0, screenY: 220 }));
      const pane = () => StyleSheet.flatten(view.getByTestId("bunpro-review-keyboard-pane").props.style);
      expect(pane().paddingBottom).toBe(355);
      expect(pane().flexDirection).toBe("row");
      setWindow(669, 470);
      act(() => Dimensions.set({ window: Dimensions.get("window"), screen: { ...screen, width: 669, height: 951 } }));
      act(() => emitFrame({ height: 355, width: 669, screenX: 0, screenY: 115 }));
      expect(pane().paddingBottom).toBe(355);
      expect(view.queryByTestId("bunpro-review-metadata")).toBeNull();
      expect(StyleSheet.flatten(view.getByTestId("bunpro-answer-controls").props.style).flexDirection).toBe("row");
      expect(view.getByLabelText("Bunpro answer")).toBe(input);
      act(() => emitFrame({ height: 0, width: 669, screenX: 0, screenY: 470 }));
      setWindow(669, 951);
      expect(pane().flexDirection).not.toBe("row");
      expect(view.getByLabelText("Bunpro answer")).toBe(input);
      expect(input.props.value).toBe("ね");
      expect(updateBunproReview).not.toHaveBeenCalled();
    });
  } finally {
    act(() => Dimensions.set({ window: Dimensions.get("window"), screen }));
  }
});

itOnIOS("adapts Bunpro review layout for iPhone Duo cover portrait and landscape while tracking keyboard frame jumps", () => {
  withBunproDuoHarness(42, null, ({ view, question, setWindow, emitFrame }) => {
    const input = view.getByLabelText("Bunpro answer");
    fireEvent.changeText(input, "ね");

    setWindow(466, 678);
    mockNativeKeyboardHeight.value = 265;
    mockNativeKeyboardState.value = 2;
    act(() => {
      mockNativeKeyboardHeight.value = 380;
      emitFrame(
        { height: 380, width: 466, screenX: 0, screenY: 298 },
        { height: 265, width: 466, screenX: 0, screenY: 413 },
      );
    });

    const pane = view.getByTestId("bunpro-review-keyboard-pane");
    expect(StyleSheet.flatten(pane.props.style).paddingBottom).toBe(380);
    expect(StyleSheet.flatten(view.getByText("学生").props.style).fontSize).toBeLessThanOrEqual(24);
    expect(StyleSheet.flatten(pane.props.style).flexDirection).not.toBe("row");

    setWindow(678, 466);
    expect(StyleSheet.flatten(view.getByTestId("bunpro-review-keyboard-pane").props.style).flexDirection).toBe("row");
    expect(view.getByLabelText("Bunpro answer")).toBe(input);
    expect(input.props.value).toBe("ね");
    expect(updateBunproReview).not.toHaveBeenCalled();

    mockAdaptiveDuoReviewLayoutFlag = false;
    view.rerender(<BunproReviewScreen initialQueue={[question]} initialReviewSessionId={42} />);
    expect(StyleSheet.flatten(view.getByText("学生").props.style).fontSize).toBe(34);
    expect(StyleSheet.flatten(view.getByTestId("bunpro-review-keyboard-pane").props.style).flexDirection).not.toBe("row");
  });
});

itOnIOS("grows the prompt, readings and answer on unfold and keeps them stable on rotation", () => {
  withBunproDuoHarness(48, { width: 402, height: 874, fontScale: 1 }, ({ view, setWindow }) => {
    const input = view.getByLabelText("Bunpro answer");
    fireEvent.changeText(input, "で");
    const sizes = () => [view.getByText("学生"), view.getByText("がくせい"), input]
      .map(node => StyleSheet.flatten(node.props.style).fontSize);
    expect(sizes()).toEqual([34, 11, 22]);
    setWindow(669, 951);
    const unfolded = sizes();
    expect(unfolded[0]).toBeGreaterThan(34);
    expect(unfolded[1]).toBeGreaterThan(11);
    expect(unfolded[2]).toBeGreaterThan(22);
    setWindow(951, 669);
    expect(sizes()).toEqual(unfolded);
    setWindow(1024, 1366);
    expect(sizes()[0]).toBeGreaterThan(unfolded[0]);
    expect(sizes()[0]).toBeLessThanOrEqual(48);
    setWindow(466, 678);
    expect(sizes()).toEqual([24, 11, 22]);
    expect(view.getByLabelText("Bunpro answer")).toBe(input);
    expect(input.props.value).toBe("で");
  });
});

itOnIOS("does not inflate keyboard height when folding from Unfolded Portrait (669x951) to Cover (466x678) before windowHeight updates", () => {
  withBunproDuoHarness(43, { width: 669, height: 951 }, ({ view, setWindow, emitFrame }) => {
    act(() => {
      mockNativeKeyboardState.value = 2;
      mockNativeKeyboardHeight.value = 265;
      emitFrame(
        { height: 265, width: 466, screenX: 0, screenY: 413 },
        { height: 311, width: 669, screenX: 0, screenY: 640 },
      );
    });

    setWindow(466, 678);
    expect(StyleSheet.flatten(view.getByText("学生").props.style).fontSize).toBe(24);
  });
});

itOnIOS("clears dismissed Cover keyboard state on fold and disables iOS avoidance on suspicious full-screen frames", () => {
  withBunproDuoHarness(44, { width: 669, height: 951 }, ({ view, setWindow, emitFrame }) => {
    act(() => {
      emitFrame(
        { height: 265, width: 466, screenX: 0, screenY: 678 },
        { height: 311, width: 669, screenX: 0, screenY: 951 },
      );
      emitFrame({ height: 265, screenY: 678 });
    });
    setWindow(466, 678);
    setWindow(669, 951);
    expect(StyleSheet.flatten(view.getByTestId("bunpro-review-keyboard-pane").props.style).paddingBottom ?? 0).toBe(0);

    act(() => {
      mockNativeKeyboardState.value = 2;
      mockNativeKeyboardHeight.value = 311;
      emitFrame({ height: 951, width: 669, screenX: 0, screenY: 0 });
    });
    expect(StyleSheet.flatten(view.getByTestId("bunpro-review-keyboard-pane").props.style).paddingBottom ?? 0).toBe(0);
  });
});

it("keeps an unseen typed draft out of the Anki front and restores it when returning to typing", () => {
  const queue = [item("1")];
  const screen = <BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} />;
  const view = render(screen);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ね");
  mockReviewSettings.ankiCardMode = true;
  mockReviewSettings.ankiHideAnswerCompletely = true;
  view.rerender(React.cloneElement(screen));
  expect(view.queryByText("ね")).toBeNull();
  expect(view.queryByText("ねこ", { includeHiddenElements: true })).toBeNull();
  expect(view.queryByLabelText("Bunpro answer")).toBeNull();
  mockReviewSettings.ankiCardMode = false;
  view.rerender(React.cloneElement(screen));
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("ね");
  expect(updateBunproReview).not.toHaveBeenCalled();
});

it("keeps Anki grading reachable outside the scrollable answer and reveals kana alongside kanji", () => {
  mockReviewSettings.ankiCardMode = true;
  mockReviewSettings.ankiShowOtherAcceptedAnswersAndUserSynonyms = true;
  mockReviewSettings.ankiButtonlessMode = true;
  const question = item("1");
  Object.assign(question.included![0].attributes, { content: "Pet", kanji_answer: "猫", alternate_grammar: ["ネコ"] });
  const view = render(<BunproReviewScreen initialQueue={[question]} initialReviewSessionId={42} />);
  expect(view.queryByLabelText("Undo answer")).toBeNull();
  fireEvent.press(view.getByLabelText("Reveal Bunpro answer"));
  const prompt = within(view.getByTestId("bunpro-review-prompt"));
  expect(prompt.getByText("猫")).toBeTruthy();
  expect(prompt.getByText("ねこ · ネコ")).toBeTruthy();
  expect(within(view.getByTestId("bunpro-review-footer")).getByLabelText("Mark Bunpro correct")).toBeTruthy();
  expect(view.queryByText("Correct")).toBeNull();
  fireEvent.press(view.getByLabelText("Show alternatives"));
  expect(prompt.getByText("ねこ")).toBeTruthy();
  expect(updateBunproReview).not.toHaveBeenCalled();
});

it("keeps a paused typed grade through an Anki setting change and starts the next question face down", async () => {
  const queue = [item("1"), item("2")];
  const view = render(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
  fireEvent.press(view.getByLabelText("Check answer"));
  mockReviewSettings.ankiCardMode = true;
  view.rerender(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} />);
  expect(view.queryByLabelText("Reveal Bunpro answer")).toBeNull();
  fireEvent.press(view.getByLabelText("Next question"));
  await view.findByLabelText("Reveal Bunpro answer");
  expect(updateBunproReview).toHaveBeenCalledTimes(1);
});

it("shows the expected answer even when a meaning prompt has no cloze", () => {
  const question = item("1", "cat");
  question.included![0].attributes.content = "猫";
  const view = render(<BunproReviewScreen initialQueue={[question]} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "dog");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Show answer"));
  expect(view.getByText("Expected answer · cat")).toBeTruthy();
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("dog");
  expect(updateBunproReview).not.toHaveBeenCalled();
});

it("puts a voice transcript into an English draft without submitting and disables capture in settings", () => {
  mockReviewSettings.voiceReviewAnswersEnabled = true;
  mockReviewSettings.autoSwitchKeyboard = true;
  const view = render(<BunproReviewScreen initialQueue={[item("1", "cat")]} initialReviewSessionId={42} />);
  expect(view.getByLabelText("Bunpro answer").props.preferEnglishKeyboard).toBe(true);
  fireEvent.press(view.getByLabelText("Answer with voice"));
  expect(mockVoiceStart).toHaveBeenCalledTimes(1);
  const capture = mockVoice.mock.calls.at(-1)![0];
  expect(capture).toMatchObject({ enabled: true, language: "en-US" });
  act(() => capture.onAnswer("cat"));
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("cat");
  expect(view.getByLabelText("Check answer")).toBeTruthy();
  fireEvent.press(view.getByLabelText("Bunpro review settings"));
  expect(mockVoice.mock.calls.at(-1)![0].enabled).toBe(false);
  expect(updateBunproReview).not.toHaveBeenCalled();
});

it("shows the saved stage from the nested update and distinguishes self-assessment in results", async () => {
  mockReviewSettings.ankiCardMode = true;
  jest.mocked(updateBunproReview).mockResolvedValueOnce({ updated_review: { attributes: { streak: 4 } } });
  const view = render(<BunproReviewScreen initialQueue={[item("1")]} initialReviewSessionId={42} />);
  fireEvent.press(view.getByLabelText("Reveal Bunpro answer"));
  fireEvent.press(view.getByLabelText("Mark Bunpro correct"));
  await view.findByText("Self-assessment");
  expect(view.getByText("Adept 1")).toBeTruthy();
  expect(view.queryByText("Your answer")).toBeNull();
});

it("keeps a revealed alternative out of the typed draft after switching modes", () => {
  const question = item("1", "cat");
  Object.assign(question.included![0].attributes, { content: "猫", alternate_grammar: ["kitten"] });
  const screen = <BunproReviewScreen initialQueue={[question]} initialReviewSessionId={42} />;
  const view = render(screen);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ca");
  mockReviewSettings.ankiCardMode = true;
  view.rerender(React.cloneElement(screen));
  fireEvent.press(view.getByLabelText("Reveal Bunpro answer"));
  fireEvent.press(view.getByLabelText("Show alternatives"));
  expect(view.getByText("kitten")).toBeTruthy();
  mockReviewSettings.ankiCardMode = false;
  view.rerender(React.cloneElement(screen));
  expect(view.queryByText(/Expected answer/)).toBeNull();
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("ca");
  expect(updateBunproReview).not.toHaveBeenCalled();
});

it("pauses an incorrect self-grade for details and lets Undo turn the card face down", () => {
  mockReviewSettings.ankiCardMode = true;
  mockReviewSettings.showDetailsOnWrongAnswer = true;
  mockReviewSettings.disableAutoProgressOnWrong = false;
  const view = render(<BunproReviewScreen initialQueue={[item("1")]} initialReviewSessionId={42} />);
  fireEvent.press(view.getByLabelText("Reveal Bunpro answer"));
  fireEvent.press(view.getByLabelText("Mark Bunpro incorrect"));
  expect(view.getByLabelText("Next question")).toBeTruthy();
  fireEvent.press(view.getByLabelText("Undo answer"));
  expect(view.getByLabelText("Reveal Bunpro answer")).toBeTruthy();
  expect(updateBunproReview).not.toHaveBeenCalled();
});

itOnIOS("checks the continued draft once after folding from Duo landscape to the cover keyboard", () => {
  mockReviewSettings.ankiCardMode = true;
  mockReviewSettings.ankiCardModeScope = "meaning";
  withBunproDuoHarness(45, { width: 951, height: 669 }, ({ view, setWindow, emitFrame }) => {
    const input = view.getByLabelText("Bunpro answer");
    fireEvent.changeText(input, "で");
    act(() => {
      mockNativeKeyboardState.value = 2;
      mockNativeKeyboardHeight.value = 265;
      emitFrame(
        { height: 265, width: 466, screenX: 0, screenY: 413 },
        { height: 240, width: 951, screenX: 0, screenY: 429 },
      );
    });
    setWindow(466, 678);
    expect(view.getByLabelText("Bunpro answer")).toBe(input);
    expect(input.props.value).toBe("で");
    fireEvent.changeText(input, "です");
    fireEvent.press(view.getByLabelText("Check answer"));
    expect(view.getByLabelText("Next question")).toBeTruthy();
    expect(view.getByText("Correct")).toBeTruthy();
    expect(updateBunproReview).not.toHaveBeenCalled();
  });
});

it("shows only the rank below vocabulary and makes the full Anki pane tappable", () => {
  const settings = Object.assign(mockReviewSettings, { ankiCardMode: true, showVocabularyFrequency: true });
  const question = item("1", "cat");
  Object.assign(question.included![1].attributes, { frequency_dictionary: 8524 });
  try {
    const view = render(<BunproReviewScreen initialQueue={[question]} initialReviewSessionId={42} />);
    expect(view.getByText("#8,524")).toBeTruthy();
    expect(view.queryByText(/Frequency: Top/)).toBeNull();
    fireEvent.press(view.getByTestId("bunpro-anki-pane"), { nativeEvent: { pageX: 0, pageY: 0 } });
    expect(view.getByLabelText("Mark Bunpro correct")).toBeTruthy();
    expect(updateBunproReview).not.toHaveBeenCalled();
  } finally {
    settings.showVocabularyFrequency = false;
  }
});

it.each([false, true])("grades the buttonless pane by position and ignores drags (mirrored %s)", async mirrored => {
  const settings = Object.assign(mockReviewSettings, { ankiCardMode: true, ankiButtonlessMode: true, reviewLeftHandedMode: mirrored });
  try {
    const view = render(<BunproReviewScreen initialQueue={[item("1")]} initialReviewSessionId={42} />);
    fireEvent.press(view.getByLabelText("Reveal Bunpro answer"));
    const pane = view.getByTestId("bunpro-anki-pane");
    fireEvent(pane, "layout", { nativeEvent: { layout: { width: 400 } } });
    const touch = (pageX: number) => ({ nativeEvent: { pageX, pageY: 80 } });
    fireEvent(pane, "pressIn", touch(30));
    fireEvent.press(pane, touch(380));
    expect(updateBunproReview).not.toHaveBeenCalled();
    const correctSide = touch(mirrored ? 20 : 350);
    fireEvent(pane, "pressIn", correctSide);
    fireEvent.press(pane, correctSide);
    await view.findByText("Bunpro Results");
    expect(updateBunproReview).toHaveBeenCalledTimes(1);
    expect(updateBunproReview).toHaveBeenCalledWith(expect.objectContaining({ payload: expect.objectContaining({ correct: true }) }));
  } finally {
    settings.reviewLeftHandedMode = false;
  }
});

it("keeps the input mounted and moves its tools inline only on open Duo or larger windows", () => {
  withBunproDuoHarness(45, { width: 466, height: 678 }, ({ view, setWindow }) => {
    const input = view.getByLabelText("Bunpro answer");
    fireEvent.changeText(input, "で");
    for (const [width, height, inline] of [
      [466, 678, false], [678, 466, false], [669, 951, true], [951, 669, true],
      [820, 1180, true], [1280, 800, true], [580, 820, false],
    ] as const) {
      setWindow(width, height);
      expect(StyleSheet.flatten(view.getByTestId("bunpro-answer-controls").props.style).flexDirection === "row").toBe(inline);
      expect(view.getByLabelText("Bunpro answer")).toBe(input);
      expect(input.props.value).toBe("で");
      expect(view.getByLabelText("Hint level 2 of 4")).toBeTruthy();
    }
    setWindow(951, 669);
    fireEvent.changeText(input, "です");
    fireEvent.press(view.getByLabelText("Check answer"));
    expect(view.getByLabelText("Undo answer")).toBeTruthy();
    expect(view.getByLabelText("Show details")).toBeTruthy();
    fireEvent.press(view.getByLabelText("Undo answer"));
    expect(input.props.value).toBe("");
  });
});

it("keeps the previous saved stage out of the prompt and restores the current one on typing", async () => {
  const first = item("1"), next = item("2");
  first.data.attributes.streak = 3;
  first.included![1].attributes.level = "JLPT N4";
  next.data.attributes.streak = 2;
  const settings = Object.assign(mockReviewSettings, { showReviewItemLevelAndSrsStage: true, srsProgressionCardDisplayMode: "normal" });
  jest.mocked(updateBunproReview).mockResolvedValueOnce({ updated_review: { attributes: { streak: 4 } } });
  try {
    const queue = [first, next];
    const view = render(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} />);
    const indicator = () => within(view.getByTestId("bunpro-stage-indicator"));
    expect(indicator().getByText("N4")).toBeTruthy();
    expect(indicator().getByTestId("bunpro-level-divider")).toBeTruthy();
    expect(indicator().getByText("Beginner 3")).toBeTruthy();
    fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ねこ");
    fireEvent.press(view.getByLabelText("Check answer"));
    fireEvent.press(view.getByLabelText("Next question"));
    await waitFor(() => expect(indicator().getByText("Adept 1")).toBeTruthy());
    expect(indicator().queryByTestId("bunpro-level-divider")).toBeNull();
    expect(within(view.getByTestId("bunpro-review-prompt")).queryByText(/Adept/)).toBeNull();
    settings.srsProgressionCardDisplayMode = "compact";
    view.rerender(<BunproReviewScreen initialQueue={queue} initialReviewSessionId={42} />);
    expect(indicator().queryByText("Subject 1")).toBeNull();
    expect(indicator().getByText("Adept 1")).toBeTruthy();
    fireEvent.changeText(view.getByLabelText("Bunpro answer"), "ね");
    expect(indicator().getByText("Beginner 2")).toBeTruthy();
    expect(indicator().queryByTestId("bunpro-level-divider")).toBeNull();
  } finally { settings.showReviewItemLevelAndSrsStage = false; settings.srsProgressionCardDisplayMode = "normal"; }
});

it("opens a grammar result from its completed sentence and keeps translation emphasis", async () => {
  const review = item("1", "でしょう", "GrammarPoint");
  Object.assign(review.included![0].attributes!, {
    content: "これはあなたの本____。",
    translation: "This is your book, <strong>right?</strong>",
  });
  const view = render(<BunproReviewScreen initialQueue={[review]} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "でしょう");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Next question"));
  await view.findByText("Bunpro Results");
  expect(view.getByText("This is your book, right?")).toBeTruthy();
  expect(StyleSheet.flatten(view.getByText("right?").props.style).fontWeight).toBe("700");
  fireEvent.press(view.getByText("これはあなたの本でしょう。"));
  expect(mockPush).toHaveBeenCalledWith({
    pathname: "/bunpro-reviewable/[kind]/[slug]",
    params: { kind: "grammar", slug: "subject-1" },
  });
});

it("keeps the WaniKani Anki button order and cycles alternatives without grading", async () => {
  mockReviewSettings.ankiCardMode = true;
  mockReviewSettings.allowSkippingReviews = true;
  const question = item("11", "なければならない", "GrammarPoint");
  Object.assign(question.included![0].attributes, {
    content: "明日(あした)は早(はや)く起(お)き____。",
    alternate_grammar: ["なくてはいけない", "なきゃいけない"],
  });
  const view = render(<BunproReviewScreen initialQueue={[question, item("12")]} initialReviewSessionId={42} />);
  fireEvent.press(view.getByLabelText("Reveal Bunpro answer"));
  const prompt = within(view.getByTestId("bunpro-review-prompt"));
  const footer = within(view.getByTestId("bunpro-review-footer"));
  expect(footer.getAllByRole("button").map(button => button.props.accessibilityLabel)).toEqual([
    "Mark Bunpro incorrect", "Show details", "Skip Bunpro question", "Mark Bunpro correct",
  ]);
  fireEvent.press(prompt.getByLabelText("Show alternatives"));
  expect(prompt.getAllByText("なくてはいけない")).toHaveLength(2);
  expect(updateBunproReview).not.toHaveBeenCalled();
  fireEvent.press(footer.getByLabelText("Mark Bunpro correct"));
  await waitFor(() => expect(updateBunproReview).toHaveBeenCalledWith(
    expect.objectContaining({ reviewableId: 11, reviewableKind: "grammar" })
  ));
  expect(updateBunproReview).toHaveBeenCalledTimes(1);
});

it("keeps the missed answer red while showing the solution and cycling alternatives", () => {
  const question = item("1", "なければならない", "GrammarPoint");
  Object.assign(question.included![0].attributes, {
    content: "起き____。",
    alternate_grammar: ["なくてはいけない"],
  });
  const view = render(<BunproReviewScreen initialQueue={[question]} initialReviewSessionId={42} />);
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "か");
  fireEvent.press(view.getByLabelText("Check answer"));
  fireEvent.press(view.getByLabelText("Show answer"));
  fireEvent.press(view.getByLabelText("Show alternatives"));
  expect(view.getByText("Incorrect")).toBeTruthy();
  expect(view.getByText(/Answer 2 of 2/)).toBeTruthy();
  expect(view.getByLabelText("Bunpro answer").props.value).toBe("か");
  expect(StyleSheet.flatten(view.getByText("なくてはいけない").props.style).color).toBe("#a00");
  expect(StyleSheet.flatten(view.getByLabelText("Bunpro answer").props.style).color).toBe("#a00");
  fireEvent.press(view.getByLabelText("Undo answer"));
  expect(view.queryByText("なくてはいけない")).toBeNull();
  expect(updateBunproReview).not.toHaveBeenCalled();
});

it("keeps the Japanese base larger than its reading at the smallest scale", () => {
  mockReviewSettings.reviewCharacterFontScale = 0.3;
  const question = item("1", "です", "GrammarPoint");
  question.included![0].attributes.content = "学生(がくせい)____。";
  const view = render(<BunproReviewScreen initialQueue={[question]} initialReviewSessionId={42} />);
  expect(StyleSheet.flatten(view.getByText("学生").props.style).fontSize).toBe(14);
  expect(StyleSheet.flatten(view.getByText("がくせい").props.style).fontSize).toBe(8);
});

it("keeps the sentence stable while typing and shows the correction once in context", () => {
  mockReviewSettings.reviewCharacterFontScale = 1.4;
  mockReviewSettings.showDetailsOnWrongAnswer = true;
  const question = item("1", "なければならない", "GrammarPoint");
  question.included![0].attributes.content = "起(お)き____。";
  const view = render(<BunproReviewScreen initialQueue={[question]} initialReviewSessionId={42} />);
  const baseSize = () => StyleSheet.flatten(view.getByText("起").props.style).fontSize;
  const initialSize = baseSize();
  fireEvent.changeText(view.getByLabelText("Bunpro answer"), "か".repeat(22));
  expect(baseSize()).toBe(initialSize);
  fireEvent.press(view.getByLabelText("Check answer"));
  expect(StyleSheet.flatten(view.getByText("なければならない").props.style).color).toBe("#a00");
  expect(view.queryByText(/Expected answer ·/)).toBeNull();
  expect(view.getByText("Incorrect")).toBeTruthy();
});

it("accounts for Dynamic Type when fitting the revealed answer and its full stop", () => {
  const original = Dimensions.get("window");
  const width = 402;
  const fontScale = 2.35;
  try {
    act(() => Dimensions.set({ window: { ...original, width, height: 874, fontScale } }));
    const answer = "なければならない";
    const question = item("1", answer, "GrammarPoint");
    question.included![0].attributes.content = "起(お)き____。";
    const view = render(<BunproReviewScreen initialQueue={[question]} initialReviewSessionId={42} />);
    fireEvent.changeText(view.getByLabelText("Bunpro answer"), "か");
    fireEvent.press(view.getByLabelText("Check answer"));
    fireEvent.press(view.getByLabelText("Show answer"));
    const size = StyleSheet.flatten(view.getByText(answer).props.style).fontSize;
    expect(size * fontScale * (answer.length + 1)).toBeLessThanOrEqual(width - 48);
    expect(view.getByText("Incorrect")).toBeTruthy();
    expect(view.getByText("●●○○").props.allowFontScaling).toBe(false);
    view.unmount();
  } finally {
    act(() => Dimensions.set({ window: original }));
  }
});

itOnIOS("keeps the unfolded portrait header beside the clock and above the previous answer", () => {
  const safeInsets = jest.mocked(useSafeAreaInsets);
  const original = safeInsets.getMockImplementation()!;
  safeInsets.mockReturnValue({ top: 82, right: 0, bottom: 34, left: 0 });
  try {
    withBunproDuoHarness(49, { width: 669, height: 951 }, ({ view }) => {
      const header = StyleSheet.flatten(view.getByTestId("bunpro-review-header").props.style);
      expect(header).toMatchObject({ paddingTop: 22, minHeight: 86 });
      expect(header.paddingRight).toBeGreaterThanOrEqual(160);
    });
  } finally {
    safeInsets.mockImplementation(original);
  }
});

itOnIOS("centers grammar on the Duo cover and uses the width below the status cluster", () => {
  const safeInsets = jest.mocked(useSafeAreaInsets);
  const original = safeInsets.getMockImplementation()!;
  safeInsets.mockReturnValue({ top: 0, right: 84, bottom: 34, left: 0 });
  try {
    withBunproDuoHarness(47, { width: 466, height: 678 }, ({ view, setWindow }) => {
      const pane = view.getByTestId("bunpro-review-keyboard-pane");
      const content = view.getByTestId("bunpro-prompt-content");
      const prompt = view.getByTestId("bunpro-review-prompt");
      const footer = view.getByTestId("bunpro-review-footer");
      const padding = StyleSheet.flatten(prompt.props.contentContainerStyle);
      expect(StyleSheet.flatten(pane.props.style).paddingRight).toBe(0);
      expect(padding.paddingRight).toBeUndefined();
      expect(padding.paddingHorizontal + StyleSheet.flatten(content.props.style).paddingHorizontal).toBe(94);
      expect(StyleSheet.flatten(view.getByTestId("bunpro-review-metadata").props.style).paddingRight).toBe(100);
      fireEvent(footer, "layout", { nativeEvent: { layout: { height: 110 } } });
      expect(StyleSheet.flatten(footer.props.style).paddingRight).toBeUndefined();
      setWindow(678, 466);
      expect(StyleSheet.flatten(pane.props.style).paddingRight).toBe(96);
      expect(view.getByLabelText("Bunpro answer")).toBeTruthy();
    });
  } finally {
    safeInsets.mockImplementation(original);
  }
});
