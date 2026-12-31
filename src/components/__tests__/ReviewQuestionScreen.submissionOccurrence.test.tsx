import { act, cleanupAsync, fireEvent, render, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { ExpoSpeechRecognitionModule } from "expo-speech-recognition";
import React from "react";
import { Alert, AppState, BackHandler, Dimensions, Keyboard, Modal, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import ReviewQuestionScreen from "../ReviewQuestionScreen";
import ReviewKeyboardAvoidingView from "../ReviewKeyboardAvoidingView";
import ReviewPromptCharacters from "../ReviewPromptCharacters";
import { Audio } from "../../utils/expoAvCompat";
import { getStudyMaterials, updateStudyMaterial } from "../../utils/api";
import { buildReviewQuestionQueue } from "../../utils/reviewOrdering";
import { resolveReviewOverlayTopAnchor } from "../../utils/safe-area";
import { setSystemOcclusionOverrideForTesting, type SystemOcclusionSnapshot } from "../../utils/system-occlusion";

let mockFlushedNoteText: string | undefined;
const mockEditorFlush = jest.fn((value?: string) =>
  Promise.resolve(mockFlushedNoteText ?? value ?? ""),
);
const mockAlert = jest.spyOn(Alert, "alert");
const mockAppStateListener = jest.spyOn(AppState, "addEventListener");

function respondToDiscardAlert(action: "Keep editing" | "Discard") {
  const buttons = mockAlert.mock.calls.at(-1)?.[2];
  act(() => buttons?.find((button) => button.text === action)?.onPress?.());
}

const mockGetSubjectById = jest.fn<Promise<unknown>, [number]>(
  async () => null,
);
const mockRenderedDetailSubjects: number[] = [];
let mockReviewSynonymsChange: ((edited: string[], original: string[]) => Promise<void>) | undefined;
const mockGetAllSubjects = jest.fn(async (): Promise<unknown[]> => []);
const mockGetAssignments = jest.fn<Promise<unknown[] | null>, [{ ignoreTTL: boolean }]>(async () => []);
const mockSpeechListeners = new Map<string, (event: unknown) => void>();
let mockUseRealKanaInput = false;
let mockVoicePermissionsGranted = false;
let mockScreenFocused = true;
let mockReviewSafeAreaInsets = { top: 59, right: 0, bottom: 34, left: 0 };
const mockNativeKeyboardHeight = mockCreateSharedValue(0);
const mockNativeKeyboardState = mockCreateSharedValue(4);
const mockLegacyKeyboardHeight = { value: 0 };
const mockLegacyKeyboardState = { value: 0 };
let mockReviewNativeFrame: { pageY: number; height: number } | null = null;
const mockUseAnimatedKeyboard = jest.fn(() => ({
  height: mockLegacyKeyboardHeight,
  state: mockLegacyKeyboardState,
}));
const mockUseReviewKeyboard = jest.fn(() => ({
  height: mockNativeKeyboardHeight,
  state: mockNativeKeyboardState,
}));
const mockWithTiming = jest.fn(
  (
    value: unknown,
    _config?: object,
    callback?: (finished: boolean) => void,
  ) => {
    callback?.(true);
    return value;
  },
);
let mockAnimatedStyleObserver: (() => void) | undefined;

function mockCreateSharedValue(initialValue: unknown) {
  let value = initialValue;
  const observers = new Set<() => void>();
  const shared: { value: unknown; get: () => unknown; set: (next: unknown) => void } = {
    get value() {
      if (mockAnimatedStyleObserver) observers.add(mockAnimatedStyleObserver);
      return value;
    },
    set value(next: unknown) {
      value = next;
      for (const observer of observers) observer();
    },
    get: () => shared.value,
    set: (next) => {
      shared.value = typeof next === "function" ? next(shared.value) : next;
    },
  };
  return shared;
}

let mockAdaptiveDuoReviewLayoutFlag = true;
jest.mock("../../hooks/useFeatureFlags", () => ({
  useFeatureFlag: (flagKey: string) =>
    flagKey === "adaptive_duo_review_layout" ? mockAdaptiveDuoReviewLayoutFlag : true,
}));

jest.mock("../../contexts/ReviewKeyboardContext", () => ({
  useReviewKeyboard: () => mockUseReviewKeyboard(),
}));

jest.mock("../../utils/navigation-focus", () => ({
  useOptionalScreenIsFocused: () => mockScreenFocused,
}));

jest.mock("../../utils/cache", () => ({
  getSubjectById: (id: number) => mockGetSubjectById(id),
  getAllSubjects: () => mockGetAllSubjects(),
  clearStudyMaterialsCache: jest.fn(async () => {}),
}));

jest.mock("../../utils/api", () => ({
  getStudyMaterials: jest.fn(async () => ({ data: [] })),
  createStudyMaterial: jest.fn(),
  updateStudyMaterial: jest.fn(),
}));

jest.mock("../../utils/permanentStorage", () => ({
  getAssignmentsFromPermanentStorage: (options: { ignoreTTL: boolean }) => mockGetAssignments(options),
}));

const mockAuthState: { apiToken: string | null; userData: { username: string } | null } = {
  apiToken: null,
  userData: { username: "Portego" },
};

const mockSettings = {
  appTextSizeScale: 1,
  reviewMultipleChoiceEnabled: false,
  allowMarkingCorrectAnswersWrong: false,
  hideReviewWrapUpButton: false,
  reviewAnswerRevealScale: 1,
  reviewCorrectionButtonScale: 1,
  setReviewMultipleChoiceEnabled: jest.fn(),
  ankiCardMode: false,
  ankiReadingAbovePrompt: false,
  ankiGroupQuestions: false,
  ankiAskIncorrectPart: false,
  ankiCardModeScope: "both",
  ankiHideAnswerCompletely: false,
  ankiButtonlessMode: false,
  ankiShowReplayAudioButton: false,
  ankiKeyboardShortcuts: true,
  ankiShowOtherAcceptedAnswersAndUserSynonyms: false,
  ankiShowWaniKaniGrammarTags: false,
  ankiShowKanjiComposition: false,
  ankiShowPitchAccentNumbers: false,
  ankiShowPitchAccentGraph: false,
  autoplayVocabularyAudio: false,
  vocabularyAudioVoice: "female",
  allowSkippingReviews: false,
  disableAutoProgressOnWrong: false,
  disableAutoProgressOnCloseAnswer: false,
  disableAutoProgressOnCorrect: false,
  acceptUserSynonymsAsAnswers: false,
  showAddSynonymButton: false,
  acceptAnyKanjiOnyomiReading: false,
  showOnyomiInKatakana: false,
  jitaiEnabled: false,
  jitaiCycleAllFonts: false,
  jitaiMatchContextSentenceFont: false,
  jitaiSelectedFontIds: [] as string[],
  autoSwitchKeyboard: false,
  voiceReviewAnswersEnabled: false,
  reviewIncorrectKeyboardShortcuts: undefined,
  reviewCorrectKeyboardShortcuts: undefined,
  showAnswerStopSubjectDetails: false,
  showDetailsOnWrongAnswer: false,
  showReviewItemLevelAndSrsStage: false,
  showJLPTLevel: false,
  reviewAnimatePreviousQuestion: false,
  reviewSearchButtonEnabled: false,
  reviewLeftHandedMode: false,
  reviewCharacterFontScale: 1,
  reviewAutoShrinkPrompt: false,
  reviewInputFontScale: 1,
  srsProgressionCardDisplayMode: "never",
  visuallySimilarKanjiSource: "wanikani",
};
const defaultSettings = { ...mockSettings };
const mockReadReviewSettings = jest.fn(() => mockSettings);

jest.mock("@expo/vector-icons", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { Text } =
    jest.requireActual<typeof import("react-native")>("react-native");

  return {
    Ionicons: ({ name }: { name: string }) =>
      React.createElement(Text, null, name),
  };
});

jest.mock("expo-blur", () => {
  const { View } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return { BlurView: View };
});

jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => mockReviewSafeAreaInsets,
}));

jest.mock("expo-router", () => {
  return {
    router: { push: jest.fn() },
    useFocusEffect: jest.fn(),
  };
});

jest.mock("expo-status-bar", () => ({ StatusBar: () => null }));

jest.mock("expo-speech-recognition", () => ({
  ExpoSpeechRecognitionModule: {
    isRecognitionAvailable: jest.fn(() => true),
    supportsOnDeviceRecognition: jest.fn(() => false),
    getPermissionsAsync: jest.fn(async () => ({ granted: mockVoicePermissionsGranted })),
    requestPermissionsAsync: jest.fn(async () => ({ granted: false })),
    start: jest.fn(),
    stop: jest.fn(),
    abort: jest.fn(),
  },
  useSpeechRecognitionEvent: (name: string, listener: (event: unknown) => void) => {
    mockSpeechListeners.set(name, listener);
  },
}));

jest.mock("../../utils/expoAvCompat", () => ({
  Audio: {
    Sound: { createAsync: jest.fn() },
  },
}));
jest.mock("../../features/custom-srs/audio-cache", () => ({
  resolveCustomVocabularyAudioForPlayback: jest.fn(async () => "file:///custom-audio.mp3"),
}));

jest.mock("react-native-reanimated", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { View, ScrollView } =
    jest.requireActual<typeof import("react-native")>("react-native");
  const transition = {
    duration: () => transition,
    easing: () => transition,
  };

  return {
    __esModule: true,
    default: { View, ScrollView },
    Easing: {
      cubic: "cubic",
      ease: "ease",
      in: () => undefined,
      out: () => undefined,
    },
    FadeOut: transition,
    LinearTransition: transition,
    SlideInDown: transition,
    SlideOutDown: transition,
    interpolate: (
      value: number,
      inputRange: number[],
      outputRange: number[],
    ) => {
      const index = value >= inputRange[inputRange.length - 1] ? -1 : 0;
      return outputRange.at(index) ?? outputRange[0];
    },
    useAnimatedStyle: (factory: () => object) => {
      const style = React.useRef({});
      const update = () => {
        const previousObserver = mockAnimatedStyleObserver;
        mockAnimatedStyleObserver = update;
        try {
          Object.assign(style.current, factory());
        } finally {
          mockAnimatedStyleObserver = previousObserver;
        }
      };
      update();
      return style.current;
    },
    useAnimatedKeyboard: () => mockUseAnimatedKeyboard(),
    useAnimatedRef: () => React.useRef(null),
    measure: () => mockReviewNativeFrame,
    KeyboardState: { UNKNOWN: 0, OPENING: 1, OPEN: 2, CLOSING: 3, CLOSED: 4 },
    useReducedMotion: () => false,
    cancelAnimation: jest.fn(),
    useSharedValue: (value: unknown) => React.useRef(mockCreateSharedValue(value)).current,
    withDelay: (_delay: number, value: unknown) => value,
    withSequence: (...values: unknown[]) => values.at(-1),
    withRepeat: (value: unknown) => value,
    withTiming: (
      value: unknown,
      config?: object,
      callback?: (finished: boolean) => void,
    ) => mockWithTiming(value, config, callback),
  };
});

jest.mock("react-native-worklets", () => ({
  scheduleOnRN: (callback: (...args: unknown[]) => void, ...args: unknown[]) =>
    callback(...args),
}));

jest.mock("react-native-svg", () => {
  const { View } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return { __esModule: true, default: View, Path: View, SvgXml: View };
});

jest.mock("../../utils/haptics", () => ({
  ImpactFeedbackStyle: { Light: "light" },
  NotificationFeedbackType: {
    Error: "error",
    Success: "success",
    Warning: "warning",
  },
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
}));

jest.mock("../../utils/radicalSvg", () => ({
  pickBestImage: jest.fn(() => null),
  useRemoteSvg: jest.fn(() => null),
}));

jest.mock("../../utils/store", () => ({
  useAuthStore: () => mockAuthState,
  useSettingsStore: () => mockReadReviewSettings(),
}));

jest.mock("../../utils/subjectColors", () => ({
  getReadableTextColor: () => "#ffffff",
  getSubjectTypeColor: jest.fn(() => "#0066cc"),
}));

jest.mock("../../utils/theme", () => ({
  useTheme: () => ({
    theme: {
      backgroundColor: "#ffffff",
      border: "#dddddd",
      cardBackground: "#ffffff",
      error: "#cc0000",
      isDark: false,
      primary: "#0066cc",
      secondary: "#0066cc",
      textColor: "#111111",
      textLight: "#888888",
      textSecondary: "#666666",
    },
  }),
}));

jest.mock("../KanjiDetails", () => {
  const { View } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return { __esModule: true, default: View };
});

jest.mock("../RadicalDetails", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { TouchableOpacity, Text } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return {
    __esModule: true,
    default: ({ radical }: { radical: { onEditNote?: () => void } }) => (
      <TouchableOpacity onPress={radical.onEditNote}>
        <Text>Edit meaning note</Text>
      </TouchableOpacity>
    ),
  };
});

jest.mock("../formatted-note", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { TextInput, TouchableOpacity, Text } =
    jest.requireActual<typeof import("react-native")>("react-native");
  const Editor = React.forwardRef<
    { closeLinkPicker: () => boolean; flush: () => Promise<string> },
    React.ComponentProps<typeof TextInput>
  >((props, ref) => {
    const [pickerOpen, setPickerOpen] = React.useState(false);
    React.useImperativeHandle(ref, () => ({
      flush: () => mockEditorFlush(props.value),
      closeLinkPicker: () => {
        if (!pickerOpen) return false;
        setPickerOpen(false);
        return true;
      },
    }));
    return (
      <>
        <TextInput {...props} />
        <TouchableOpacity onPress={() => setPickerOpen(true)}>
          <Text>Insert subject link</Text>
        </TouchableOpacity>
        {pickerOpen && <Text>Subject link picker</Text>}
      </>
    );
  });
  Editor.displayName = "MockNoteEditor";
  return { FormattedNoteEditor: Editor, FormattedNoteText: () => null };
});

jest.mock("../VocabularyDetails", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { Text } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return {
    __esModule: true,
    default: (props: { vocabulary: { id: number }; onSynonymsChange: typeof mockReviewSynonymsChange }) => {
      mockReviewSynonymsChange = props.onSynonymsChange;
      mockRenderedDetailSubjects.push(props.vocabulary.id);
      return React.createElement(
        Text,
        { testID: "paused-vocabulary-details" },
        `Details for ${props.vocabulary.id}`,
      );
    },
  };
});

jest.mock("../SrsLevelIcon", () => {
  const { View } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return { __esModule: true, default: View };
});

jest.mock("../PitchAccentVisualization", () => {
  const { View } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return { __esModule: true, default: View };
});

jest.mock("../VocabularyFrequencyBadge", () => {
  const { View } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return { __esModule: true, default: View };
});

jest.mock("../TextToKanaInput", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { TextInput } =
    jest.requireActual<typeof import("react-native")>("react-native");
  const RealKanaInput =
    jest.requireActual<typeof import("../TextToKanaInput")>("../TextToKanaInput").default;

  const MockKanaInput = React.forwardRef(
    (
      props: React.ComponentProps<typeof RealKanaInput>,
      ref,
    ) => {
      const [value, setValue] = React.useState("");
      const latestValue = React.useRef("");

      React.useEffect(() => {
        latestValue.current = "";
        setValue("");
      }, [props.resetSignal]);

      React.useImperativeHandle(ref, () => ({
        clearInput: () => {
          latestValue.current = "";
          setValue("");
        },
        flushKana: () => latestValue.current,
      }));

      return (
        <TextInput
          testID="answer-input"
          style={props.style}
          value={value}
          onChangeText={(text) => {
            latestValue.current = text;
            setValue(text);
            props.onKanaChange?.(text);
          }}
          onSubmitEditing={props.onSubmitEditing}
        />
      );
    },
  );
  MockKanaInput.displayName = "MockKanaInput";
  const KanaInputHarness = React.forwardRef<
    React.ComponentRef<typeof RealKanaInput>,
    React.ComponentProps<typeof RealKanaInput>
  >((props, ref) =>
    mockUseRealKanaInput
      ? <RealKanaInput {...props} ref={ref} testID="answer-input" />
      : <MockKanaInput {...props} ref={ref} />,
  );
  KanaInputHarness.displayName = "KanaInputHarness";

  return { __esModule: true, default: KanaInputHarness };
});

const radicalItem = {
  id: 1,
  subject: {
    id: 1,
    object: "radical" as const,
    data: {
      characters: "一",
      meanings: [{ meaning: "ground", primary: true, accepted_answer: true }],
    },
  },
};

function renderQuestion(options?: {
  onAnswer?: jest.Mock;
  onSkip?: jest.Mock;
}) {
  return render(
    <ReviewQuestionScreen
      item={radicalItem}
      questionType="meaning"
      onAnswer={options?.onAnswer ?? jest.fn()}
      onSkip={options?.onSkip}
      showHeader={false}
      showBackgroundColor={false}
      totalItems={1}
      currentItem={0}
      completedCount={0}
      correctAnswersCount={0}
      isLessonFlow
    />,
  );
}

async function renderReviewNote() {
  mockSettings.disableAutoProgressOnCorrect = true;
  mockSettings.showAnswerStopSubjectDetails = true;
  const screen = renderQuestion();
  fireEvent(screen.getByTestId("answer-input"), "submitEditing", {
    nativeEvent: { text: "ground" },
  });
  await waitFor(() => expect(screen.getByText("Edit meaning note")).toBeTruthy());
  fireEvent.press(screen.getByText("Edit meaning note"));
  return screen;
}

function getSubmitButton(screen: ReturnType<typeof render>) {
  return screen.UNSAFE_getAllByType(TouchableOpacity).find(
    (button) => ["arrow-forward", "chevron-forward"].includes(button.props.children?.props?.name),
  )!;
}

