import { act, fireEvent, render, within } from "@testing-library/react-native";
import React from "react";
import {
  Animated,
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import type { ContextSentenceQuestion } from "../../types/contextSentencePractice";
import { azureSpeechService } from "../../utils/azureSpeech";
import ContextSentenceQuestionScreen from "../ContextSentenceQuestionScreen";
import KanaInput from "../TextToKanaInput";
import translationData from "../../../tests/fixtures/translation-packages/tr-learning-pilot.json";
import { parseTranslationPackage } from "../../features/translation-packages/resolver";
import { packageManager } from "../../features/translation-packages/package-store";
import { useLearningContentStore } from "../../features/translation-packages/store";

jest.mock("@expo/vector-icons", () => ({ Ionicons: "Icon" }));
jest.mock("expo-blur", () => ({ BlurView: "BlurView" }));
jest.mock("@react-native-community/slider", () => "Slider");
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: "SafeAreaView",
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("react-native-reanimated", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  return {
    __esModule: true,
    default: { View: jest.requireActual("react-native").View },
    FadeOut: { duration: jest.fn() },
    useSharedValue: (value: number) => React.useRef({ value }).current,
    withTiming: (value: number) => value,
  };
});
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("expo-status-bar", () => ({ StatusBar: () => null }));
jest.mock("../../utils/haptics", () => ({
  notificationAsync: jest.fn(),
  NotificationFeedbackType: { Success: "success", Error: "error" },
}));
jest.mock("../../utils/cache", () => ({ getAllSubjects: jest.fn() }));
jest.mock("../../utils/textHighlighting", () => ({
  findVocabularyMatchesWithJpdbFirstPass: jest.fn(),
  getHighlightSegments: jest.fn(() => []),
  isWaniKaniBackedMatch: jest.fn(),
}));
jest.mock("../../utils/subjectColors", () => ({
  useSubjectColors: () => ({ vocabulary: "#9933cc" }),
  withAlpha: (color: string) => color,
}));
jest.mock("../../utils/theme", () => ({
  useTheme: () => ({ theme: { textColor: "#111", textSecondary: "#666",
    backgroundColor: "white", cardBackground: "white", border: "#ddd", primary: "#9933cc" } }),
}));
jest.mock("../../utils/azureSpeech", () => ({
  azureSpeechService: { speak: jest.fn(async () => {}), stop: jest.fn(async () => {}) },
}));
jest.mock("../VocabularyTooltip", () => ({ VocabularyTooltip: () => null }));
jest.mock("../AnkiDroidExportButton", () => ({ AnkiDroidExportButton: () => null }));
jest.mock("../TextToKanaInput", () => "KanaInput");

const question: ContextSentenceQuestion = {
  id: 1,
  vocab: { id: 101, object: "vocabulary", data: {
    characters: "猫", meanings: [{ meaning: "Cat", primary: true }],
    readings: [{ reading: "ねこ", primary: true }],
  } } as ContextSentenceQuestion["vocab"],
  sentence: "猫がいます。", translation: "There is a cat.", sentenceWithBlank: "＿＿＿がいます。",
  kanjiChoices: [
    { vocabId: 101, kanji: "猫", reading: "ねこ", isCorrect: true },
    { vocabId: 102, kanji: "犬", reading: "いぬ", isCorrect: false },
    { vocabId: 103, kanji: "鳥", reading: "とり", isCorrect: false },
    { vocabId: 104, kanji: "馬", reading: "うま", isCorrect: false },
  ],
};