describe("ReviewQuestionScreen question occurrences", () => {
  describe("shortcut timing", () => {
    let elapsed: number;
    let clock: jest.SpyInstance;

    beforeEach(() => {
      // Rendering the revealed card can take longer than the repeat guard on CI.
      // Control the key timestamps without changing React's scheduler or timers.
      elapsed = 0;
      const start = Date.now();
      clock = jest.spyOn(Date, "now").mockImplementation(() => start + elapsed);
    });

    afterEach(() => {
      clock.mockRestore();
    });

    describe("Mac hardware keyboard", () => {
      let platform: jest.SpyInstance;

      beforeEach(() => {
        platform = jest.spyOn(Platform, "constants", "get").mockReturnValue({
          ...Platform.constants, interfaceIdiom: "mac",
        } as typeof Platform.constants);
      });

      afterEach(() => platform.mockRestore());

      it.each(["x", "a", "c", "d", "s"])(
        "handles %s after Return without a key-up event",
        async (key) => {
          mockUseRealKanaInput = true;
          mockSettings.disableAutoProgressOnWrong = true;
          mockSettings.allowSkippingReviews = true;
          mockSettings.showAddSynonymButton = true;
          mockAuthState.apiToken = "fixture-token";
          const material = { id: 77, data: { subject_id: radicalItem.subject.id, meaning_synonyms: [] } };
          jest.mocked(getStudyMaterials).mockResolvedValue({ data: [material] });
          jest.mocked(updateStudyMaterial).mockResolvedValue({
            ...material, data: { ...material.data, meaning_synonyms: ["wrong"] },
          });
          const onAnswer = jest.fn();
          const onSkip = jest.fn();
          const screen = renderQuestion({ onAnswer, onSkip });
          const input = screen.getByTestId("answer-input");
          fireEvent.changeText(input, "wrong");
          fireEvent(input, "submitEditing", { nativeEvent: { text: "wrong" } });
          const keyboard = await screen.findByTestId("review-shortcuts");
          elapsed = 150;
          fireEvent(keyboard, "keyDownPress", { nativeEvent: { unicodeChar: "x", hasNoModifiers: false } });
          expect(onAnswer).not.toHaveBeenCalled();
          fireEvent(keyboard, "keyDownPress", { nativeEvent: { unicodeChar: key, hasNoModifiers: true } });

          if (key === "a") {
            expect(onSkip).toHaveBeenCalledWith(radicalItem, "meaning");
          } else if (key === "d") {
            expect(router.push).toHaveBeenCalledWith(expect.objectContaining({ pathname: "/subject/[id]" }));
          } else if (key === "s") {
            await waitFor(() => expect(updateStudyMaterial).toHaveBeenCalledWith("fixture-token", 77, {
              meaning_synonyms: ["wrong"],
            }));
          } else {
            expect(onAnswer).toHaveBeenCalledWith(radicalItem, "meaning", key === "c", key === "x", false);
          }
        },
      );

      it("does not grade on Space release when the Mac reports the iPad idiom", () => {
        platform.mockReturnValue({ ...Platform.constants, interfaceIdiom: "pad" });
        mockSettings.ankiCardMode = true;
        const onAnswer = jest.fn();
        const screen = renderQuestion({ onAnswer });
        const keyboard = screen.getByTestId("review-shortcuts");
        const space = { nativeEvent: { unicodeChar: " ", hasNoModifiers: true } };
        fireEvent(keyboard, "keyDownPress", space);
        expect(screen.getByLabelText("Correct")).toBeTruthy();
        elapsed = 500;
        fireEvent(keyboard, "keyUpPress", space);
        expect(onAnswer).not.toHaveBeenCalled();
      });
    });

    it.each([["x", false], ["c", true]] as const)(
      "grades with physical shortcut %s immediately after pausing on a wrong answer",
      async (key, correct) => {
        mockSettings.disableAutoProgressOnWrong = true;
        const onAnswer = jest.fn();
        const screen = renderQuestion({ onAnswer });
        fireEvent(screen.getByTestId("answer-input"), "submitEditing", { nativeEvent: { text: "wrong" } });
        await screen.findByText("Mark Correct");
        const keyboard = screen.getByTestId("review-shortcuts");
        elapsed = 150;
        fireEvent(keyboard, "keyUpPress", { nativeEvent: { unicodeChar: key, hasNoModifiers: true } });
        expect(onAnswer).toHaveBeenCalledWith(radicalItem, "meaning", correct, !correct, false);
        expect(screen.queryByTestId("review-shortcuts")).toBeNull();
      },
    );

    it.each([["x", false], ["c", true]] as const)(
      "grades with physical shortcut %s immediately after Space reveals an Anki card",
      async (key, correct) => {
        mockSettings.ankiCardMode = true;
        const onAnswer = jest.fn();
        const screen = renderQuestion({ onAnswer });
        const keyboard = screen.getByTestId("review-shortcuts");
        const space = { nativeEvent: { unicodeChar: " ", hasNoModifiers: true } };
        fireEvent(keyboard, "keyUpPress", space);
        elapsed = 100;
        fireEvent(keyboard, "keyUpPress", space);
        expect(onAnswer).not.toHaveBeenCalled();
        expect(screen.getByLabelText("Correct")).toBeTruthy();
        elapsed = 150;
        fireEvent(keyboard, "keyUpPress", { nativeEvent: { unicodeChar: key, hasNoModifiers: true } });
        await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(radicalItem, "meaning", correct, false, false));
      },
    );

    it("ignores the Return that submitted the answer but accepts a remapped grade", async () => {
      mockSettings.disableAutoProgressOnWrong = true;
      Object.assign(mockSettings, { reviewIncorrectKeyboardShortcuts: { markIncorrect: "Enter", markCorrect: "2" } });
      const onAnswer = jest.fn();
      const screen = renderQuestion({ onAnswer });
      fireEvent(screen.getByTestId("answer-input"), "submitEditing", { nativeEvent: { text: "wrong" } });
      const keyboard = await screen.findByTestId("review-shortcuts");
      elapsed = 100;
      fireEvent(keyboard, "keyUpPress", { nativeEvent: { unicodeChar: "\r", hasNoModifiers: true } });
      expect(onAnswer).not.toHaveBeenCalled();
      fireEvent(keyboard, "keyUpPress", { nativeEvent: { unicodeChar: "", keyCode: 31, hasNoModifiers: true } });
      expect(onAnswer).toHaveBeenCalledWith(radicalItem, "meaning", true, false, false);
    });

    it("accepts Space again after the reveal guard expires", () => {
      mockSettings.ankiCardMode = true;
      const onAnswer = jest.fn();
      const screen = renderQuestion({ onAnswer });
      const keyboard = screen.getByTestId("review-shortcuts");
      const space = { nativeEvent: { unicodeChar: " ", hasNoModifiers: true } };
      fireEvent(keyboard, "keyUpPress", space);
      elapsed = 219;
      fireEvent(keyboard, "keyUpPress", space);
      expect(onAnswer).not.toHaveBeenCalled();
      elapsed = 220;
      fireEvent(keyboard, "keyUpPress", space);
      expect(onAnswer).toHaveBeenCalledTimes(1);
      expect(onAnswer).toHaveBeenCalledWith(radicalItem, "meaning", true, false, false);
    });
  });

  it("only captures physical shortcuts in active reviews and honors the Anki switch", () => {
    const screen = renderQuestion();
    expect(screen.queryByTestId("review-shortcuts")).toBeNull();
    mockSettings.ankiCardMode = true;
    mockSettings.ankiKeyboardShortcuts = false;
    const props = { item: radicalItem, questionType: "meaning" as const, onAnswer: jest.fn() };
    screen.rerender(<ReviewQuestionScreen {...props} />);
    expect(screen.queryByTestId("review-shortcuts")).toBeNull();
    mockSettings.ankiKeyboardShortcuts = true;
    screen.rerender(<ReviewQuestionScreen {...props} reviewActive={false} />);
    expect(screen.queryByTestId("review-shortcuts")).toBeNull();
  });

  it("supports code-only iPad keys and ignores modified and unrevealed grades", async () => {
    mockSettings.ankiCardMode = true;
    const onAnswer = jest.fn();
    const screen = renderQuestion({ onAnswer });
    const keyboard = screen.getByTestId("review-shortcuts");
    const release = (keyCode: number, hasNoModifiers = true) =>
      fireEvent(keyboard, "keyUpPress", { nativeEvent: { keyCode, unicodeChar: "", hasNoModifiers } });
    release(27); // X before reveal
    release(44); // Space
    expect(screen.getByLabelText("Correct")).toBeTruthy();
    release(27, false);
    release(6); // C
    await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(radicalItem, "meaning", true, false, false));
    expect(onAnswer).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])("positions submit and voice controls for left-handed mode %s", async (leftHanded) => {
    mockSettings.reviewLeftHandedMode = leftHanded;
    mockSettings.voiceReviewAnswersEnabled = true;
    const screen = renderAudioQuestion();
    expect(StyleSheet.flatten(getSubmitButton(screen).props.style)).toMatchObject(
      leftHanded ? { left: 8, right: "auto" } : { right: 8 },
    );
    expect(StyleSheet.flatten(screen.getByLabelText("Start voice answers").props.style)).toMatchObject(
      leftHanded ? { left: "auto", right: 8 } : { left: 8 },
    );

    await startVoiceCapture(screen);
    expect(StyleSheet.flatten(screen.getByLabelText("Retry voice answer").props.style)).toMatchObject(
      leftHanded ? { left: "auto", right: 52 } : { left: 52 },
    );
    expect(StyleSheet.flatten(screen.getByTestId("answer-input").props.style)).toMatchObject(
      leftHanded ? { paddingLeft: 56, paddingRight: 100 } : { paddingLeft: 100, paddingRight: 56 },
    );
  });

  it.each([false, true])("keeps submit usable without voice in left-handed mode %s", async (leftHanded) => {
    mockSettings.reviewLeftHandedMode = leftHanded;
    const onAnswer = jest.fn();
    const screen = renderQuestion({ onAnswer });
    expect(screen.queryByLabelText("Start voice answers")).toBeNull();
    expect(StyleSheet.flatten(getSubmitButton(screen).props.style)).toMatchObject(
      leftHanded ? { left: 8, right: "auto" } : { right: 8 },
    );
    fireEvent.changeText(screen.getByTestId("answer-input"), "ground");
    fireEvent.press(getSubmitButton(screen));
    await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(radicalItem, "meaning", true, false, false));
  });

  it.each([false, true].flatMap((leftHanded) =>
    [false, true].flatMap((details) =>
      [false, true].map((close) => ({ leftHanded, details, close })),
    ),
  ))(
    "mirrors correction controls without changing grading ($leftHanded/$details/$close)",
    async ({ leftHanded, details, close }) => {
      mockSettings.reviewLeftHandedMode = leftHanded;
      mockSettings.showAnswerStopSubjectDetails = details;
      mockSettings.disableAutoProgressOnWrong = true;
      mockSettings.disableAutoProgressOnCloseAnswer = true;
      const onAnswer = jest.fn();
      const screen = renderQuestion({ onAnswer });
      fireEvent(screen.getByTestId("answer-input"), "submitEditing", { nativeEvent: { text: close ? "grounf" : "wrong" } });
      const correct = await screen.findByText("Mark Correct");
      const incorrect = screen.getByText(details ? "Mark Wrong" : "Mark Incorrect");
      let row = correct.parent!;
      while (!row.findAll((node: typeof incorrect) => node === incorrect).length) row = row.parent!;
      expect(StyleSheet.flatten(row.props.style).flexDirection).toBe(leftHanded && !details ? "row-reverse" : "row");
      if (details) {
        expect(within(row).getAllByText(/^Mark /)[0].props.children).toBe(leftHanded ? "Mark Correct" : "Mark Wrong");
      }
      fireEvent.press(correct);
      await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(radicalItem, "meaning", true, false, false));
    },
  );

  it.each([false, true].flatMap((leftHanded) => [false, true].map((skip) => ({ leftHanded, skip }))))(
    "mirrors Anki buttons without changing grading ($leftHanded/$skip)",
    async ({ leftHanded, skip }) => {
      mockSettings.reviewLeftHandedMode = leftHanded;
      mockSettings.ankiCardMode = true;
      mockSettings.allowSkippingReviews = skip;
      const onAnswer = jest.fn();
      const screen = renderQuestion({ onAnswer, onSkip: jest.fn() });
      fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
      const correct = screen.getByLabelText("Correct");
      const wrong = screen.getByLabelText("Wrong");
      let row = correct.parent!;
      while (!row.findAll((node: typeof wrong) => node === wrong).length) row = row.parent!;
      expect(StyleSheet.flatten(row.props.style).flexDirection).toBe(leftHanded ? "row-reverse" : "row");
      expect(Boolean(screen.queryByLabelText("Skip"))).toBe(skip);
      fireEvent.press(correct);
      await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(radicalItem, "meaning", true, false, false));
    },
  );

  it("updates extra-study text prompts without clearing a partially typed answer", () => {
    const colors = Object.assign(mockSettings, { reviewPromptTextColor: "#123456" });
    const props = { item: radicalItem, questionType: "meaning" as const, overridePromptText: "Extra study prompt", onAnswer: jest.fn(), isLessonFlow: true };
    const view = render(<ReviewQuestionScreen {...props} correctAnswersCount={0} />);
    fireEvent.changeText(view.getByTestId("answer-input"), "gro");
    expect(StyleSheet.flatten(view.getByText("Extra study prompt").props.style).color).toBe("#123456");
    colors.reviewPromptTextColor = "#abcdef";
    view.rerender(<ReviewQuestionScreen {...props} correctAnswersCount={1} />);
    expect(StyleSheet.flatten(view.getByText("Extra study prompt").props.style).color).toBe("#abcdef");
    expect(view.getByTestId("answer-input").props.value).toBe("gro");
    colors.reviewPromptTextColor = "";
  });
  it.each([
    [false, true, "ホウ"],
    [true, true, "ホウ"],
    [false, false, "ほう"],
    [true, false, "ほう"],
  ])("formats paused kanji answers (lesson: %s, Katakana Madness: %s)", async (isLessonFlow, enabled, expected) => {
    mockSettings.showOnyomiInKatakana = enabled;
    mockSettings.disableAutoProgressOnWrong = true;
    const item = {
      id: 999,
      subject: {
        id: 999,
        object: "kanji" as const,
        data: {
          characters: "方",
          meanings: [{ meaning: "Direction", primary: true, accepted_answer: true }],
          readings: [
            { reading: "ほう", type: "onyomi", primary: true, accepted_answer: true },
            { reading: "かた", type: "kunyomi", primary: false, accepted_answer: false },
          ],
        },
      },
    };
    const screen = render(<ReviewQuestionScreen item={item} questionType="reading" onAnswer={jest.fn()} isLessonFlow={isLessonFlow} />);
    fireEvent(screen.getByTestId("answer-input"), "submitEditing", { nativeEvent: { text: "け" } });
    await waitFor(() => expect(screen.getByText("Correct answer:")).toBeTruthy());
    expect(screen.getByText(expected)).toBeTruthy();
    expect(item.subject.data.readings[0].reading).toBe("ほう");
  });

  beforeEach(() => {
    mockAlert.mockClear();
    mockAppStateListener.mockClear();
    jest.mocked(router.push).mockClear();
    mockEditorFlush.mockClear();
    mockFlushedNoteText = undefined;
    jest.mocked(Audio.Sound.createAsync).mockReset();
    Object.assign(mockSettings, defaultSettings);
    mockReadReviewSettings.mockClear();
    mockSpeechListeners.clear();
    mockUseRealKanaInput = false;
    mockVoicePermissionsGranted = false;
    mockScreenFocused = true;
    jest.mocked(ExpoSpeechRecognitionModule.start).mockClear();
    jest.mocked(ExpoSpeechRecognitionModule.stop).mockClear();
    jest.mocked(ExpoSpeechRecognitionModule.abort).mockClear();
    mockAuthState.userData = { username: "Portego" };
    mockAuthState.apiToken = null;
    mockReviewSynonymsChange = undefined;
    jest.mocked(getStudyMaterials).mockReset().mockResolvedValue({ data: [] });
    jest.mocked(updateStudyMaterial).mockReset();
    mockGetSubjectById.mockReset();
    mockGetSubjectById.mockResolvedValue(null);
    mockRenderedDetailSubjects.length = 0;
    mockSettings.reviewMultipleChoiceEnabled = false;
    mockSettings.setReviewMultipleChoiceEnabled.mockReset();
    mockGetAllSubjects.mockReset();
    mockGetAllSubjects.mockResolvedValue([]);
    mockGetAssignments.mockReset();
    mockGetAssignments.mockResolvedValue([]);
    mockSettings.allowSkippingReviews = false;
    mockSettings.ankiCardMode = false;
    mockSettings.ankiReadingAbovePrompt = false;
    mockSettings.ankiAskIncorrectPart = false;
    mockSettings.ankiCardModeScope = "both";
    mockSettings.ankiHideAnswerCompletely = false;
    mockSettings.disableAutoProgressOnWrong = false;
    mockSettings.disableAutoProgressOnCorrect = false;
    mockSettings.showAnswerStopSubjectDetails = false;
    mockNativeKeyboardHeight.value = 0;
    mockNativeKeyboardState.value = 4;
    mockUseAnimatedKeyboard.mockClear();
    mockUseReviewKeyboard.mockClear();
    mockLegacyKeyboardHeight.value = 0;
    mockLegacyKeyboardState.value = 0;
    mockReviewNativeFrame = null;
  });

  it("follows first-open native progress even when the legacy observer has no opening frames", () => {
    const onAnswer = jest.fn();
    const props = { item: radicalItem, questionType: "meaning" as const, onAnswer };
    const screen = render(<ReviewQuestionScreen {...props} />);
    const input = screen.getByTestId("answer-input");
    fireEvent.changeText(input, "gro");
    const avoidanceView = () => screen.UNSAFE_getAllByType(View).find((view) => {
      const style = StyleSheet.flatten(view.props.style);
      return style?.padding === 16 && style.flex === 1;
    })!;

    expect(StyleSheet.flatten(avoidanceView().props.style).paddingBottom).toBe(0);
    for (const [state, height] of [[1, 60], [1, 180], [2, 300], [3, 120], [4, 0], [1, 90], [2, 300]]) {
      // Reanimated's deprecated first-open observer can remain at UNKNOWN/0
      // until didShow. The maintained observer publishes these native frames
      // before any JS keyboard or layout callback, without a React rerender.
      mockNativeKeyboardState.value = state;
      mockNativeKeyboardHeight.value = height;
      const expectedInset = height > 0 ? Math.max(0, height - mockReviewSafeAreaInsets.bottom + 10) : 0;
      expect(StyleSheet.flatten(avoidanceView().props.style).paddingBottom).toBe(expectedInset);
      fireEvent(avoidanceView(), "layout", {
        nativeEvent: { layout: { x: 0, y: 120, width: 402, height: 720 } },
        persist: () => {},
      });
      expect(StyleSheet.flatten(avoidanceView().props.style).paddingBottom).toBe(expectedInset);
      expect(screen.getByTestId("answer-input")).toBe(input);
      expect(input.props.value).toBe("gro");
      expect(onAnswer).not.toHaveBeenCalled();
      expect(mockLegacyKeyboardHeight.value).toBe(0);
    }
    expect(mockUseAnimatedKeyboard).not.toHaveBeenCalled();
  });

  it("uses persistent native progress when mounting over an already-visible keyboard and rejects fullscreen hardware frames", () => {
    const metrics = jest.spyOn(Keyboard, "metrics");
    mockNativeKeyboardState.value = 2;
    mockNativeKeyboardHeight.value = 300;
    const props = { item: radicalItem, questionType: "meaning" as const, onAnswer: jest.fn() };
    const screen = render(<ReviewQuestionScreen {...props} />);
    const bottomInset = () => {
      const view = screen.UNSAFE_getAllByType(View).find((node) => {
        const style = StyleSheet.flatten(node.props.style);
        return style?.padding === 16 && style.flex === 1;
      })!;
      return StyleSheet.flatten(view.props.style).paddingBottom;
    };
    try {
      expect(bottomInset()).toBe(300 - mockReviewSafeAreaInsets.bottom + 10);
      expect(metrics).not.toHaveBeenCalled();
      mockNativeKeyboardState.value = 2;
      mockNativeKeyboardHeight.value = Dimensions.get("window").height;
      expect(bottomInset()).toBe(0);
      expect(props.onAnswer).not.toHaveBeenCalled();
    } finally {
      screen.unmount();
      metrics.mockRestore();
    }
  });

  it("uses the native review pane bottom instead of assuming every review fills the window", () => {
    mockNativeKeyboardHeight.value = 300;
    mockNativeKeyboardState.value = 2;
    mockReviewNativeFrame = { pageY: 100, height: Dimensions.get("window").height - 300 };
    const screen = renderQuestion();
    const view = screen.UNSAFE_getAllByType(View).find((node) => {
      const style = StyleSheet.flatten(node.props.style);
      return style?.padding === 16 && style.flex === 1;
    })!;
    expect(StyleSheet.flatten(view.props.style).paddingBottom).toBe(110);
    expect(screen.getByTestId("answer-input")).toBeTruthy();
  });

  it("remeasures an already-visible keyboard's pane on its first layout without waiting for another keyboard event or React render", () => {
    mockNativeKeyboardState.value = 2;
    mockNativeKeyboardHeight.value = 300;
    const onAnswer = jest.fn();
    const screen = renderQuestion({ onAnswer });
    const input = screen.getByTestId("answer-input");
    fireEvent.changeText(input, "gro");
    const view = screen.UNSAFE_getAllByType(View).find((node) => {
      const style = StyleSheet.flatten(node.props.style);
      return style?.padding === 16 && style.flex === 1;
    })!;
    try {
      expect(StyleSheet.flatten(view.props.style).paddingBottom).toBe(276);
      mockReviewNativeFrame = { pageY: 100, height: Dimensions.get("window").height - 300 };
      const layout = { x: 0, y: 100, width: 402, height: mockReviewNativeFrame.height };
      fireEvent(view, "layout", { nativeEvent: { layout }, persist: () => {} });
      expect(StyleSheet.flatten(view.props.style).paddingBottom).toBe(110);
      fireEvent(view, "layout", { nativeEvent: { layout }, persist: () => {} });
      expect(StyleSheet.flatten(view.props.style).paddingBottom).toBe(110);
      expect(mockNativeKeyboardState.value).toBe(2);
      expect(screen.getByTestId("answer-input")).toBe(input);
      expect(input.props.value).toBe("gro");
      expect(onAnswer).not.toHaveBeenCalled();
    } finally {
      screen.unmount();
    }
  });

  it("keeps Android on native keyboard avoidance without subscribing to the iOS progress observer", () => {
    const platform = jest.replaceProperty(Platform, "OS", "android");
    try {
      const screen = renderQuestion();
      expect(mockUseAnimatedKeyboard).not.toHaveBeenCalled();
      expect(mockUseReviewKeyboard).not.toHaveBeenCalled();
      expect(screen.getByTestId("answer-input")).toBeTruthy();
      screen.unmount();
    } finally {
      platform.restore();
    }
  });

  it.each([undefined, false])("preserves the typed answer across review settings (extraStudyComplete: %s)", (extraStudyComplete) => {
    const onAnswer = jest.fn();
    const screen = render(
      <ReviewQuestionScreen item={radicalItem} questionType="meaning" onAnswer={onAnswer}
        totalItems={20} completedCount={6} extraStudyComplete={extraStudyComplete} />,
    );
    const input = screen.getByTestId("answer-input");
    fireEvent.changeText(input, "gro");
    fireEvent.press(screen.getByLabelText("Review settings"));
    expect(screen.getByLabelText("Auto-shrink review prompt")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Done with review settings"));
    expect(screen.queryByLabelText("Auto-shrink review prompt")).toBeNull();
    expect(screen.getByTestId("answer-input")).toBe(input);
    expect(input.props.value).toBe("gro");
    expect(screen.getByLabelText("6 items completed")).toBeTruthy();
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it("opens shared settings from the review header in mixed mode and hides them in lessons", () => {
    const props = { item: radicalItem, questionType: "meaning" as const, onAnswer: jest.fn() };
    const mixedHeader = { onOpenSettings: jest.fn(), settingsDisabled: false };
    const screen = render(<ReviewQuestionScreen {...props} reviewActive mixedHeader={mixedHeader} />);
    expect(screen.queryByLabelText("Review settings")).toBeNull();
    fireEvent.press(screen.getByLabelText("Mixed review settings"));
    expect(mixedHeader.onOpenSettings).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText("Done with review settings")).toBeNull();
    screen.rerender(<ReviewQuestionScreen {...props} reviewActive mixedHeader={{ ...mixedHeader, settingsDisabled: true }} />);
    expect(screen.getByLabelText("Mixed review settings")).toBeDisabled();
    screen.rerender(<ReviewQuestionScreen {...props} isLessonFlow />);
    expect(screen.queryByLabelText("Review settings")).toBeNull();
    expect(screen.queryByLabelText("Mixed review settings")).toBeNull();
  });

  it("measures Android Extra Study keyboard overlap from the full screen, including the header", () => {
    const platform = jest.replaceProperty(Platform, "OS", "android");
    try {
      const props = { item: radicalItem, questionType: "meaning" as const, onAnswer: jest.fn(), totalItems: 4 };
      const screen = render(<ReviewQuestionScreen {...props} extraStudyComplete={false} />);
      const pane = screen.UNSAFE_getByType(ReviewKeyboardAvoidingView);
      expect(pane.props.behavior).toBe("height");
      // React Native measures the pane's y relative to its nearest native parent.
      let parent = pane.parent;
      while (parent && typeof parent.type !== "string") parent = parent.parent;
      expect(parent?.props.testID).toBe("review-safe-area");
      expect(within(pane).getByTestId("answer-input")).toBeTruthy();

      screen.rerender(<ReviewQuestionScreen {...props} extraStudyComplete completedCount={4} />);
      expect(screen.queryByTestId("answer-input")).toBeNull();
      expect(screen.getByLabelText("4 items completed")).toBeTruthy();
    } finally {
      platform.restore();
    }
  });

  it("lets native keyboard avoidance move the typed answer without a second details layout animation", async () => {
    mockSettings.showAnswerStopSubjectDetails = true;
    mockSettings.disableAutoProgressOnCorrect = true;
    const onAnswer = jest.fn();
    const screen = renderQuestion({ onAnswer });
    const input = screen.getByTestId("answer-input");
    fireEvent.changeText(input, "gro");

    // Every ancestor of the live input moves when KeyboardAvoidingView changes
    // its padding. A Reanimated layout transition here retimes that same move.
    const inputLayoutTransitions = () => {
      const transitions: unknown[] = [];
      for (let parent = screen.getByTestId("answer-input").parent; parent; parent = parent.parent) {
        if (parent.props.layout) transitions.push(parent.props.layout);
      }
      return transitions;
    };
    expect(inputLayoutTransitions()).toHaveLength(0);
    expect(screen.getByTestId("answer-input")).toBe(input);
    expect(input.props.value).toBe("gro");
    expect(onAnswer).not.toHaveBeenCalled();

    fireEvent(input, "submitEditing", { nativeEvent: { text: "ground" } });
    await waitFor(() => expect(screen.getByText("Continue")).toBeTruthy());
    expect(inputLayoutTransitions().length).toBeGreaterThan(0);
    expect(screen.getByTestId("answer-input")).toBe(input);
    expect(onAnswer).not.toHaveBeenCalled();
  });

  describe("review font cycling", () => {
    const item = {
      id: 1,
      subject: {
        id: 1,
        object: "vocabulary" as const,
        data: {
          characters: "猫",
          meanings: [{ meaning: "cat", primary: true, accepted_answer: true }],
          readings: [{ reading: "ねこ", primary: true, accepted_answer: true }],
        },
      },
    };
    let random: jest.SpyInstance;

    const currentFont = (screen: ReturnType<typeof render>) => {
      const prompt = within(screen.UNSAFE_getByType(ReviewPromptCharacters));
      const character = prompt.getAllByText("猫").find((node) => node.props.adjustsFontSizeToFit);
      return StyleSheet.flatten(character?.props.style)?.fontFamily;
    };
    const nextFont = (screen: ReturnType<typeof render>) =>
      fireEvent.press(screen.getByRole("button", {
        name: /Switch to (next|default|random) font for this question/,
      }));

    beforeEach(() => {
      mockSettings.jitaiEnabled = true;
      mockSettings.jitaiCycleAllFonts = true;
      mockSettings.jitaiSelectedFontIds = [
        "source-han-sans",
        "zen-kurenaido",
        "reggae-one",
        "yuji-syuku",
      ];
      random = jest.spyOn(Math, "random").mockReturnValue(0);
    });

    afterEach(() => {
      random.mockRestore();
    });

    it.each([false, true])("respects context font matching before and after reveal (%s)", (enabled) => {
      mockSettings.ankiCardMode = true;
      mockSettings.jitaiMatchContextSentenceFont = enabled;
      const screen = render(
        <ReviewQuestionScreen
          item={item}
          questionType="meaning"
          onAnswer={jest.fn()}
          contextSentencesHint={[{ ja: "庭に猫がいる。", en: "A cat is in the garden." }]}
          contextHintDisplayMode="visible"
          contextHintTranslationMode="visible"
        />,
      );
      const hintFont = () =>
        StyleSheet.flatten(screen.getByText("• 庭に猫がいる。").props.style).fontFamily;

      expect(currentFont(screen)).toBe("ZenKurenaido-Regular");
      expect(hintFont()).toBe(enabled ? currentFont(screen) : "SourceHanSansJP-Regular");
      expect(StyleSheet.flatten(screen.getByText("• A cat is in the garden.").props.style).fontFamily)
        .not.toBe("ZenKurenaido-Regular");
      nextFont(screen);
      nextFont(screen);
      expect(currentFont(screen)).toBe("ReggaeOne-Regular");
      expect(hintFont()).toBe(enabled ? currentFont(screen) : "SourceHanSansJP-Regular");
      fireEvent.press(screen.getByLabelText("Reveal answer"));
      expect(currentFont(screen)).toBe("ReggaeOne-Regular");
      expect(hintFont()).toBe(enabled ? currentFont(screen) : "SourceHanSansJP-Regular");
    });

    it("cycles through every selected font, with Source Han Sans second, before repeating", () => {
      const screen = render(
        <ReviewQuestionScreen item={item} questionType="meaning" onAnswer={jest.fn()} />,
      );
      expect(currentFont(screen)).toBe("ZenKurenaido-Regular");
      expect(screen.getByRole("button", {
        name: "Switch to next font for this question",
      })).toBeTruthy();

      for (const family of [
        "SourceHanSansJP-Regular",
        "ReggaeOne-Regular",
        "YujiSyuku-Regular",
        "ZenKurenaido-Regular",
        "SourceHanSansJP-Regular",
      ]) {
        nextFont(screen);
        expect(currentFont(screen)).toBe(family);
      }
    });

    it("keeps the original random/default toggle when cycling all fonts is disabled", () => {
      mockSettings.jitaiCycleAllFonts = false;
      const screen = render(
        <ReviewQuestionScreen item={item} questionType="meaning" onAnswer={jest.fn()} />,
      );
      expect(currentFont(screen)).toBe("ZenKurenaido-Regular");

      for (let repeat = 0; repeat < 3; repeat += 1) {
        const defaultButton = screen.getByRole("button", {
          name: "Switch to default font for this question",
        });
        expect(within(defaultButton).getByText("text")).toBeTruthy();
        fireEvent.press(defaultButton);
        expect(currentFont(screen)).toBe("SourceHanSansJP-Regular");

        const randomButton = screen.getByRole("button", {
          name: "Switch to random font for this question",
        });
        expect(within(randomButton).getByText("shuffle")).toBeTruthy();
        fireEvent.press(randomButton);
        expect(currentFont(screen)).toBe("ZenKurenaido-Regular");
      }
      expect(screen.queryByRole("button", {
        name: "Switch to next font for this question",
      })).toBeNull();
    });

    it("keeps Source Han Sans when it is the initially randomized font in default mode", () => {
      mockSettings.jitaiCycleAllFonts = false;
      random.mockReturnValue(0.75);
      const screen = render(
        <ReviewQuestionScreen item={item} questionType="meaning" onAnswer={jest.fn()} />,
      );
      expect(currentFont(screen)).toBe("SourceHanSansJP-Regular");

      for (let press = 0; press < 5; press += 1) {
        nextFont(screen);
        expect(currentFont(screen)).toBe("SourceHanSansJP-Regular");
      }
    });

    it.each([
      { change: "subject", cycleAllFonts: false },
      { change: "question type", cycleAllFonts: false },
      { change: "subject", cycleAllFonts: true },
      { change: "question type", cycleAllFonts: true },
    ])(
      "starts a fresh font cycle when the $change changes (cycle all fonts: $cycleAllFonts)",
      ({ change, cycleAllFonts }) => {
        mockSettings.jitaiCycleAllFonts = cycleAllFonts;
        const onAnswer = jest.fn();
        const screen = render(
          <ReviewQuestionScreen item={item} questionType="meaning" onAnswer={onAnswer} />,
        );
        nextFont(screen);
        if (cycleAllFonts) nextFont(screen);
        expect(currentFont(screen)).toBe(cycleAllFonts
          ? "ReggaeOne-Regular"
          : "SourceHanSansJP-Regular");

        const nextItem = change === "subject"
          ? { ...item, id: 5, subject: { ...item.subject, id: 5 } }
          : item;
        screen.rerender(
          <ReviewQuestionScreen
            item={nextItem}
            questionType={change === "question type" ? "reading" : "meaning"}
            onAnswer={onAnswer}
          />,
        );

        expect(currentFont(screen)).toBe("ZenKurenaido-Regular");
        nextFont(screen);
        expect(currentFont(screen)).toBe("SourceHanSansJP-Regular");
      },
    );

    it.each([
      { anki: false, cycleAllFonts: false },
      { anki: true, cycleAllFonts: false },
      { anki: false, cycleAllFonts: true },
      { anki: true, cycleAllFonts: true },
    ])(
      "resets the font cycle after submitting an answer (Anki: $anki, cycle all fonts: $cycleAllFonts)",
      async ({ anki, cycleAllFonts }) => {
        mockSettings.ankiCardMode = anki;
        mockSettings.jitaiCycleAllFonts = cycleAllFonts;
        const onAnswer = jest.fn();
        const screen = render(
          <ReviewQuestionScreen item={item} questionType="meaning" onAnswer={onAnswer} />,
        );
        nextFont(screen);
        if (cycleAllFonts) nextFont(screen);
        expect(currentFont(screen)).toBe(cycleAllFonts
          ? "ReggaeOne-Regular"
          : "SourceHanSansJP-Regular");

        if (anki) {
          fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
          fireEvent.press(screen.getByText("Correct"));
        } else {
          fireEvent(screen.getByTestId("answer-input"), "submitEditing", {
            nativeEvent: { text: "cat" },
          });
        }

        await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
        expect(currentFont(screen)).toBe("ZenKurenaido-Regular");
        nextFont(screen);
        expect(currentFont(screen)).toBe("SourceHanSansJP-Regular");
      },
    );
  });

  it.each([false, true])("stacks the JLPT chip above level and SRS (Anki: %s)", (anki) => {
    mockSettings.ankiCardMode = anki;
    mockSettings.showJLPTLevel = true;
    mockSettings.showReviewItemLevelAndSrsStage = true;
    const item = {
      id: 2,
      srsStage: 5,
      subject: {
        id: 2,
        object: "vocabulary" as const,
        data: {
          characters: "香水",
          level: 37,
          meanings: [{ meaning: "Perfume", primary: true, accepted_answer: true }],
          readings: [{ reading: "こうすい", primary: true, accepted_answer: true }],
        },
      },
    };
    const screen = render(<ReviewQuestionScreen item={item} questionType="meaning" onAnswer={jest.fn()} />);
    expect(screen.getByLabelText("JLPT level N2")).toBeTruthy();
    expect(screen.getAllByText(/^(JLPT N2|Level 37|Guru I)$/).map(
      ({ props }) => React.Children.toArray(props.children).join(""),
    )).toEqual(["JLPT N2", "Level 37", "Guru I"]);

    if (anki) {
      let overlay = screen.getByLabelText("JLPT level N2");
      while (!(overlay.props.onLayout && StyleSheet.flatten(overlay.props.style)?.position === "absolute")) {
        if (!overlay.parent) throw new Error("Missing metadata overlay");
        overlay = overlay.parent;
      }
      fireEvent(overlay, "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 94 } } });
      const prompt = screen.UNSAFE_getAllByType(ScrollView).find(
        (scroll) => StyleSheet.flatten(scroll.props.style)?.minHeight === 224,
      );
      expect(prompt).toBeTruthy();
      expect(StyleSheet.flatten(prompt!.props.contentContainerStyle).paddingBottom).toBe(104);
      expect(overlay.props.pointerEvents).toBe("box-none");
    }

    mockSettings.showJLPTLevel = false;
    screen.rerender(<ReviewQuestionScreen item={item} questionType="meaning" onAnswer={jest.fn()} />);
    expect(screen.queryByLabelText("JLPT level N2")).toBeNull();
    expect(screen.getByText("Level 37")).toBeTruthy();
    expect(screen.getByText("Guru I")).toBeTruthy();
  });

  it.each([
    [false, false],
    [false, true],
    [true, false],
    [true, true],
  ])("shows JLPT with level/SRS disabled (Anki: %s, lesson quiz: %s)", (anki, isLessonFlow) => {
    mockSettings.ankiCardMode = anki;
    mockSettings.showJLPTLevel = true;
    const item = {
      id: 2,
      subject: {
        id: 2,
        object: "kanji" as const,
        data: {
          characters: "語",
          meanings: [{ meaning: "Language", primary: true, accepted_answer: true }],
          readings: [{ reading: "ご", primary: true, accepted_answer: true, type: "onyomi" }],
        },
      },
    };
    const screen = render(<ReviewQuestionScreen item={item} questionType="meaning" onAnswer={jest.fn()} isLessonFlow={isLessonFlow} />);
    expect(screen.getByLabelText("JLPT level N5")).toBeTruthy();
    expect(screen.queryByText(/^Level /)).toBeNull();
  });

  it("updates the JLPT chip as subjects change, including kana vocabulary and missing levels", () => {
    mockSettings.showJLPTLevel = true;
    const item = {
      id: 2,
      subject: {
        id: 2,
        object: "kana_vocabulary" as const,
        data: {
          characters: "テレビ",
          meanings: [{ meaning: "Television", primary: true, accepted_answer: true }],
        },
      },
    };
    const screen = render(<ReviewQuestionScreen item={item} questionType="meaning" onAnswer={jest.fn()} contextSentencesHint={[{ ja: "テレビを見る。" }]} contextHintDisplayMode="visible" />);
    expect(screen.getByLabelText("JLPT level N5")).toBeTruthy();
    const unknownItem = { ...item, id: 3, subject: { ...item.subject, id: 3, data: { ...item.subject.data, characters: "未掲載の単語" } } };
    screen.rerender(<ReviewQuestionScreen item={unknownItem} questionType="meaning" onAnswer={jest.fn()} />);
    expect(screen.queryByText(/^JLPT N/)).toBeNull();
    screen.rerender(<ReviewQuestionScreen item={radicalItem} questionType="meaning" onAnswer={jest.fn()} />);
    expect(screen.queryByText(/^JLPT N/)).toBeNull();
  });

  it("closes an unchanged review note without asking to discard", async () => {
    const screen = await renderReviewNote();
    await act(async () => { fireEvent.press(screen.getByLabelText("Close note editor")); });
    expect(mockEditorFlush).toHaveBeenCalledTimes(1);
    expect(mockAlert).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Meaning note text")).toBeNull();
  });

  it("checks the freshly flushed review draft before closing", async () => {
    const screen = await renderReviewNote();
    mockFlushedNoteText = "Last native keystroke";
    fireEvent.press(screen.getByLabelText("Close note editor"));
    await waitFor(() => expect(mockAlert).toHaveBeenCalledTimes(1));
    respondToDiscardAlert("Keep editing");
    expect(screen.getByLabelText("Meaning note text").props.value).toBe("Last native keystroke");
  });

  it.each(["Cancel", "close button", "request close"])(
    "dismisses the subject picker before the review note editor through %s",
    async (dismissAction) => {
      mockSettings.disableAutoProgressOnCorrect = true;
      mockSettings.showAnswerStopSubjectDetails = true;
      const screen = renderQuestion();
      fireEvent(screen.getByTestId("answer-input"), "submitEditing", {
        nativeEvent: { text: "ground" },
      });
      await waitFor(() => expect(screen.getByText("Edit meaning note")).toBeTruthy());
      fireEvent.press(screen.getByText("Edit meaning note"));
      fireEvent.changeText(screen.getByLabelText("Meaning note text"), "My unsaved note");
      fireEvent.press(screen.getByText("Insert subject link"));
      expect(screen.getByText("Subject link picker")).toBeTruthy();

      const dismiss = () => {
        if (dismissAction === "Cancel") {
          fireEvent.press(screen.getByText("Cancel"));
        } else if (dismissAction === "close button") {
          fireEvent.press(screen.getByLabelText("Close note editor"));
        } else {
          fireEvent(screen.UNSAFE_getAllByType(Modal).find((modal) => modal.props.visible)!, "requestClose");
        }
      };
      dismiss();

      expect(screen.queryByText("Subject link picker")).toBeNull();
      expect(screen.getByLabelText("Meaning note text").props.value).toBe("My unsaved note");

      expect(mockAlert).not.toHaveBeenCalled();
      expect(mockEditorFlush).not.toHaveBeenCalled();
      dismiss();
      await waitFor(() => expect(mockAlert).toHaveBeenCalledWith(
        "Discard note changes?",
        "Your changes will not be saved.",
        expect.arrayContaining([
          expect.objectContaining({ text: "Keep editing", style: "cancel" }),
          expect.objectContaining({ text: "Discard", style: "destructive" }),
        ]),
      ));
      respondToDiscardAlert("Keep editing");
      expect(screen.getByLabelText("Meaning note text").props.value).toBe("My unsaved note");
      dismiss();
      await waitFor(() => expect(mockAlert).toHaveBeenCalledTimes(2));
      respondToDiscardAlert("Discard");
      expect(screen.queryByLabelText("Meaning note text")).toBeNull();
    },
  );

  it.each(["", "g"])(
    "grades the complete native submit text when the last change reported %j",
    async (lastChange) => {
      const onAnswer = jest.fn();
      const screen = renderQuestion({ onAnswer });
      const input = screen.getByTestId("answer-input");

      if (lastChange) fireEvent.changeText(input, lastChange);
      fireEvent(input, "submitEditing", { nativeEvent: { text: "ground" } });

      await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
      expect(onAnswer).toHaveBeenCalledWith(
        radicalItem,
        "meaning",
        true,
        false,
        false,
      );
    },
  );

  it("submits the final meaning change even when React has not rendered it yet", async () => {
    const onAnswer = jest.fn();
    const screen = renderQuestion({ onAnswer });
    const input = screen.getByTestId("answer-input");
    fireEvent.changeText(input, "g");

    act(() => {
      input.props.onChangeText("ground");
      input.props.onSubmitEditing();
    });

    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    expect(onAnswer).toHaveBeenCalledWith(
      radicalItem,
      "meaning",
      true,
      false,
      false,
    );
  });

  const audioItem = {
    id: 2,
    subject: {
      id: 2,
      object: "vocabulary" as const,
      data: {
        characters: "猫",
        meanings: [{ meaning: "Cat", primary: true, accepted_answer: true }],
        readings: [{ reading: "ねこ", primary: true, accepted_answer: true }],
      },
    },
  };

  it.each([
    ["reading", false, true, 1],
    ["meaning", true, true, 1],
    ["meaning", false, true, 0],
    ["reading", false, false, 0],
  ] as const)(
    "uses vocabulary autoplay when Space reveals an Anki %s card (grouped %s, autoplay %s)",
    async (questionType, grouped, autoplay, plays) => {
      mockSettings.ankiCardMode = true;
      mockSettings.ankiGroupQuestions = grouped;
      mockSettings.autoplayVocabularyAudio = autoplay;
      const clip = {
        url: "file:///cat.mp3",
        content_type: "audio/mpeg",
        metadata: { voice_actor_name: "Kyoko", gender: "female", pronunciation: "ねこ" },
      };
      const item = {
        ...audioItem,
        subject: {
          ...audioItem.subject,
          id: -2,
          data: { ...audioItem.subject.data, pronunciation_audios: [clip] },
        },
      };
      jest.mocked(Audio.Sound.createAsync).mockResolvedValue({ sound: {
        setOnPlaybackStatusUpdate: (callback: ((status: unknown) => void) | null) =>
          callback?.({ isLoaded: true, didJustFinish: true }),
        stopAsync: jest.fn(async () => {}),
        unloadAsync: jest.fn(async () => {}),
      } } as never);
      const screen = render(<ReviewQuestionScreen item={item} questionType={questionType} onAnswer={jest.fn()} />);
      expect(Audio.Sound.createAsync).not.toHaveBeenCalled();
      await act(async () => {
        fireEvent(screen.getByTestId("review-shortcuts"), "keyUpPress", {
          nativeEvent: { unicodeChar: " ", hasNoModifiers: true },
        });
      });
      expect(screen.getByLabelText("Correct")).toBeTruthy();
      expect(Audio.Sound.createAsync).toHaveBeenCalledTimes(plays);
    },
  );

  it.each([true, false])("keeps custom kana pronunciation hidden until an answer, with autoplay %s", async (autoplay) => {
    mockSettings.autoplayVocabularyAudio = autoplay;
    mockSettings.disableAutoProgressOnCorrect = true;
    mockSettings.vocabularyAudioVoice = "male"; // Existing preference logic falls back to the only available voice.
    const clip = { url: "https://audio.example/shizuka.mp3", content_type: "audio/mpeg", metadata: { gender: "female", voice_actor_name: "Shizuka", pronunciation: "やっぱり" } };
    jest.mocked(Audio.Sound.createAsync).mockResolvedValue({ sound: {
      setOnPlaybackStatusUpdate: (callback: ((status: unknown) => void) | null) => callback?.({ isLoaded: true, didJustFinish: true }),
      stopAsync: jest.fn(async () => {}), unloadAsync: jest.fn(async () => {}),
    } } as never);
    const item = {
      id: -123,
      subject: {
        id: -123, object: "kana_vocabulary" as const,
        data: { characters: "やっぱり", meanings: [{ meaning: "As Expected", primary: true, accepted_answer: true }], readings: [], pronunciation_audios: [clip] },
      },
    };
    const screen = render(<ReviewQuestionScreen item={item} questionType="meaning" onAnswer={jest.fn()} />);
    expect(screen.queryByText("Replay")).toBeNull();
    expect(Audio.Sound.createAsync).not.toHaveBeenCalled();
    fireEvent.changeText(screen.getByTestId("answer-input"), "as expected");
    fireEvent(screen.getByTestId("answer-input"), "submitEditing");
    await waitFor(() => expect(screen.getByText("Replay")).toBeTruthy());
    if (autoplay) {
      await waitFor(() => expect(Audio.Sound.createAsync).toHaveBeenCalledTimes(1));
    } else {
      expect(Audio.Sound.createAsync).not.toHaveBeenCalled();
      fireEvent.press(screen.getByText("Replay"));
      await waitFor(() => expect(Audio.Sound.createAsync).toHaveBeenCalledTimes(1));
    }
    expect(Audio.Sound.createAsync).toHaveBeenCalledWith({ uri: "file:///custom-audio.mp3" }, expect.objectContaining({ shouldPlay: true }));
  });

  function renderAudioQuestion(onAnswer = jest.fn()) {
    return render(
      <ReviewQuestionScreen
        item={audioItem}
        questionType="meaning"
        audioPrompt={<Text>Play recording</Text>}
        onAnswer={onAnswer}
        showHeader={false}
        totalItems={1}
        currentItem={0}
        completedCount={0}
        correctAnswersCount={0}
        forceDisableAnkiGrouping
      />,
    );
  }

  async function startVoiceCapture(screen: ReturnType<typeof render>) {
    mockVoicePermissionsGranted = true;
    await act(async () => {
      fireEvent.press(screen.getByText("mic"));
    });
    expect(ExpoSpeechRecognitionModule.start).toHaveBeenCalled();
    act(() => mockSpeechListeners.get("start")?.({}));
  }

  it.each(["meaning", "reading"] as const)(
    "keeps a manually corrected voice %s answer correct when recognition delivers a late result",
    async (questionType) => {
      mockSettings.voiceReviewAnswersEnabled = true;
      mockSettings.disableAutoProgressOnWrong = true;
      mockGetAllSubjects.mockResolvedValue([audioItem.subject]);
      const onAnswer = jest.fn();
      const screen = render(
        <ReviewQuestionScreen item={audioItem} questionType={questionType} onAnswer={onAnswer} />,
      );
      await startVoiceCapture(screen);
      const wrongAnswer = questionType === "meaning" ? "sushi" : "すし";
      const lateResult = {
        isFinal: true,
        results: [{ transcript: wrongAnswer, confidence: 1 }],
      };

      await act(async () => {
        mockSpeechListeners.get("result")?.(lateResult);
      });
      expect(screen.getByText("Mark Correct")).toBeTruthy();
      expect(onAnswer).not.toHaveBeenCalled();
      fireEvent.press(screen.getByText("Mark Correct"));
      expect(onAnswer).toHaveBeenCalledWith(audioItem, questionType, true, false, false);

      // Stopping a recognizer can still deliver a final result from the old word.
      await act(async () => {
        mockSpeechListeners.get("result")?.(lateResult);
      });
      expect(screen.queryByText("Mark Correct")).toBeNull();
      expect(getSubmitButton(screen).props.children.props.name).toBe("arrow-forward");
      expect(onAnswer).toHaveBeenCalledTimes(1);

      act(() => mockSpeechListeners.get("end")?.({}));
      await waitFor(() => expect(ExpoSpeechRecognitionModule.start).toHaveBeenCalledTimes(2));
      act(() => mockSpeechListeners.get("start")?.({}));
      await act(async () => {
        mockSpeechListeners.get("result")?.({
          isFinal: true,
          results: [{ transcript: questionType === "meaning" ? "cat" : "ねこ", confidence: 1 }],
        });
        mockSpeechListeners.get("end")?.({});
        await new Promise((resolve) => setTimeout(resolve, 800));
      });
      expect(onAnswer).toHaveBeenCalledTimes(2);
      expect(onAnswer).toHaveBeenLastCalledWith(audioItem, questionType, true, false, false);
      screen.unmount();
    },
  );

  describe("voice capture lifecycle", () => {
    beforeEach(() => {
      // Keep setImmediate, queueMicrotask, and performance real so React 19's
      // scheduler does not stall on backwards performance.now() jumps across
      // advanceTimersByTime() and useRealTimers() boundaries on slower CI runners.
      jest.useFakeTimers({ doNotFake: ["setImmediate", "queueMicrotask", "performance"] });
      mockSettings.voiceReviewAnswersEnabled = true;
      mockVoicePermissionsGranted = true;
    });

    afterEach(async () => {
      await cleanupAsync();
      jest.clearAllTimers();
      jest.useRealTimers();
    });

    const result = (transcript: string, isFinal = true) => ({
      isFinal,
      results: [{ transcript, confidence: 1 }],
    });

    it("keeps listening after a correct answer without another mic tap", async () => {
      const onAnswer = jest.fn();
      const screen = renderAudioQuestion(onAnswer);
      await startVoiceCapture(screen);
      expect(screen.getByText("Listening…")).toBeTruthy();
      expect(ExpoSpeechRecognitionModule.start).toHaveBeenLastCalledWith(expect.objectContaining({
        continuous: true, lang: "en-US", requiresOnDeviceRecognition: false,
      }));
      await act(async () => {
        mockSpeechListeners.get("result")?.(result("cat", false));
        mockSpeechListeners.get("end")?.({});
        jest.advanceTimersByTime(750);
      });
      expect(onAnswer).toHaveBeenCalledTimes(1);
      await act(async () => jest.advanceTimersByTime(250));
      expect(ExpoSpeechRecognitionModule.start).toHaveBeenCalledTimes(2);
      act(() => mockSpeechListeners.get("start")?.({}));
      expect(screen.getByText("Listening…")).toBeTruthy();
      expect(screen.getByLabelText("Stop voice answers")).toBeTruthy();
    });

    it("waits silently and resumes after a native no-speech timeout", async () => {
      const onAnswer = jest.fn();
      const screen = renderAudioQuestion(onAnswer);
      await startVoiceCapture(screen);
      await act(async () => jest.advanceTimersByTime(10000));
      expect(onAnswer).not.toHaveBeenCalled();
      expect(ExpoSpeechRecognitionModule.stop).not.toHaveBeenCalled();
      await act(async () => {
        mockSpeechListeners.get("error")?.({ error: "no-speech" });
        mockSpeechListeners.get("end")?.({});
      });
      await act(async () => jest.advanceTimersByTime(250));
      expect(ExpoSpeechRecognitionModule.start).toHaveBeenCalledTimes(2);
      expect(screen.queryByText("Try again")).toBeNull();
      expect(onAnswer).not.toHaveBeenCalled();
    });

    it("gives an unfinished answer three seconds after its latest result", async () => {
      const onAnswer = jest.fn();
      const screen = renderAudioQuestion(onAnswer);
      await startVoiceCapture(screen);
      act(() => mockSpeechListeners.get("result")?.(result("su", false)));
      expect(screen.getByText("su")).toBeTruthy();
      await act(async () => jest.advanceTimersByTime(2500));
      act(() => mockSpeechListeners.get("result")?.(result("sushi", false)));
      await act(async () => jest.advanceTimersByTime(2999));
      expect(onAnswer).not.toHaveBeenCalled();
      await act(async () => jest.advanceTimersByTime(1));
      expect(onAnswer).toHaveBeenCalledTimes(1);
      expect(onAnswer).toHaveBeenCalledWith(audioItem, "meaning", false, true, false);
      expect(ExpoSpeechRecognitionModule.stop).toHaveBeenCalledTimes(1);
    });

    it("settles an interim answer if native ends before the answer timer", async () => {
      const onAnswer = jest.fn();
      const screen = renderAudioQuestion(onAnswer);
      await startVoiceCapture(screen);
      await act(async () => {
        mockSpeechListeners.get("result")?.(result("sushi", false));
        mockSpeechListeners.get("end")?.({});
      });
      expect(onAnswer).toHaveBeenCalledTimes(1);
      await act(async () => jest.advanceTimersByTime(3500));
      expect(onAnswer).toHaveBeenCalledTimes(1);
    });

    it("stops without submitting the pending answer or restarting", async () => {
      const onAnswer = jest.fn();
      const screen = renderAudioQuestion(onAnswer);
      await startVoiceCapture(screen);
      act(() => mockSpeechListeners.get("result")?.(result("cat", false)));
      fireEvent.press(screen.getByLabelText("Stop voice answers"));
      await act(async () => {
        mockSpeechListeners.get("result")?.(result("cat"));
        mockSpeechListeners.get("end")?.({});
        jest.advanceTimersByTime(10000);
      });
      expect(onAnswer).not.toHaveBeenCalled();
      expect(ExpoSpeechRecognitionModule.start).toHaveBeenCalledTimes(1);
      expect(screen.getByLabelText("Start voice answers")).toBeTruthy();
      expect(screen.queryByText("Listening…")).toBeNull();
    });

    it.each(["background", "blur"] as const)("stops the session on %s and requires a new mic tap", async (reason) => {
      const onAnswer = jest.fn();
      const screen = renderAudioQuestion(onAnswer);
      await startVoiceCapture(screen);
      const onAppStateChange = mockAppStateListener.mock.calls.at(-1)![1];
      act(() => mockSpeechListeners.get("result")?.(result("sushi", false)));
      if (reason === "background") {
        act(() => onAppStateChange("background"));
      } else {
        mockScreenFocused = false;
        screen.rerender(<ReviewQuestionScreen item={audioItem} questionType="meaning" onAnswer={onAnswer} />);
      }
      await act(async () => {
        mockSpeechListeners.get("end")?.({});
        onAppStateChange("active");
      });
      mockScreenFocused = true;
      screen.rerender(<ReviewQuestionScreen item={audioItem} questionType="meaning" onAnswer={onAnswer} />);
      await act(async () => jest.advanceTimersByTime(5000));
      expect(onAnswer).not.toHaveBeenCalled();
      expect(ExpoSpeechRecognitionModule.start).toHaveBeenCalledTimes(1);
      expect(screen.getByLabelText("Start voice answers")).toBeTruthy();
    });

    it("switches language automatically after the previous capture ends", async () => {
      mockGetAllSubjects.mockResolvedValue([audioItem.subject]);
      const onAnswer = jest.fn();
      const screen = renderAudioQuestion(onAnswer);
      await startVoiceCapture(screen);
      screen.rerender(<ReviewQuestionScreen item={audioItem} questionType="reading" onAnswer={onAnswer} />);
      await act(async () => jest.advanceTimersByTime(250));
      expect(ExpoSpeechRecognitionModule.start).toHaveBeenCalledTimes(1);
      await act(async () => mockSpeechListeners.get("end")?.({}));
      expect(ExpoSpeechRecognitionModule.start).toHaveBeenCalledTimes(2);
      expect(ExpoSpeechRecognitionModule.start).toHaveBeenLastCalledWith(expect.objectContaining({
        continuous: true, lang: "ja-JP", iosTaskHint: "confirmation",
      }));
    });

    it("waits for pronunciation playback to finish before the next capture", async () => {
      mockSettings.autoplayVocabularyAudio = true;
      const item = { ...audioItem, subject: { ...audioItem.subject, id: -2, data: {
        ...audioItem.subject.data,
        pronunciation_audios: [{ url: "file:///cat.mp3", content_type: "audio/mpeg", metadata: { voice_actor_name: "Kyoko", gender: "female", pronunciation: "ねこ" } }],
      } } };
      let playbackStatus: ((status: unknown) => void) | null = null;
      jest.mocked(Audio.Sound.createAsync).mockResolvedValue({ sound: {
        setOnPlaybackStatusUpdate: (callback: typeof playbackStatus) => { playbackStatus = callback; },
        stopAsync: jest.fn(async () => {}), unloadAsync: jest.fn(async () => {}),
      } } as never);
      const onAnswer = jest.fn();
      const screen = render(<ReviewQuestionScreen item={item} questionType="reading" onAnswer={onAnswer} />);
      await startVoiceCapture(screen);
      await act(async () => {
        mockSpeechListeners.get("result")?.(result("ねこ"));
        mockSpeechListeners.get("end")?.({});
        jest.advanceTimersByTime(750);
      });
      await waitFor(() => expect(Audio.Sound.createAsync).toHaveBeenCalledTimes(1));
      await act(async () => jest.advanceTimersByTime(1000));
      expect(ExpoSpeechRecognitionModule.start).toHaveBeenCalledTimes(1);
      expect(screen.getByText("Mic paused")).toBeTruthy();
      await act(async () => playbackStatus?.({ isLoaded: true, didJustFinish: true }));
      await act(async () => jest.advanceTimersByTime(250));
      expect(ExpoSpeechRecognitionModule.start).toHaveBeenCalledTimes(2);
      expect(onAnswer).toHaveBeenCalledTimes(1);
    });

    it("ignores recognition events without a requested capture", async () => {
      const onAnswer = jest.fn();
      const screen = renderAudioQuestion(onAnswer);
      await act(async () => {
        mockSpeechListeners.get("start")?.({});
        mockSpeechListeners.get("result")?.(result("sushi"));
      });
      expect(onAnswer).not.toHaveBeenCalled();
      expect(screen.getByText("mic")).toBeTruthy();
    });

    it("waits for the old capture to end before starting the next word", async () => {
      mockSettings.disableAutoProgressOnWrong = true;
      const onAnswer = jest.fn();
      const screen = renderAudioQuestion(onAnswer);
      await startVoiceCapture(screen);
      await act(async () => mockSpeechListeners.get("result")?.(result("sushi")));
      fireEvent.press(screen.getByText("Mark Correct"));

      await act(async () => jest.advanceTimersByTime(250));
      expect(ExpoSpeechRecognitionModule.start).toHaveBeenCalledTimes(1);
      await act(async () => {
        mockSpeechListeners.get("start")?.({});
        mockSpeechListeners.get("result")?.(result("sushi"));
        mockSpeechListeners.get("error")?.({ error: "aborted" });
      });
      expect(screen.queryByText("Mark Correct")).toBeNull();

      await act(async () => mockSpeechListeners.get("end")?.({}));
      expect(ExpoSpeechRecognitionModule.start).toHaveBeenCalledTimes(2);
      act(() => mockSpeechListeners.get("start")?.({}));
      await act(async () => {
        mockSpeechListeners.get("result")?.(result("cat"));
        mockSpeechListeners.get("end")?.({});
        jest.advanceTimersByTime(800);
      });
      expect(onAnswer).toHaveBeenCalledTimes(2);
      expect(onAnswer.mock.calls.every((call) => call[2] === true && call[3] === false)).toBe(true);
    });

    it.each([false, true])("keeps an accepted delayed answer after end (pause correct: %s)", async (pauseCorrect) => {
      mockSettings.disableAutoProgressOnCorrect = pauseCorrect;
      const onAnswer = jest.fn();
      const screen = renderAudioQuestion(onAnswer);
      await startVoiceCapture(screen);
      await act(async () => {
        mockSpeechListeners.get("result")?.(result("cat", false));
        mockSpeechListeners.get("end")?.({});
        mockSpeechListeners.get("result")?.(result("sushi"));
        jest.advanceTimersByTime(800);
      });
      if (pauseCorrect) {
        expect(onAnswer).not.toHaveBeenCalled();
        expect(StyleSheet.flatten(getSubmitButton(screen).props.style).backgroundColor).toBe("#4caf50");
        act(() => jest.advanceTimersByTime(350));
        fireEvent.press(getSubmitButton(screen));
      }
      expect(onAnswer).toHaveBeenCalledTimes(1);
      expect(onAnswer).toHaveBeenLastCalledWith(audioItem, "meaning", true, false, false);
    });

    it("cancels a delayed voice answer when a typed answer is manually corrected", async () => {
      mockSettings.disableAutoProgressOnWrong = true;
      const onAnswer = jest.fn();
      const screen = renderAudioQuestion(onAnswer);
      await startVoiceCapture(screen);
      act(() => mockSpeechListeners.get("result")?.(result("cat", false)));
      await act(async () => {
        fireEvent(screen.getByTestId("answer-input"), "submitEditing", { nativeEvent: { text: "sushi" } });
      });
      fireEvent.press(screen.getByText("Mark Correct"));
      await act(async () => jest.advanceTimersByTime(1000));
      expect(onAnswer).toHaveBeenCalledTimes(1);
      expect(onAnswer).toHaveBeenCalledWith(audioItem, "meaning", true, false, false);
      expect(getSubmitButton(screen).props.children.props.name).toBe("arrow-forward");
    });

    it("honors Mark Correct for a paused close voice answer", async () => {
      mockSettings.disableAutoProgressOnCloseAnswer = true;
      const onAnswer = jest.fn();
      const screen = renderQuestion({ onAnswer });
      await startVoiceCapture(screen);
      await act(async () => {
        mockSpeechListeners.get("result")?.(result("grounf"));
        jest.advanceTimersByTime(800);
      });
      expect(StyleSheet.flatten(getSubmitButton(screen).props.style).backgroundColor).toBe("#ff9800");
      expect(onAnswer).not.toHaveBeenCalled();
      fireEvent.press(screen.getByText("Mark Correct"));
      await act(async () => {
        mockSpeechListeners.get("result")?.(result("sushi"));
        mockSpeechListeners.get("end")?.({});
        jest.advanceTimersByTime(1000);
      });
      expect(onAnswer).toHaveBeenCalledTimes(1);
      expect(onAnswer).toHaveBeenCalledWith(radicalItem, "meaning", true, false, false);
      expect(getSubmitButton(screen).props.children.props.name).toBe("arrow-forward");
    });

    it("retries only after end, ignoring the preceding aborted error and stale results", async () => {
      const onAnswer = jest.fn();
      const screen = renderAudioQuestion(onAnswer);
      await startVoiceCapture(screen);
      act(() => mockSpeechListeners.get("result")?.(result("cat", false)));
      fireEvent.press(screen.getByText("refresh"));
      await act(async () => {
        mockSpeechListeners.get("error")?.({ error: "aborted" });
        mockSpeechListeners.get("result")?.(result("sushi"));
      });
      expect(ExpoSpeechRecognitionModule.start).toHaveBeenCalledTimes(1);
      await act(async () => mockSpeechListeners.get("end")?.({}));
      expect(ExpoSpeechRecognitionModule.start).toHaveBeenCalledTimes(2);
      act(() => mockSpeechListeners.get("start")?.({}));
      await act(async () => {
        mockSpeechListeners.get("result")?.(result("sushi"));
        jest.advanceTimersByTime(1000);
      });
      expect(onAnswer).toHaveBeenCalledTimes(1);
      expect(onAnswer).toHaveBeenCalledWith(audioItem, "meaning", false, true, false);
    });

    it.each(["question", "setting", "unmount"] as const)(
      "cancels pending voice confirmation on %s change",
      async (change) => {
        const onAnswer = jest.fn();
        const screen = renderAudioQuestion(onAnswer);
        await startVoiceCapture(screen);
        act(() => mockSpeechListeners.get("result")?.(result("cat", false)));
        if (change === "unmount") {
          screen.unmount();
        } else {
          if (change === "setting") mockSettings.voiceReviewAnswersEnabled = false;
          screen.rerender(
            <ReviewQuestionScreen item={change === "question" ? { ...audioItem, id: 3 } : audioItem} questionType="meaning" onAnswer={onAnswer} />,
          );
        }
        await act(async () => jest.advanceTimersByTime(1000));
        expect(onAnswer).not.toHaveBeenCalled();
      },
    );

    it("does not start recognition after permissions resolve for an old question", async () => {
      const onAnswer = jest.fn();
      const screen = renderAudioQuestion(onAnswer);
      await act(async () => {});
      const permissions = jest.mocked(ExpoSpeechRecognitionModule.getPermissionsAsync);
      const permissionResult = await permissions();
      let resolvePermissions!: (value: typeof permissionResult) => void;
      permissions.mockImplementationOnce(() => new Promise((resolve) => { resolvePermissions = resolve; }));
      await act(async () => fireEvent.press(screen.getByText("mic")));
      screen.rerender(<ReviewQuestionScreen item={{ ...audioItem, id: 3 }} questionType="meaning" onAnswer={onAnswer} />);
      await act(async () => resolvePermissions(permissionResult));
      expect(ExpoSpeechRecognitionModule.start).not.toHaveBeenCalled();
    });
  });

  it("grades the full native romaji snapshot through the real kana input", async () => {
    mockUseRealKanaInput = true;
    const item = {
      ...audioItem,
      subject: {
        ...audioItem.subject,
        data: {
          characters: "気分",
          meanings: [{ meaning: "feeling", primary: true, accepted_answer: true }],
          readings: [{ reading: "きぶん", primary: true, accepted_answer: true }],
        },
      },
    };
    const onAnswer = jest.fn();
    const screen = render(
      <ReviewQuestionScreen item={item} questionType="reading" onAnswer={onAnswer} />,
    );
    const input = screen.getByTestId("answer-input");
    fireEvent.changeText(input, "kib");
    fireEvent(input, "submitEditing", { nativeEvent: { text: "kibun" } });

    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    expect(onAnswer).toHaveBeenCalledWith(item, "reading", true, false, false);
  });

  it("uses the native meaning snapshot through the real input in the same event batch", async () => {
    mockUseRealKanaInput = true;
    const onAnswer = jest.fn();
    const screen = renderQuestion({ onAnswer });
    const input = screen.getByTestId("answer-input");

    act(() => {
      input.props.onChangeText("g");
      input.props.onSubmitEditing({ nativeEvent: { text: "ground" } });
    });

    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    expect(onAnswer).toHaveBeenCalledWith(radicalItem, "meaning", true, false, false);
  });

  it("keeps a real-input answer when submitting immediately after a question change", async () => {
    mockUseRealKanaInput = true;
    mockSettings.disableAutoProgressOnCorrect = true;
    const onAnswer = jest.fn();
    const screen = renderQuestion({ onAnswer });
    screen.rerender(
      <ReviewQuestionScreen
        item={{ ...radicalItem, id: 2 }}
        questionType="meaning"
        onAnswer={onAnswer}
      />,
    );
    const input = screen.getByTestId("answer-input");
    fireEvent.changeText(input, "g");
    fireEvent(input, "submitEditing", { nativeEvent: { text: "ground" } });

    await waitFor(() => expect(screen.getByDisplayValue("ground")).toBeTruthy());
    expect(screen.getByDisplayValue("ground").props.editable).toBe(false);
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    "grades the full reading submit snapshot with automatic Japanese keyboard %s",
    async (autoSwitchKeyboard) => {
      mockSettings.autoSwitchKeyboard = autoSwitchKeyboard;
      mockGetAllSubjects.mockResolvedValue([audioItem.subject]);
      const onAnswer = jest.fn();
      const screen = render(
        <ReviewQuestionScreen item={audioItem} questionType="reading" onAnswer={onAnswer} />,
      );
      const input = screen.getByTestId("answer-input");
      fireEvent.changeText(input, "ね");
      fireEvent(input, "submitEditing", { nativeEvent: { text: "ねこ" } });

      await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
      expect(onAnswer).toHaveBeenCalledWith(audioItem, "reading", true, false, false);
    },
  );

  it.each([
    { questionType: "meaning", partial: "c", answer: "cat" },
    { questionType: "reading", partial: "ね", answer: "ねこ" },
  ] as const)(
    "the submit button uses the last $questionType change without waiting for a render",
    async ({ questionType, partial, answer }) => {
      mockGetAllSubjects.mockResolvedValue([audioItem.subject]);
      const onAnswer = jest.fn();
      const screen = render(
        <ReviewQuestionScreen item={audioItem} questionType={questionType} onAnswer={onAnswer} />,
      );
      const input = screen.getByTestId("answer-input");
      fireEvent.changeText(input, partial);

      act(() => {
        input.props.onChangeText(answer);
        fireEvent.press(screen.getByText("arrow-forward"));
      });

      await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
      expect(onAnswer).toHaveBeenCalledWith(audioItem, questionType, true, false, false);
    },
  );

  it.each([
    { setting: "disableAutoProgressOnWrong", answer: "underground", color: "#f44336" },
    { setting: "disableAutoProgressOnCorrect", answer: "ground", color: "#4caf50" },
    { setting: "disableAutoProgressOnCloseAnswer", answer: "grounf", color: "#ff9800" },
  ] as const)(
    "preserves the full submitted answer when $setting is enabled",
    async ({ setting, answer, color }) => {
      mockSettings[setting] = true;
      const onAnswer = jest.fn();
      const screen = renderQuestion({ onAnswer });
      const input = screen.getByTestId("answer-input");
      fireEvent.changeText(input, "g");
      fireEvent(input, "submitEditing", { nativeEvent: { text: answer } });

      await waitFor(() => expect(screen.getByDisplayValue(answer)).toBeTruthy());
      expect(onAnswer).not.toHaveBeenCalled();
      expect(screen.getByDisplayValue(answer).props.editable).toBe(false);
      expect(StyleSheet.flatten(getSubmitButton(screen).props.style).backgroundColor).toBe(color);
      expect(getSubmitButton(screen).props.children.props.name).toBe("chevron-forward");
    },
  );

  it.each([false, true])(
    "treats an empty native submission as empty with skipping %s despite a stale answer",
    async (allowSkippingReviews) => {
      mockSettings.allowSkippingReviews = allowSkippingReviews;
      const onAnswer = jest.fn();
      const onSkip = jest.fn();
      const screen = renderQuestion({ onAnswer, onSkip });
      const input = screen.getByTestId("answer-input");
      fireEvent.changeText(input, "ground");
      fireEvent(input, "submitEditing", { nativeEvent: { text: "" } });

      await act(async () => {});
      expect(onAnswer).not.toHaveBeenCalled();
      expect(onSkip).toHaveBeenCalledTimes(allowSkippingReviews ? 1 : 0);
    },
  );

  it("does not rerender the review screen for each typed character", async () => {
    const screen = renderQuestion();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    mockReadReviewSettings.mockClear();

    for (const text of ["g", "gr", "gro", "grou", "groun", "ground"]) {
      fireEvent.changeText(screen.getByTestId("answer-input"), text);
    }

    expect(mockReadReviewSettings).not.toHaveBeenCalled();
    expect(screen.getByTestId("answer-input").props.value).toBe("ground");
  });

  it.each(["first", "next"])(
    "keeps text entered immediately after the %s question appears",
    async (presentation) => {
      const onAnswer = jest.fn();
      const screen = renderQuestion({ onAnswer });
      if (presentation === "next") {
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 20));
        });
        screen.rerender(
          <ReviewQuestionScreen
            item={{ ...radicalItem, id: 2 }}
            questionType="meaning"
            onAnswer={onAnswer}
          />,
        );
      }
      fireEvent.changeText(screen.getByTestId("answer-input"), "ground");

      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
      });

      expect(screen.getByTestId("answer-input").props.value).toBe("ground");
      fireEvent.press(screen.getByText("arrow-forward"));
      await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
      expect(onAnswer.mock.calls[0][2]).toBe(true);
    },
  );

  it.each([false, true])(
    "honors synonym acceptance %s when the native submit contains the complete synonym",
    async (acceptUserSynonymsAsAnswers) => {
      mockSettings.acceptUserSynonymsAsAnswers = acceptUserSynonymsAsAnswers;
      const onAnswer = jest.fn();
      const screen = render(
        <ReviewQuestionScreen
          item={radicalItem}
          questionType="meaning"
          studyMaterials={{ meaning_synonyms: ["earth"] }}
          onAnswer={onAnswer}
        />,
      );
      const input = screen.getByTestId("answer-input");
      fireEvent.changeText(input, "e");
      fireEvent(input, "submitEditing", { nativeEvent: { text: "earth" } });

      await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
      expect(onAnswer).toHaveBeenCalledWith(
        radicalItem,
        "meaning",
        acceptUserSynonymsAsAnswers,
        !acceptUserSynonymsAsAnswers,
        false,
      );
    },
  );

  it.each([
    { answer: "cat", correct: true },
    { answer: "sushi", correct: false },
  ])("keeps the voice answer $answer separate from typed input", async ({ answer, correct }) => {
    mockSettings.voiceReviewAnswersEnabled = true;
    const onAnswer = jest.fn();
    const screen = renderAudioQuestion(onAnswer);
    await startVoiceCapture(screen);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    fireEvent.changeText(screen.getByTestId("answer-input"), "dog");

    await act(async () => {
      mockSpeechListeners.get("result")?.({
        isFinal: true,
        results: [{ transcript: answer, confidence: 1 }],
      });
      await new Promise((resolve) => setTimeout(resolve, correct ? 800 : 20));
    });

    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    expect(onAnswer).toHaveBeenCalledWith(audioItem, "meaning", correct, !correct, false);
  });

  it.each(["meaning", "reading"] as const)(
    "keeps the multiple choice switch out of %s questions",
    async (questionType) => {
      const screen = render(
        <ReviewQuestionScreen item={audioItem} questionType={questionType} onAnswer={jest.fn()} />,
      );
      expect(await screen.findByTestId("answer-input")).toBeTruthy();
      expect(screen.queryByRole("switch", { name: "Multiple choice" })).toBeNull();
      expect(screen.queryByLabelText("Use multiple choice")).toBeNull();
      expect(screen.queryByLabelText("Switch to typing")).toBeNull();
      expect(mockGetAllSubjects).not.toHaveBeenCalled();
    },
  );

  it("returns to typing when multiple choice is turned off in settings", async () => {
    mockSettings.reviewMultipleChoiceEnabled = true;
    const question = <ReviewQuestionScreen item={audioItem} questionType="reading" onAnswer={jest.fn()} />;
    const screen = render(question);
    await screen.findByRole("button", { name: /\d\. ねこ$/ });

    expect(screen.queryByLabelText("Switch to typing")).toBeNull();
    expect(screen.queryByText("Type instead")).toBeNull();
    mockSettings.reviewMultipleChoiceEnabled = false;
    screen.rerender(<ReviewQuestionScreen item={audioItem} questionType="reading" onAnswer={jest.fn()} />);

    expect(screen.getByTestId("answer-input")).toBeTruthy();
    expect(screen.queryByLabelText("Switch to typing")).toBeNull();
    expect(screen.queryByLabelText("Use multiple choice")).toBeNull();
    expect(screen.queryByRole("button", { name: /\d\. ねこ$/ })).toBeNull();
  });

  it.each([
    { questionType: "reading", answer: "がっこう", correct: true },
    { questionType: "reading", answer: "学校", correct: true },
    { questionType: "reading", answer: "ねこ", correct: false },
    { questionType: "meaning", answer: "school", correct: true },
    { questionType: "meaning", answer: "cat", correct: false },
  ] as const)(
    "preserves normal typed $questionType grading for $answer with multiple choice off",
    async ({ questionType, answer, correct }) => {
      const item = {
        ...audioItem,
        subject: {
          ...audioItem.subject,
          data: {
            characters: "学校",
            meanings: [{ meaning: "School", primary: true, accepted_answer: true }],
            readings: [{ reading: "がっこう", primary: true, accepted_answer: true }],
          },
        },
      };
      const onAnswer = jest.fn();
      const screen = render(
        <ReviewQuestionScreen
          item={item}
          questionType={questionType}
          onAnswer={onAnswer}
          acceptCharactersAsCorrectForReading
        />,
      );
      const input = await screen.findByTestId("answer-input");
      expect(mockGetAllSubjects).not.toHaveBeenCalled();
      fireEvent.changeText(input, answer);
      fireEvent(input, "submitEditing");
      await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
      expect(onAnswer).toHaveBeenCalledWith(item, questionType, correct, !correct, false);
    },
  );

  it.each(["meaning", "reading"] as const)(
    "keeps regular review %s questions multiple choice when kanji answers are also accepted",
    async (questionType) => {
      mockSettings.reviewMultipleChoiceEnabled = true;
      mockGetAllSubjects.mockResolvedValue(
        ["Dog", "Bird", "Horse"].map((meaning, index) => ({
          ...audioItem.subject,
          id: index + 10,
          data: {
            ...audioItem.subject.data,
            meanings: [{ meaning, primary: true, accepted_answer: true }],
          },
        })),
      );
      const onAnswer = jest.fn();
      const screen = render(
        <ReviewQuestionScreen
          item={audioItem}
          questionType={questionType}
          onAnswer={onAnswer}
          acceptCharactersAsCorrectForReading
        />,
      );
      const answer = await screen.findByRole("button", {
        name: questionType === "reading" ? /\d\. ねこ$/ : /\d\. Cat$/,
      });
      expect(screen.getAllByRole("button").filter((button) => /^\d\. /.test(button.props.accessibilityLabel))).toHaveLength(4);
      expect(screen.queryByTestId("answer-input")).toBeNull();
      fireEvent.press(answer);
      await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(audioItem, questionType, true, false, false));
    },
  );

  it.each([
    { requireSubjectCharactersForReading: true },
    { customAcceptedReadingAnswers: ["ねこ", "猫", "こねこ"] },
  ])("preserves typing for a custom reading exercise with %j", async (readingMode) => {
    mockSettings.reviewMultipleChoiceEnabled = true;
    const screen = render(
      <ReviewQuestionScreen
        item={audioItem}
        questionType="reading"
        onAnswer={jest.fn()}
        acceptCharactersAsCorrectForReading
        {...readingMode}
      />,
    );
    expect(await screen.findByTestId("answer-input")).toBeTruthy();
    expect(mockGetAllSubjects).not.toHaveBeenCalled();
  });

  it.each(["another-user", null])(
    "makes multiple choice available with a saved enabled preference for %s",
    async (username) => {
      mockAuthState.userData = username ? { username } : null;
      mockSettings.reviewMultipleChoiceEnabled = true;
      const screen = render(
        <ReviewQuestionScreen item={audioItem} questionType="reading" onAnswer={jest.fn()} />,
      );
      await screen.findByRole("button", { name: /\d\. ねこ$/ });
      expect(screen.getAllByRole("button").filter((button) => /^\d\. /.test(button.props.accessibilityLabel))).toHaveLength(4);
      expect(screen.queryByTestId("answer-input")).toBeNull();
      expect(screen.queryByLabelText("Switch to typing")).toBeNull();
    },
  );

  it("keeps multiple choice enabled when switching accounts", async () => {
    mockSettings.reviewMultipleChoiceEnabled = true;
    const question = <ReviewQuestionScreen item={audioItem} questionType="reading" onAnswer={jest.fn()} />;
    const screen = render(question);
    await screen.findByRole("button", { name: /\d\. ねこ$/ });
    mockAuthState.userData = { username: "another-user" };
    screen.rerender(<ReviewQuestionScreen item={audioItem} questionType="reading" onAnswer={jest.fn()} />);
    expect(await screen.findByRole("button", { name: /\d\. ねこ$/ })).toBeTruthy();
    expect(screen.queryByTestId("answer-input")).toBeNull();
    expect(screen.queryByLabelText("Switch to typing")).toBeNull();
    expect(mockSettings.reviewMultipleChoiceEnabled).toBe(true);
    expect(mockSettings.setReviewMultipleChoiceEnabled).not.toHaveBeenCalled();
  });

  it("submits a reading choice once and accepts the next occurrence of the same question", async () => {
    mockSettings.reviewMultipleChoiceEnabled = true;
    const onAnswer = jest.fn();
    const screen = render(<ReviewQuestionScreen item={audioItem} questionType="reading" onAnswer={onAnswer} showHeader={false} />);
    const correct = await screen.findByRole("button", { name: /\d\. ねこ$/ });
    expect(screen.queryByTestId("answer-input")).toBeNull();
    fireEvent.press(correct);
    fireEvent.press(correct);
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    expect(onAnswer).toHaveBeenLastCalledWith(audioItem, "reading", true, false, false);
    const next = await screen.findByRole("button", { name: /\d\. ねこ$/ });
    await waitFor(() => expect(next.props.accessibilityState.disabled).toBe(false));
    fireEvent.press(next);
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(2));
  });

  it.each(["1", "2", "3", "4"])("submits displayed choice %s using an external keyboard only once", async (key) => {
    mockSettings.reviewMultipleChoiceEnabled = true;
    const onAnswer = jest.fn();
    const screen = render(<ReviewQuestionScreen item={audioItem} questionType="reading" onAnswer={onAnswer} />);
    await screen.findByRole("button", { name: /\d\. ねこ$/ });
    const choice = screen.getAllByRole("button").find(button => button.props.accessibilityLabel.startsWith(`${key}. `))!;
    const correct = choice.props.accessibilityLabel.endsWith("ねこ");
    const keyboard = screen.getByTestId("multiple-choice-keyboard");
    const event = { nativeEvent: { unicodeChar: key, hasNoModifiers: true } };
    act(() => {
      fireEvent(keyboard, "keyUpPress", event);
      fireEvent(keyboard, "keyUpPress", event);
      fireEvent.press(choice);
    });
    if (!correct) fireEvent.press(await screen.findByText("Mark Incorrect"));
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    expect(onAnswer).toHaveBeenCalledWith(audioItem, "reading", correct, !correct, false);
  });

  it.each([["x", false], ["c", true]] as const)(
    "keeps Android grading shortcut %s focusable in touch mode after tapping a wrong choice",
    async (key, correct) => {
      const platform = jest.replaceProperty(Platform, "OS", "android");
      try {
        mockSettings.reviewMultipleChoiceEnabled = true;
        mockSettings.disableAutoProgressOnWrong = true;
        const onAnswer = jest.fn();
        const screen = render(<ReviewQuestionScreen item={audioItem} questionType="reading" onAnswer={onAnswer} />);
        await screen.findByRole("button", { name: /\d\. ねこ$/ });
        const wrong = screen.getAllByRole("button", { name: /^\d\. / }).find(
          (button) => !button.props.accessibilityLabel.endsWith("ねこ"),
        )!;
        fireEvent.press(wrong);
        const keyboard = await screen.findByTestId("review-shortcuts");
        expect(keyboard.props.hasTVPreferredFocus).toBe(true);
        fireEvent(keyboard, "keyUpPress", { nativeEvent: { unicodeChar: key, hasNoModifiers: true } });
        await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(audioItem, "reading", correct, !correct, false));
        expect(onAnswer).toHaveBeenCalledTimes(1);
      } finally {
        platform.restore();
      }
    },
  );

  it("keeps keyboard answers inactive during navigation and resumes on return", async () => {
    mockSettings.reviewMultipleChoiceEnabled = true;
    const onAnswer = jest.fn();
    const props = { item: audioItem, questionType: "reading" as const, onAnswer };
    const screen = render(<ReviewQuestionScreen {...props} />);
    await screen.findByRole("button", { name: /\d\. ねこ$/ });
    mockScreenFocused = false;
    screen.rerender(<ReviewQuestionScreen {...props} />);
    fireEvent(screen.getByTestId("multiple-choice-keyboard"), "keyUpPress", { nativeEvent: { unicodeChar: "1", hasNoModifiers: true } });
    expect(onAnswer).not.toHaveBeenCalled();
    mockScreenFocused = true;
    screen.rerender(<ReviewQuestionScreen {...props} />);
    const firstIsCorrect = screen.getAllByRole("button").some(button => button.props.accessibilityLabel === "1. ねこ");
    fireEvent(screen.getByTestId("multiple-choice-keyboard"), "keyUpPress", { nativeEvent: { unicodeChar: "1", hasNoModifiers: true } });
    if (!firstIsCorrect) fireEvent.press(await screen.findByText("Mark Incorrect"));
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
  });

  it("locks number selection after a keyboard answer while preserving correction controls", async () => {
    mockSettings.reviewMultipleChoiceEnabled = true;
    mockSettings.disableAutoProgressOnWrong = true;
    const onAnswer = jest.fn();
    const screen = render(<ReviewQuestionScreen item={audioItem} questionType="reading" onAnswer={onAnswer} showHeader={false} />);
    await screen.findByRole("button", { name: /\d\. ねこ$/ });
    const wrong = screen.getAllByRole("button").find(button => /^\d\. /.test(button.props.accessibilityLabel) && !button.props.accessibilityLabel.endsWith("ねこ"))!;
    fireEvent(screen.getByTestId("multiple-choice-keyboard"), "keyUpPress", { nativeEvent: { unicodeChar: wrong.props.accessibilityLabel[0], hasNoModifiers: true } });
    await screen.findByText("Incorrect");
    expect(onAnswer).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText("Mark Incorrect"));
    await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(audioItem, "reading", false, true, false));
  });

  it.each(["meaning", "reading"] as const)(
    "answers back-to-back multiple-choice questions by keyboard with %s first",
    async (firstType) => {
      mockSettings.reviewMultipleChoiceEnabled = true;
      const animals = ["Dog", "Bird", "Horse"].map((meaning, index) => ({
        ...audioItem.subject, id: index + 10,
        data: { ...audioItem.subject.data, meanings: [{ meaning, primary: true, accepted_answer: true }] },
      }));
      mockGetAllSubjects.mockResolvedValue([audioItem.subject, ...animals]);
      const items = [audioItem, { id: animals[0].id, subject: animals[0] }];
      const onAnswer = jest.fn();
      const queue = buildReviewQuestionQueue(items, {
        backToBack: true, questionTypeOrderEnabled: true, questionTypeOrder: firstType,
      });
      expect(queue.map(question => question.itemId)).toEqual([audioItem.id, audioItem.id, 10, 10]);
      function BackToBackReview() {
        const [index, setIndex] = React.useState(0);
        const question = queue[index];
        if (!question) return <Text>Session complete</Text>;
        const item = items.find(item => item.id === question.itemId)!;
        return <ReviewQuestionScreen
          item={item} questionType={question.type} currentItem={index}
          acceptCharactersAsCorrectForReading
          onAnswer={(...args) => { onAnswer(...args); setIndex(value => value + 1); }}
        />;
      }
      const screen = render(<BackToBackReview />);
      for (const question of queue) {
        const item = items.find(item => item.id === question.itemId)!;
        const name = question.type === "reading" ? /\d\. ねこ$/ : new RegExp(`\\d\\. ${item.subject.data.meanings[0].meaning}$`);
        const answer = await screen.findByRole("button", { name });
        expect(screen.queryByTestId("answer-input")).toBeNull();
        await waitFor(() => expect(answer.props.accessibilityState.disabled).toBe(false));
        fireEvent(screen.getByTestId("multiple-choice-keyboard"), "keyUpPress", {
          nativeEvent: { unicodeChar: answer.props.accessibilityLabel[0], hasNoModifiers: true },
        });
        await waitFor(() => expect(onAnswer).toHaveBeenLastCalledWith(item, question.type, true, false, false));
      }
      expect(await screen.findByText("Session complete")).toBeTruthy();
      expect(onAnswer).toHaveBeenCalledTimes(4);
    },
  );

  it("counts a close reading distractor as wrong without offering a typing retry", async () => {
    mockSettings.reviewMultipleChoiceEnabled = true;
    const onAnswer = jest.fn();
    const screen = render(<ReviewQuestionScreen item={audioItem} questionType="reading" onAnswer={onAnswer} showHeader={false} />);
    await screen.findByRole("button", { name: /\d\. ねこ$/ });
    const wrong = screen.getAllByRole("button").find((button) => /^\d\. /.test(button.props.accessibilityLabel) && !button.props.accessibilityLabel.endsWith("ねこ"));
    expect(wrong).toBeDefined();
    fireEvent.press(wrong!);
    fireEvent.press(await screen.findByText("Mark Incorrect"));
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    expect(onAnswer).toHaveBeenCalledWith(audioItem, "reading", false, true, false);
  });

  it("shows the existing correction actions after a wrong choice", async () => {
    mockSettings.reviewMultipleChoiceEnabled = true;
    mockSettings.disableAutoProgressOnWrong = true;
    const onAnswer = jest.fn();
    const screen = render(<ReviewQuestionScreen item={audioItem} questionType="reading" onAnswer={onAnswer} showHeader={false} />);
    await screen.findByRole("button", { name: /\d\. ねこ$/ });
    const wrong = screen.getAllByRole("button").find((button) => /^\d\. /.test(button.props.accessibilityLabel) && !button.props.accessibilityLabel.endsWith("ねこ"));
    fireEvent.press(wrong!);
    await screen.findByText("Incorrect");
    expect(onAnswer).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText("Mark Incorrect"));
    await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(audioItem, "reading", false, true, false));
  });

  it.each([false, true])("records I don't know once with inline details %s", async (details) => {
    mockSettings.reviewMultipleChoiceEnabled = true;
    mockSettings.disableAutoProgressOnWrong = false;
    mockSettings.showAnswerStopSubjectDetails = details;
    const onAnswer = jest.fn();
    const screen = render(<ReviewQuestionScreen item={audioItem} questionType="meaning" onAnswer={onAnswer} showHeader={false} />);
    const unknown = await screen.findByRole("button", { name: "I don't know" });
    fireEvent.press(unknown);
    fireEvent.press(unknown);
    const wrong = await screen.findByText(details ? "Mark Wrong" : "Mark Incorrect");
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.queryByText("Add as Synonym")).toBeNull();
    fireEvent.press(wrong);
    fireEvent.press(wrong);
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    expect(onAnswer).toHaveBeenCalledWith(audioItem, "meaning", false, true, false);
  });

  it.each([false, true])("honors stop on correct %s for multiple choice", async (pause) => {
    mockSettings.reviewMultipleChoiceEnabled = true;
    mockSettings.disableAutoProgressOnCorrect = pause;
    const onAnswer = jest.fn();
    const screen = render(<ReviewQuestionScreen item={audioItem} questionType="reading" onAnswer={onAnswer} showHeader={false} />);
    const choice = await screen.findByRole("button", { name: /\d\. ねこ$/ });
    fireEvent.press(choice);
    fireEvent.press(choice);
    if (pause) {
      const next = await screen.findByText("Continue");
      expect(onAnswer).not.toHaveBeenCalled();
      fireEvent.press(next);
    }
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    expect(onAnswer).toHaveBeenCalledWith(audioItem, "reading", true, false, false);
  });

  it.each([false, true])("can mark an accidentally correct choice wrong with inline details %s", async (details) => {
    mockSettings.reviewMultipleChoiceEnabled = true;
    mockSettings.disableAutoProgressOnCorrect = true;
    mockSettings.showAnswerStopSubjectDetails = details;
    const onAnswer = jest.fn();
    const screen = render(<ReviewQuestionScreen item={audioItem} questionType="reading" onAnswer={onAnswer} showHeader={false} />);
    fireEvent.press(await screen.findByRole("button", { name: /\d\. ねこ$/ }));
    const wrong = await screen.findByText("Mark Wrong");
    expect(onAnswer).not.toHaveBeenCalled();
    fireEvent.press(wrong);
    fireEvent.press(wrong);
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    expect(onAnswer).toHaveBeenCalledWith(audioItem, "reading", false, true, false);
  });

  it("hides the floating Wrap Up, search and Jitai buttons on the paused detail screen", async () => {
    mockSettings.disableAutoProgressOnCorrect = true;
    mockSettings.showAnswerStopSubjectDetails = true;
    mockSettings.reviewSearchButtonEnabled = true;
    mockSettings.jitaiEnabled = true;
    const screen = render(
      <ReviewQuestionScreen
        item={radicalItem}
        questionType="meaning"
        onAnswer={jest.fn()}
        isWrapUpAvailable
        onWrapUp={jest.fn()}
        showHeader={false}
        showBackgroundColor={false}
      />,
    );
    const floatingTools = () => [
      screen.queryByLabelText(/^Wrap up after/),
      screen.queryByLabelText("Open search"),
      screen.queryByLabelText(/font for this question$/),
    ];
    expect(floatingTools().every(Boolean)).toBe(true);

    fireEvent(screen.getByTestId("answer-input"), "submitEditing", {
      nativeEvent: { text: "ground" },
    });
    await screen.findByText("Edit meaning note");
    expect(floatingTools()).toEqual([null, null, null]);
  });

  const renderWithPreviousAnswerUndo = (onMarkPreviousAnswerWrong: jest.Mock) => {
    const onAnswer = jest.fn();
    const screen = render(
      <ReviewQuestionScreen
        item={radicalItem}
        questionType="meaning"
        onAnswer={onAnswer}
        onMarkPreviousAnswerWrong={onMarkPreviousAnswerWrong}
        showHeader={false}
        showBackgroundColor={false}
      />,
    );
    return { screen, onAnswer };
  };

  it.each([true, false])("keeps only the scored card and stats after Extra Study (correct: %s)", async correct => {
    const onAnswer = jest.fn();
    const props = { item: radicalItem, questionType: "meaning" as const, onAnswer, totalItems: 1 };
    const screen = render(<ReviewQuestionScreen {...props} extraStudyComplete={false} />);
    fireEvent.changeText(screen.getByTestId("answer-input"), correct ? "ground" : "cloud");
    fireEvent.press(getSubmitButton(screen));
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    screen.rerender(
      <ReviewQuestionScreen {...props} extraStudyComplete currentItem={1}
        completedCount={1} correctAnswersCount={Number(correct)} />,
    );

    expect(screen.getByLabelText("1 items completed")).toBeTruthy();
    expect(screen.getByLabelText(correct ? "100% answer accuracy" : "0% answer accuracy")).toBeTruthy();
    expect(screen.getByLabelText(correct ? /Previous answer: .*, correct$/ : /Previous answer: .*, incorrect$/)).toBeDisabled();
    expect(screen.queryByTestId("review-prompt-host")).toBeNull();
    expect(screen.queryByTestId("answer-input")).toBeNull();
  });

  it("keeps a standard review interactive even when the counters reach the total", () => {
    const screen = render(
      <ReviewQuestionScreen item={radicalItem} questionType="meaning" onAnswer={jest.fn()}
        totalItems={1} currentItem={1} completedCount={1} correctAnswersCount={1} />,
    );
    expect(screen.getByTestId("review-prompt-host")).toBeTruthy();
    expect(screen.getByTestId("answer-input")).toBeTruthy();
  });

  it("keeps correct typed answers auto-advancing and offers Mark Wrong from the previous card", async () => {
    mockSettings.allowMarkingCorrectAnswersWrong = true;
    const onMarkPreviousAnswerWrong = jest.fn(() => true);
    const { screen, onAnswer } = renderWithPreviousAnswerUndo(onMarkPreviousAnswerWrong);
    fireEvent.changeText(screen.getByTestId("answer-input"), "ground");
    fireEvent.press(getSubmitButton(screen));
    await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(radicalItem, "meaning", true, false, false));
    expect(screen.queryByText("Continue")).toBeNull();
    expect(screen.queryByLabelText("Mark previous answer wrong")).toBeNull();

    fireEvent.press(screen.getByLabelText(/^Previous answer: .*, correct$/));
    fireEvent.press(screen.getByLabelText("Mark previous answer wrong"));

    expect(onMarkPreviousAnswerWrong).toHaveBeenCalledWith(
      { id: radicalItem.id, subject: radicalItem.subject },
      "meaning",
    );
    expect(screen.getByLabelText(/^Previous answer: .*, incorrect$/)).toBeTruthy();
    expect(screen.queryByLabelText("Mark previous answer wrong")).toBeNull();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("explains when the previous answer was already saved", async () => {
    mockSettings.allowMarkingCorrectAnswersWrong = true;
    const onMarkPreviousAnswerWrong = jest.fn(() => false);
    const { screen, onAnswer } = renderWithPreviousAnswerUndo(onMarkPreviousAnswerWrong);
    fireEvent.changeText(screen.getByTestId("answer-input"), "ground");
    fireEvent.press(getSubmitButton(screen));
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    fireEvent.press(screen.getByLabelText(/^Previous answer: .*, correct$/));
    fireEvent.press(screen.getByLabelText("Mark previous answer wrong"));
    expect(mockAlert).toHaveBeenCalledWith("Already Saved", expect.any(String));
    expect(screen.getByLabelText(/^Previous answer: .*, correct$/)).toBeTruthy();
  });

  it("opens previous answer details directly when the option is off", async () => {
    jest.useFakeTimers({ doNotFake: ["setImmediate", "queueMicrotask", "performance"] });
    try {
      const onMarkPreviousAnswerWrong = jest.fn(() => true);
      const { screen, onAnswer } = renderWithPreviousAnswerUndo(onMarkPreviousAnswerWrong);
      fireEvent.changeText(screen.getByTestId("answer-input"), "ground");
      fireEvent.press(getSubmitButton(screen));
      await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
      fireEvent.press(screen.getByLabelText(/^Previous answer: .*, correct$/));
      expect(screen.queryByLabelText("Mark previous answer wrong")).toBeNull();
      act(() => jest.advanceTimersByTime(400));
      expect(router.push).toHaveBeenCalled();
      expect(onMarkPreviousAnswerWrong).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it("offers Mark Wrong on a paused correct typed answer when both options are on", async () => {
    mockSettings.allowMarkingCorrectAnswersWrong = true;
    mockSettings.disableAutoProgressOnCorrect = true;
    const onAnswer = jest.fn();
    const screen = renderQuestion({ onAnswer });
    fireEvent.changeText(screen.getByTestId("answer-input"), "ground");
    fireEvent.press(getSubmitButton(screen));
    fireEvent.press(await screen.findByText("Mark Wrong"));
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    expect(onAnswer).toHaveBeenCalledWith(radicalItem, "meaning", false, true, false);
  });

  it("requires a typed answer before burn and restores the usual controls on the next item", async () => {
    mockSettings.ankiCardMode = true;
    mockSettings.ankiGroupQuestions = true;
    mockSettings.reviewMultipleChoiceEnabled = true;
    mockSettings.voiceReviewAnswersEnabled = true;
    const onAnswer = jest.fn();
    const item = { ...radicalItem, srsStage: 8 };
    const screen = render(<ReviewQuestionScreen
      item={item} questionType="meaning" onAnswer={onAnswer} forceTypedAnswer
    />);
    expect(screen.queryByText("Tap anywhere to see the answer")).toBeNull();
    expect(screen.queryByLabelText("Start voice answers")).toBeNull();
    expect(mockGetAllSubjects).not.toHaveBeenCalled();
    fireEvent.changeText(screen.getByTestId("answer-input"), "ground");
    fireEvent.press(getSubmitButton(screen));
    await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(item, "meaning", true, false, false));

    screen.rerender(<ReviewQuestionScreen item={audioItem} questionType="meaning" onAnswer={onAnswer} />);
    expect(screen.getByText("Tap anywhere to see the answer")).toBeTruthy();
  });

  it("keeps Anki reveal controls when multiple choice is also enabled", async () => {
    mockSettings.reviewMultipleChoiceEnabled = true;
    mockSettings.ankiCardMode = true;
    const screen = renderAudioQuestion();
    expect(screen.queryByLabelText("Switch to typing")).toBeNull();
    expect(screen.queryByTestId("answer-input")).toBeNull();
    expect(mockGetAllSubjects).not.toHaveBeenCalled();
    expect(mockGetAssignments).not.toHaveBeenCalled();
    expect(screen.getByText("Tap anywhere to see the answer")).toBeTruthy();
  });

  it.each(["meaning", "reading"] as const)("uses flashcard controls for %s with a session override", async (questionType) => {
    mockSettings.ankiCardMode = false;
    mockSettings.ankiCardModeScope = "reading";
    const onAnswer = jest.fn();
    const screen = render(<ReviewQuestionScreen
      item={audioItem}
      questionType={questionType}
      onAnswer={onAnswer}
      ankiSettingsOverride={{ enabled: true, scope: "both", groupQuestions: false }}
    />);
    expect(screen.queryByTestId("answer-input")).toBeNull();
    fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
    fireEvent.press(screen.getByText("Correct"));
    await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(audioItem, questionType, true, false, false));
    expect(mockSettings.ankiCardMode).toBe(false);
    expect(mockSettings.ankiCardModeScope).toBe("reading");
  });

  it("offers Undo for the preceding grade and records an opted-in tap before unmount", () => {
    mockSettings.ankiCardMode = true;
    mockSettings.allowSkippingReviews = true;
    const onUndoLastAnswer = jest.fn();
    const onAnswer = jest.fn();
    const screen = render(<ReviewQuestionScreen
      item={radicalItem} questionType="meaning" onAnswer={onAnswer}
      ankiUndoEnabled onUndoLastAnswer={onUndoLastAnswer} onSkip={jest.fn()}
    />);
    const actions = screen.getAllByRole("button", { name: /^(Undo last answer|Skip this card)$/ });
    expect(actions.map(action => action.props.accessibilityLabel)).toEqual(["Undo last answer", "Skip this card"]);
    expect(within(screen.getByLabelText("Reveal anki answer")).getByLabelText("Undo last answer")).toBe(actions[0]);
    fireEvent.press(actions[0]);
    expect(onUndoLastAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
    fireEvent.press(screen.getByText("Correct"));
    screen.unmount();
    expect(onAnswer).toHaveBeenCalledWith(radicalItem, "meaning", true, false, false);
  });

  it.each([false, true])("keeps Undo outside both buttonless tap zones before and after reveal (left-handed: %s)", (leftHanded) => {
    mockSettings.ankiCardMode = true;
    mockSettings.ankiButtonlessMode = true;
    mockSettings.reviewLeftHandedMode = leftHanded;
    mockSettings.allowSkippingReviews = true;
    const onUndoLastAnswer = jest.fn();
    const onAnswer = jest.fn();
    const props = { item: radicalItem, questionType: "meaning" as const, onAnswer, onSkip: jest.fn(), ankiUndoEnabled: true };
    const screen = render(<ReviewQuestionScreen {...props} />);
    expect(screen.queryByLabelText("Undo last answer")).toBeNull();
    screen.rerender(<ReviewQuestionScreen {...props} onUndoLastAnswer={onUndoLastAnswer} />);
    const revealPane = within(screen.getByLabelText("Reveal anki answer"));
    expect(revealPane.queryByLabelText("Undo last answer")).toBeNull();
    expect(revealPane.getByLabelText("Skip this card")).toBeTruthy();
    const undo = screen.getByRole("button", { name: "Undo last answer" });
    fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
    const pane = screen.getByLabelText("Buttonless anki controls");
    expect(within(pane).queryByLabelText("Undo last answer")).toBeNull();
    expect(screen.getByRole("button", { name: "Undo last answer" })).toBe(undo);
    fireEvent.press(undo);
    expect(onUndoLastAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).not.toHaveBeenCalled();

    fireEvent(pane, "layout", { nativeEvent: { layout: { width: 400, height: 800 } } });
    const tap = { nativeEvent: { pageX: leftHanded ? 60 : 340, pageY: 500 } };
    fireEvent(pane, "responderGrant", tap);
    fireEvent(pane, "responderRelease", tap);
    expect(onAnswer).toHaveBeenCalledWith(radicalItem, "meaning", true, false, false);
    expect(onUndoLastAnswer).toHaveBeenCalledTimes(1);
  });

  it("keeps the previous Anki grade undoable above the input on a typed question", () => {
    mockSettings.ankiCardMode = true;
    mockSettings.ankiButtonlessMode = true;
    const undo = jest.fn();
    const screen = render(<ReviewQuestionScreen
      item={radicalItem} questionType="meaning" onAnswer={jest.fn()}
      ankiSettingsOverride={{ enabled: true, scope: "reading", groupQuestions: false }}
      ankiUndoEnabled onUndoLastAnswer={undo}
    />);
    expect(screen.getByTestId("answer-input")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Undo last answer" }));
    expect(undo).toHaveBeenCalledTimes(1);
  });

  it("uses standard controls when a session disables global Anki mode", () => {
    mockSettings.ankiCardMode = true;
    mockSettings.ankiGroupQuestions = true;
    const screen = render(<ReviewQuestionScreen
      item={audioItem}
      questionType="meaning"
      onAnswer={jest.fn()}
      ankiSettingsOverride={{ enabled: false, scope: "both", groupQuestions: true }}
    />);
    expect(screen.getByTestId("answer-input")).toBeTruthy();
    expect(screen.queryByText("Tap anywhere to see the answer")).toBeNull();
    expect(mockSettings.ankiCardMode).toBe(true);
  });

  it.each([true, false])("only moves a revealed grouped reading above the prompt (%s)", (groupQuestions) => {
    mockSettings.ankiReadingAbovePrompt = true;
    const screen = render(<ReviewQuestionScreen item={audioItem} questionType="meaning" onAnswer={jest.fn()}
      ankiSettingsOverride={{ enabled: true, scope: "both", groupQuestions }} />);
    expect(screen.queryByTestId("anki-reading-above")).toBeNull();
    fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
    expect(Boolean(screen.queryByTestId("anki-reading-above"))).toBe(groupQuestions);
    if (groupQuestions) expect(screen.getAllByText("ねこ")).toHaveLength(1);
    expect(screen.getByText("Cat")).toBeTruthy();
  });

  it("handles Android Back once while focused and releases it on unmount", () => {
    const os = Platform.OS;
    Platform.OS = "android";
    const remove = jest.fn();
    const back = jest.spyOn(BackHandler, "addEventListener").mockReturnValue({ remove });
    try {
      const exit = jest.fn();
      const screen = render(<ReviewQuestionScreen item={audioItem} questionType="reading" onExit={exit} onAnswer={jest.fn()} />);
      const handler = back.mock.calls.at(-1)![1];
      const event = { type: "hardwareBackPress", timeStamp: Date.now() };
      expect(handler(event)).toBe(true);
      expect(handler(event)).toBe(true);
      expect(exit).toHaveBeenCalledTimes(1);
      screen.unmount();
      expect(remove).toHaveBeenCalled();
    } finally {
      back.mockRestore();
      Platform.OS = os;
    }
  });

  it("retains mixed-script input while the learner corrects it", async () => {
    const onAnswer = jest.fn();
    const screen = render(<ReviewQuestionScreen item={audioItem} questionType="reading" onAnswer={onAnswer} />);
    const input = screen.getByTestId("answer-input");
    fireEvent.changeText(input, "ねこx");
    fireEvent(input, "submitEditing", { nativeEvent: { text: "ねこx" } });
    await screen.findByText("Your answer contains non-kana characters.");
    expect(input.props.value).toBe("ねこx");
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it("keeps a resumed grouped flashcard independent of the global grouping setting", async () => {
    const onAnswer = jest.fn();
    const screen = render(<ReviewQuestionScreen
      item={audioItem}
      questionType="meaning"
      onAnswer={onAnswer}
      ankiSettingsOverride={{ enabled: true, scope: "both", groupQuestions: true }}
    />);
    fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
    fireEvent.press(screen.getByText("Correct"));
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(2));
    expect(onAnswer).toHaveBeenNthCalledWith(1, audioItem, "meaning", true, false, true);
    expect(onAnswer).toHaveBeenNthCalledWith(2, audioItem, "reading", true, false, true);
    expect(mockSettings.ankiGroupQuestions).toBe(false);
  });

  it.each([
    ["Meaning wrong", false, true],
    ["Reading wrong", true, false],
    ["Both wrong", false, false],
  ] as const)("grades grouped Anki %s separately (#111)", async (label, meaningCorrect, readingCorrect) => {
    mockSettings.ankiCardMode = true;
    mockSettings.ankiGroupQuestions = true;
    mockSettings.ankiAskIncorrectPart = true;
    const onAnswer = jest.fn();
    const screen = render(<ReviewQuestionScreen item={audioItem} questionType="meaning" onAnswer={onAnswer} />);
    fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
    fireEvent.press(screen.getByText("Wrong"));
    expect(onAnswer).not.toHaveBeenCalled();
    fireEvent.press(screen.getByLabelText(label));
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(2));
    expect(onAnswer).toHaveBeenNthCalledWith(1, audioItem, "meaning", meaningCorrect, !meaningCorrect, true);
    expect(onAnswer).toHaveBeenNthCalledWith(2, audioItem, "reading", readingCorrect, !readingCorrect, true);
  });

  describe("Anki background reveal gestures", () => {
    it("lets drags on revealed answer text reach its scroll view", () => {
      mockSettings.ankiCardMode = true;
      const screen = render(<ReviewQuestionScreen item={audioItem} questionType="meaning" onAnswer={jest.fn()} />);
      fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
      const start = { nativeEvent: { pageX: 200, pageY: 500, target: 1 }, target: 1 };
      let claims = 0;
      let answerScroll;
      for (let node = screen.getByText("Cat"); node; node = node.parent!) {
        if (node.type === ScrollView) answerScroll = node;
        if (typeof node.type === "string" && node.props.onStartShouldSetResponder?.(start)) claims += 1;
      }
      expect(answerScroll?.props.scrollEnabled).toBe(true);
      expect(claims).toBe(0);
    });

    it.each([false, true].flatMap((leftHanded) => (["wrong", "correct", "details", "skip"] as const).map((action) => ({ leftHanded, action }))))(
      "lets a gesture on the revealed answer reach buttonless $action controls (left-handed: $leftHanded)",
      async ({ leftHanded, action }) => {
        mockSettings.reviewLeftHandedMode = leftHanded;
        mockSettings.ankiCardMode = true;
        mockSettings.ankiButtonlessMode = true;
        const onAnswer = jest.fn();
        const onSkip = jest.fn();
        const onViewSubjectDetails = jest.fn();
        const screen = render(<ReviewQuestionScreen item={audioItem} questionType="meaning" onAnswer={onAnswer} onSkip={onSkip} onViewSubjectDetails={onViewSubjectDetails} />);
        fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
        fireEvent(screen.getByLabelText("Buttonless anki controls"), "layout", {
          nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } },
        });

        const tapLeft = (action === "wrong") !== leftHanded;
        const start = { nativeEvent: { pageX: tapLeft ? 0 : 300, pageY: 300, target: 1 }, target: 1 };
        const end = { ...start, nativeEvent: { ...start.nativeEvent, pageY: action === "details" ? 230 : action === "skip" ? 370 : 300 } };
        // Model native responder negotiation from the touched answer outward.
        // Firing the pane directly misses a TouchableOpacity stealing the touch.
        let responder = screen.getByText("Cat");
        while (!(typeof responder.type === "string" && responder.props.onStartShouldSetResponder?.(start))) {
          if (!responder.parent) throw new Error("The answer touch has no responder");
          responder = responder.parent;
        }
        expect(responder.props.accessibilityLabel).toBe("Buttonless anki controls");
        expect(responder.props.accessibilityHint).toContain(
          leftHanded ? "tap left for correct, tap right for wrong" : "tap left for wrong, tap right for correct",
        );
        fireEvent(responder, "responderGrant", start);
        fireEvent(responder, "responderMove", end);
        fireEvent(responder, "responderRelease", end);

        if (action === "details") {
          await waitFor(() => expect(onViewSubjectDetails).toHaveBeenCalledWith(audioItem.subject.id));
          expect(onAnswer).not.toHaveBeenCalled();
        } else if (action === "skip") {
          await waitFor(() => expect(onSkip).toHaveBeenCalledWith(audioItem, "meaning"));
          expect(onAnswer).not.toHaveBeenCalled();
        } else {
          await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(audioItem, "meaning", action === "correct", false, false));
          expect(onSkip).not.toHaveBeenCalled();
        }
      },
    );

    it("offers the opt-in choices after a buttonless wrong tap without intercepting row presses (#111)", async () => {
      mockSettings.ankiCardMode = true;
      mockSettings.ankiGroupQuestions = true;
      mockSettings.ankiAskIncorrectPart = true;
      mockSettings.ankiButtonlessMode = true;
      const onAnswer = jest.fn();
      const screen = render(<ReviewQuestionScreen item={audioItem} questionType="meaning" onAnswer={onAnswer} />);
      fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
      const pane = screen.getByLabelText("Buttonless anki controls");
      const tap = { nativeEvent: { pageX: 0, pageY: 300 } };
      fireEvent(pane, "responderGrant", tap);
      fireEvent(pane, "responderRelease", tap);
      expect(screen.getByText("What was incorrect?")).toBeTruthy();
      expect(pane.props.onStartShouldSetResponder()).toBe(false);
      fireEvent.press(screen.getByLabelText("Reading wrong"));
      await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(2));
      expect(onAnswer).toHaveBeenNthCalledWith(1, audioItem, "meaning", true, false, true);
      expect(onAnswer).toHaveBeenNthCalledWith(2, audioItem, "reading", false, true, true);
    });
    it("returns to ordinary grading if the chooser preference is turned off while open (#111)", async () => {
      mockSettings.ankiCardMode = true;
      mockSettings.ankiGroupQuestions = true;
      mockSettings.ankiAskIncorrectPart = true;
      const onAnswer = jest.fn();
      const props = { item: audioItem, questionType: "meaning" as const, onAnswer };
      const screen = render(<ReviewQuestionScreen {...props} />);
      fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
      fireEvent.press(screen.getByText("Wrong"));
      mockSettings.ankiAskIncorrectPart = false;
      screen.rerender(<ReviewQuestionScreen {...props} />);
      expect(screen.queryByText("What was incorrect?")).toBeNull();
      expect(onAnswer).not.toHaveBeenCalled();
      fireEvent.press(screen.getByText("Wrong"));
      await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(2));
      expect(onAnswer).toHaveBeenNthCalledWith(1, audioItem, "meaning", false, true, true);
      expect(onAnswer).toHaveBeenNthCalledWith(2, audioItem, "reading", false, true, true);
    });
    it.each([false, undefined])("marks both grouped parts wrong without asking when the preference is %s (#111)", async (preference) => {
      mockSettings.ankiCardMode = true;
      mockSettings.ankiGroupQuestions = true;
      Object.assign(mockSettings, { ankiAskIncorrectPart: preference });
      const onAnswer = jest.fn();
      const screen = render(<ReviewQuestionScreen item={audioItem} questionType="meaning" onAnswer={onAnswer} />);
      fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
      fireEvent.press(screen.getByText("Wrong"));
      expect(screen.queryByText("What was incorrect?")).toBeNull();
      await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(2));
      expect(onAnswer).toHaveBeenNthCalledWith(1, audioItem, "meaning", false, true, true);
      expect(onAnswer).toHaveBeenNthCalledWith(2, audioItem, "reading", false, true, true);
    });

    it("cancels mistake selection without grading and can then mark the card correct (#111)", async () => {
      mockSettings.ankiCardMode = true;
      mockSettings.ankiGroupQuestions = true;
      mockSettings.ankiAskIncorrectPart = true;
      const onAnswer = jest.fn();
      const screen = render(<ReviewQuestionScreen item={audioItem} questionType="meaning" onAnswer={onAnswer} />);
      fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
      fireEvent.press(screen.getByText("Wrong"));
      fireEvent.press(screen.getByLabelText("Cancel mistake selection"));
      expect(onAnswer).not.toHaveBeenCalled();
      expect(screen.queryByText("What was incorrect?")).toBeNull();
      fireEvent.press(screen.getByText("Correct"));
      await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(2));
      expect(onAnswer).toHaveBeenNthCalledWith(1, audioItem, "meaning", true, false, true);
      expect(onAnswer).toHaveBeenNthCalledWith(2, audioItem, "reading", true, false, true);
    });
    it.each([false, true])(
      "reveals from a background tap without grading or treating a drag as a tap (buttonless: %s)",
      (buttonless) => {
        mockSettings.ankiCardMode = true;
        mockSettings.ankiButtonlessMode = buttonless;
        mockSettings.ankiShowPitchAccentGraph = true;
        const onAnswer = jest.fn();
        const screen = render(<ReviewQuestionScreen item={audioItem} questionType="reading" onAnswer={onAnswer} />);
        const pane = screen.getByLabelText("Reveal anki answer");
        const start = { nativeEvent: { pageX: 100, pageY: 300 } };
        const dragged = { nativeEvent: { pageX: 100, pageY: 370 } };

        expect(pane.props.onStartShouldSetResponder()).toBe(true);
        expect(pane.props.onResponderTerminationRequest()).toBe(true);
        fireEvent(pane, "responderGrant", start);
        fireEvent(pane, "responderMove", dragged);
        fireEvent(pane, "responderRelease", dragged);

        expect(screen.getByText("Tap anywhere to see the answer")).toBeTruthy();
        expect(screen.getByLabelText("Reveal anki answer")).toBeTruthy();
        expect(onAnswer).not.toHaveBeenCalled();
        expect(router.push).not.toHaveBeenCalled();

        fireEvent(pane, "responderGrant", start);
        fireEvent(pane, "responderRelease", start);

        expect(screen.queryByText("Tap anywhere to see the answer")).toBeNull();
        expect(screen.queryByLabelText("Reveal anki answer")).toBeNull();
        expect(onAnswer).not.toHaveBeenCalled();
        expect(router.push).not.toHaveBeenCalled();
        if (buttonless) {
          expect(screen.getByLabelText("Buttonless anki controls").props.onStartShouldSetResponder()).toBe(true);
        } else {
          expect(screen.getByText("Correct")).toBeTruthy();
          expect(screen.getByText("Wrong")).toBeTruthy();
          expect(pane.props.onStartShouldSetResponder()).toBe(false);
        }
      },
    );

    it("opens custom vocabulary details from the Anki answer controls", async () => {
      mockSettings.ankiCardMode = true;
      const customItem = { ...audioItem, id: -123, subject: { ...audioItem.subject, id: -123 } };
      const onViewSubjectDetails = jest.fn();
      const screen = render(<ReviewQuestionScreen item={customItem} questionType="reading" onAnswer={jest.fn()} onViewSubjectDetails={onViewSubjectDetails} />);
      fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
      fireEvent.press(screen.getByText("Details"));
      await waitFor(() => expect(onViewSubjectDetails).toHaveBeenCalledWith(-123));
      expect(router.push).not.toHaveBeenCalled();
    });

    it("still reveals from the answer card with pitch accent enabled", () => {
      mockSettings.ankiCardMode = true;
      mockSettings.ankiShowPitchAccentGraph = true;
      const onAnswer = jest.fn();
      const screen = render(<ReviewQuestionScreen item={audioItem} questionType="reading" onAnswer={onAnswer} />);

      fireEvent.press(screen.getByText("Tap anywhere to see the answer"));

      expect(screen.queryByText("Tap anywhere to see the answer")).toBeNull();
      expect(screen.getByText("Correct")).toBeTruthy();
      expect(screen.getByText("Wrong")).toBeTruthy();
      expect(onAnswer).not.toHaveBeenCalled();
    });
  });

  describe("Anki kanji composition", () => {
    const vocabularyItem = {
      id: 401,
      subject: {
        id: 401,
        object: "vocabulary" as const,
        data: {
          characters: "先生",
          meanings: [{ meaning: "Teacher", primary: true, accepted_answer: true }],
          readings: [{ reading: "せんせい", primary: true, accepted_answer: true }],
          component_subject_ids: [502, 501],
        },
      },
    };
    const previousKanji = {
      id: 501,
      object: "kanji" as const,
      data: {
        characters: "先",
        meanings: [
          { meaning: "Ahead", primary: false, accepted_answer: true },
          { meaning: "Previous", primary: true, accepted_answer: true },
        ],
      },
    };
    const lifeKanji = {
      id: 502,
      object: "kanji" as const,
      data: {
        characters: "生",
        meanings: [{ meaning: "Life", primary: true, accepted_answer: true }],
      },
    };

    beforeEach(() => {
      mockSettings.ankiCardMode = true;
      mockSettings.ankiShowKanjiComposition = true;
      mockGetSubjectById.mockImplementation(async (id) => {
        if (id === previousKanji.id) return previousKanji;
        if (id === lifeKanji.id) return lifeKanji;
        return null;
      });
    });

    it.each([
      { questionType: "meaning", grouped: false },
      { questionType: "reading", grouped: false },
      { questionType: "meaning", grouped: true },
    ] as const)(
      "loads composition only after revealing $questionType (grouped: $grouped), in vocabulary order with primary meanings",
      async ({ questionType, grouped }) => {
        mockSettings.ankiGroupQuestions = grouped;
        const screen = render(<ReviewQuestionScreen item={vocabularyItem} questionType={questionType} onAnswer={jest.fn()} />);
        await act(async () => {});
        expect(mockGetSubjectById).not.toHaveBeenCalled();
        expect(screen.queryByText("Kanji Composition")).toBeNull();
        expect(screen.queryByText("Previous")).toBeNull();
        expect(screen.queryByLabelText("View kanji 先: Previous")).toBeNull();

        fireEvent.press(screen.getByText("Tap anywhere to see the answer"));

        expect(await screen.findByText("Kanji Composition")).toBeTruthy();
        expect(screen.getAllByText(/^(先|Previous|生|Life)$/).map(
          ({ props }) => React.Children.toArray(props.children).join(""),
        )).toEqual(["先", "Previous", "生", "Life"]);
        expect(screen.queryByText("Ahead")).toBeNull();
        expect(screen.getByRole("button", { name: "View kanji 先: Previous" })).toBeTruthy();
        expect(mockGetSubjectById).not.toHaveBeenCalledWith(vocabularyItem.subject.id);
      },
    );

    it.each([false, true])(
      "opens the selected component's details without grading the card (buttonless: %s)",
      async (buttonless) => {
        mockSettings.ankiButtonlessMode = buttonless;
        const onAnswer = jest.fn();
        const screen = render(<ReviewQuestionScreen item={vocabularyItem} questionType="meaning" onAnswer={onAnswer} />);
        fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
        const card = await screen.findByRole("button", { name: "View kanji 先: Previous" });
        if (buttonless) {
          const pane = screen.getByLabelText("Buttonless anki controls");
          expect(pane.findAll((node) => node === card)).toEqual([card]);
          expect(pane.props.onStartShouldSetResponder()).toBe(true);
          expect(pane.props.onMoveShouldSetResponder()).toBe(false);
        }

        fireEvent.press(card, { stopPropagation: jest.fn() });

        expect(router.push).toHaveBeenCalledTimes(1);
        expect(router.push).toHaveBeenCalledWith({
          pathname: "/subject/[id]",
          params: { id: "501", returnToReview: "true", initialTab: "meaning" },
        });
        expect(onAnswer).not.toHaveBeenCalled();
        expect(screen.getByText("Kanji Composition")).toBeTruthy();
        expect(screen.queryByText("Tap anywhere to see the answer")).toBeNull();
        if (buttonless) {
          expect(screen.getByLabelText("Buttonless anki controls").props.onStartShouldSetResponder()).toBe(false);
        }
      },
    );

    it.each([
      { pageX: 80, locationX: 390, correct: false },
      { pageX: 320, locationX: 5, correct: true },
    ])(
      "still grades background taps by their position in the pane (correct: $correct)",
      async ({ pageX, locationX, correct }) => {
        mockSettings.ankiButtonlessMode = true;
        const onAnswer = jest.fn();
        const screen = render(<ReviewQuestionScreen item={vocabularyItem} questionType="meaning" onAnswer={onAnswer} />);
        fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
        await screen.findByRole("button", { name: "View kanji 先: Previous" });
        const pane = screen.getByLabelText("Buttonless anki controls");
        fireEvent(pane, "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } } });
        const gesture = { nativeEvent: { pageX, pageY: 500, locationX, locationY: 10 } };

        fireEvent(pane, "responderGrant", gesture);
        fireEvent(pane, "responderRelease", gesture);

        await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
        expect(onAnswer).toHaveBeenCalledWith(vocabularyItem, "meaning", correct, false, false);
        expect(router.push).not.toHaveBeenCalled();
        expect(screen.queryByText("Kanji Composition")).toBeNull();
      },
    );

    it("keeps the default reveal free of composition lookups when the setting is off", async () => {
      mockSettings.ankiShowKanjiComposition = false;
      const screen = render(<ReviewQuestionScreen item={vocabularyItem} questionType="meaning" onAnswer={jest.fn()} />);
      fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
      await act(async () => {});
      expect(screen.getByText("Teacher")).toBeTruthy();
      expect(screen.queryByText("Kanji Composition")).toBeNull();
      expect(mockGetSubjectById).not.toHaveBeenCalled();
    });

    it("does not apply composition to typed questions outside the Anki scope", async () => {
      mockSettings.ankiCardModeScope = "reading";
      mockSettings.disableAutoProgressOnCorrect = true;
      const screen = render(<ReviewQuestionScreen item={vocabularyItem} questionType="meaning" onAnswer={jest.fn()} />);
      fireEvent.changeText(screen.getByTestId("answer-input"), "teacher");
      fireEvent(screen.getByTestId("answer-input"), "submitEditing");
      await screen.findByText("Correct");
      expect(screen.queryByText("Kanji Composition")).toBeNull();
      expect(mockGetSubjectById).not.toHaveBeenCalled();
    });

    it("hydrates missing component ids from the cached vocabulary after reveal", async () => {
      const item = {
        ...vocabularyItem,
        subject: {
          ...vocabularyItem.subject,
          data: { ...vocabularyItem.subject.data, component_subject_ids: undefined },
        },
      };
      mockGetSubjectById.mockImplementation(async (id) => {
        if (id === vocabularyItem.subject.id) return vocabularyItem.subject;
        if (id === previousKanji.id) return previousKanji;
        if (id === lifeKanji.id) return lifeKanji;
        return null;
      });
      const screen = render(<ReviewQuestionScreen item={item} questionType="reading" onAnswer={jest.fn()} />);
      await act(async () => {});
      expect(mockGetSubjectById).not.toHaveBeenCalled();
      fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
      expect(await screen.findByText("Previous")).toBeTruthy();
      expect(screen.getByText("Life")).toBeTruthy();
      expect(mockGetSubjectById).toHaveBeenNthCalledWith(1, vocabularyItem.subject.id);
    });

    it("skips unavailable components and non-kanji cached subjects", async () => {
      const item = {
        ...vocabularyItem,
        subject: {
          ...vocabularyItem.subject,
          data: { ...vocabularyItem.subject.data, component_subject_ids: [999, 502, 1] },
        },
      };
      mockGetSubjectById.mockImplementation(async (id) => {
        if (id === lifeKanji.id) return lifeKanji;
        if (id === radicalItem.subject.id) return radicalItem.subject;
        return null;
      });
      const screen = render(<ReviewQuestionScreen item={item} questionType="meaning" onAnswer={jest.fn()} />);
      fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
      expect(await screen.findByText("Life")).toBeTruthy();
      expect(screen.getByText("Kanji Composition")).toBeTruthy();
      expect(screen.queryByText("ground")).toBeNull();
      expect(screen.queryByText("Previous")).toBeNull();
    });

    it("omits the heading when none of the component subjects are cached", async () => {
      mockGetSubjectById.mockResolvedValue(null);
      const screen = render(<ReviewQuestionScreen item={vocabularyItem} questionType="meaning" onAnswer={jest.fn()} />);
      fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
      await act(async () => {});
      expect(mockGetSubjectById).toHaveBeenCalledWith(previousKanji.id);
      expect(mockGetSubjectById).toHaveBeenCalledWith(lifeKanji.id);
      expect(screen.queryByText("Kanji Composition")).toBeNull();
    });

    it.each(["kana_vocabulary", "kanji", "radical"] as const)(
      "does not load composition for a revealed %s",
      async (object) => {
        const item = { ...vocabularyItem, subject: { ...vocabularyItem.subject, object } };
        const screen = render(<ReviewQuestionScreen item={item} questionType="meaning" onAnswer={jest.fn()} />);
        fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
        await act(async () => {});
        expect(screen.queryByText("Kanji Composition")).toBeNull();
        expect(mockGetSubjectById).not.toHaveBeenCalled();
      },
    );

    it("ignores an old component lookup after advancing and revealing the next card", async () => {
      let finishOldLookup: (value: unknown) => void = () => {};
      mockGetSubjectById.mockImplementation((id) => id === previousKanji.id
        ? new Promise((resolve) => { finishOldLookup = resolve; })
        : Promise.resolve(lifeKanji));
      function QuestionHarness() {
        const [index, setIndex] = React.useState(0);
        const item = {
          ...vocabularyItem,
          id: vocabularyItem.id + index,
          subject: {
            ...vocabularyItem.subject,
            id: vocabularyItem.subject.id + index,
            data: {
              ...vocabularyItem.subject.data,
              component_subject_ids: [index === 0 ? previousKanji.id : lifeKanji.id],
            },
          },
        };
        return <ReviewQuestionScreen item={item} questionType="meaning" currentItem={index} onAnswer={() => setIndex(index + 1)} />;
      }
      const screen = render(<QuestionHarness />);
      fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
      await waitFor(() => expect(mockGetSubjectById).toHaveBeenCalledWith(previousKanji.id));
      fireEvent.press(screen.getByText("Correct"));
      expect(screen.queryByText("Kanji Composition")).toBeNull();
      fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
      expect(await screen.findByText("Life")).toBeTruthy();

      await act(async () => { finishOldLookup(previousKanji); });

      expect(screen.getByText("Life")).toBeTruthy();
      expect(screen.queryByText("Previous")).toBeNull();
      expect(mockGetSubjectById).toHaveBeenCalledTimes(2);
      fireEvent.press(screen.getByText("Correct"));
      expect(screen.queryByText("Kanji Composition")).toBeNull();
      expect(screen.queryByText("Life")).toBeNull();
    });
  });

  it.each(["kanji", "vocabulary", "kana_vocabulary"] as const)("fills %s choices from learned assignments, including burned items", async (object) => {
    mockSettings.reviewMultipleChoiceEnabled = true;
    const item = { ...audioItem, subject: { ...audioItem.subject, object } };
    const candidates = ["Tatami", "Festival", "Umbrella", "Salt"].map((meaning, index) => ({
      id: 20 + index, object, data: {
        characters: null, meanings: [{ meaning, primary: true, accepted_answer: true }],
      },
    }));
    mockGetAllSubjects.mockResolvedValue(candidates);
    let resolveAssignments!: (assignments: unknown[]) => void;
    mockGetAssignments.mockImplementation(() => new Promise((resolve) => { resolveAssignments = resolve; }));
    const onAnswer = jest.fn();
    const screen = render(<ReviewQuestionScreen item={item} questionType="meaning" onAnswer={onAnswer} />);
    await act(async () => {});
    expect(screen.queryByTestId("answer-input")).toBeNull();
    await act(async () => resolveAssignments(candidates.map(({ id }, index) => ({
      data: { subject_id: id, srs_stage: [1, 5, 9, 0][index] },
    }))));
    const answer = await screen.findByRole("button", { name: /\d\. Cat$/ });
    const cards = screen.getAllByRole("button").filter(button => /^\d\. /.test(button.props.accessibilityLabel));
    expect(cards.map(button => button.props.accessibilityLabel.replace(/^\d\. /, "")).sort())
      .toEqual(["Cat", "Festival", "Tatami", "Umbrella"]);
    expect(mockGetAssignments).toHaveBeenCalledWith({ ignoreTTL: true });
    expect(screen.queryByTestId("answer-input")).toBeNull();
    expect(screen.queryByText(/Not enough distinct choices/)).toBeNull();
    fireEvent.press(answer);
    await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(item, "meaning", true, false, false));
  });

  it("keeps four meaning choices available without a catalog", async () => {
    mockSettings.reviewMultipleChoiceEnabled = true;
    const screen = renderQuestion();
    await waitFor(() => expect(screen.getAllByRole("button").filter(button => /^\d\. /.test(button.props.accessibilityLabel))).toHaveLength(4));
    expect(screen.queryByTestId("answer-input")).toBeNull();
    expect(screen.queryByText(/Not enough distinct choices/)).toBeNull();
  });

  it("shows only verb alternatives for 想像する even when the catalog contains only related nouns", async () => {
    mockSettings.reviewMultipleChoiceEnabled = true;
    const item = { ...audioItem, subject: { ...audioItem.subject, data: {
      ...audioItem.subject.data, characters: "想像する",
      meanings: [{ meaning: "To Imagine", primary: true, accepted_answer: true }],
      readings: [{ reading: "そうぞうする", primary: true, accepted_answer: true }],
    } } };
    mockGetAllSubjects.mockResolvedValue(["Expectation", "Ideology", "Assumption"].map((meaning, index) => ({
      ...item.subject, id: 101 + index, data: {
        ...item.subject.data, characters: "想",
        meanings: [{ meaning, primary: true, accepted_answer: true }],
      },
    })));
    const onAnswer = jest.fn();
    const screen = render(<ReviewQuestionScreen item={item} questionType="meaning" onAnswer={onAnswer} />);
    const correct = await screen.findByRole("button", { name: /\d\. To Imagine$/ });
    const choices = screen.getAllByRole("button").filter(button => /^\d\. /.test(button.props.accessibilityLabel));
    expect(choices).toHaveLength(4);
    expect(choices.every(button => /^\d\. To /.test(button.props.accessibilityLabel))).toBe(true);
    expect(screen.queryByTestId("answer-input")).toBeNull();
    fireEvent.press(correct);
    await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(item, "meaning", true, false, false));
  });

  it.each([false, true])("keeps choices across unrelated meanings and reopening with an enabled preference (audio prompt=%s)", async (audioPrompt) => {
    mockSettings.reviewMultipleChoiceEnabled = true;
    const subjects = ["Cat", "Dog", "Bird", "Horse", "Tatami", "Festival", "Umbrella"].map((meaning, index) => ({
      ...audioItem.subject,
      id: 30 + index,
      data: { ...audioItem.subject.data, characters: String(index), meanings: [{ meaning, primary: true, accepted_answer: true }] },
    }));
    mockGetAllSubjects.mockResolvedValue(subjects);
    mockGetAssignments.mockResolvedValue(subjects.map(({ id }) => ({ data: { subject_id: id, srs_stage: 5 } })));
    const onAnswer = jest.fn();
    const question = (index: number) => <ReviewQuestionScreen
      item={{ id: subjects[index].id, subject: subjects[index] }}
      questionType="meaning"
      currentItem={index}
      audioPrompt={audioPrompt ? <Text>Play recording</Text> : undefined}
      onAnswer={onAnswer}
    />;
    const screen = render(question(0));
    for (let index = 0; index < subjects.length; index++) {
      screen.rerender(question(index));
      const correctChoice = await screen.findByRole("button", { name: new RegExp(`\\d\\. ${subjects[index].data.meanings[0].meaning}$`) });
      expect(screen.queryByText(/Not enough distinct choices/)).toBeNull();
      expect(screen.getAllByRole("button").filter(button => /^\d\. /.test(button.props.accessibilityLabel))).toHaveLength(4);
      fireEvent.press(correctChoice);
      await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(index + 1));
    }
    screen.unmount();
    const reopened = render(question(subjects.length - 1));
    expect(await reopened.findByRole("button", { name: /\d\. Umbrella$/ })).toBeTruthy();
    expect(reopened.queryByText(/Not enough distinct choices/)).toBeNull();
  });

  it("submits a radical name using four choices instead of requiring typing", async () => {
    mockSettings.reviewMultipleChoiceEnabled = true;
    const gun = {
      ...radicalItem,
      subject: { ...radicalItem.subject, data: {
        characters: "𠂉", level: 1,
        meanings: [{ meaning: "Gun", primary: true, accepted_answer: true }],
      } },
    };
    mockGetAllSubjects.mockResolvedValue(["Slide", "Lid", "Barb"].map((meaning, index) => ({
      ...gun.subject, id: index + 10,
      data: { level: 1, meanings: [{ meaning, primary: true, accepted_answer: true }] },
    })));
    const onAnswer = jest.fn();
    const screen = render(<ReviewQuestionScreen item={gun} questionType="meaning" onAnswer={onAnswer} />);
    const answer = await screen.findByRole("button", { name: /\d\. Gun$/ });
    expect(screen.getAllByRole("button").filter(button => /^\d\. /.test(button.props.accessibilityLabel))).toHaveLength(4);
    expect(screen.queryByTestId("answer-input")).toBeNull();
    fireEvent.press(answer);
    await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(gun, "meaning", true, false, false));
  });

  it("uses the normal typed meaning answer for an audio prompt", async () => {
    const onAnswer = jest.fn();
    const screen = renderAudioQuestion(onAnswer);
    expect(screen.queryByText("猫")).toBeNull();
    expect(screen.queryByText("Cat")).toBeNull();
    const input = screen.getByTestId("answer-input");
    fireEvent.changeText(input, "cat");
    fireEvent(input, "submitEditing");
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    expect(onAnswer).toHaveBeenCalledWith(
      audioItem,
      "meaning",
      true,
      false,
      false,
    );
  });

  it.each(["detail editor", "quick add"])("preserves unseen WaniKani synonyms from the %s (#83)", async (action) => {
    mockAuthState.apiToken = "fixture-token";
    mockSettings.disableAutoProgressOnWrong = true;
    mockSettings.showAnswerStopSubjectDetails = action === "detail editor";
    mockSettings.showAddSynonymButton = true;
    const subjectId = audioItem.subject.id;
    const remoteMaterial = { id: 77, data: { subject_id: subjectId, meaning_synonyms: ["existing on WaniKani"] } };
    jest.mocked(getStudyMaterials).mockResolvedValue({ data: [remoteMaterial] });
    jest.mocked(updateStudyMaterial).mockImplementation(async (_token, _id, updates) => ({
      ...remoteMaterial, data: { ...remoteMaterial.data, ...updates },
    }));
    const onSynonymAdded = jest.fn();
    const screen = render(<ReviewQuestionScreen item={audioItem} questionType="meaning" onAnswer={jest.fn()} onSynonymAdded={onSynonymAdded} />);
    const input = screen.getByTestId("answer-input");
    fireEvent.changeText(input, "dog");
    fireEvent(input, "submitEditing");
    if (action === "detail editor") {
      await screen.findByTestId("paused-vocabulary-details");
      await act(async () => { await mockReviewSynonymsChange?.(["dog"], []); });
    } else {
      await screen.findByText("Synonym");
      await act(async () => { fireEvent.press(screen.getByText("Synonym")); });
    }
    await waitFor(() => expect(updateStudyMaterial).toHaveBeenCalledWith("fixture-token", 77, {
      meaning_synonyms: ["existing on WaniKani", "dog"],
    }));
    expect(onSynonymAdded).toHaveBeenCalledWith(subjectId, ["existing on WaniKani", "dog"]);
  });

  it.each(["detail editor", "quick add"])("does not apply a delayed %s synonym save to a different review subject", async (action) => {
    mockAuthState.apiToken = "fixture-token";
    mockSettings.acceptUserSynonymsAsAnswers = true;
    mockSettings.disableAutoProgressOnWrong = true;
    mockSettings.showAnswerStopSubjectDetails = action === "detail editor";
    mockSettings.showAddSynonymButton = true;
    const material = { id: 77, data: { subject_id: audioItem.subject.id, meaning_synonyms: ["dog"] } };
    jest.mocked(getStudyMaterials).mockResolvedValue({ data: [{ ...material, data: { ...material.data, meaning_synonyms: [] } }] });
    let finishSave!: () => void;
    jest.mocked(updateStudyMaterial).mockImplementation(() => new Promise(resolve => {
      finishSave = () => resolve(material);
    }));
    const onAnswer = jest.fn();
    const onSynonymAdded = jest.fn();
    const screen = render(<ReviewQuestionScreen item={audioItem} questionType="meaning" onAnswer={onAnswer} onSynonymAdded={onSynonymAdded} />);
    fireEvent.changeText(screen.getByTestId("answer-input"), "dog");
    fireEvent(screen.getByTestId("answer-input"), "submitEditing");
    let save: Promise<void> | undefined;
    if (action === "detail editor") {
      await screen.findByTestId("paused-vocabulary-details");
      await act(async () => { save = mockReviewSynonymsChange!(["dog"], []); });
    } else {
      await screen.findByText("Synonym");
      await act(async () => { fireEvent.press(screen.getByText("Synonym")); });
    }
    const nextItem = { id: 900, subject: { ...audioItem.subject, id: 900, data: {
      ...audioItem.subject.data, characters: "鳥", meanings: [{ meaning: "Bird", primary: true, accepted_answer: true }],
    } } };
    mockSettings.disableAutoProgressOnWrong = false;
    screen.rerender(<ReviewQuestionScreen item={nextItem} questionType="meaning" onAnswer={onAnswer} onSynonymAdded={onSynonymAdded} />);
    await act(async () => { finishSave(); await save; });
    expect(onSynonymAdded).toHaveBeenCalledWith(audioItem.subject.id, ["dog"]);
    expect(onAnswer).not.toHaveBeenCalled();
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 500)); });
    fireEvent.changeText(screen.getByTestId("answer-input"), "dog");
    fireEvent(screen.getByTestId("answer-input"), "submitEditing");
    await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(nextItem, "meaning", false, true, false));
  });

  it("opens custom vocabulary details without offering WaniKani synonym writes", async () => {
    mockSettings.disableAutoProgressOnWrong = true;
    mockSettings.showAddSynonymButton = true;
    const onViewSubjectDetails = jest.fn();
    const item = { ...audioItem, id: -123, subject: { ...audioItem.subject, id: -123 } };
    const screen = render(<ReviewQuestionScreen item={item} questionType="meaning" onAnswer={jest.fn()} onViewSubjectDetails={onViewSubjectDetails} />);
    const input = screen.getByTestId("answer-input");
    fireEvent.changeText(input, "dog");
    fireEvent(input, "submitEditing");
    await waitFor(() => expect(screen.getByText("Details")).toBeTruthy());
    expect(screen.queryByText("Synonym")).toBeNull();
    fireEvent.press(screen.getByText("Details"));
    expect(onViewSubjectDetails).toHaveBeenCalledWith(-123);
  });

  it("shows custom paused details without looking up a WaniKani subject", async () => {
    mockSettings.disableAutoProgressOnWrong = true;
    mockSettings.showAnswerStopSubjectDetails = true;
    const item = { ...audioItem, id: -123, subject: { ...audioItem.subject, id: -123 } };
    const screen = render(<ReviewQuestionScreen item={item} questionType="meaning" onAnswer={jest.fn()} />);
    const input = screen.getByTestId("answer-input");
    fireEvent.changeText(input, "dog");
    fireEvent(input, "submitEditing");
    await screen.findByText("Details for -123");
    expect(mockGetSubjectById).not.toHaveBeenCalledWith(-123);
  });

  it("does not reload paused details when the parent recreates the same question object", async () => {
    mockSettings.disableAutoProgressOnWrong = true;
    mockSettings.showAnswerStopSubjectDetails = true;
    const onAnswer = jest.fn();
    function QuestionHarness({ presentation }: { presentation: number }) {
      const [subjectId, setSubjectId] = React.useState(audioItem.subject.id);
      return (
        <ReviewQuestionScreen
          item={{
            ...audioItem,
            id: subjectId,
            subject: {
              ...audioItem.subject,
              id: subjectId,
              data: { ...audioItem.subject.data },
            },
          }}
          questionType="meaning"
          audioPrompt={<Text>Play recording {subjectId}</Text>}
          onAnswer={(...args) => {
            onAnswer(...args);
            setSubjectId(3);
          }}
          showHeader={false}
          totalItems={2}
          currentItem={subjectId === audioItem.subject.id ? 0 : 1}
          correctAnswersCount={presentation}
          forceDisableAnkiGrouping
        />
      );
    }
    const screen = render(<QuestionHarness presentation={0} />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(mockGetSubjectById).not.toHaveBeenCalled();
    const input = screen.getByTestId("answer-input");
    fireEvent.changeText(input, "dog");
    fireEvent(input, "submitEditing");
    await waitFor(() =>
      expect(screen.getByTestId("paused-vocabulary-details")).toBeTruthy(),
    );
    const loadsAtPause = mockGetSubjectById.mock.calls.length;
    expect(loadsAtPause).toBeGreaterThan(0);

    screen.rerender(<QuestionHarness presentation={1} />);
    await act(async () => {});
    expect(screen.getByTestId("paused-vocabulary-details")).toBeTruthy();
    expect(mockGetSubjectById).toHaveBeenCalledTimes(loadsAtPause);
    fireEvent.press(screen.getByText("Mark Wrong"));
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("paused-vocabulary-details")).toBeNull();
    expect(screen.getByText("Play recording 3")).toBeTruthy();
    expect(mockRenderedDetailSubjects).not.toContain(3);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 120));
    });
    expect(screen.queryByTestId("paused-vocabulary-details")).toBeNull();
  });

  it("abandons an old details lookup after advancing to the next audio question", async () => {
    mockSettings.disableAutoProgressOnWrong = true;
    mockSettings.showAnswerStopSubjectDetails = true;
    let finishOldLookup: (value: unknown) => void = () => {};
    mockGetSubjectById.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishOldLookup = resolve;
        }),
    );
    function QuestionHarness() {
      const [subjectId, setSubjectId] = React.useState(audioItem.subject.id);
      return (
        <ReviewQuestionScreen
          item={{
            ...audioItem,
            id: subjectId,
            subject: { ...audioItem.subject, id: subjectId },
          }}
          questionType="meaning"
          audioPrompt={<Text>Play recording {subjectId}</Text>}
          onAnswer={() => setSubjectId(3)}
          showHeader={false}
          currentItem={subjectId === audioItem.subject.id ? 0 : 1}
          forceDisableAnkiGrouping
        />
      );
    }
    const screen = render(<QuestionHarness />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    fireEvent.changeText(screen.getByTestId("answer-input"), "dog");
    fireEvent(screen.getByTestId("answer-input"), "submitEditing");
    await waitFor(() =>
      expect(screen.getByTestId("paused-vocabulary-details")).toBeTruthy(),
    );
    fireEvent.press(screen.getByText("Mark Wrong"));
    expect(screen.getByText("Play recording 3")).toBeTruthy();
    await act(async () => {
      finishOldLookup({
        ...audioItem.subject,
        data: { ...audioItem.subject.data, component_subject_ids: [9, 10, 11] },
      });
    });
    expect(mockGetSubjectById).toHaveBeenCalledTimes(1);
    expect(mockGetSubjectById).toHaveBeenCalledWith(audioItem.subject.id);
    expect(screen.queryByTestId("paused-vocabulary-details")).toBeNull();
    expect(mockRenderedDetailSubjects).not.toContain(3);
  });

  it("keeps audio meaning answers typed when Anki applies only to readings", () => {
    mockSettings.ankiCardMode = true;
    mockSettings.ankiCardModeScope = "reading";
    const screen = renderAudioQuestion();
    expect(screen.getByTestId("answer-input")).toBeTruthy();
  });

  it.each([
    [false, "sushi"],
    [true, "sushi"],
    [false, "cat"],
    [true, "cat"],
  ] as const)("reveals the reading with the meaning (details: %s, answer: %s)", async (showDetails, answer) => {
    mockSettings.showAnswerStopSubjectDetails = showDetails;
    mockSettings.disableAutoProgressOnWrong = true;
    mockSettings.disableAutoProgressOnCorrect = true;
    const screen = renderAudioQuestion();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(screen.queryByText("ねこ")).toBeNull();
    const input = screen.getByTestId("answer-input");
    fireEvent.changeText(input, answer);
    fireEvent(input, "submitEditing");
    await waitFor(() => expect(screen.getByTestId("audio-answer-reading").props.children).toBe("ねこ"));
    expect(screen.getByText("Cat")).toBeTruthy();
  });

  it("uses the existing reveal and correct/wrong controls when meaning Anki mode is on", async () => {
    mockSettings.ankiCardMode = true;
    mockSettings.ankiHideAnswerCompletely = true;
    const onAnswer = jest.fn();
    const screen = renderAudioQuestion(onAnswer);
    expect(screen.queryByTestId("answer-input")).toBeNull();
    expect(screen.queryByText("Cat")).toBeNull();
    expect(screen.queryByText("ねこ")).toBeNull();
    fireEvent.press(screen.getByText("Tap anywhere to see the answer"));
    expect(screen.getByText("Cat")).toBeTruthy();
    expect(screen.getByTestId("audio-answer-reading").props.children).toBe("ねこ");
    expect(screen.getByText("Wrong")).toBeTruthy();
    fireEvent.press(screen.getByText("Correct"));
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
  });

  it("accepts an identical question again after a terminal wrong answer", async () => {
    const onAnswer = jest.fn();
    const screen = renderQuestion({ onAnswer });
    const input = screen.getByTestId("answer-input");

    fireEvent.changeText(input, "wrong");
    fireEvent(input, "submitEditing");
    fireEvent(input, "submitEditing");

    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    expect(onAnswer).toHaveBeenLastCalledWith(
      radicalItem,
      "meaning",
      false,
      true,
      false,
    );

    fireEvent.changeText(screen.getByTestId("answer-input"), "ground");
    fireEvent(screen.getByTestId("answer-input"), "submitEditing");

    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(2));
    expect(onAnswer).toHaveBeenLastCalledWith(
      radicalItem,
      "meaning",
      true,
      false,
      false,
    );

    screen.unmount();
  });

  it.each([
    { questionType: "meaning", earlierPausedWrong: false },
    { questionType: "meaning", earlierPausedWrong: true },
    { questionType: "reading", earlierPausedWrong: false },
    { questionType: "reading", earlierPausedWrong: true },
  ] as const)(
    "keeps the next submit button neutral after a correct $questionType answer (earlier paused wrong: $earlierPausedWrong)",
    async ({ questionType, earlierPausedWrong }) => {
      jest.useFakeTimers({ doNotFake: ["setImmediate", "queueMicrotask", "performance"] });
      mockSettings.disableAutoProgressOnWrong = true;
      const onAnswer = jest.fn();
      const item = questionType === "meaning" ? radicalItem : audioItem;
      const answer = questionType === "meaning" ? "ground" : "ねこ";
      const wrongAnswer = questionType === "meaning" ? "sushi" : "すし";
      const screen = render(<ReviewQuestionScreen item={item} questionType={questionType} onAnswer={onAnswer} />);
      const submitButton = () => getSubmitButton(screen);
      const neutralColor = StyleSheet.flatten(submitButton().props.style).backgroundColor;

      try {
        if (earlierPausedWrong) {
          await act(async () => {
            fireEvent(screen.getByTestId("answer-input"), "submitEditing", { nativeEvent: { text: wrongAnswer } });
          });
          act(() => jest.advanceTimersByTime(350));
          expect(StyleSheet.flatten(submitButton().props.style).backgroundColor).toBe("#f44336");
          fireEvent.press(screen.getByText("Mark Incorrect"));
          expect(onAnswer).toHaveBeenLastCalledWith(item, questionType, false, true, false);
        }

        await act(async () => {
          fireEvent(screen.getByTestId("answer-input"), "submitEditing", { nativeEvent: { text: answer } });
        });
        expect(onAnswer).toHaveBeenLastCalledWith(item, questionType, true, false, false);
        expect(StyleSheet.flatten(submitButton().props.style).backgroundColor).toBe(neutralColor);

        // Feedback from the previous answer must not mark the new question as
        // answered after its synchronous reset has already run.
        act(() => jest.advanceTimersByTime(1000));
        expect(StyleSheet.flatten(submitButton().props.style).backgroundColor).toBe(neutralColor);
        expect(submitButton().props.children.props.name).toBe("arrow-forward");

        // Enter must still grade the new answer, even before an onChange callback.
        const answerCount = onAnswer.mock.calls.length;
        await act(async () => {
          fireEvent(screen.getByTestId("answer-input"), "submitEditing", { nativeEvent: { text: answer } });
        });
        expect(onAnswer).toHaveBeenCalledTimes(answerCount + 1);
      } finally {
        screen.unmount();
        jest.clearAllTimers();
        jest.useRealTimers();
      }
    },
  );

  it("advances a sole skipped question once per presentation", async () => {
    mockSettings.allowSkippingReviews = true;
    const onSkip = jest.fn();
    const screen = renderQuestion({ onSkip });
    const input = screen.getByTestId("answer-input");
    const submitFirstOccurrence = input.props.onSubmitEditing;

    act(() => {
      submitFirstOccurrence();
      submitFirstOccurrence();
    });

    await waitFor(() => expect(onSkip).toHaveBeenCalledTimes(1));

    fireEvent(screen.getByTestId("answer-input"), "submitEditing");

    await waitFor(() => expect(onSkip).toHaveBeenCalledTimes(2));
    screen.unmount();
  });
});

afterAll(() => mockAlert.mockRestore());


it("moves the mixed Bunpro previous-answer card from the center into the corner", () => {
  const previous = { title: "Bunpro grammar", correct: true, source: "bunpro" as const };
  const screen = render(<ReviewQuestionScreen item={radicalItem} questionType="meaning" onAnswer={jest.fn()} mixedPrevious={previous} />);
  // The animation mock resolves shared values immediately; rerender to read them.
  screen.rerender(<ReviewQuestionScreen item={radicalItem} questionType="meaning" onAnswer={jest.fn()} mixedPrevious={previous} />);
  const card = screen.getByLabelText("Previous Bunpro answer: Bunpro grammar, correct");
  const style = StyleSheet.flatten(card.props.style);
  expect(style).toMatchObject({ left: 0, top: 130 });
  expect(style.transform).toEqual([
    { translateX: 0 },
    { translateY: 0 },
    { scale: 0.6 },
  ]);
});

it("repositions the previous answer without retriggering fly-in animation when the window folds or rotates", () => {
  const originalWindow = Dimensions.get("window");
  const originalInsets = mockReviewSafeAreaInsets;
  mockSettings.reviewAnimatePreviousQuestion = true;
  mockWithTiming.mockClear();
  const previous = { title: "Bunpro grammar", correct: true, source: "bunpro" as const };
  const props = { item: radicalItem, questionType: "meaning" as const, onAnswer: jest.fn(), mixedPrevious: previous };
  const screen = render(<ReviewQuestionScreen {...props} />);
  fireEvent.changeText(screen.getByTestId("answer-input"), "gro");

  const flyInCalls = () =>
    mockWithTiming.mock.calls.filter(
      ([value, config]) => value === 1 && (config as { duration?: number } | undefined)?.duration === 600,
    );
  expect(flyInCalls()).toHaveLength(1);

  try {
    const cases: [number, number, { top: number; right: number; bottom: number; left: number }, number, number][] = [
      [410, 872, { top: 59, right: 0, bottom: 34, left: 0 }, 0, 130],
      [874, 402, { top: 0, right: 62, bottom: 21, left: 62 }, 62, 71],
      [466, 678, { top: 0, right: 84, bottom: 34, left: 0 }, 0, 81],
      [669, 951, { top: 0, right: 0, bottom: 34, left: 0 }, 0, 71],
      [951, 669, { top: 0, right: 0, bottom: 21, left: 0 }, 0, 71],
    ];
    for (const [width, height, insets, expectedLeft, expectedTop] of cases) {
      mockReviewSafeAreaInsets = insets;
      act(() => Dimensions.set({ window: { ...originalWindow, width, height } }));
      screen.rerender(<ReviewQuestionScreen {...props} />);
      const style = StyleSheet.flatten(screen.getByLabelText("Previous Bunpro answer: Bunpro grammar, correct").props.style);
      expect(style).toMatchObject({ left: expectedLeft, top: expectedTop });
      expect(style.transform).toEqual([
        { translateX: 0 },
        { translateY: 0 },
        { scale: 0.6 },
      ]);
      expect(screen.getByTestId("answer-input").props.value).toBe("gro");
      expect(props.onAnswer).not.toHaveBeenCalled();
    }
    expect(flyInCalls()).toHaveLength(1);
  } finally {
    screen.unmount();
    mockReviewSafeAreaInsets = originalInsets;
    mockSettings.reviewAnimatePreviousQuestion = defaultSettings.reviewAnimatePreviousQuestion;
    act(() => Dimensions.set({ window: originalWindow }));
  }
});