function renderQuestion(overrides: Partial<React.ComponentProps<typeof ContextSentenceQuestionScreen>> = {}) {
  const onAnswer = jest.fn();
  const props = { question, solutionMode: "multiple_choice" as const, stopAfterAnswer: true,
    onAnswer, onExit: jest.fn(), currentItem: 1, totalItems: 3, correctAnswersCount: 0, accuracyPercent: 0,
    ...overrides };
  return { ...render(<ContextSentenceQuestionScreen {...props} />), onAnswer, props };
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.mocked(azureSpeechService.speak).mockImplementation(async (_text, onStart, onEnd) => {
    onStart?.();
    onEnd?.();
  });
  jest.spyOn(Animated, "timing").mockImplementation(() => ({ start: jest.fn(), stop: jest.fn(), reset: jest.fn() }));
});
afterEach(async () => {
  await act(async () => {});
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it.each([true, false])("accepts a choice immediately with stopAfterAnswer=%s", async (stopAfterAnswer) => {
  const screen = renderQuestion({ stopAfterAnswer });
  await act(async () => {});
  fireEvent.press(screen.getByText("猫"));
  expect(screen.queryByText("Submit Answer")).toBeNull();
  if (stopAfterAnswer) {
    fireEvent.press(screen.getByText("Next Question"));
  } else {
    act(() => jest.advanceTimersByTime(500));
  }
  expect(screen.onAnswer).toHaveBeenCalledTimes(1);
  expect(screen.onAnswer).toHaveBeenCalledWith(true, "猫");
  await act(async () => {});
});

it("keeps the last context grade while removing the sentence and choices", async () => {
  const screen = renderQuestion({ totalItems: 1, extraStudyComplete: false });
  await act(async () => {});
  fireEvent.press(screen.getByText("猫"));
  fireEvent.press(screen.getByText("See Results"));
  screen.rerender(<ContextSentenceQuestionScreen {...screen.props} extraStudyComplete correctAnswersCount={1} accuracyPercent={100} />);
  expect(screen.getByLabelText("Previous answer: 猫, correct")).toBeDisabled();
  expect(screen.queryByText("See Results")).toBeNull();
  expect(screen.queryByText("犬")).toBeNull();
  expect(screen.getByText("100%")).toBeTruthy();
});

it("locks the chosen answer during feedback so quick taps cannot submit two answers", async () => {
  const screen = renderQuestion({ stopAfterAnswer: false });
  await act(async () => {});
  const correct = screen.getByText("猫");
  const incorrect = screen.getByText("犬");
  act(() => { fireEvent.press(correct); fireEvent.press(incorrect); });
  act(() => jest.advanceTimersByTime(500));
  expect(screen.onAnswer).toHaveBeenCalledTimes(1);
  expect(screen.onAnswer).toHaveBeenCalledWith(true, "猫");
  await act(async () => {});
});

it("submits a numbered keyboard choice and locks it during feedback", async () => {
  const screen = renderQuestion({ stopAfterAnswer: false });
  await act(async () => {});
  const keyboard = screen.getByTestId("multiple-choice-keyboard");
  act(() => {
    fireEvent(keyboard, "keyUpPress", { nativeEvent: { unicodeChar: "2", hasNoModifiers: true } });
    fireEvent(keyboard, "keyUpPress", { nativeEvent: { unicodeChar: "1", hasNoModifiers: true } });
  });
  act(() => jest.advanceTimersByTime(500));
  expect(screen.onAnswer).toHaveBeenCalledTimes(1);
  expect(screen.onAnswer).toHaveBeenCalledWith(false, "犬");
});

it("plays the sentence on a correct answer and offers the same audio for replay", async () => {
  const screen = renderQuestion({ enableSentenceAudio: true });
  expect(azureSpeechService.speak).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText("猫"));
  await act(async () => {});
  expect(azureSpeechService.speak).toHaveBeenCalledWith(question.sentence,
    expect.any(Function), expect.any(Function), expect.any(Function), { speedMultiplier: 1 });
  fireEvent.press(screen.getByLabelText("Replay sentence audio"));
  await act(async () => {});
  expect(azureSpeechService.speak).toHaveBeenCalledTimes(2);
});

it.each([false, true])("does not autoplay a wrong answer (sentence audio enabled=%s)", async (enableSentenceAudio) => {
  const screen = renderQuestion({ enableSentenceAudio });
  fireEvent.press(screen.getByText("犬"));
  await act(async () => {});
  expect(azureSpeechService.speak).not.toHaveBeenCalled();
});

it("respects disabled sentence audio after a correct answer", async () => {
  const screen = renderQuestion();
  fireEvent.press(screen.getByText("猫"));
  await act(async () => {});
  expect(azureSpeechService.speak).not.toHaveBeenCalled();
  expect(screen.queryByLabelText("Replay sentence audio")).toBeNull();
});

it("waits for correct-answer audio to finish before advancing automatically", async () => {
  let finishAudio!: () => void;
  jest.mocked(azureSpeechService.speak).mockImplementation((_text, onStart, onEnd) => new Promise(resolve => {
    onStart?.();
    finishAudio = () => { onEnd?.(); resolve(); };
  }));
  const screen = renderQuestion({ enableSentenceAudio: true, stopAfterAnswer: false });
  fireEvent.press(screen.getByText("猫"));
  await act(async () => {});
  act(() => jest.advanceTimersByTime(1500));
  expect(screen.onAnswer).not.toHaveBeenCalled();
  await act(async () => finishAudio());
  act(() => jest.advanceTimersByTime(1));
  expect(screen.onAnswer).toHaveBeenCalledTimes(1);
});

it("advances after Stop even if sentence playback never settles, ignoring its late completion", async () => {
  let finishAudio!: () => void;
  jest.mocked(azureSpeechService.speak).mockImplementation((_text, _onStart, onEnd) => new Promise(resolve => {
    finishAudio = () => { onEnd?.(); resolve(); };
  }));
  const screen = renderQuestion({ enableSentenceAudio: true, stopAfterAnswer: false });
  fireEvent.press(screen.getByText("猫"));
  await act(async () => {});
  fireEvent.press(screen.getByLabelText("Stop sentence audio"));
  await act(async () => {});
  act(() => jest.advanceTimersByTime(60000));
  expect(screen.onAnswer).toHaveBeenCalledTimes(1);
  expect(screen.onAnswer).toHaveBeenCalledWith(true, "猫");
  await act(async () => finishAudio());
  act(() => jest.advanceTimersByTime(60000));
  expect(screen.onAnswer).toHaveBeenCalledTimes(1);
});

it("ignores late audio completion after a different question opens", async () => {
  let finishAudio!: () => void;
  jest.mocked(azureSpeechService.speak).mockImplementation((_text, onStart, onEnd) => new Promise(resolve => {
    onStart?.();
    finishAudio = () => { onEnd?.(); resolve(); };
  }));
  const screen = renderQuestion({ enableSentenceAudio: true, stopAfterAnswer: false });
  fireEvent.press(screen.getByText("猫"));
  await act(async () => {});
  screen.rerender(<ContextSentenceQuestionScreen {...screen.props} question={{ ...question, id: 2 }} />);
  await act(async () => finishAudio());
  act(() => jest.advanceTimersByTime(1500));
  expect(screen.onAnswer).not.toHaveBeenCalled();
  expect(screen.getByLabelText("Play sentence audio")).toBeTruthy();
});

it.each(["finish", "stop"])("waits for a requested replay after Stop during answer feedback (replay ends by %s)", async (replayEnd) => {
  const finishAudio: (() => void)[] = [];
  jest.mocked(azureSpeechService.speak).mockImplementation((_text, onStart, onEnd) => new Promise(resolve => {
    onStart?.();
    finishAudio.push(() => { onEnd?.(); resolve(); });
  }));
  const screen = renderQuestion({ enableSentenceAudio: true, stopAfterAnswer: false });
  fireEvent.press(screen.getByText("猫"));
  await act(async () => {});
  act(() => jest.advanceTimersByTime(100));
  fireEvent.press(screen.getByLabelText("Stop sentence audio"));
  await act(async () => {});
  fireEvent.press(screen.getByLabelText("Replay sentence audio"));
  await act(async () => {});
  expect(finishAudio).toHaveLength(2);

  await act(async () => finishAudio[0]());
  act(() => jest.advanceTimersByTime(1500));
  expect(screen.onAnswer).not.toHaveBeenCalled();
  if (replayEnd === "stop") {
    fireEvent.press(screen.getByLabelText("Stop sentence audio"));
    await act(async () => {});
  } else {
    await act(async () => finishAudio[1]());
  }
  act(() => jest.advanceTimersByTime(1));
  expect(screen.onAnswer).toHaveBeenCalledTimes(1);
  expect(screen.onAnswer).toHaveBeenCalledWith(true, "猫");
  await act(async () => finishAudio[1]());
  act(() => jest.advanceTimersByTime(1500));
  expect(screen.onAnswer).toHaveBeenCalledTimes(1);
});

it("cancels a queued answer when the screen closes", async () => {
  const screen = renderQuestion({ stopAfterAnswer: false });
  fireEvent.press(screen.getByText("猫"));
  screen.unmount();
  await act(async () => jest.advanceTimersByTime(1500));
  expect(screen.onAnswer).not.toHaveBeenCalled();
});

it("keeps the result usable when sentence playback fails", async () => {
  jest.mocked(azureSpeechService.speak).mockRejectedValueOnce(new Error("Audio unavailable"));
  const screen = renderQuestion({ enableSentenceAudio: true });
  fireEvent.press(screen.getByText("猫"));
  await act(async () => {});
  expect(screen.getByLabelText("Replay sentence audio")).toBeTruthy();
  const next = screen.getByText("Next Question");
  act(() => { fireEvent.press(next); fireEvent.press(next); });
  expect(screen.onAnswer).toHaveBeenCalledTimes(1);
});

it("allows a typed answer to be edited after feedback", async () => {
  const screen = renderQuestion({ solutionMode: "writing", enableSentenceAudio: true });
  const input = screen.UNSAFE_getByType(KanaInput);
  fireEvent(input, "kanaChange", "いぬ");
  fireEvent(input, "submitEditing");
  fireEvent(input, "kanaChange", "ねこ");
  fireEvent(input, "submitEditing");
  await act(async () => {});
  expect(azureSpeechService.speak).toHaveBeenCalledTimes(1);
  fireEvent(input, "submitEditing");
  expect(screen.onAnswer).toHaveBeenCalledWith(true, "ねこ");
});

it.each(["translated", "disabled", "stale"] as const)("shows matching package sentences without changing Japanese answer choices (%s)", async mode => {
  const packet = parseTranslationPackage(translationData)!;
  const entry = packet.subjects["2761"];
  await packageManager.hydrate();
  packageManager.state.setState({ packet, hydrated: true });
  useLearningContentStore.setState({ enabled: mode !== "disabled" });
  const source = entry.examples[0].source;
  const original = mode === "stale" ? source.en + " changed" : source.en;
  const practiceQuestion = { ...question, vocab: { id: 2761, object: entry.source.type, data: {
    characters: entry.source.word,
    meanings: entry.source.meaningsEn.map((meaning, index) => ({ meaning, primary: index === 0 })),
    readings: entry.source.readingsJa.map(reading => ({ reading, primary: true })),
  } } as ContextSentenceQuestion["vocab"], sentence: source.ja, translation: original,
    kanjiChoices: [{ vocabId: 2761, kanji: entry.source.word, isCorrect: true }],
  };
  const screen = renderQuestion({ question: practiceQuestion, hideTranslationUntilTap: false });
  try {
    await act(async () => {});
    expect(screen.getByText(mode === "translated" ? entry.examples[0].translation : original)).toBeTruthy();
    fireEvent.press(screen.getByText(entry.source.word));
    fireEvent.press(screen.getByText("Next Question"));
    expect(screen.onAnswer).toHaveBeenCalledWith(true, entry.source.word);
  } finally {
    screen.unmount();
    packageManager.state.setState({ packet: null });
    useLearningContentStore.setState({ enabled: false });
  }
});
it("fits sentence choices to the measured grid after folding while retaining the pending answer", async () => {
  const originalWindow = Dimensions.get("window");
  const screen = renderQuestion();
  fireEvent.press(screen.getByText("犬"));
  try {
    for (const [width, height, gridWidth] of [[951, 669, 815], [466, 678, 410], [669, 951, 613], [951, 669, 815]]) {
      act(() => Dimensions.set({ window: { ...originalWindow, width, height } }));
      fireEvent(screen.getByTestId("multiple-choice-keyboard"), "layout", {
        nativeEvent: { layout: { x: 0, y: 0, width: gridWidth, height: 160 } },
      });
      const choices = screen.UNSAFE_getAllByType(TouchableOpacity).filter((node) =>
        question.kanjiChoices.some((choice) => node.props.accessibilityLabel === choice.kanji),
      );
      expect(choices).toHaveLength(4);
      expect(StyleSheet.flatten(choices[0].props.style).width * 2 + 10).toBeCloseTo(gridWidth);
      expect(StyleSheet.flatten(choices[1].props.style).borderColor).toBe("#f44336");
      expect(screen.onAnswer).not.toHaveBeenCalled();
    }
    fireEvent.press(screen.getByText("Next Question"));
    expect(screen.onAnswer).toHaveBeenCalledTimes(1);
    expect(screen.onAnswer).toHaveBeenCalledWith(false, "犬");
  } finally {
    screen.unmount();
    act(() => Dimensions.set({ window: originalWindow }));
  }
});

it("keeps an unsubmitted sentence answer and its mounted input through display changes", async () => {
  const originalWindow = Dimensions.get("window");
  const screen = renderQuestion({ solutionMode: "writing" });
  const input = screen.UNSAFE_getByType(KanaInput);
  fireEvent(input, "kanaChange", "猫");
  try {
    for (const [width, height] of [[951, 669], [466, 678], [669, 951], [951, 669]]) {
      act(() => Dimensions.set({ window: { ...originalWindow, width, height } }));
      expect(screen.UNSAFE_getByType(KanaInput)).toBe(input);
      expect(screen.onAnswer).not.toHaveBeenCalled();
    }
    fireEvent(input, "submitEditing");
    expect(screen.onAnswer).not.toHaveBeenCalled();
    fireEvent(input, "submitEditing");
    expect(screen.onAnswer).toHaveBeenCalledTimes(1);
    expect(screen.onAnswer).toHaveBeenCalledWith(true, "猫");
  } finally {
    screen.unmount();
    act(() => Dimensions.set({ window: originalWindow }));
  }
});

it("keeps the previous-answer chip below the header after the window changes", () => {
  const originalWindow = Dimensions.get("window");
  jest.mocked(Animated.timing).mockImplementation((value, config) => {
    if (value instanceof Animated.Value && typeof config.toValue === "number") {
      value.setValue(config.toValue);
    }
    return { start: jest.fn(), stop: jest.fn(), reset: jest.fn() };
  });
  const screen = renderQuestion({ stopAfterAnswer: false });
  fireEvent.press(screen.getByText("猫"));
  try {
    for (const [width, height] of [[951, 669], [466, 678], [669, 951]]) {
      act(() => Dimensions.set({ window: { ...originalWindow, width, height } }));
      const chip = screen.UNSAFE_getAllByType(Animated.View).find((node) =>
        StyleSheet.flatten(node.props.style)?.zIndex === 35,
      )!;
      const style = StyleSheet.flatten(chip.props.style);
      expect(style.left + style.transform[0].translateX.__getValue()).toBe(0);
      expect(style.top + style.transform[1].translateY.__getValue()).toBe(140);
      expect(screen.onAnswer).not.toHaveBeenCalled();
    }
  } finally {
    screen.unmount();
    act(() => Dimensions.set({ window: originalWindow }));
  }
});

it("measures iOS context writing keyboard overlap from the screen, including the score header", async () => {
  const screen = renderQuestion({ solutionMode: "writing", extraStudyComplete: false });
  await act(async () => {});
  const pane = screen.UNSAFE_getByType(KeyboardAvoidingView);
  expect(pane.props.behavior).toBe("padding");
  let parent = pane.parent;
  while (parent && typeof parent.type !== "string") parent = parent.parent;
  expect(parent?.type).toBe("SafeAreaView");
  expect(within(pane).UNSAFE_getByType(KanaInput)).toBeTruthy();
});

it("lifts writing input wrapper once on Android edge-to-edge without double-lifting on adjustResize", () => {
  const originalOS = Platform.OS;
  const listeners: Record<string, ((event: { endCoordinates?: { height?: number } }) => void)[]> = {};
  const addListenerSpy = jest
    .spyOn(Keyboard, "addListener")
    .mockImplementation((eventName: string, handler: any) => {
      (listeners[eventName] ??= []).push(handler);
      return { remove: jest.fn() } as any;
    });
  Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
  let screen: ReturnType<typeof renderQuestion> | null = null;
  try {
    screen = renderQuestion({ solutionMode: "writing" });
    const kav = screen.UNSAFE_getByType(KeyboardAvoidingView);
    expect(kav.props.behavior).toBeUndefined();

    const rootSafeArea = screen.UNSAFE_getAllByType("SafeAreaView" as any)[0];
    fireEvent(rootSafeArea, "layout", { nativeEvent: { layout: { width: 427, height: 952 } } });

    act(() => {
      for (const cb of listeners.keyboardDidShow ?? []) {
        cb({ endCoordinates: { height: 312 } });
      }
    });
    const findWritingWrapper = () =>
      screen!.UNSAFE_getAllByType(View).find(
        (v) => StyleSheet.flatten(v.props.style)?.paddingBottom === 328,
      );
    expect(findWritingWrapper()).toBeDefined();

    // Older adjustResize Android shrinks the layout by 312 -> zero double-lift
    fireEvent(rootSafeArea, "layout", { nativeEvent: { layout: { width: 427, height: 640 } } });
    expect(findWritingWrapper()).toBeUndefined();
  } finally {
    screen?.unmount();
    Object.defineProperty(Platform, "OS", { value: originalOS, configurable: true });
    addListenerSpy.mockRestore();
  }
});