it("does not replay the floating WaniKani previous-answer animation on orientation or fold changes, only on new answers", async () => {
  const originalWindow = Dimensions.get("window");
  const originalInsets = mockReviewSafeAreaInsets;
  mockSettings.reviewAnimatePreviousQuestion = true;
  mockWithTiming.mockClear();

  const secondItem = {
    id: 2,
    subject: {
      id: 2,
      object: "radical" as const,
      data: {
        characters: "二",
        meanings: [{ meaning: "Two", primary: true, accepted_answer: true }],
      },
    },
  };
  const onAnswer = jest.fn();
  const screen = render(
    <ReviewQuestionScreen item={radicalItem} questionType="meaning" onAnswer={onAnswer} totalItems={2} />,
  );

  const flyInCalls = () =>
    mockWithTiming.mock.calls.filter(
      ([value, config]) => value === 1 && (config as { duration?: number } | undefined)?.duration === 600,
    );

  try {
    // Complete Q1 -> animates once from center to top-left
    fireEvent.changeText(screen.getByTestId("answer-input"), "ground");
    fireEvent(screen.getByTestId("answer-input"), "submitEditing");
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    expect(flyInCalls()).toHaveLength(1);

    // Advance to Q2, then rotate / fold / unfold repeatedly -> must NOT re-trigger fly-in
    screen.rerender(
      <ReviewQuestionScreen item={secondItem} questionType="meaning" onAnswer={onAnswer} totalItems={2} currentItem={1} />,
    );
    const transitions: [number, number, { top: number; right: number; bottom: number; left: number }, number, number][] = [
      [874, 402, { top: 0, right: 62, bottom: 21, left: 62 }, 62, 71],
      [402, 874, { top: 62, right: 0, bottom: 34, left: 0 }, 0, 130],
      [466, 678, { top: 0, right: 84, bottom: 34, left: 0 }, 0, 81],
      [669, 951, { top: 0, right: 0, bottom: 34, left: 0 }, 0, 71],
      [951, 669, { top: 0, right: 0, bottom: 21, left: 0 }, 0, 71],
    ];
    for (const [width, height, insets, expectedLeft, expectedTop] of transitions) {
      mockReviewSafeAreaInsets = insets;
      act(() => Dimensions.set({ window: { ...originalWindow, width, height } }));
      screen.rerender(
        <ReviewQuestionScreen item={secondItem} questionType="meaning" onAnswer={onAnswer} totalItems={2} currentItem={1} />,
      );
      const cardButton = screen.getByLabelText("Previous answer: 一, correct");
      let container = cardButton.parent;
      while (container && StyleSheet.flatten(container.props?.style)?.position !== "absolute") {
        container = container.parent;
      }
      expect(container).toBeTruthy();
      const style = StyleSheet.flatten(container!.props.style);
      expect(style).toMatchObject({ left: expectedLeft, top: expectedTop });
      expect(style.transform).toEqual([
        { translateX: 0 },
        { translateY: 0 },
        { scale: 0.6 },
      ]);
    }
    expect(flyInCalls()).toHaveLength(1);

    // Completing Q2 SHOULD trigger the fly-in animation for Q2
    fireEvent.changeText(screen.getByTestId("answer-input"), "two");
    fireEvent(screen.getByTestId("answer-input"), "submitEditing");
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(2));
    expect(flyInCalls()).toHaveLength(2);
  } finally {
    screen.unmount();
    mockReviewSafeAreaInsets = originalInsets;
    mockSettings.reviewAnimatePreviousQuestion = defaultSettings.reviewAnimatePreviousQuestion;
    act(() => Dimensions.set({ window: originalWindow }));
  }
});

it.each(["meaning", "reading"] as const)("keeps the prompt beside a retained typed %s answer on the closed landscape display", (questionType) => {
  const originalWindow = Dimensions.get("window");
  const item = {
    id: 2467,
    subject: {
      id: 2467,
      object: "vocabulary" as const,
      data: {
        characters: "一",
        meanings: [{ meaning: "One", primary: true, accepted_answer: true }],
        readings: [{ reading: "いち", primary: true, accepted_answer: true }],
      },
    },
  };
  const onAnswer = jest.fn();
  const view = render(<ReviewQuestionScreen item={item} questionType={questionType} onAnswer={onAnswer} totalItems={2} />);
  const input = view.getByTestId("answer-input");
  fireEvent.changeText(input, questionType === "meaning" ? "o" : "い");

  try {
    // Closing an open portrait Duo can leave its outer display in landscape.
    // A row reserves independent space for the prompt above the keyboard;
    // the former column let the fixed-height answer card collapse that space.
    for (const [width, height] of [[678, 894], [678, 466], [466, 678]]) {
      act(() => Dimensions.set({ window: { ...originalWindow, width, height } }));
      const prompt = view.UNSAFE_getByType(ReviewPromptCharacters);
      let pane = prompt.parent;
      const containsInput = (node: typeof pane) => {
        for (let parent = input.parent; parent; parent = parent.parent) {
          if (parent === node) return true;
        }
        return false;
      };
      while (pane && !containsInput(pane)) pane = pane.parent;
      expect(pane).toBeTruthy();

      if (height === 466) {
        expect(StyleSheet.flatten(pane!.props.style).flexDirection).toBe("row");
        expect(prompt.props.size).toBeLessThanOrEqual(72);
      } else {
        expect(StyleSheet.flatten(pane!.props.style).flexDirection).not.toBe("row");
      }
      expect(view.getByTestId("answer-input")).toBe(input);
      expect(input.props.value).toBe(questionType === "meaning" ? "o" : "い");
      expect(view.getByLabelText("0 items completed")).toBeTruthy();
      expect(onAnswer).not.toHaveBeenCalled();
    }
  } finally {
    view.unmount();
    act(() => Dimensions.set({ window: originalWindow }));
  }
});

it("keeps review statistics inline left of Duo Unfolded Portrait status cluster and below standard portrait cutouts", () => {
  const originalInsets = mockReviewSafeAreaInsets;
  const props = { item: radicalItem, questionType: "meaning" as const, onAnswer: jest.fn() };
  const view = render(<ReviewQuestionScreen {...props} />);
  try {
    // Wide Duo Unfolded Portrait (insets.top=84, left=right=0, width>=600): inline header left of status cluster
    mockReviewSafeAreaInsets = { top: 84, right: 0, bottom: 34, left: 0 };
    view.rerender(<ReviewQuestionScreen {...props} />);
    let header = view.getByLabelText("0 items completed").parent!;
    while (StyleSheet.flatten(header.props.style)?.paddingTop === undefined) header = header.parent!;
    expect(StyleSheet.flatten(header.props.style).paddingTop).toBe(23);
    expect(StyleSheet.flatten(header.props.style).paddingRight).toBeGreaterThanOrEqual(160);
    expect(view.getByTestId("answer-input")).toBeTruthy();

    // Landscape/zero-inset (top=0) and standard portrait cutout (top=59): exact top + 10 padding
    for (const top of [0, 59]) {
      mockReviewSafeAreaInsets = { ...originalInsets, top };
      view.rerender(<ReviewQuestionScreen {...props} />);
      header = view.getByLabelText("0 items completed").parent!;
      while (StyleSheet.flatten(header.props.style)?.paddingTop === undefined) header = header.parent!;
      expect(StyleSheet.flatten(header.props.style).paddingTop).toBe(top + 10);
      expect(view.getByTestId("answer-input")).toBeTruthy();
      expect(props.onAnswer).not.toHaveBeenCalled();
    }
  } finally {
    view.unmount();
    mockReviewSafeAreaInsets = originalInsets;
  }
});

it("keeps the WaniKani answer field mounted but ignores answers while its mixed lane is inactive", async () => {
  const onAnswer = jest.fn();
  const view = render(<ReviewQuestionScreen item={radicalItem} questionType="meaning" onAnswer={onAnswer} reviewActive={false} />);
  const input = view.getByTestId("answer-input");
  fireEvent(input, "submitEditing", { nativeEvent: { text: "ground" } });
  expect(onAnswer).not.toHaveBeenCalled();
  view.rerender(<ReviewQuestionScreen item={radicalItem} questionType="meaning" onAnswer={onAnswer} reviewActive />);
  expect(view.getByTestId("answer-input")).toBe(input);
  fireEvent(input, "submitEditing", { nativeEvent: { text: "ground" } });
  await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
});

type TestInsets = { top: number; right: number; bottom: number; left: number };

const DUO_COVER_INSETS: TestInsets = { top: 0, right: 84, bottom: 34, left: 0 };
const DUO_UNFOLDED_PORTRAIT_INSETS: TestInsets = { top: 82, right: 0, bottom: 34, left: 0 };

function makeReviewTestItem(params: {
  id: number;
  object: "kanji" | "vocabulary";
  characters: string;
  meaning: string;
  reading: string;
  level?: number;
  srsStage?: number;
  readingType?: "kunyomi" | "onyomi";
}) {
  return {
    id: params.id,
    srsStage: params.srsStage ?? 4,
    subject: {
      id: params.id,
      object: params.object,
      data: {
        characters: params.characters,
        level: params.level ?? 10,
        meanings: [{ meaning: params.meaning, primary: true, accepted_answer: true }],
        readings: [
          {
            reading: params.reading,
            ...(params.readingType ? { type: params.readingType } : {}),
            primary: true,
            accepted_answer: true,
          },
        ],
      },
    },
  };
}

function assertNoNegativeAncestorMargins(node: any) {
  let cursor = node;
  while (cursor) {
    const flat = StyleSheet.flatten(cursor.props?.style);
    if (flat) {
      for (const prop of ["marginRight", "marginLeft", "marginHorizontal", "marginBottom", "right", "left"] as const) {
        const value = flat[prop];
        if (typeof value === "number") {
          expect(value).toBeGreaterThanOrEqual(0);
        }
      }
    }
    cursor = cursor.parent;
  }
}

function safeAreaHasRightEdge(view: ReturnType<typeof render>): boolean {
  const edges = view.getByTestId("review-safe-area").props.edges as
    | string[]
    | Record<string, string>
    | undefined;
  return Array.isArray(edges)
    ? edges.includes("right")
    : Boolean(edges && edges.right !== "off");
}

async function withDuoReviewHarness(
  options: {
    width: number;
    height: number;
    insets: TestInsets;
    settings?: Record<string, unknown>;
    occlusion?: SystemOcclusionSnapshot | null;
  },
  run: (ctx: {
    setViewport: (width: number, height: number, insets?: TestInsets) => void;
    emitKeyboard: (
      eventName: "keyboardDidShow" | "keyboardDidChangeFrame",
      endCoordinates: { height: number; width: number; screenX: number; screenY: number },
      startCoordinates?: { height: number; width: number; screenX: number; screenY: number },
    ) => void;
  }) => void | Promise<void>,
) {
  const originalWindow = Dimensions.get("window");
  const originalInsets = mockReviewSafeAreaInsets;
  const originalSettings = { ...mockSettings };
  const originalShowFreq = (mockSettings as Record<string, unknown>).showVocabularyFrequency;
  const addListener = jest.spyOn(Keyboard, "addListener");

  const setViewport = (width: number, height: number, nextInsets?: TestInsets) => {
    if (nextInsets) {
      mockReviewSafeAreaInsets = nextInsets;
    }
    act(() => Dimensions.set({ window: { ...originalWindow, width, height } }));
  };

  mockReviewSafeAreaInsets = options.insets;
  if (options.settings) {
    Object.assign(mockSettings, options.settings);
  }
  if (options.occlusion !== undefined) {
    setSystemOcclusionOverrideForTesting(options.occlusion);
  }
  act(() =>
    Dimensions.set({
      window: { ...originalWindow, width: options.width, height: options.height },
    }),
  );

  const emitKeyboard = (
    eventName: "keyboardDidShow" | "keyboardDidChangeFrame",
    endCoordinates: { height: number; width: number; screenX: number; screenY: number },
    startCoordinates = { height: 0, width: options.width, screenX: 0, screenY: options.height },
  ) => {
    const listeners = addListener.mock.calls
      .filter(([name]) => name === eventName)
      .map(([, listener]) => listener);
    act(() => {
      for (const listener of listeners) {
        listener({
          duration: 250,
          easing: "keyboard",
          isEventFromThisApp: true,
          endCoordinates,
          startCoordinates,
        });
      }
    });
  };

  try {
    await run({ setViewport, emitKeyboard });
  } finally {
    addListener.mockRestore();
    Object.assign(mockSettings, originalSettings);
    (mockSettings as Record<string, unknown>).showVocabularyFrequency = originalShowFreq;
    mockReviewSafeAreaInsets = originalInsets;
    mockAdaptiveDuoReviewLayoutFlag = true;
    mockNativeKeyboardHeight.value = 0;
    mockNativeKeyboardState.value = 4;
    setSystemOcclusionOverrideForTesting(null);
    act(() => Dimensions.set({ window: originalWindow }));
  }
}

describe("review layout with context and long buttonless answers", () => {
  const item = makeReviewTestItem({
    id: 2652, object: "vocabulary", characters: "先日",
    meaning: "The Other Day", reading: "せんじつ",
  });
  const iphone = { width: 402, height: 874, insets: { top: 62, right: 0, bottom: 34, left: 0 } };
  const proMax = { ...iphone, width: 440, height: 956 };
  const cover = { width: 466, height: 678, insets: DUO_COVER_INSETS };

  it("keeps the input above a taller Kana keyboard when the open controller height is stale", async () => {
    await withDuoReviewHarness(iphone, ({ emitKeyboard }) => {
      mockNativeKeyboardState.value = 2;
      mockNativeKeyboardHeight.value = 265;
      const view = render(<ReviewQuestionScreen item={item} questionType="reading" onAnswer={jest.fn()} />);
      const input = view.getByTestId("answer-input");
      const inset = () => {
        const pane = view.UNSAFE_getAllByType(View).find((node) => {
          const style = StyleSheet.flatten(node.props.style);
          return style?.padding === 16 && style.flex === 1;
        })!;
        return StyleSheet.flatten(pane.props.style).paddingBottom;
      };
      try {
        emitKeyboard("keyboardDidShow", { height: 265, width: 402, screenX: 0, screenY: 609 });
        expect(inset()).toBe(265 - iphone.insets.bottom + 10);
        emitKeyboard("keyboardDidChangeFrame", { height: 345, width: 402, screenX: 0, screenY: 529 });
        expect(inset()).toBe(345 - iphone.insets.bottom + 10);
        expect(view.getByTestId("answer-input")).toBe(input);

        // A smaller settled frame must release the extra space.
        emitKeyboard("keyboardDidChangeFrame", { height: 301, width: 402, screenX: 0, screenY: 573 });
        expect(inset()).toBe(301 - iphone.insets.bottom + 10);
        mockNativeKeyboardState.value = 3;
        mockNativeKeyboardHeight.value = 130;
        expect(inset()).toBe(130 - iphone.insets.bottom + 10);
        mockNativeKeyboardState.value = 4;
        mockNativeKeyboardHeight.value = 0;
        expect(inset()).toBe(0);
      } finally {
        view.unmount();
      }
    });
  });

  it.each([
    { hints: true, height: 812, top: 44, bottom: 34, keyboard: 310 },
    { hints: false, height: 667, top: 20, bottom: 0, keyboard: 258 },
  ])("only shrinks the prompt above the keyboard when enabled (hints: $hints)", async ({ hints, height, top, bottom, keyboard }) => {
    const width = 375;
    await withDuoReviewHarness(
      {
        width, height, insets: { top, bottom, left: 0, right: 0 },
        settings: {
          reviewCharacterFontScale: 1.4,
          reviewSearchButtonEnabled: true,
          showVocabularyFrequency: true,
          srsProgressionCardDisplayMode: "normal",
        },
      },
      ({ emitKeyboard }) => {
        const props = {
          item: makeReviewTestItem({
            id: 2653, object: "vocabulary", characters: "第二章",
            meaning: "Chapter Two", reading: "だいにしょう",
          }),
          questionType: "meaning" as const,
          onAnswer: jest.fn(),
          isWrapUpAvailable: true,
          onWrapUp: jest.fn(),
          contextHintDisplayMode: "visible" as const,
          contextHintTranslationMode: "toggle" as const,
          contextSentencesHint: hints ? [
            { ja: "第二章を読みます。", en: "I'll read chapter two." },
            { ja: "第二章が始まります。", en: "Chapter two begins." },
          ] : [],
        };
        const view = render(<ReviewQuestionScreen {...props} />);
        try {
          const promptSize = () => view.UNSAFE_getByType(ReviewPromptCharacters).props.size;
          const preferred = hints ? 96 : width * 0.25 * 1.4;
          expect(promptSize()).toBe(preferred);
          emitKeyboard("keyboardDidShow", { height: keyboard, width, screenX: 0, screenY: height - keyboard });
          expect(promptSize()).toBe(preferred);
          expect(view.getByTestId("review-prompt-scroll").props.scrollEnabled).toBe(true);

          mockSettings.reviewAutoShrinkPrompt = true;
          view.rerender(<ReviewQuestionScreen {...props} />);
          expect(promptSize()).toBeLessThan(preferred);

          mockSettings.reviewAutoShrinkPrompt = false;
          view.rerender(<ReviewQuestionScreen {...props} />);
          expect(promptSize()).toBe(preferred);
        } finally {
          view.unmount();
        }
      },
    );
  });

  it.each([
    { viewport: iphone, keyboard: 300, scale: 1 },
    { viewport: iphone, keyboard: 300, scale: 0.5 },
    { viewport: proMax, keyboard: 300, scale: 1 },
    { viewport: proMax, keyboard: 300, scale: 0.5 },
    { viewport: cover, keyboard: 265, scale: 1 },
    { viewport: cover, keyboard: 265, scale: 0.5 },
  ])("honors the $scale× context prompt size on a $viewport.width pt screen", async ({ viewport, keyboard, scale }) => {
    await withDuoReviewHarness(
      { ...viewport, settings: { ankiCardMode: false, reviewAutoShrinkPrompt: true, reviewCharacterFontScale: scale, reviewSearchButtonEnabled: true } },
      ({ emitKeyboard }) => {
        const view = render(
          <ReviewQuestionScreen
            item={item}
            questionType="meaning"
            onAnswer={jest.fn()}
            contextSentencesHint={[{ ja: "先日はありがとうございました。", en: "Thank you for the other day." }]}
            contextHintDisplayMode="visible"
          />,
        );
        try {
          const { width, height, insets } = viewport;
          const promptSize = () => view.UNSAFE_getByType(ReviewPromptCharacters).props.size;
          const preferred = Math.min(96, (width - insets.right - insets.left) * 0.25 * scale);
          emitKeyboard("keyboardDidShow", { height: keyboard, width, screenX: 0, screenY: height - keyboard });
          if (viewport === cover && scale === 1) {
            expect(promptSize()).toBeGreaterThan(60);
            expect(promptSize()).toBeLessThanOrEqual(preferred);
          } else {
            expect(promptSize()).toBe(preferred);
          }
          emitKeyboard("keyboardDidChangeFrame", { height: 0, width, screenX: 0, screenY: height });
          expect(promptSize()).toBe(preferred);
        } finally {
          view.unmount();
        }
      },
    );
  });

  it.each([iphone, cover])("lets overflowing buttonless answers scroll on a $width pt screen", async (viewport) => {
    await withDuoReviewHarness(
      { ...viewport, settings: {
        ankiCardMode: true, ankiButtonlessMode: true, ankiGroupQuestions: true,
        ankiShowOtherAcceptedAnswersAndUserSynonyms: true, appTextSizeScale: 1.5,
      } },
      async () => {
        const data = item.subject.data;
        const alternatives = Array.from({ length: 17 }, (_, i) => ({
          meaning: `Alternative meaning ${i}`, primary: false, accepted_answer: true,
        }));
        const longItem = { ...item, subject: { ...item.subject, data: {
          ...data, meanings: [...data.meanings, ...alternatives],
        } } };
        const onAnswer = jest.fn();
        const view = render(<ReviewQuestionScreen item={longItem} questionType="meaning" onAnswer={onAnswer} />);
        try {
          fireEvent.press(view.getByLabelText("Reveal answer"));
          const card = view.getByTestId("anki-card-container");
          expect(StyleSheet.flatten(card.props.style).flexShrink).toBe(1);
          const scroll = within(card).UNSAFE_getByType(ScrollView);
          const layout = (height: number) => fireEvent(scroll, "layout", {
            nativeEvent: { layout: { x: 0, y: 0, width: 360, height } },
          });
          layout(540);
          fireEvent(scroll, "contentSizeChange", 360, 520);
          expect(scroll.props.scrollEnabled).toBe(false);
          layout(320);
          expect(scroll.props.scrollEnabled).toBe(true);
          expect(scroll.props.showsVerticalScrollIndicator).toBe(true);
          expect(onAnswer).not.toHaveBeenCalled();
          fireEvent.press(view.getByText("The Other Day"), { nativeEvent: { pageX: 300 } });
          await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(2));
          expect(onAnswer).toHaveBeenCalledWith(longItem, "meaning", true, false, true);
          expect(onAnswer).toHaveBeenCalledWith(longItem, "reading", true, false, true);
        } finally {
          view.unmount();
        }
      },
    );
  });
});

it.each([true, false])("fits long review counters between settings and the optional Undo button (Undo: %s)", async (undo) => {
  const insets = { top: 20, right: 0, bottom: 0, left: 0 };
  await withDuoReviewHarness(
    {
      width: 320, height: 640, insets,
      settings: { ankiCardMode: undo, ankiButtonlessMode: undo },
    },
    ({ setViewport }) => {
      const view = render(
        <ReviewQuestionScreen
          item={radicalItem} questionType="meaning" onAnswer={jest.fn()}
          currentItem={2468} correctAnswersCount={2468} completedCount={1234} totalItems={2468}
          ankiUndoEnabled={undo} onUndoLastAnswer={undo ? jest.fn() : undefined}
        />,
      );
      try {
        const expectHeader = (direction: "row" | "column") => {
          expect(view.getByLabelText("Review settings")).toBeEnabled();
          expect(Boolean(view.queryByLabelText("Undo last answer"))).toBe(undo);
          for (const label of ["100% answer accuracy", "1234 items completed", "2468 total items"]) {
            expect(view.getByLabelText(label)).toHaveStyle({ flexDirection: direction });
          }
        };
        expectHeader("column");
        setViewport(375, 667, insets);
        expectHeader(undo ? "column" : "row");
        setViewport(402, 874, insets);
        expectHeader("row");
        setViewport(466, 678, DUO_COVER_INSETS);
        expectHeader(undo ? "column" : "row");
      } finally {
        view.unmount();
      }
    },
  );
});

it("scales kanji prompt, compacts metadata, clears cover insets, and tracks Kana Flick frame jumps on iPhone Duo", async () => {
  const kanjiItem = makeReviewTestItem({
    id: 441,
    object: "kanji",
    characters: "橋",
    meaning: "Bridge",
    reading: "はし",
    level: 13,
    readingType: "kunyomi",
  });

  await withDuoReviewHarness(
    {
      width: 466,
      height: 678,
      insets: DUO_COVER_INSETS,
      settings: {
        reviewAutoShrinkPrompt: true,
        showJLPTLevel: true,
        showReviewItemLevelAndSrsStage: true,
        reviewSearchButtonEnabled: true,
      },
    },
    ({ setViewport, emitKeyboard }) => {
      const onAnswer = jest.fn();
      const props = {
        item: kanjiItem,
        questionType: "reading" as const,
        onAnswer,
        isWrapUpAvailable: true,
        onWrapUp: jest.fn(),
        remainingSubjectsCount: 12,
        totalItems: 12,
      };
      const view = render(<ReviewQuestionScreen {...props} />);
      try {
        const input = view.getByTestId("answer-input");
        fireEvent.changeText(input, "は");

        expect(StyleSheet.flatten(view.getByLabelText(/Wrap up after/).props.style)).toMatchObject({
          top: 180,
          right: 8,
        });
        expect(StyleSheet.flatten(view.getByLabelText("Open search").props.style)).toMatchObject({
          top: 214,
          right: 31,
        });

        mockNativeKeyboardState.value = 2;
        mockNativeKeyboardHeight.value = 330;
        emitKeyboard(
          "keyboardDidChangeFrame",
          { height: 330, width: 466, screenX: 0, screenY: 348 },
          { height: 265, width: 466, screenX: 0, screenY: 413 },
        );

        const avoidanceView = view.UNSAFE_getAllByType(View).find((node) => {
          const style = StyleSheet.flatten(node.props.style);
          return style?.padding === 16 && style.flex === 1;
        })!;
        expect(StyleSheet.flatten(avoidanceView.props.style).paddingBottom).toBe(330 - 34 + 10);

        const kanaPromptSize = view.UNSAFE_getByType(ReviewPromptCharacters).props.size as number;
        expect(kanaPromptSize).toBeLessThan(95);
        expect(kanaPromptSize).toBeGreaterThanOrEqual(56);

        let metadataRow = view.getByText("Level 13").parent;
        while (metadataRow && StyleSheet.flatten(metadataRow.props.style)?.flexWrap !== "wrap") {
          metadataRow = metadataRow.parent;
        }
        expect(StyleSheet.flatten(metadataRow!.props.style).flexDirection).toBe("row");

        // Unrealistic mid-fold spikes (> 345pt) must not crush the prompt to the 32pt floor.
        mockNativeKeyboardHeight.value = 520;
        emitKeyboard(
          "keyboardDidChangeFrame",
          { height: 520, width: 466, screenX: 0, screenY: 158 },
          { height: 330, width: 466, screenX: 0, screenY: 348 },
        );
        expect(view.UNSAFE_getByType(ReviewPromptCharacters).props.size).toBe(kanaPromptSize);

        mockAdaptiveDuoReviewLayoutFlag = false;
        view.rerender(<ReviewQuestionScreen {...props} />);
        expect(view.UNSAFE_getByType(ReviewPromptCharacters).props.size).toBeCloseTo(95.5, 1);
        expect(StyleSheet.flatten(avoidanceView.props.style).paddingBottom).toBe(520 - 34 + 10);
        mockAdaptiveDuoReviewLayoutFlag = true;
        view.rerender(<ReviewQuestionScreen {...props} />);

        setViewport(678, 466, { top: 0, right: 0, bottom: 21, left: 84 });
        for (let cursor = view.getByTestId("answer-input").parent; cursor; cursor = cursor.parent) {
          expect(StyleSheet.flatten(cursor.props.style)?.marginLeft).not.toBe(-84);
        }

        expect(view.getByTestId("answer-input")).toBe(input);
        expect(input.props.value).toBe("は");
        expect(onAnswer).not.toHaveBeenCalled();
      } finally {
        view.unmount();
      }
    },
  );
});

it.each([
  { width: 466, height: 678, insets: DUO_COVER_INSETS },
  { width: 393, height: 852, insets: { top: 59, right: 0, bottom: 34, left: 0 } },
])("resizes paused review details between the original height and the header at $width x $height", async (viewport) => {
  await withDuoReviewHarness({
    ...viewport,
    settings: { disableAutoProgressOnWrong: true, showAnswerStopSubjectDetails: true },
  }, async () => {
    const item = makeReviewTestItem({
      id: 444, object: "vocabulary", characters: "伝統的", meaning: "Traditional", reading: "でんとうてき",
    });
    const onAnswer = jest.fn();
    const view = render(
      <ReviewQuestionScreen item={item} questionType="reading" onAnswer={onAnswer} />,
    );
    const handle = () => view.getByLabelText("Review details height");
    const panelHeight = () => StyleSheet.flatten(view.getByTestId("paused-details-panel").props.style).height;
    const layout = (id: string, y: number, height: number) =>
      act(() => view.getByTestId(id).props.onLayout({
        nativeEvent: { layout: { x: 0, y, width: viewport.width, height } },
      }));
    const drag = (event: string, pageY: number) =>
      fireEvent(handle(), event, { nativeEvent: { pageY } });

    try {
      expect(view.queryByLabelText("Review details height")).toBeNull();
      const input = view.getByTestId("answer-input");
      fireEvent.changeText(input, "てんとうてき");
      fireEvent(input, "submitEditing", { nativeEvent: { text: "てんとうてき" } });
      await view.findByTestId("paused-details-panel");
      const original = panelHeight();
      const pane = viewport.height - 100;
      layout("review-interaction-pane", 0, pane);
      layout("paused-answer-controls", 12, 190);
      const maximum = pane - 202;
      expect(original).toBeLessThan(maximum);
      const controls = () => view.getByTestId("paused-answer-controls");
      expect(controls()).toHaveStyle({ paddingRight: 12 });
      drag("responderGrant", 380);
      drag("responderMove", 360);
      expect(panelHeight()).toBe(original + 20);
      drag("responderMove", 0);
      expect(panelHeight()).toBe(maximum);
      drag("responderRelease", 0);
      expect(handle().props.accessibilityState.expanded).toBe(true);
      expect(view.getByLabelText("Review settings")).toBeEnabled();
      expect(controls()).toHaveStyle({ paddingRight: 12 + viewport.insets.right });
      expect(view.getByTestId("paused-details-panel")).toHaveStyle({ marginRight: 0 });

      if (viewport.insets.right) {
        // A Live Activity can push the clock into the tab row on short answers.
        act(() => setSystemOcclusionOverrideForTesting({
          boundsWidth: 466, boundsHeight: 678, verticalBarEdge: "trailing", supported: true,
          regions: [{ x: 382, y: 0, width: 84, height: 264.3 }],
        }));
        layout("paused-answer-controls", 12, 145);
        expect(view.getByTestId("paused-details-panel")).toHaveStyle({ marginRight: 84 });
        act(() => setSystemOcclusionOverrideForTesting(null));
        layout("paused-answer-controls", 12, 190);
      }

      // Allow for a resized pane and an optional Undo row above the sheet.
      layout("review-interaction-pane", 0, pane + 80);
      layout("paused-unified-details-sheet", 42, pane + 38);
      expect(panelHeight()).toBe(maximum + 38);
      drag("responderGrant", 110);
      drag("responderMove", 670);
      expect(panelHeight()).toBe(original);
      drag("responderRelease", 670);
      drag("responderGrant", 380);
      drag("responderRelease", 580);
      expect(panelHeight()).toBe(original);
      expect(handle().props.accessibilityState.expanded).toBe(false);
      expect(onAnswer).not.toHaveBeenCalled();

      fireEvent(handle(), "accessibilityTap");
      expect(panelHeight()).toBe(maximum + 38);
      fireEvent.press(view.getByText("Mark Wrong"));
      await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    } finally {
      view.unmount();
    }
  });
});

it("clamps paused subject details height and hides floating overlays on iPhone Duo cover", async () => {
  const kanjiItem = makeReviewTestItem({
    id: 441,
    object: "kanji",
    characters: "橋",
    meaning: "Bridge",
    reading: "はし",
    level: 13,
    readingType: "kunyomi",
  });

  await withDuoReviewHarness(
    {
      width: 466,
      height: 678,
      insets: DUO_COVER_INSETS,
      settings: {
        ankiCardMode: false,
        disableAutoProgressOnWrong: true,
        showAnswerStopSubjectDetails: true,
        reviewSearchButtonEnabled: true,
      },
    },
    async () => {
      const view = render(
        <ReviewQuestionScreen
          item={kanjiItem}
          questionType="meaning"
          onAnswer={jest.fn()}
          isWrapUpAvailable
          onWrapUp={jest.fn()}
          remainingSubjectsCount={10}
          totalItems={10}
        />,
      );
      try {
        expect(view.getByLabelText(/Wrap up after/)).toBeTruthy();
        expect(view.getByLabelText("Open search")).toBeTruthy();

        fireEvent.changeText(view.getByTestId("answer-input"), "wrong");
        fireEvent(view.getByTestId("answer-input"), "submitEditing", {
          nativeEvent: { text: "wrong" },
        });

        await waitFor(() => {
          expect(view.getByText("Mark Wrong")).toBeTruthy();
          expect(view.queryByLabelText(/Wrap up after/)).toBeNull();
          expect(view.queryByLabelText("Open search")).toBeNull();
        });

        const detailsPanel = view.UNSAFE_getAllByType(View).find((node) => {
          const style = StyleSheet.flatten(node.props.style);
          return (
            typeof style?.height === "number" &&
            style.height >= 140 &&
            style.height <= 430 &&
            style.overflow === "hidden"
          );
        });
        expect(detailsPanel).toBeTruthy();
        expect(StyleSheet.flatten(detailsPanel!.props.style).height).toBeLessThanOrEqual(678 - 64 - 270);
      } finally {
        view.unmount();
      }
    },
  );
});

describe("Bunpro progression on the next WaniKani question", () => {
  const progression = {
    id: "1", title: "のなかで〜がいちばん", from: "Adept 3", to: "Seasoned 1",
    direction: "up" as const, nextReview: "in 1d",
  };
  const header = { onOpenSettings: jest.fn(), settingsDisabled: false };
  const props = {
    item: radicalItem, questionType: "meaning" as const, onAnswer: jest.fn(),
    isWrapUpAvailable: true, onWrapUp: jest.fn(), totalItems: 40, remainingSubjectsCount: 40,
  };
  const settings = { srsProgressionCardDisplayMode: "normal", reviewSearchButtonEnabled: true };

  it.each([
    { width: 402, height: 874, insets: { top: 62, right: 0, bottom: 34, left: 0 } },
    { width: 466, height: 678, insets: DUO_COVER_INSETS },
  ])("keeps the plain stage just below the divider at $width pt", async (device) => {
    await withDuoReviewHarness({ ...device, settings }, () => {
      const view = render(<ReviewQuestionScreen {...props} mixedHeader={header} />);
      try {
        const prompt = () => StyleSheet.flatten(view.getByTestId("review-prompt-scroll").props.contentContainerStyle);
        const idle = prompt();
        view.rerender(<ReviewQuestionScreen {...props} mixedHeader={{ ...header, progression }} />);
        const row = view.getByTestId("mixed-stage-row");
        const position = StyleSheet.flatten(row.props.style);
        const { headerBottom } = resolveReviewOverlayTopAnchor(device.insets, device.width, device.height);
        expect(position.top).toBe(headerBottom + 6);
        expect(position.left).toBeGreaterThan(136);
        expect(position.right).toBeGreaterThanOrEqual(device.insets.right + 16);
        const indicator = within(row).getByTestId("bunpro-stage-indicator");
        expect(StyleSheet.flatten(indicator.props.style)).not.toHaveProperty("backgroundColor");
        expect(indicator.props.accessibilityLabel).toContain("Adept 3, Seasoned 1, Next review in 1d");
        if (device.width === 402) {
          expect(within(row).queryByText(progression.title)).toBeNull();
          expect(view.getByLabelText("Open search")).toBeTruthy();
          expect(view.getByLabelText(/Wrap up after/)).toBeTruthy();
        }
        expect(prompt()).toEqual(idle);
        view.rerender(<ReviewQuestionScreen {...props} mixedHeader={header} />);
        expect(view.queryByTestId("mixed-stage-row")).toBeNull();
      } finally { view.unmount(); }
    });
  });

  it("uses the unfolded header and respects hidden feedback", async () => {
    await withDuoReviewHarness({ width: 951, height: 669, insets: DUO_COVER_INSETS, settings }, () => {
      const mixedHeader = { ...header, progression };
      const view = render(<ReviewQuestionScreen {...props} mixedHeader={mixedHeader} />);
      try {
        const stage = within(view.getByTestId("mixed-header-stage"));
        expect(stage.getByText(progression.title)).toBeTruthy();
        expect(stage.getByText(progression.to)).toBeTruthy();
        expect(view.queryByTestId("mixed-stage-row")).toBeNull();
        mockSettings.srsProgressionCardDisplayMode = "hidden";
        view.rerender(<ReviewQuestionScreen {...props} mixedHeader={mixedHeader} />);
        expect(view.queryByTestId("bunpro-stage-indicator")).toBeNull();
      } finally { view.unmount(); }
    });
  });
});

describe("standard phone reviews", () => {
  const phone = {
    width: 402,
    height: 874,
    insets: { top: 62, right: 0, bottom: 34, left: 0 },
    settings: { srsProgressionCardDisplayMode: "normal" },
  };
  const props = {
    item: makeReviewTestItem({ id: 881, object: "kanji", characters: "橋", meaning: "Bridge", reading: "はし" }),
    questionType: "meaning" as const,
    onAnswer: jest.fn(),
  };
  const guru = { show: true, isCorrect: true, newStage: 5, newLevel: "Guru I", nextReviewInterval: "1 week" };

  it.each([
    { keyboard: 308, showReviewItemLevelAndSrsStage: false },
    { keyboard: 308, showReviewItemLevelAndSrsStage: true },
    { keyboard: 345, showReviewItemLevelAndSrsStage: true },
  ])("centers kanji through Guru feedback (keyboard: $keyboard, details: $showReviewItemLevelAndSrsStage)", async ({ keyboard, showReviewItemLevelAndSrsStage }) => {
    await withDuoReviewHarness(
      { ...phone, settings: { ...phone.settings, showReviewItemLevelAndSrsStage } },
      ({ emitKeyboard }) => {
        const view = render(<ReviewQuestionScreen {...props} />);
        const promptStyle = () => StyleSheet.flatten(view.getByTestId("review-prompt-scroll").props.contentContainerStyle);
        try {
          emitKeyboard("keyboardDidShow", { height: keyboard, width: phone.width, screenX: 0, screenY: phone.height - keyboard });
          const idle = promptStyle();
          expect(idle.paddingBottom ?? 0).toBe(idle.paddingTop ?? 0);
          expect(idle.flexGrow).toBe(1);

          view.rerender(<ReviewQuestionScreen {...props} srsProgression={guru} />);
          expect(promptStyle()).toEqual(idle);
          const card = view.getByTestId("srs-progression-card-standard");
          expect(StyleSheet.flatten(card.props.style).minWidth).toBe(170);
          expect(within(card).getByText("Next: 1 week")).toBeTruthy();

          view.rerender(<ReviewQuestionScreen {...props} />);
          expect(promptStyle()).toEqual(idle);
          emitKeyboard("keyboardDidChangeFrame", { height: 0, width: phone.width, screenX: 0, screenY: phone.height });
          expect(promptStyle().flexGrow).toBe(1);
        } finally {
          view.unmount();
        }
      },
    );
  });

  it("keeps space below the prompt on a short phone with a docked keyboard", async () => {
    await withDuoReviewHarness(
      { width: 375, height: 667, insets: { top: 20, right: 0, bottom: 0, left: 0 }, settings: phone.settings },
      ({ emitKeyboard }) => {
        const view = render(<ReviewQuestionScreen {...props} srsProgression={guru} />);
        try {
          emitKeyboard("keyboardDidShow", { height: 260, width: 375, screenX: 0, screenY: 407 });
          expect(view.getByTestId("srs-progression-card-compact")).toBeTruthy();
          const content = StyleSheet.flatten(view.getByTestId("review-prompt-scroll").props.contentContainerStyle);
          expect(content.paddingBottom).toBeGreaterThan(0);
        } finally {
          view.unmount();
        }
      },
    );
  });

  it("keeps the compact card above the prompt when explicitly selected", async () => {
    await withDuoReviewHarness(
      { ...phone, settings: { srsProgressionCardDisplayMode: "compact" } },
      () => {
        const view = render(<ReviewQuestionScreen {...props} srsProgression={guru} />);
        try {
          expect(view.getByTestId("srs-progression-card-topCompact")).toBeTruthy();
          expect(view.queryByTestId("srs-below-word-popup-container")).toBeNull();
        } finally {
          view.unmount();
        }
      },
    );
  });
});

it("keeps standard iPhone portrait review layout and kanji sizing unchanged", async () => {
  await withDuoReviewHarness(
    {
      width: 402,
      height: 874,
      insets: { top: 59, right: 0, bottom: 34, left: 0 },
    },
    ({ emitKeyboard }) => {
      const view = render(
        <ReviewQuestionScreen
          item={radicalItem}
          questionType="meaning"
          onAnswer={jest.fn()}
          isWrapUpAvailable
          onWrapUp={jest.fn()}
          remainingSubjectsCount={10}
          totalItems={10}
        />,
      );
      try {
        emitKeyboard("keyboardDidShow", { height: 265, width: 402, screenX: 0, screenY: 609 });
        expect(StyleSheet.flatten(view.getByLabelText(/Wrap up after/).props.style).right).toBe(16);
        expect(view.UNSAFE_getByType(ReviewPromptCharacters).props.size).toBe(402 * 0.25);
        const track = StyleSheet.flatten(view.getByTestId("review-progress-bar-track").props.style);
        expect(track.width).toBe("100%");
        expect(track.marginTop).toBeUndefined();
      } finally {
        view.unmount();
      }
    },
  );
});

it("handles out-of-order open and dismissed Cover keyboard frames arriving before windowHeight shrinks on fold", async () => {
  // 1. Open keyboard fold: Unfolded Portrait (669x951) -> Cover (466x678)
  await withDuoReviewHarness(
    { width: 669, height: 951, insets: DUO_UNFOLDED_PORTRAIT_INSETS },
    ({ setViewport, emitKeyboard }) => {
      const props = {
        item: radicalItem,
        questionType: "meaning" as const,
        onAnswer: jest.fn(),
        isWrapUpAvailable: true,
        onWrapUp: jest.fn(),
        remainingSubjectsCount: 10,
        totalItems: 10,
      };
      const view = render(<ReviewQuestionScreen {...props} />);
      try {
        mockNativeKeyboardState.value = 2;
        mockNativeKeyboardHeight.value = 311;
        emitKeyboard("keyboardDidChangeFrame", { height: 311, width: 669, screenX: 0, screenY: 640 });
        emitKeyboard("keyboardDidChangeFrame", { height: 372, width: 654, screenX: 693, screenY: 579 });
        emitKeyboard("keyboardDidChangeFrame", { height: 265, width: 466, screenX: 0, screenY: 413 });

        mockNativeKeyboardHeight.value = 265;
        setViewport(466, 678, DUO_COVER_INSETS);
        view.rerender(<ReviewQuestionScreen {...props} />);
        expect(view.UNSAFE_getByType(ReviewPromptCharacters).props.size).toBeGreaterThanOrEqual(70);
      } finally {
        view.unmount();
      }
    },
  );

  // 2. Dismissed keyboard fold: screenY === 678 arriving while windowHeight is still 951
  await withDuoReviewHarness(
    { width: 669, height: 951, insets: DUO_UNFOLDED_PORTRAIT_INSETS },
    ({ setViewport, emitKeyboard }) => {
      const props = {
        item: radicalItem,
        questionType: "meaning" as const,
        onAnswer: jest.fn(),
        isWrapUpAvailable: true,
        onWrapUp: jest.fn(),
        remainingSubjectsCount: 10,
        totalItems: 10,
      };
      const view = render(<ReviewQuestionScreen {...props} />);
      try {
        emitKeyboard("keyboardDidChangeFrame", { height: 273, width: 466, screenX: 0, screenY: 678 });
        setViewport(466, 678, DUO_COVER_INSETS);
        view.rerender(<ReviewQuestionScreen {...props} />);
        expect(view.UNSAFE_getByType(ReviewPromptCharacters).props.size).toBe(382 * 0.25);
      } finally {
        view.unmount();
      }
    },
  );
});

it("reserves Wrap Up clearance, frequency badge room, and non-overlapping SRS popups on Duo Cover and standard iPhones", async () => {
  const vocabLibrary = makeReviewTestItem({
    id: 99,
    object: "vocabulary",
    characters: "図書館",
    meaning: "library",
    reading: "としょかん",
  });
  const motsuItem = makeReviewTestItem({
    id: 3502,
    object: "vocabulary",
    characters: "持つ",
    meaning: "To Hold Something",
    reading: "もつ",
    level: 9,
  });

  await withDuoReviewHarness(
    {
      width: 466,
      height: 678,
      insets: DUO_COVER_INSETS,
      settings: {
        showVocabularyFrequency: true,
        showJLPTLevel: true,
        showReviewItemLevelAndSrsStage: true,
      },
    },
    ({ emitKeyboard }) => {
      const srs = {
        show: true,
        isCorrect: false,
        newStage: 3,
        newLevel: "Apprentice III",
        nextReviewInterval: "23h",
      };
      const baseProps = {
        item: vocabLibrary,
        questionType: "reading" as const,
        onAnswer: jest.fn(),
        isWrapUpAvailable: true,
        onWrapUp: jest.fn(),
        remainingSubjectsCount: 10,
        totalItems: 10,
        mixedPrevious: { title: "親しい", correct: true, source: "wanikani" as const },
      };
      const view = render(<ReviewQuestionScreen {...baseProps} />);
      try {
        emitKeyboard("keyboardDidShow", { height: 265, width: 466, screenX: 0, screenY: 413 });
        const promptSize = view.UNSAFE_getByType(ReviewPromptCharacters).props.size;
        expect(promptSize).toBeGreaterThanOrEqual(64);
        expect(promptSize).toBeLessThanOrEqual(96);

        mockSettings.srsProgressionCardDisplayMode = "normal";
        view.rerender(<ReviewQuestionScreen {...baseProps} srsProgression={srs} />);
        expect(view.getByTestId("srs-progression-card-topCompact")).toBeTruthy();

        mockSettings.srsProgressionCardDisplayMode = "compact";
        view.rerender(<ReviewQuestionScreen {...baseProps} srsProgression={srs} />);
        expect(StyleSheet.flatten(view.getByTestId("srs-top-popup-container").props.style)).toMatchObject({
          left: 86,
          right: 84,
        });
      } finally {
        view.unmount();
      }
    },
  );

  await withDuoReviewHarness(
    {
      width: 402,
      height: 874,
      insets: { top: 62, right: 0, bottom: 34, left: 0 },
      settings: {
        disableAutoProgressOnWrong: true,
        showJLPTLevel: true,
        showReviewItemLevelAndSrsStage: true,
        srsProgressionCardDisplayMode: "normal",
      },
    },
    ({ emitKeyboard }) => {
      const proView = render(
        <ReviewQuestionScreen
          item={motsuItem}
          questionType="reading"
          onAnswer={jest.fn()}
          isWrapUpAvailable
          onWrapUp={jest.fn()}
          remainingSubjectsCount={10}
          totalItems={10}
          mixedPrevious={{ title: "親しい", correct: true, source: "wanikani" }}
          srsProgression={{
            show: true,
            isCorrect: false,
            newStage: 3,
            newLevel: "Apprentice III",
            nextReviewInterval: "23h",
          }}
        />,
      );
      try {
        emitKeyboard("keyboardDidShow", { height: 301, width: 402, screenX: 0, screenY: 573 });
        expect(proView.getByTestId("srs-below-word-popup-container")).toBeTruthy();
        expect(proView.getByTestId("srs-progression-card-compact")).toBeTruthy();
      } finally {
        proView.unmount();
      }
    },
  );
});

it("skips consecutively via the arrow button with zero negative-margin ancestor overflow and unlocks single-item queues", async () => {
  const queue = [
    makeReviewTestItem({ id: 101, object: "vocabulary", characters: "橋", meaning: "Bridge", reading: "はし" }),
    makeReviewTestItem({ id: 102, object: "vocabulary", characters: "川", meaning: "River", reading: "かわ" }),
  ];

  await withDuoReviewHarness(
    {
      width: 466,
      height: 678,
      insets: DUO_COVER_INSETS,
      settings: { allowSkippingReviews: true },
    },
    async () => {
      const onSkip = jest.fn();
      const view = render(
        <ReviewQuestionScreen
          item={queue[0]}
          questionType="meaning"
          onAnswer={jest.fn()}
          onSkip={onSkip}
          currentItem={0}
          totalItems={2}
        />,
      );
      try {
        expect(safeAreaHasRightEdge(view)).toBe(false);
        const submitArrow = view.getByTestId("review-submit-button");
        expect(submitArrow.props.accessibilityLabel).toBe("Submit or skip answer");
        assertNoNegativeAncestorMargins(submitArrow);

        fireEvent.press(submitArrow);
        await waitFor(() => expect(onSkip).toHaveBeenCalledTimes(1));
        view.rerender(
          <ReviewQuestionScreen
            item={queue[1]}
            questionType="meaning"
            onAnswer={jest.fn()}
            onSkip={onSkip}
            currentItem={0}
            totalItems={1}
          />,
        );
        // Repeated skips on a single-item queue must never lock reviewSubmissionGuardRef.
        for (let step = 2; step <= 4; step += 1) {
          fireEvent.press(view.getByTestId("review-submit-button"));
          await waitFor(() => expect(onSkip).toHaveBeenCalledTimes(step));
        }
      } finally {
        view.unmount();
      }
    },
  );
});

it("keeps below-word SRS toast, retry pill, paused details sheet, and Anki Skip inside ancestor bounds", async () => {
  const bridgeItem = makeReviewTestItem({
    id: 101,
    object: "vocabulary",
    characters: "橋",
    meaning: "Bridge",
    reading: "はし",
  });

  await withDuoReviewHarness(
    {
      width: 466,
      height: 678,
      insets: DUO_COVER_INSETS,
      settings: {
        allowSkippingReviews: true,
        srsProgressionCardDisplayMode: "normal",
        disableAutoProgressOnWrong: true,
        showAnswerStopSubjectDetails: true,
      },
    },
    async () => {
      jest.useFakeTimers({ doNotFake: ["setImmediate", "queueMicrotask", "performance"] });
      try {
        const view = render(
          <ReviewQuestionScreen
            item={bridgeItem}
            questionType="meaning"
            onAnswer={jest.fn()}
            onSkip={jest.fn()}
            srsProgression={{
              show: true,
              isCorrect: true,
              newStage: 5,
              newLevel: "Guru I",
              nextReviewInterval: "1 week",
            }}
          />,
        );
        try {
          const srsPopup = view.getByTestId("srs-below-word-popup-container");
          expect(StyleSheet.flatten(srsPopup.props.style)).toMatchObject({ bottom: 0, left: 0, right: 0 });

          fireEvent.changeText(view.getByTestId("answer-input"), "はし");
          fireEvent.press(view.getByTestId("review-submit-button"));
          await waitFor(() => expect(view.getByTestId("retry-feedback-pill")).toBeTruthy());
          expect(
            StyleSheet.flatten(view.getByTestId("retry-feedback-below-word-container").props.style),
          ).toMatchObject({ bottom: 0, left: 0, right: 0 });
          fireEvent.press(view.getByTestId("retry-feedback-pill"));

          const promptHostBefore = StyleSheet.flatten(view.getByTestId("review-prompt-host").props.style);
          await act(async () => {
            jest.advanceTimersByTime(450);
          });
          fireEvent.changeText(view.getByTestId("answer-input"), "wrong");
          fireEvent(view.getByTestId("answer-input"), "submitEditing", {
            nativeEvent: { text: "wrong" },
          });
          await act(async () => {
            jest.advanceTimersByTime(1000);
          });
          await act(async () => {
            jest.advanceTimersByTime(600);
          });
          await waitFor(() => expect(view.getByTestId("paused-unified-details-sheet")).toBeTruthy());
          const sheet = view.getByTestId("paused-unified-details-sheet");
          assertNoNegativeAncestorMargins(sheet);
          const promptHostAfter = StyleSheet.flatten(view.getByTestId("review-prompt-host").props.style);
          expect(promptHostAfter.marginLeft).toBe(promptHostBefore.marginLeft);
          expect(promptHostAfter.marginRight).toBe(promptHostBefore.marginRight);
        } finally {
          view.unmount();
        }
      } finally {
        jest.useRealTimers();
      }
    },
  );

  // Anki Skip chip sits outside Reveal answer and inside ancestor bounds.
  await withDuoReviewHarness(
    {
      width: 393,
      height: 852,
      insets: { top: 59, right: 0, bottom: 34, left: 0 },
      settings: { ankiCardMode: true, allowSkippingReviews: true, showJLPTLevel: true },
    },
    async () => {
      const onAnkiSkip = jest.fn();
      const ankiView = render(
        <ReviewQuestionScreen
          item={bridgeItem}
          questionType="meaning"
          onAnswer={jest.fn()}
          onSkip={onAnkiSkip}
        />,
      );
      try {
        const skipChip = ankiView.getByLabelText("Skip this card");
        assertNoNegativeAncestorMargins(skipChip);
        for (let cursor = skipChip.parent; cursor; cursor = cursor.parent) {
          expect(cursor.props?.accessibilityLabel).not.toBe("Reveal answer");
        }
        fireEvent.press(skipChip);
        await waitFor(() => expect(onAnkiSkip).toHaveBeenCalledWith(bridgeItem, "meaning"));
      } finally {
        ankiView.unmount();
      }
    },
  );
});

it("keeps Duo Cover prompt size and vertical anchor invariant when activating Dictation microphone on 10-key Kana Flick", async () => {
  const bridgeKanji = makeReviewTestItem({
    id: 881,
    object: "kanji",
    characters: "橋",
    meaning: "Bridge",
    reading: "はし",
    level: 13,
    readingType: "kunyomi",
  });
  const idleCoverSnapshot: SystemOcclusionSnapshot = {
    boundsWidth: 466,
    boundsHeight: 678,
    verticalBarEdge: "trailing",
    supported: true,
    regions: [{ x: 382, y: 0, width: 84, height: 174 }],
  };

  await withDuoReviewHarness(
    {
      width: 466,
      height: 678,
      insets: DUO_COVER_INSETS,
      occlusion: idleCoverSnapshot,
      settings: {
        reviewSearchButtonEnabled: true,
        jitaiEnabled: true,
        showReviewItemLevelAndSrsStage: true,
        showJLPTLevel: true,
        srsProgressionCardDisplayMode: "normal",
      },
    },
    ({ emitKeyboard }) => {
      const view = render(
        <ReviewQuestionScreen
          item={bridgeKanji}
          questionType="reading"
          onAnswer={jest.fn()}
          isWrapUpAvailable
          onWrapUp={jest.fn()}
          remainingSubjectsCount={12}
          totalItems={20}
        />,
      );
      try {
        const readPromptGeometry = () => {
          const prompt = view.UNSAFE_getByType(ReviewPromptCharacters);
          let scrollNode: any = prompt.parent;
          while (scrollNode && !scrollNode.props?.contentContainerStyle) {
            scrollNode = scrollNode.parent;
          }
          const ccStyle = StyleSheet.flatten(scrollNode?.props?.contentContainerStyle);
          return {
            size: prompt.props.size,
            minHeight: ccStyle?.minHeight,
            paddingTop: ccStyle?.paddingTop ?? 0,
            paddingBottom: ccStyle?.paddingBottom ?? 0,
            paddingHorizontal: ccStyle?.paddingHorizontal ?? 0,
          };
        };

        const baseline = readPromptGeometry();
        expect(baseline.size).toBeGreaterThanOrEqual(68);
        for (const [kb, occH] of [
          [265, 174],
          [309, 174],
          [309, 212],
          [340, 212],
          [380, 250],
          [55, 212],
          [309, 174],
        ] as const) {
          act(() => {
            setSystemOcclusionOverrideForTesting({
              ...idleCoverSnapshot,
              regions: [{ x: 382, y: 0, width: 84, height: occH }],
            });
          });
          emitKeyboard("keyboardDidChangeFrame", {
            width: 466,
            height: kb,
            screenX: 0,
            screenY: 678 - kb,
          });
          expect(readPromptGeometry()).toEqual(baseline);
        }
      } finally {
        view.unmount();
      }
    },
  );
});

it("keeps 2-character vocabulary with frequency badge generously sized on Duo Cover Portrait and iPhone SE", async () => {
  const tooruVocab = makeReviewTestItem({
    id: 8160,
    object: "vocabulary",
    characters: "通る",
    meaning: "To Pass Through",
    reading: "とおる",
    level: 8,
  });

  await withDuoReviewHarness(
    {
      width: 466,
      height: 678,
      insets: DUO_COVER_INSETS,
      occlusion: {
        boundsWidth: 466,
        boundsHeight: 678,
        verticalBarEdge: "trailing",
        supported: true,
        regions: [{ x: 382, y: 0, width: 84, height: 174 }],
      },
      settings: {
        showVocabularyFrequency: true,
        showReviewItemLevelAndSrsStage: true,
        jitaiEnabled: true,
        reviewSearchButtonEnabled: true,
        srsProgressionCardDisplayMode: "normal",
      },
    },
    ({ emitKeyboard }) => {
      const view = render(
        <ReviewQuestionScreen
          item={tooruVocab}
          questionType="meaning"
          onAnswer={jest.fn()}
          isWrapUpAvailable
          onWrapUp={jest.fn()}
          remainingSubjectsCount={443}
          totalItems={448}
          mixedPrevious={{ title: "生保", correct: true, source: "wanikani" }}
        />,
      );
      try {
        emitKeyboard("keyboardDidShow", { height: 268, width: 466, screenX: 0, screenY: 410 });
        const promptSize = view.UNSAFE_getByType(ReviewPromptCharacters).props.size;
        expect(promptSize).toBeGreaterThanOrEqual(64);
        // Switching to 1-LA moves Wrap Up / [Aa] / [Search] into a single top row
        // without shrinking or shifting the prompt.
        act(() => {
          setSystemOcclusionOverrideForTesting({
            boundsWidth: 466,
            boundsHeight: 678,
            verticalBarEdge: "trailing",
            supported: true,
            regions: [{ x: 382, y: 0, width: 84, height: 252 }],
          });
        });
        expect(view.UNSAFE_getByType(ReviewPromptCharacters).props.size).toBe(promptSize);
        expect(StyleSheet.flatten(view.getByLabelText(/Wrap up after/).props.style)).toMatchObject({
          top: 80,
          right: 176,
        });
        expect(StyleSheet.flatten(view.getByLabelText("Open search").props.style)).toMatchObject({
          top: 78,
          right: 96,
        });
      } finally {
        view.unmount();
      }
    },
  );

  await withDuoReviewHarness(
    {
      width: 375,
      height: 667,
      insets: { top: 20, right: 0, bottom: 0, left: 0 },
      settings: {
        showVocabularyFrequency: true,
        showReviewItemLevelAndSrsStage: true,
        jitaiEnabled: true,
        reviewSearchButtonEnabled: true,
        srsProgressionCardDisplayMode: "normal",
      },
    },
    ({ emitKeyboard }) => {
      const view = render(
        <ReviewQuestionScreen
          item={tooruVocab}
          questionType="meaning"
          onAnswer={jest.fn()}
          isWrapUpAvailable
          onWrapUp={jest.fn()}
          remainingSubjectsCount={20}
          totalItems={25}
          mixedPrevious={{
            source: "wanikani",
            title: "親しい",
            correct: true,
          }}
        />,
      );
      try {
        emitKeyboard("keyboardDidShow", { height: 216, width: 375, screenX: 0, screenY: 451 });
        const promptSize = view.UNSAFE_getByType(ReviewPromptCharacters).props.size;
        expect(promptSize).toBeGreaterThanOrEqual(50);
        expect(StyleSheet.flatten(view.getByLabelText(/Wrap up after/).props.style)).toMatchObject({
          top: 92,
          right: 96,
        });
        expect(StyleSheet.flatten(view.getByLabelText("Open search").props.style)).toMatchObject({
          top: 90,
          right: 16,
        });
        expect(
          StyleSheet.flatten(view.getByTestId("previous-answer-flying-box").props.style).top,
        ).toBeLessThanOrEqual(96);
      } finally {
        view.unmount();
      }
    },
  );
});

it("clears Row 2 Jitai/Search tools on Duo Cover Anki Front when vocabulary context sentences are open", async () => {
  const libraryVocab = makeReviewTestItem({
    id: 3101,
    object: "vocabulary",
    characters: "図書館",
    meaning: "Library",
    reading: "としょかん",
    level: 13,
  });

  await withDuoReviewHarness(
    {
      width: 466,
      height: 678,
      insets: DUO_COVER_INSETS,
      occlusion: {
        boundsWidth: 466,
        boundsHeight: 678,
        verticalBarEdge: "trailing",
        supported: true,
        regions: [{ x: 382, y: 0, width: 84, height: 174 }],
      },
      settings: {
        ankiCardMode: true,
        ankiCardModeScope: "both",
        ankiGroupQuestions: true,
        jitaiEnabled: true,
        jitaiMatchContextSentenceFont: true,
        reviewSearchButtonEnabled: true,
        hideReviewWrapUpButton: false,
        showReviewItemLevelAndSrsStage: true,
        showJLPTLevel: true,
      },
    },
    () => {
      const view = render(
        <ReviewQuestionScreen
          item={libraryVocab}
          questionType="meaning"
          onAnswer={jest.fn()}
          isWrapUpAvailable
          onWrapUp={jest.fn()}
          remainingSubjectsCount={12}
          totalItems={20}
          contextSentencesHint={[
            { ja: "毎日図書館で日本語を勉強しています。", en: "I study Japanese at the library every day." },
            { ja: "駅前の図書館は夜九時まで開いています。", en: "The library in front of the station is open until 9 PM." },
          ]}
          contextHintDisplayMode="visible"
          contextHintTranslationMode="visible"
        />,
      );
      try {
        const promptScroll = view.getByTestId("review-prompt-scroll");
        const ccStyle = StyleSheet.flatten(promptScroll.props.contentContainerStyle);
        const scrollStyle = StyleSheet.flatten(promptScroll.props.style);
        // Row 2 ([Aa]/[Search]) sits around y=120..154 on Duo Cover; paddingTop
        // must clear Row 2 below promptViewportTopY (~84pt -> >= 74pt top pad),
        // and marginBottom must keep scrollable context hints above the bottom
        // metadata/Skip overlay row.
        expect(ccStyle?.paddingTop ?? 0).toBeGreaterThanOrEqual(74);
        expect(scrollStyle?.marginBottom ?? 0).toBeGreaterThanOrEqual(42);
      } finally {
        view.unmount();
      }
    },
  );
});

it("keeps Anki Skip chip shrink-safe, clamps revealed Anki context prompts, and caps Paused Details at 1.3x scale on standard iPhones", async () => {
  const vocabItem = makeReviewTestItem({
    id: 1002,
    object: "vocabulary",
    characters: "図書館",
    meaning: "Library",
    reading: "としょかん",
    level: 13,
  });

  // 1. Standard iPhone (402x874) at 1.3x text scale: Anki pre-card metadata row
  // must allow flexShrink so JLPT/Level/SRS pills wrap instead of pushing Skip
  // past the right edge of the viewport.
  await withDuoReviewHarness(
    {
      width: 402,
      height: 874,
      insets: { top: 59, right: 0, bottom: 34, left: 0 },
      settings: {
        ankiCardMode: true,
        ankiCardModeScope: "both",
        ankiGroupQuestions: true,
        allowSkippingReviews: true,
        showReviewItemLevelAndSrsStage: true,
        showJLPTLevel: true,
        appTextSizeScale: 1.3,
      },
    },
    () => {
      const view = render(
        <ReviewQuestionScreen
          item={vocabItem}
          questionType="meaning"
          onAnswer={jest.fn()}
          onSkip={jest.fn()}
          remainingSubjectsCount={10}
          totalItems={20}
        />,
      );
      try {
        const overlayRow = view.getByTestId("anki-pre-card-overlay-row");
        const rowStyle = StyleSheet.flatten(overlayRow.props.style);
        expect(rowStyle?.gap).toBe(8);
        const metadataChild = overlayRow.props.children[0];
        const metaStyle = StyleSheet.flatten(metadataChild?.props?.style);
        expect(metaStyle?.flexShrink).toBe(1);
        expect(metaStyle?.minWidth).toBe(0);
      } finally {
        view.unmount();
      }
    },
  );

  // 2. Standard iPhone (402x874) at 1.3x text scale + 2.0x paused scales + open
  // context sentences: Paused Details panel height must respect scaled chrome +
  // bottom inset + open context clearance so the sheet never clips the prompt.
  await withDuoReviewHarness(
    {
      width: 402,
      height: 874,
      insets: { top: 59, right: 0, bottom: 34, left: 0 },
      settings: {
        ankiCardMode: false,
        reviewAutoShrinkPrompt: true,
        disableAutoProgressOnWrong: true,
        showAnswerStopSubjectDetails: true,
        appTextSizeScale: 1.3,
        reviewAnswerRevealScale: 2.0,
        reviewCorrectionButtonScale: 2.0,
      },
    },
    async () => {
      const view = render(
        <ReviewQuestionScreen
          item={vocabItem}
          questionType="meaning"
          onAnswer={jest.fn()}
          remainingSubjectsCount={10}
          totalItems={20}
          contextSentencesHint={[
            { ja: "毎日図書館で勉強します。", en: "I study at the library every day." },
          ]}
          contextHintDisplayMode="visible"
          contextHintTranslationMode="visible"
        />,
      );
      try {
        const input = view.getByTestId("answer-input");
        fireEvent.changeText(input, "wronganswer");
        fireEvent(input, "submitEditing", {
          nativeEvent: { text: "wronganswer" },
        });
        await waitFor(() => {
          expect(view.getByText("Mark Correct")).toBeTruthy();
        });
        const detailsPanel = view.UNSAFE_getAllByType(View).find((node) => {
          const style = StyleSheet.flatten(node.props.style);
          return (
            typeof style?.height === "number" &&
            style.height >= 110 &&
            style.height <= 430 &&
            style.overflow === "hidden"
          );
        });
        expect(detailsPanel).toBeTruthy();
        expect(StyleSheet.flatten(detailsPanel!.props.style).height).toBeLessThanOrEqual(320);
        const promptSize = view.UNSAFE_getByType(ReviewPromptCharacters).props.size;
        expect(promptSize).toBeLessThanOrEqual(52);
      } finally {
        view.unmount();
      }
    },
  );
});

it("keeps Anki pre-reveal context ScrollView unblocked, expands context hints when keyboard is down, and gives Duo Unfolded Portrait a full Paused Details panel", async () => {
  const vocabItem = makeReviewTestItem({
    id: 2101,
    object: "vocabulary",
    characters: "見方",
    meaning: "Point of View",
    reading: "みかた",
    level: 10,
  });
  const kanjiItem = makeReviewTestItem({
    id: 2102,
    object: "kanji",
    characters: "育",
    meaning: "Nurture, Raise",
    reading: "そだ",
    level: 11,
  });
  const sentences = [
    { ja: "このチャートの見方、分かる？", en: "Do you understand how to read this chart?" },
    { ja: "その見方は正しい。", en: "That point of view is correct." },
    { ja: "王女があの宝石のイヤリングを気に入っている。", en: "The princess likes those jeweled earrings." },
  ];

  // 1. Anki Front + Open Context Sentences on Duo Cover: ancestor reviewInteractionPane
  // must NOT claim JS responder (which blocks UIScrollView panning on iOS Fabric),
  // while tapping the inner Pressable still reveals the answer.
  await withDuoReviewHarness(
    {
      width: 466,
      height: 678,
      insets: DUO_COVER_INSETS,
      settings: {
        ankiCardMode: true,
        ankiCardModeScope: "both",
        showReviewItemLevelAndSrsStage: true,
        allowSkippingReviews: true,
      },
    },
    () => {
      const view = render(
        <ReviewQuestionScreen
          item={vocabItem}
          questionType="meaning"
          onAnswer={jest.fn()}
          onSkip={jest.fn()}
          contextSentencesHint={sentences}
          contextHintDisplayMode="visible"
          contextHintTranslationMode="hidden"
        />,
      );
      try {
        const pane = view.getByLabelText("Reveal anki answer");
        expect(pane.props.onStartShouldSetResponder()).toBe(false);
        fireEvent.press(view.getByTestId("anki-prompt-tap-to-reveal"));
        expect(view.queryByLabelText("Reveal anki answer")).toBeNull();
      } finally {
        view.unmount();
      }
    },
  );

  // 2. Duo Unfolded Landscape (951x669) Typed + Open Context Sentences: renders
  // side-by-side kanji/Translate + context card and expands when keyboard is down.
  await withDuoReviewHarness(
    {
      width: 951,
      height: 669,
      insets: { top: 0, right: 84, bottom: 18, left: 0 },
      settings: { ankiCardMode: false },
    },
    ({ emitKeyboard }) => {
      const view = render(
        <ReviewQuestionScreen
          item={vocabItem}
          questionType="reading"
          onAnswer={jest.fn()}
          isWrapUpAvailable
          onWrapUp={jest.fn()}
          remainingSubjectsCount={10}
          totalItems={20}
          contextSentencesHint={sentences}
          contextHintDisplayMode="visible"
          contextHintTranslationMode="hidden"
        />,
      );
      try {
        expect(view.getByTestId("wide-foldable-context-row")).toBeTruthy();
        const kbClosedMaxH = StyleSheet.flatten(
          view.getByTestId("context-hint-scroll").props.style,
        ).maxHeight;
        expect(kbClosedMaxH).toBeGreaterThanOrEqual(250);

        emitKeyboard("keyboardDidShow", { height: 265, width: 951, screenX: 0, screenY: 404 });
        const kbOpenMaxH = StyleSheet.flatten(
          view.getByTestId("context-hint-scroll").props.style,
        ).maxHeight;
        expect(kbOpenMaxH).toBeGreaterThanOrEqual(110);
        expect(kbClosedMaxH).toBeGreaterThan(kbOpenMaxH);
      } finally {
        view.unmount();
      }
    },
  );

  // 3. Duo Unfolded Portrait (669x951) Paused Subject Details + Synonym button:
  // Details panel must expand generously (~340-430pt) instead of being crushed to 110pt.
  await withDuoReviewHarness(
    {
      width: 669,
      height: 951,
      insets: DUO_UNFOLDED_PORTRAIT_INSETS,
      settings: {
        ankiCardMode: false,
        disableAutoProgressOnWrong: true,
        showAnswerStopSubjectDetails: true,
        showAddSynonymButton: true,
      },
    },
    async () => {
      const view = render(
        <ReviewQuestionScreen
          item={kanjiItem}
          questionType="meaning"
          onAnswer={jest.fn()}
          remainingSubjectsCount={10}
          totalItems={20}
        />,
      );
      try {
        const input = view.getByTestId("answer-input");
        fireEvent.changeText(input, "d");
        fireEvent(input, "submitEditing", { nativeEvent: { text: "d" } });
        await waitFor(() => expect(view.getByText("Mark Correct")).toBeTruthy());
        const detailsPanel = view.UNSAFE_getAllByType(View).find((node) => {
          const style = StyleSheet.flatten(node.props.style);
          return (
            typeof style?.height === "number" &&
            style.height >= 280 &&
            style.height <= 430 &&
            style.overflow === "hidden"
          );
        });
        expect(detailsPanel).toBeTruthy();
        expect(StyleSheet.flatten(detailsPanel!.props.style).height).toBeGreaterThanOrEqual(320);
      } finally {
        view.unmount();
      }
    },
  );
});

it("keeps Anki Skip inside review-prompt-host bounds with open context hints on Duo Cover & Unfolded Landscape and avoids double right-rail inset on metadata + actions", async () => {
  const vocabItem = makeReviewTestItem({
    id: 1099,
    object: "vocabulary",
    characters: "図書館",
    meaning: "Library",
    reading: "としょかん",
    level: 13,
  });

  // 1. Duo Cover Portrait (466x678, right: 84) & Unfolded Landscape (951x669, right: 84)
  // in Anki mode with open context sentence hint: review-prompt-host stays full-width
  // (marginRight: 16), PromptScrollView takes marginRight: 84, and anki-pre-card-overlay-row
  // never uses negative right so UIKit hitTest accepts taps on Skip.
  for (const posture of [
    { width: 466, height: 678, insets: DUO_COVER_INSETS },
    { width: 951, height: 669, insets: { top: 0, right: 84, bottom: 21, left: 0 } },
  ]) {
    await withDuoReviewHarness(
      {
        width: posture.width,
        height: posture.height,
        insets: posture.insets,
        settings: {
          ankiCardMode: true,
          ankiCardModeScope: "both",
          ankiGroupQuestions: true,
          allowSkippingReviews: true,
          showReviewItemLevelAndSrsStage: true,
          showJLPTLevel: true,
        },
      },
      async () => {
        const onSkip = jest.fn();
        const view = render(
          <ReviewQuestionScreen
            item={vocabItem}
            questionType="meaning"
            onAnswer={jest.fn()}
            onSkip={onSkip}
            remainingSubjectsCount={10}
            totalItems={20}
            contextSentencesHint={[
              {
                ja: "毎日図書館で日本語を勉強しています。",
                en: "I study Japanese at the library every day.",
              },
            ]}
            contextHintDisplayMode="visible"
            contextHintTranslationMode="visible"
          />,
        );
        try {
          const promptHostStyle = StyleSheet.flatten(
            view.getByTestId("review-prompt-host").props.style,
          );
          const promptScrollStyle = StyleSheet.flatten(
            view.getByTestId("review-prompt-scroll").props.style,
          );
          const overlayRow = view.getByTestId("anki-pre-card-overlay-row");
          const overlayRowStyle = StyleSheet.flatten(overlayRow.props.style);
          const skipChip = view.getByLabelText("Skip this card");

          expect(promptHostStyle.marginRight).toBe(16);
          expect(promptScrollStyle.marginRight).toBe(posture.insets.right);
          expect(overlayRowStyle.right).toBeGreaterThanOrEqual(0);
          assertNoNegativeAncestorMargins(skipChip);

          fireEvent.press(skipChip);
          await waitFor(() => expect(onSkip).toHaveBeenCalledWith(vocabItem, "meaning"));
        } finally {
          view.unmount();
        }
      },
    );
  }

  // 2. Duo Cover Portrait (466x678, right: 84) with revealed Anki card + 1-LA right-rail
  // occlusion pushing the pre-card metadata + Undo/Skip row into the right-rail clearance zone:
  // right-rail inset (84pt) is applied ONCE on anki-pre-card-overlay-row, never duplicated
  // on both metadata (paddingRight) and ankiCardActions (marginRight).
  await withDuoReviewHarness(
    {
      width: 466,
      height: 678,
      insets: DUO_COVER_INSETS,
      occlusion: {
        supported: true,
        boundsWidth: 466,
        boundsHeight: 678,
        verticalBarEdge: "trailing",
        regions: [{ x: 382, y: 0, width: 84, height: 416 }],
      },
      settings: {
        ankiCardMode: true,
        ankiCardModeScope: "both",
        ankiGroupQuestions: true,
        allowSkippingReviews: true,
        showReviewItemLevelAndSrsStage: true,
        showJLPTLevel: true,
        enableJitai: true,
        enableReviewSearch: true,
        appTextSizeScale: 1.3,
        reviewAnswerRevealScale: 1.8,
        reviewCorrectionButtonScale: 1.6,
      },
    },
    async () => {
      const view = render(
        <ReviewQuestionScreen
          item={vocabItem}
          questionType="meaning"
          onAnswer={jest.fn()}
          onSkip={jest.fn()}
          onUndoLastAnswer={jest.fn()}
          isWrapUpAvailable
          onWrapUp={jest.fn()}
          remainingSubjectsCount={10}
          totalItems={20}
        />,
      );
      try {
        fireEvent.press(view.getByLabelText("Reveal answer"));
        await waitFor(() => expect(view.getByText("Library")).toBeTruthy());
        const ankiCardStyle = StyleSheet.flatten(
          view.getByTestId("anki-card-container").props.style,
        );
        expect(ankiCardStyle.marginRight).toBe(16);
        const overlayRow = view.getByTestId("anki-pre-card-overlay-row");
        const overlayRowStyle = StyleSheet.flatten(overlayRow.props.style);
        expect(overlayRowStyle.right).toBe(DUO_COVER_INSETS.right);

        const [metadataChild, actionsChild] = overlayRow.props.children;
        const metadataStyle = StyleSheet.flatten(metadataChild.props.style);
        const actionsStyle = StyleSheet.flatten(actionsChild.props.style);
        expect(metadataStyle.paddingRight ?? 0).toBe(0);
        expect(actionsStyle.marginRight).toBe(14);
      } finally {
        view.unmount();
      }
    },
  );
});
