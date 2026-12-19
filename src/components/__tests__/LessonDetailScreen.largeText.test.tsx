import {SentenceExplanation} from "../../features/translation-packages/SentenceExplanation";
import translationData from "../../../tests/fixtures/translation-packages/tr-learning-pilot.json";
import {parseTranslationPackage} from "../../features/translation-packages/resolver";
import {packageManager} from "../../features/translation-packages/package-store";
import {useLearningContentStore} from "../../features/translation-packages/store";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react-native";
import React from "react";
import { Alert, Keyboard, KeyboardAvoidingView, Modal, Platform, StyleSheet, View } from "react-native";

import PagerView from "react-native-pager-view";
import { TabView } from "react-native-tab-view";
import LessonDetailScreen from "../LessonDetailScreen";
import { LessonSwipeArea } from "../LessonSwipeArea";
import { searchImmersionKit } from "../../services/immersionKitService";
import { getWaniKaniVocabularyPatterns } from "../../utils/wanikaniVocabularyPatterns";
import { createStudyMaterial, getStudyMaterials, updateStudyMaterial } from "../../utils/api";
import * as subjectCache from "../../utils/cache";

let mockFlushedNoteText: string | undefined;
let mockLessonSynonymsProps: { currentSynonyms: string[]; onSave: (edited: string[], original: string[]) => Promise<void> };
const mockEditorFlush = jest.fn((value?: string) =>
  Promise.resolve(mockFlushedNoteText ?? value ?? ""),
);
const mockAlert = jest.spyOn(Alert, "alert");

function respondToDiscardAlert(action: "Keep editing" | "Discard") {
  const buttons = mockAlert.mock.calls.at(-1)?.[2];
  act(() => buttons?.find((button) => button.text === action)?.onPress?.());
}

let mockSinglePageLessonView = false;
let mockRetainModalDuringDismiss = false;
let mockRenderContextTab = false;
let mockRenderMeaningTab = false;
let mockRenderRadicalsTab = false;
const mockContextSettings = {
  limitLessonCardSwipes: false,
  showJLPTLevel: false,
  showVocabularyFrequency: false,
  showSimilarVocabulary: false,
  showPatternsOfUse: false,
  showMediaContextSentences: false,
  hideContextSentenceTranslations: false,
  hideContextSentenceTranslationsCompletely: false,
};

jest.mock("react-native/Libraries/Modal/Modal", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  type MockModalProps = {
    visible?: boolean;
    children?: React.ReactNode;
    onDismiss?: () => void;
    testID?: string;
  };

  class MockModal extends React.Component<
    MockModalProps,
    { isRendered: boolean }
  > {
    state = { isRendered: false };

    static getDerivedStateFromProps(props: MockModalProps) {
      return props.visible ? { isRendered: true } : null;
    }

    dismiss = () => {
      this.setState({ isRendered: false });
      this.props.onDismiss?.();
    };

    render() {
      // iOS keeps the children mounted until native dismissal finishes. The
      // default Jest Modal removes them as soon as visible becomes false.
      if (
        this.props.visible === false &&
        !(mockRetainModalDuringDismiss && this.state.isRendered)
      ) {
        return null;
      }
      return React.createElement("Modal", {
        ...this.props,
        testID: this.props.testID ?? "native-note-modal",
        onDismiss: this.dismiss,
      });
    }
  }

  return { __esModule: true, default: MockModal };
});

jest.mock("@expo/vector-icons", () => ({
  Ionicons: () => null,
}));

jest.mock("@expo/vector-icons/Feather", () => () => null);
jest.mock("@react-native-community/slider", () => () => null);

jest.mock("expo-blur", () => ({
  BlurView: ({ children }: { children?: React.ReactNode }) => children,
}));

jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
}));

jest.mock("expo-status-bar", () => ({
  StatusBar: () => null,
}));

jest.mock("react-native-gesture-handler", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { View } =
    jest.requireActual<typeof import("react-native")>("react-native");

  return {
    GestureDetector: ({ children }: { children: React.ReactNode }) => children,
    usePanGesture: (config: unknown) => config,
    GestureHandlerRootView: ({ children, ...props }: React.ComponentProps<typeof View>) => (
      <View {...props}>{children}</View>
    ),
  };
});

jest.mock("react-native-pager-view", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { View } =
    jest.requireActual<typeof import("react-native")>("react-native");

  const MockPagerView = React.forwardRef(
    (
      props: React.ComponentProps<typeof View>,
      ref: React.ForwardedRef<React.ElementRef<typeof View>>
    ) => <View {...props} ref={ref} />
  );
  MockPagerView.displayName = "MockPagerView";

  return MockPagerView;
});

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }),
}));

jest.mock("react-native-svg", () => ({
  SvgXml: () => null,
}));

jest.mock("react-native-tab-view", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { View } =
    jest.requireActual<typeof import("react-native")>("react-native");

  return {
    TabBar: () => null,
    TabView: ({ renderScene }: { renderScene: (props: { route: { key: string } }) => React.ReactNode }) =>
      mockRenderRadicalsTab ? renderScene({ route: { key: "radicals" } }) : mockRenderMeaningTab ? renderScene({ route: { key: "meaning" } }) : mockRenderContextTab ? renderScene({ route: { key: "context" } }) : <View testID="mock-tab-view" />,
  };
});

jest.mock("react-native-external-keyboard", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { View } =
    jest.requireActual<typeof import("react-native")>("react-native");

  const MockKeyboardExtendedBaseView = React.forwardRef(
    (
      props: React.ComponentProps<typeof View>,
      ref: React.ForwardedRef<{ focus: () => void }>
    ) => {
      React.useImperativeHandle(ref, () => ({ focus: jest.fn() }));
      return <View {...props} />;
    }
  );
  MockKeyboardExtendedBaseView.displayName = "MockKeyboardExtendedBaseView";

  return {
    KeyboardExtendedBaseView: MockKeyboardExtendedBaseView,
  };
});

jest.mock("../../modules/AudioSessionManager", () => ({
  __esModule: true,
  default: { overrideSpeaker: jest.fn() },
}));

jest.mock("../../utils/expoAvCompat", () => ({
  Audio: {
    setAudioModeAsync: jest.fn(() => Promise.resolve()),
    Sound: { createAsync: jest.fn() },
  },
}));

jest.mock("../../utils/azureSpeech", () => ({
  azureSpeechService: {
    speak: jest.fn(),
    stop: jest.fn(() => Promise.resolve()),
  },
}));

jest.mock("../../utils/kanjiPronunciationSpeech", () => ({
  speakKanjiReading: jest.fn(),
}));

jest.mock("../../utils/store", () => ({
  useAuthStore: () => ({ apiToken: "test-token", userData: null }),
  useSettingsStore: (selector?: (state: Record<string, unknown>) => unknown) => {
    const settings = {
      appTextSizeScale: 1.15,
      autoplayLessonReadingAudio: false,
      singlePageLessonView: mockSinglePageLessonView,
      vocabularyAudioVoice: "female",
      ...mockContextSettings,
    };
    return selector ? selector(settings) : settings;
  },
}));

jest.mock("../../utils/theme", () => ({
  useTheme: () => ({
    theme: {
      backgroundColor: "#fff",
      border: "#ddd",
      cardBackground: "#fff",
      isDark: false,
      primary: "#08f",
      textColor: "#111",
      textLight: "#888",
      textSecondary: "#555",
    },
  }),
}));

jest.mock("../../utils/subjectColors", () => ({
  useSubjectColors: () => ({
    radical: "#00a1f1",
    kanji: "#fa1f62",
    vocabulary: "#a0d468",
    getColorForType: () => "#fa1f62",
  }),
  withAlpha: () => "#fa1f6228",
}));

jest.mock("../CopyTooltip", () => ({
  CopyTooltip: () => null,
  useCopyTooltip: () => ({
    containerRef: { current: null },
    tooltipVisible: false,
    tooltipPosition: { x: 0, y: 0 },
    tooltipOpacity: { value: 0 },
    tooltipTranslateY: { value: 0 },
    copyText: jest.fn(),
  }),
}));

jest.mock("../formatted-note", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { TextInput, TouchableOpacity, Text } =
    jest.requireActual<typeof import("react-native")>("react-native");
  const Editor = React.forwardRef<
    { closeLinkPicker: () => boolean; flush: () => Promise<string> },
    React.ComponentProps<typeof TextInput>
  >((props, ref) => {
    const [pickerOpen, setPickerOpen] = React.useState(false);
    const [sourceMode, setSourceMode] = React.useState(false);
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
        <TouchableOpacity onPress={() => setSourceMode(true)}>
          <Text>{sourceMode ? "Source mode active" : "Use source mode"}</Text>
        </TouchableOpacity>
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

jest.mock("../KanjiPracticeModal", () => () => null);
jest.mock("../KanjiLessonEtymologySection", () => () => null);
jest.mock("../KanjiReadingExamples", () => () => null);
jest.mock("../PitchAccentVisualization", () => () => null);
jest.mock("../StrokeOrderAnimation", () => () => null);
jest.mock("../SynonymsModal", () => ({ SynonymsModal: (props: typeof mockLessonSynonymsProps) => {
  mockLessonSynonymsProps = props;
  return null;
} }));
jest.mock("../../utils/api", () => ({
  getStudyMaterials: jest.fn(async () => ({ data: [] })),
  createStudyMaterial: jest.fn(),
  updateStudyMaterial: jest.fn(),
}));
jest.mock("../VocabularyFrequencyBadge", () => () => null);
jest.mock("../CustomContextSentencesSection", () => ({ CustomContextSentencesSection: () => null }));
jest.mock("../../utils/wanikaniVocabularyPatterns", () => ({ getWaniKaniVocabularyPatterns: jest.fn(() => []) }));
jest.mock("../../services/immersionKitService", () => ({ searchImmersionKit: jest.fn(), getCategoryColor: () => "#9c38d9", getCategoryDisplayName: () => "Anime" }));

describe("Lesson card swipes", () => {
  afterEach(() => {
    mockContextSettings.limitLessonCardSwipes = false;
    mockSinglePageLessonView = false;
  });

  function renderLesson(object: string) {
    const batchItems = [object, "kanji"].map((type, index) => ({
      id: index + 1,
      subject: {
        id: index + 1,
        object: type,
        data: { characters: "橋", meanings: [{ meaning: "Bridge", primary: true }], readings: [] },
      },
    }));
    const onNext = jest.fn();
    function LessonBatch() {
      const [current, setCurrent] = React.useState(0);
      return (
        <LessonDetailScreen
          item={batchItems[current]}
          batchItems={batchItems}
          currentBatchIndex={current}
          onBatchItemPress={setCurrent}
          onNext={onNext}
          onPrev={jest.fn()}
          canGoBack={current > 0}
          canGoForward
          progress={{ current: current + 1, total: 2, batchCurrent: 1, batchTotal: 1 }}
          onExit={jest.fn()}
        />
      );
    }
    const screen = render(<LessonBatch />);
    return {
      pager: () => screen.UNSAFE_getByType(PagerView).props,
      character: () => screen.UNSAFE_getAllByType(LessonSwipeArea)[0].props,
      tabs: (index = 0) => screen.UNSAFE_getAllByType(TabView)[index].props,
      onNext,
    };
  }

  it("allows native card swipes on the first tab by default on iOS", () => {
    expect(renderLesson("kanji").pager().scrollEnabled).toBe(true);
  });

  it("leaves horizontal dragging in the Android tab body to TabView", () => {
    const platform = jest.replaceProperty(Platform, "OS", "android");
    try {
      const { pager, tabs, character } = renderLesson("kanji");
      for (let index = 0; index < 4; index++) {
        act(() => tabs().onIndexChange(index));
        expect(tabs().swipeEnabled).toBe(true);
        expect(pager().scrollEnabled).toBe(false);
        expect(character().enabled).toBe(true);
      }
    } finally {
      platform.restore();
    }
  });

  it("only limits Android character swipes when the preference is on", () => {
    const platform = jest.replaceProperty(Platform, "OS", "android");
    try {
      mockContextSettings.limitLessonCardSwipes = true;
      const { character, tabs } = renderLesson("radical");
      expect(character().enabled).toBe(false);
      act(() => tabs().onIndexChange(1));
      expect(character().enabled).toBe(true);
      act(() => tabs().onIndexChange(0));
      expect(character().enabled).toBe(false);
    } finally {
      platform.restore();
    }
  });

  it.each(["android", "ios"] as const)("keeps native card swipes in Single page on %s", (os) => {
    const platform = jest.replaceProperty(Platform, "OS", os);
    try {
      mockSinglePageLessonView = true;
      mockContextSettings.limitLessonCardSwipes = true;
      expect(renderLesson("kanji").pager().scrollEnabled).toBe(true);
    } finally {
      platform.restore();
    }
  });

  it.each([
    ["radical", 1],
    ["kana_vocabulary", 1],
    ["kanji", 3],
    ["vocabulary", 3],
  ] as const)("limits %s card swipes to the last tab", (object, lastTab) => {
    mockContextSettings.limitLessonCardSwipes = true;
    const { pager, tabs } = renderLesson(object);
    for (let index = 0; index < lastTab; index++) {
      expect(tabs().swipeEnabled).toBe(true);
      expect(pager().scrollEnabled).toBe(false);
      act(() => tabs().onIndexChange(index + 1));
    }
    expect(pager().scrollEnabled).toBe(true);
    act(() => tabs().onIndexChange(lastTab - 1));
    expect(pager().scrollEnabled).toBe(false);
  });

  it("resets the limit on the next card and allows the final swipe into the quiz", () => {
    mockContextSettings.limitLessonCardSwipes = true;
    const { pager, tabs, onNext } = renderLesson("radical");
    act(() => tabs().onIndexChange(1));
    expect(pager().scrollEnabled).toBe(true);
    act(() => pager().onPageSelected({ nativeEvent: { position: 1 } }));
    expect(pager().scrollEnabled).toBe(false);
    act(() => tabs(1).onIndexChange(3));
    expect(pager().scrollEnabled).toBe(true);
    act(() => {
      pager().onPageScrollStateChanged({ nativeEvent: { pageScrollState: "dragging" } });
      pager().onPageScrollStateChanged({ nativeEvent: { pageScrollState: "idle" } });
    });
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(pager().scrollEnabled).toBe(false);
  });
});

describe("LessonDetailScreen Japanese-only examples", () => {
  afterEach(() => {
    mockRenderContextTab = false;
    mockSinglePageLessonView = false;
    mockContextSettings.showPatternsOfUse = false;
    mockContextSettings.showMediaContextSentences = false;
    mockContextSettings.hideContextSentenceTranslations = false;
    mockContextSettings.hideContextSentenceTranslationsCompletely = false;
    jest.mocked(getWaniKaniVocabularyPatterns).mockReturnValue([]);
  });

  it.each([
    ["vocabulary", false, false],
    ["vocabulary", false, true],
    ["vocabulary", true, false],
    ["vocabulary", true, true],
    ["kana_vocabulary", false, false],
    ["kana_vocabulary", false, true],
    ["kana_vocabulary", true, false],
    ["kana_vocabulary", true, true],
  ] as const)("removes %s translations (single page: %s, hide until tapped: %s)", async (object, singlePage, hideUntilTapped) => {
    mockSinglePageLessonView = singlePage;
    mockRenderContextTab = true;
    mockContextSettings.showPatternsOfUse = true;
    mockContextSettings.showMediaContextSentences = true;
    mockContextSettings.hideContextSentenceTranslations = hideUntilTapped;
    mockContextSettings.hideContextSentenceTranslationsCompletely = true;
    const context = { ja: "やっぱり歩いて行く。", en: "After all, I'll walk." };
    const pattern = { ja: "やっぱりそうだ。", en: "It is as I thought." };
    const media = { id: "anime-test", sentence: "やっぱり、君だったんだ。", translation: "It was you after all.", title: "Fixture_anime", category: "anime" as const, imageUrl: "https://example.com/anime.jpg" };
    jest.mocked(getWaniKaniVocabularyPatterns).mockReturnValue([{ name: "やっぱり〜", examples: [pattern] }]);
    jest.mocked(searchImmersionKit).mockResolvedValue({ results: [media], nextOffset: 1 });
    const subject = { id: -2026, object, data: { characters: "やっぱり", level: 1, meanings: [{ meaning: "As Expected", primary: true }], readings: [], context_sentences: [context] } };
    const lesson = (
      <LessonDetailScreen
        item={{ id: subject.id, subject }}
        batchItems={[{ id: subject.id, subject }]}
        currentBatchIndex={0}
        onNext={jest.fn()}
        onPrev={jest.fn()}
        canGoBack={false}
        canGoForward={false}
        progress={{ current: 1, total: 1, batchCurrent: 1, batchTotal: 1 }}
        onExit={jest.fn()}
      />
    );
    const screen = render(lesson);
    expect(await screen.findByText(media.sentence)).toBeTruthy();
    for (const sentence of [context, pattern, { ja: media.sentence, en: media.translation }]) {
      expect(screen.getByText(sentence.ja)).toBeTruthy();
      expect(screen.queryByText(sentence.en)).toBeNull();
    }
    expect(screen.queryByText("Tap to reveal translation")).toBeNull();

    mockContextSettings.hideContextSentenceTranslationsCompletely = false;
    screen.rerender(React.cloneElement(lesson));
    expect(screen.getByText(context.en)).toBeTruthy();
    expect(screen.getByText(pattern.en)).toBeTruthy();
    expect(screen.getByText(media.translation)).toBeTruthy();
    if (hideUntilTapped) {
      expect(screen.getAllByText("Tap to reveal translation")).toHaveLength(3);
      fireEvent.press(screen.getAllByText("Tap to reveal translation")[0]);
      expect(screen.getAllByText("Tap to reveal translation")).toHaveLength(2);
    } else {
      expect(screen.queryByText("Tap to reveal translation")).toBeNull();
    }

    mockContextSettings.hideContextSentenceTranslationsCompletely = true;
    screen.rerender(React.cloneElement(lesson));
    expect(screen.queryByText(context.en)).toBeNull();
    expect(screen.queryByText(pattern.en)).toBeNull();
    expect(screen.queryByText(media.translation)).toBeNull();
    expect(screen.queryByText("Tap to reveal translation")).toBeNull();
  });
});

describe("LessonDetailScreen similar vocabulary matching", () => {
  it("matches English casing and whitespace and kana readings within their sections", async () => {
    mockSinglePageLessonView = true;
    mockContextSettings.showSimilarVocabulary = true;
    const subject = {
      id: 2652,
      object: "vocabulary",
      data: {
        characters: "先日",
        level: 4,
        meanings: [{ meaning: "The Other Day", primary: true }],
        readings: [{ reading: "せんじつ", primary: true }],
      },
    };
    const candidate = (id: number, characters: string, meaning: string, reading: string, object = "vocabulary") => ({
      id,
      object,
      data: {
        characters,
        level: 4,
        meanings: [{ meaning, primary: true }],
        readings: [{ reading, primary: true }],
      },
    });
    const cachedSubjects = jest.spyOn(subjectCache, "getAllSubjects").mockResolvedValue([
      subject,
      candidate(3001, "昨日", "  the OTHER day  ", "きのう"),
      candidate(3002, "センジツ", "Recent fixture", " せんじつ ", "kana_vocabulary"),
      candidate(3003, "別日", "Another Day", "せんじゅつ"),
      candidate(3004, "先", "The Other Day", "せんじつ", "kanji"),
    ]);
    const screen = render(
      <LessonDetailScreen
        item={{ id: subject.id, subject }}
        batchItems={[{ id: subject.id, subject }]}
        currentBatchIndex={0}
        onNext={jest.fn()}
        onPrev={jest.fn()}
        canGoBack={false}
        canGoForward={false}
        progress={{ current: 1, total: 1, batchCurrent: 1, batchTotal: 1 }}
        onExit={jest.fn()}
      />,
    );
    try {
      const meaningTitle = await screen.findByText("Similar Vocabulary by Meaning");
      const readingTitle = await screen.findByText("Similar Vocabulary by Reading");
      const [meanings, readings] = [meaningTitle, readingTitle].map((title) => {
        let section = title.parent;
        while (section && section.type !== View) section = section.parent;
        expect(section).not.toBeNull();
        return within(section!);
      });
      expect(meanings.getByText("昨日")).toBeTruthy();
      expect(meanings.queryByText("センジツ")).toBeNull();
      expect(readings.getByText("センジツ")).toBeTruthy();
      expect(readings.queryByText("昨日")).toBeNull();
      for (const section of [meanings, readings]) {
        expect(section.queryByText("先日")).toBeNull();
        expect(section.queryByText("別日")).toBeNull();
        expect(section.queryByText("先")).toBeNull();
      }
    } finally {
      screen.unmount();
      cachedSubjects.mockRestore();
      mockSinglePageLessonView = false;
      mockContextSettings.showSimilarVocabulary = false;
    }
  });
});

function renderNoteLesson(openNote = true) {
  mockSinglePageLessonView = true;
  const subject = {
    id: 1,
    object: "kanji",
    data: {
      characters: "橋",
      meanings: [{ meaning: "bridge", primary: true }],
      readings: [],
    },
  };
  const screen = render(
    <LessonDetailScreen
      item={{ id: subject.id, subject }}
      batchItems={[{ id: subject.id, subject }]}
      currentBatchIndex={0}
      onNext={jest.fn()}
      onPrev={jest.fn()}
      canGoBack={false}
      canGoForward={false}
      progress={{ current: 1, total: 1, batchCurrent: 1, batchTotal: 1 }}
      onExit={jest.fn()}
    />,
  );
  if (openNote) fireEvent.press(screen.getByLabelText("Add meaning note"));
  return screen;
}

describe("LessonDetailScreen kana vocabulary notes", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFlushedNoteText = undefined;
  });

  afterEach(() => {
    mockSinglePageLessonView = false;
    mockRenderMeaningTab = false;
    jest.mocked(getStudyMaterials).mockResolvedValue({ data: [] });
  });

  it.each([
    [false, ""],
    [true, ""],
    [false, "My kana note"],
    [true, "My kana note"],
  ] as const)("allows saving a meaning note (single page: %s, existing note: %j)", async (singlePage, note) => {
    mockSinglePageLessonView = singlePage;
    mockRenderMeaningTab = true;
    const subject = {
      id: 9232,
      object: "kana_vocabulary",
      data: {
        characters: "ドキドキ",
        meanings: [{ meaning: "Pounding Heart", primary: true }],
        readings: [],
      },
    };
    const material = { id: 42, data: { subject_id: subject.id, meaning_note: note } };
    jest.mocked(getStudyMaterials).mockResolvedValue({ data: note ? [material] : [] });
    const savedNote = "Remember the pounding heart sound";
    const savedMaterial = { ...material, data: { ...material.data, meaning_note: savedNote } };
    jest.mocked(createStudyMaterial).mockResolvedValue(savedMaterial);
    jest.mocked(updateStudyMaterial).mockResolvedValue(savedMaterial);
    const screen = render(
      <LessonDetailScreen
        item={{ id: subject.id, subject }}
        batchItems={[{ id: subject.id, subject }]}
        currentBatchIndex={0}
        onNext={jest.fn()}
        onPrev={jest.fn()}
        canGoBack={false}
        canGoForward={false}
        progress={{ current: 1, total: 1, batchCurrent: 1, batchTotal: 1 }}
        onExit={jest.fn()}
      />,
    );

    await act(async () => {});
    await waitFor(() => expect(screen.getByLabelText(note ? "Edit meaning note" : "Add meaning note")).toBeTruthy());
    expect(screen.queryByText("Reading Note")).toBeNull();
    fireEvent.press(screen.getByLabelText(note ? "Edit meaning note" : "Add meaning note"), { stopPropagation: jest.fn() });
    expect(screen.getByLabelText("Meaning note text").props.value).toBe(note);
    fireEvent.changeText(screen.getByLabelText("Meaning note text"), savedNote);
    await act(async () => { fireEvent.press(screen.getByText("Save note")); });
    await waitFor(() => expect(screen.queryByLabelText("Meaning note text")).toBeNull());
    if (note) {
      expect(updateStudyMaterial).toHaveBeenCalledWith("test-token", material.id, { meaning_note: savedNote });
    } else {
      expect(createStudyMaterial).toHaveBeenCalledWith("test-token", { subject_id: subject.id, meaning_note: savedNote });
    }
    fireEvent.press(screen.getByLabelText("Edit meaning note"), { stopPropagation: jest.fn() });
    expect(screen.getByLabelText("Meaning note text").props.value).toBe(savedNote);
  });
});

describe("LessonDetailScreen large-text summary", () => {
  beforeEach(() => {
    mockAlert.mockClear();
    mockEditorFlush.mockClear();
    mockFlushedNoteText = undefined;
    mockSinglePageLessonView = false;
    mockRetainModalDuringDismiss = false;
  });

  it("closes an unchanged lesson note without asking to discard", async () => {
    const screen = renderNoteLesson();
    await act(async () => { fireEvent.press(screen.getByText("Cancel")); });
    expect(mockEditorFlush).toHaveBeenCalledTimes(1);
    expect(mockAlert).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Meaning note text")).toBeNull();
  });

  it("checks the freshly flushed lesson draft before closing", async () => {
    const screen = renderNoteLesson();
    mockFlushedNoteText = "Last native keystroke";
    fireEvent.press(screen.getByText("Cancel"));
    await waitFor(() => expect(mockAlert).toHaveBeenCalledTimes(1));
    respondToDiscardAlert("Keep editing");
    expect(screen.getByLabelText("Meaning note text").props.value).toBe("Last native keystroke");
  });

  it.each(["after", "before"])("preserves the closing editor and resets a session reopened %s native dismissal", async (reopenTiming) => {
    mockSinglePageLessonView = true;
    mockRetainModalDuringDismiss = true;
    const subject = {
      id: 1,
      object: "kanji",
      data: {
        characters: "橋",
        meanings: [{ meaning: "bridge", primary: true }],
        readings: [],
      },
    };
    const screen = render(
      <LessonDetailScreen
        item={{ id: subject.id, subject }}
        batchItems={[{ id: subject.id, subject }]}
        currentBatchIndex={0}
        onNext={jest.fn()}
        onPrev={jest.fn()}
        canGoBack={false}
        canGoForward={false}
        progress={{ current: 1, total: 1, batchCurrent: 1, batchTotal: 1 }}
        onExit={jest.fn()}
      />,
    );
    fireEvent.press(screen.getByLabelText("Add meaning note"));
    fireEvent.changeText(screen.getByLabelText("Meaning note text"), "Unsaved draft");
    fireEvent.press(screen.getByText("Use source mode"));
    const editingField = screen.getByLabelText("Meaning note text");

    fireEvent.press(screen.getByText("Cancel"));
    await waitFor(() => expect(mockAlert).toHaveBeenCalledTimes(1));
    respondToDiscardAlert("Discard");

    expect(screen.UNSAFE_getByType(Modal).props.visible).toBe(false);
    expect(screen.getByText("Source mode active")).toBeTruthy();
    expect(screen.getByLabelText("Meaning note text")).toBe(editingField);
    expect(editingField.props.value).toBe("Unsaved draft");

    if (reopenTiming === "after") {
      fireEvent(screen.getByTestId("native-note-modal"), "dismiss");
      expect(screen.queryByLabelText("Meaning note text")).toBeNull();
    }

    fireEvent.press(screen.getByLabelText("Add meaning note"));
    expect(screen.getByLabelText("Meaning note text").props.value).toBe("");
    expect(screen.getByText("Use source mode")).toBeTruthy();
  });

  it("keeps the note top anchored while applying only missing Android keyboard space", () => {
    const platform = jest.replaceProperty(Platform, "OS", "android");
    const addListener = jest.spyOn(Keyboard, "addListener");
    mockSinglePageLessonView = true;
    const subject = {
      id: 1,
      object: "kanji",
      data: {
        characters: "橋",
        meanings: [{ meaning: "bridge", primary: true }],
        readings: [],
      },
    };
    const screen = render(
      <LessonDetailScreen
        item={{ id: subject.id, subject }}
        batchItems={[{ id: subject.id, subject }]}
        currentBatchIndex={0}
        onNext={jest.fn()}
        onPrev={jest.fn()}
        canGoBack={false}
        canGoForward={false}
        progress={{ current: 1, total: 1, batchCurrent: 1, batchTotal: 1 }}
        onExit={jest.fn()}
      />,
    );
    try {
      fireEvent.press(screen.getByLabelText("Add meaning note"));
      const overlay = screen.UNSAFE_getByType(KeyboardAvoidingView);
      fireEvent(overlay, "layout", { nativeEvent: { layout: { height: 844 } } });
      const keyboardShown = addListener.mock.calls.find(
        ([name]) => name === "keyboardDidShow",
      )?.[1];
      expect(keyboardShown).toBeDefined();
      act(() => {
        keyboardShown?.({
          duration: 250,
          isEventFromThisApp: true,
          easing: "keyboard",
          endCoordinates: { height: 300, width: 390, screenX: 0, screenY: 544 },
          startCoordinates: { height: 0, width: 390, screenX: 0, screenY: 844 },
        });
      });

      expect(StyleSheet.flatten(overlay.props.style)).toMatchObject({
        justifyContent: "flex-start",
        paddingTop: 59,
        paddingBottom: 316,
      });
      expect(StyleSheet.flatten(overlay.props.children.props.style).transform).toBeUndefined();

      fireEvent(overlay, "layout", { nativeEvent: { layout: { height: 544 } } });
      expect(StyleSheet.flatten(overlay.props.style)).toMatchObject({
        paddingTop: 59,
        paddingBottom: 16,
      });
    } finally {
      screen.unmount();
      addListener.mockRestore();
      platform.restore();
    }
  });

  it.each(["Cancel", "request close"])(
    "dismisses the subject picker before the lesson note editor through %s",
    async (dismissAction) => {
      mockSinglePageLessonView = true;
      const subject = {
        id: 1,
        object: "kanji",
        data: {
          characters: "橋",
          meanings: [{ meaning: "bridge", primary: true }],
          readings: [],
        },
      };
      const screen = render(
        <LessonDetailScreen
          item={{ id: subject.id, subject }}
          batchItems={[{ id: subject.id, subject }]}
          currentBatchIndex={0}
          onNext={jest.fn()}
          onPrev={jest.fn()}
          canGoBack={false}
          canGoForward={false}
          progress={{ current: 1, total: 1, batchCurrent: 1, batchTotal: 1 }}
          onExit={jest.fn()}
        />,
      );
      fireEvent.press(screen.getByLabelText("Add meaning note"));
      fireEvent.changeText(screen.getByLabelText("Meaning note text"), "My unsaved note");
      fireEvent.press(screen.getByText("Insert subject link"));
      expect(screen.getByText("Subject link picker")).toBeTruthy();

      const dismiss = () => {
        if (dismissAction === "Cancel") {
          fireEvent.press(screen.getByText("Cancel"));
        } else {
          fireEvent(screen.UNSAFE_getByType(Modal), "requestClose");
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

  it("bounds the subject summary and preserves content through its trailing marker", () => {
    const longMeaning =
      "A deliberately long bridge definition that wraps";
    const subject = {
      id: 42,
      object: "kanji",
      data: {
        characters: "橋",
        meanings: [
          {
            meaning: longMeaning,
            primary: true,
          },
        ],
        readings: [],
      },
    };

    const screen = render(
      <LessonDetailScreen
        item={{ id: subject.id, subject }}
        batchItems={[{ id: subject.id, subject }]}
        currentBatchIndex={0}
        onNext={jest.fn()}
        onPrev={jest.fn()}
        canGoBack={false}
        canGoForward={false}
        progress={{ current: 1, total: 1, batchCurrent: 1, batchTotal: 1 }}
        onExit={jest.fn()}
      />
    );

    const summary = screen.getByTestId("lesson-subject-summary");
    const summaryStyle = StyleSheet.flatten(summary.props.style);
    expect(within(summary).queryByText(/^JLPT N/)).toBeNull();

    expect(screen.getByText(longMeaning)).toBeTruthy();
    expect(summaryStyle.maxHeight).toBeGreaterThan(0);
    expect(summaryStyle.flexShrink).toBe(1);
    expect(summary.props.nestedScrollEnabled).toBe(true);
    expect(summary.props.showsVerticalScrollIndicator).toBe(true);

    const marker = summary
      .findAllByType(View)
      .find((node: { props: React.ComponentProps<typeof View> }) => {
        const style = StyleSheet.flatten(node.props.style);
        return style?.width === 1 && style?.height === 1 && node !== summary;
      });
    expect(marker).toBeDefined();

    fireEvent(marker!, "layout", {
      nativeEvent: {
        layout: { x: 0, y: 280, width: 1, height: 1 },
      },
    });

    const updatedSummary = screen.getByTestId("lesson-subject-summary");
    const contentStyle = StyleSheet.flatten(
      updatedSummary.props.contentContainerStyle
    );
    expect(contentStyle.minHeight).toBe(305);
    expect(screen.getByText(longMeaning)).toBeTruthy();
  });
});

afterAll(() => mockAlert.mockRestore());

describe("LessonDetailScreen subject metadata", () => {
  afterEach(() => {
    mockRenderMeaningTab = false;
    mockSinglePageLessonView = false;
    mockContextSettings.showJLPTLevel = false;
    mockContextSettings.showVocabularyFrequency = false;
  });

  it.each([
    ["kanji", "語", false],
    ["kanji", "語", true],
    ["vocabulary", "テレビ", false],
    ["vocabulary", "テレビ", true],
    ["kana_vocabulary", "テレビ", false],
    ["kana_vocabulary", "テレビ", true],
  ] as const)("shows labeled metadata for %s %s (single page: %s)", (object, characters, singlePage) => {
    mockRenderMeaningTab = true;
    mockSinglePageLessonView = singlePage;
    mockContextSettings.showJLPTLevel = true;
    mockContextSettings.showVocabularyFrequency = true;
    const subject = { id: 1, object, data: { characters, meanings: [{ meaning: "Example", primary: true }], readings: [] } };
    const screen = render(
      <LessonDetailScreen
        item={{ id: subject.id, subject }}
        batchItems={[{ id: subject.id, subject }]}
        currentBatchIndex={0}
        onNext={jest.fn()}
        onPrev={jest.fn()}
        canGoBack={false}
        canGoForward={false}
        progress={{ current: 1, total: 1, batchCurrent: 1, batchTotal: 1 }}
        onExit={jest.fn()}
      />,
    );
    expect(screen.getByText("JLPT Level")).toBeTruthy();
    expect(screen.getByText("N5")).toBeTruthy();
    expect(within(screen.getByTestId("lesson-subject-summary")).getByLabelText("JLPT level N5")).toBeTruthy();
    if (object === "kanji") expect(screen.queryByText("Frequency")).toBeNull();
    else expect(screen.getByText("Frequency")).toBeTruthy();
  });
});


describe("LessonDetailScreen synonym safety", () => {
  afterEach(() => {
    jest.mocked(getStudyMaterials).mockReset().mockResolvedValue({ data: [] });
    jest.mocked(updateStudyMaterial).mockReset();
    jest.mocked(createStudyMaterial).mockReset();
    mockSinglePageLessonView = false;
  });

  it("preserves unseen synonyms and ignores an older lesson read after saving (#83)", async () => {
    let resolveInitial!: (value: any) => void;
    const pendingInitial = new Promise((resolve) => { resolveInitial = resolve; });
    const remoteMaterial = { id: 77, data: { subject_id: 1, meaning_synonyms: ["existing on WaniKani"] } };
    jest.mocked(getStudyMaterials)
      .mockReturnValueOnce(pendingInitial)
      .mockResolvedValue({ data: [remoteMaterial] });
    jest.mocked(updateStudyMaterial).mockImplementation(async (_token, _id, updates) => ({
      ...remoteMaterial, data: { ...remoteMaterial.data, ...updates },
    }));
    const screen = renderNoteLesson(false);
    await act(async () => { await mockLessonSynonymsProps.onSave(["bridge synonym"], []); });
    expect(updateStudyMaterial).toHaveBeenCalledWith("test-token", 77, {
      meaning_synonyms: ["existing on WaniKani", "bridge synonym"],
    });
    expect(mockLessonSynonymsProps.currentSynonyms).toEqual(["existing on WaniKani", "bridge synonym"]);
    await act(async () => { resolveInitial({ data: [remoteMaterial] }); });
    expect(mockLessonSynonymsProps.currentSynonyms).toEqual(["existing on WaniKani", "bridge synonym"]);
    screen.unmount();
  });
  it.each(["synonym", "note"])("still applies a pending lesson read when a %s save fails", async (action) => {
    let resolveInitial!: (value: any) => void;
    const remoteMaterial = { id: 77, data: { subject_id: 1, meaning_synonyms: ["existing on WaniKani"] } };
    jest.mocked(getStudyMaterials)
      .mockReturnValueOnce(new Promise(resolve => { resolveInitial = resolve; }))
      .mockRejectedValueOnce(new Error("Network unavailable"));
    jest.mocked(createStudyMaterial).mockRejectedValueOnce(new Error("Network unavailable"));
    const screen = renderNoteLesson(action === "note");
    if (action === "synonym") {
      await act(async () => {
        await expect(mockLessonSynonymsProps.onSave(["bridge synonym"], []))
          .rejects.toThrow("Network unavailable");
      });
    } else {
      fireEvent.changeText(screen.getByLabelText("Meaning note text"), "New note");
      await act(async () => { fireEvent.press(screen.getByText("Save note")); });
      expect(createStudyMaterial).toHaveBeenCalled();
    }
    await act(async () => { resolveInitial({ data: [remoteMaterial] }); });
    expect(mockLessonSynonymsProps.currentSynonyms).toEqual(["existing on WaniKani"]);
    screen.unmount();
  });


  it("keeps a newer lesson note when an earlier synonym save response arrives last", async () => {
    let serverMaterial = { id: 77, data: {
      subject_id: 1, meaning_synonyms: ["existing on WaniKani"], meaning_note: "Original note",
    } };
    let finishSynonymSave!: () => void;
    jest.mocked(getStudyMaterials).mockImplementation(async () => ({ data: [serverMaterial] }));
    jest.mocked(updateStudyMaterial).mockImplementation(async (_token, _id, updates) => {
      serverMaterial = { ...serverMaterial, data: { ...serverMaterial.data, ...updates } };
      const savedSnapshot = serverMaterial;
      if (updates.meaning_synonyms) {
        await new Promise<void>(resolve => { finishSynonymSave = resolve; });
      }
      return savedSnapshot;
    });
    const screen = renderNoteLesson(false);
    await act(async () => {});
    let saveSynonyms!: Promise<void>;
    await act(async () => {
      saveSynonyms = mockLessonSynonymsProps.onSave(["bridge synonym"], []);
    });
    fireEvent.press(screen.getByLabelText("Edit meaning note"), { stopPropagation: jest.fn() });
    fireEvent.changeText(screen.getByLabelText("Meaning note text"), "My newer saved note");
    await act(async () => { fireEvent.press(screen.getByText("Save note")); });
    await act(async () => { finishSynonymSave(); await saveSynonyms; });
    fireEvent.press(screen.getByLabelText("Edit meaning note"), { stopPropagation: jest.fn() });
    expect(screen.getByLabelText("Meaning note text").props.value).toBe("My newer saved note");
    expect(serverMaterial.data.meaning_note).toBe("My newer saved note");
    screen.unmount();
  });


  it("keeps newer lesson synonyms when an earlier note save response arrives last", async () => {
    let serverMaterial = { id: 77, data: {
      subject_id: 1, meaning_synonyms: ["existing on WaniKani"], meaning_note: "Original note",
    } };
    let finishNoteSave!: () => void;
    jest.mocked(getStudyMaterials).mockImplementation(async () => ({ data: [serverMaterial] }));
    jest.mocked(updateStudyMaterial).mockImplementation(async (_token, _id, updates) => {
      serverMaterial = { ...serverMaterial, data: { ...serverMaterial.data, ...updates } };
      const savedSnapshot = serverMaterial;
      if (updates.meaning_note) {
        await new Promise<void>(resolve => { finishNoteSave = resolve; });
      }
      return savedSnapshot;
    });
    const screen = renderNoteLesson(false);
    await act(async () => {});
    fireEvent.press(screen.getByLabelText("Edit meaning note"), { stopPropagation: jest.fn() });
    fireEvent.changeText(screen.getByLabelText("Meaning note text"), "My newer saved note");
    await act(async () => { fireEvent.press(screen.getByText("Save note")); });
    await act(async () => { await mockLessonSynonymsProps.onSave(["bridge synonym"], []); });
    expect(mockLessonSynonymsProps.currentSynonyms).toEqual(["existing on WaniKani", "bridge synonym"]);
    await act(async () => { finishNoteSave(); });
    expect(mockLessonSynonymsProps.currentSynonyms).toEqual(["existing on WaniKani", "bridge synonym"]);
    fireEvent.press(screen.getByLabelText("Edit meaning note"), { stopPropagation: jest.fn() });
    expect(screen.getByLabelText("Meaning note text").props.value).toBe("My newer saved note");
    screen.unmount();
  });

});

it.each([false, true])("shows package translations and usage in lesson context (single page: %s)", async singlePage => {
  const packet = parseTranslationPackage(translationData)!;
  const entry = packet.subjects["2761"];
  await packageManager.hydrate();
  packageManager.state.setState({packet, hydrated: true});
  useLearningContentStore.setState({enabled: true});
  mockSinglePageLessonView = singlePage; mockRenderContextTab = true;
  const subject = {id: 2761, object: "vocabulary", data: {characters: entry.source.word, level: 8,
    meanings: entry.source.meaningsEn.map((meaning, i) => ({meaning, primary: i === 0})),
    readings: entry.source.readingsJa.map(reading => ({reading, primary: true})),
    context_sentences: [entry.examples[0].source], component_subject_ids: [], parts_of_speech: ["noun"]}};
  const screen = render(<LessonDetailScreen item={{id: 2761, subject}} batchItems={[{id: 2761, subject}]}
    currentBatchIndex={0} onNext={jest.fn()} onPrev={jest.fn()} canGoBack={false} canGoForward={false}
    progress={{current: 1, total: 1, batchCurrent: 1, batchTotal: 1}} onExit={jest.fn()} />);
  expect(await screen.findByText(entry.examples[0].translation)).toBeTruthy();
  expect(screen.getByText(entry.examples[0].usage)).toBeTruthy();
  expect(screen.getAllByText("Gölet").length).toBeGreaterThan(0);
  const explanation = screen.UNSAFE_getAllByType(SentenceExplanation).find(node => node.props.english === entry.examples[0].source.en)!;
  fireEvent.press(within(explanation).getByText("Show original English"));
  expect(screen.getByText(entry.examples[0].source.en)).toBeTruthy();
  screen.unmount(); packageManager.state.setState({packet: null});
  mockSinglePageLessonView = false; mockRenderContextTab = false;
});

it.each([
  [false, "translated"], [true, "translated"],
  [false, "disabled"], [true, "disabled"],
  [false, "stale"], [true, "stale"],
] as const)("resolves visually similar kanji meanings in lessons (single page: %s, %s)", async (singlePage, mode) => {
  const packet = parseTranslationPackage(translationData)!;
  const entry = packet.subjects["440"];
  await packageManager.hydrate();
  packageManager.state.setState({ packet, hydrated: true });
  useLearningContentStore.setState({ enabled: mode !== "disabled" });
  mockSinglePageLessonView = singlePage;
  mockRenderRadicalsTab = true;
  const related = { id: 440, object: "kanji", data: {
    characters: entry.source.word, level: 1,
    meanings: entry.source.meaningsEn.map((meaning, i) => ({ meaning: mode === "stale" ? "Changed source meaning" : meaning, primary: i === 0 })),
    readings: entry.source.readingsJa.map(reading => ({ reading, primary: true })),
  }};
  const subject = { id: 999999, object: "kanji", data: {
    characters: "二", level: 1, meanings: [{ meaning: "Two", primary: true }],
    readings: [], component_subject_ids: [], visually_similar_subject_ids: [440],
  }};
  const screen = render(<LessonDetailScreen item={{ id: subject.id, subject }}
    batchItems={[{ id: subject.id, subject }]} relatedSubjects={{ 440: related }}
    currentBatchIndex={0} onNext={jest.fn()} onPrev={jest.fn()} canGoBack={false} canGoForward={false}
    progress={{ current: 1, total: 1, batchCurrent: 1, batchTotal: 1 }} onExit={jest.fn()} />);
  try {
    expect(await screen.findByText("Visually Similar Kanji")).toBeTruthy();
    const expected = mode === "translated" ? "Bir" : mode === "stale" ? "Changed source meaning" : "One";
    expect(screen.getByText(expected)).toBeTruthy();
    if (mode === "translated") expect(screen.queryByText("One")).toBeNull();
    else expect(screen.queryByText("Bir")).toBeNull();
  } finally {
    screen.unmount();
    packageManager.state.setState({ packet: null });
    useLearningContentStore.setState({ enabled: false });
    mockSinglePageLessonView = false;
    mockRenderRadicalsTab = false;
  }
});

describe("kanji lesson alternative meanings", () => {
  beforeEach(async () => {
    await packageManager.hydrate();
    packageManager.state.setState({ packet: null, hydrated: true });
    useLearningContentStore.setState({ enabled: false });
    mockRenderMeaningTab = true;
    mockRenderContextTab = false;
  });

  afterEach(() => {
    packageManager.state.setState({ packet: null });
    useLearningContentStore.setState({ enabled: false });
    mockRenderMeaningTab = false;
    mockSinglePageLessonView = false;
  });

  function renderKanjiLesson(
    meanings: { meaning: string; primary: boolean }[],
    entry?: { source: { word: string; readingsJa: string[] } },
  ) {
    const subject = {
      id: entry ? 440 : 910,
      object: "kanji",
      data: {
        characters: entry?.source.word ?? "外",
        meanings,
        readings: (entry?.source.readingsJa ?? []).map(reading => ({ reading, primary: true })),
      },
    };
    return render(
      <LessonDetailScreen item={{ id: subject.id, subject }} batchItems={[{ id: subject.id, subject }]}
        currentBatchIndex={0} onNext={jest.fn()} onPrev={jest.fn()} canGoBack={false} canGoForward={false}
        progress={{ current: 1, total: 1, batchCurrent: 1, batchTotal: 1 }} onExit={jest.fn()} />,
    );
  }

  it.each([false, true])("shows all English alternatives once (single page: %s)", singlePage => {
    mockSinglePageLessonView = singlePage;
    const screen = renderKanjiLesson([
      { meaning: "Outside", primary: false },
      { meaning: "Foreign", primary: true },
      { meaning: "Beyond", primary: false },
    ]);
    expect(screen.getAllByText("Alternative Meanings:")).toHaveLength(1);
    expect(screen.getByText("Outside, Beyond")).toBeTruthy();
  });

  it.each([false, true])("omits an empty alternatives section (single page: %s)", singlePage => {
    mockSinglePageLessonView = singlePage;
    const screen = renderKanjiLesson([{ meaning: "Foreign", primary: true }]);
    expect(screen.queryByText("Alternative Meanings:")).toBeNull();
  });

  it.each([false, true])("keeps translated alternatives and the original-English toggle (single page: %s)", singlePage => {
    mockSinglePageLessonView = singlePage;
    const packet = parseTranslationPackage(translationData)!;
    const entry = packet.subjects["440"];
    entry.source.meaningsEn.push("Single");
    packageManager.state.setState({ packet });
    useLearningContentStore.setState({ enabled: true });
    const screen = renderKanjiLesson(entry.source.meaningsEn.map((meaning, index) => ({ meaning, primary: index === 0 })), entry);
    expect(screen.getAllByText("Alternative")).toHaveLength(1);
    expect(screen.getByText("1")).toBeTruthy();
    expect(screen.queryByText("Alternative Meanings:")).toBeNull();
    expect(screen.queryByText(/Single/)).toBeNull();
    fireEvent.press(screen.getByLabelText("Show original English meanings"));
    expect(screen.getByText(/Single/)).toBeTruthy();
  });

  it.each([false, true])("falls back to English for an unmatched translation (single page: %s)", singlePage => {
    mockSinglePageLessonView = singlePage;
    packageManager.state.setState({ packet: parseTranslationPackage(translationData)! });
    useLearningContentStore.setState({ enabled: true });
    const screen = renderKanjiLesson([
      { meaning: "Foreign", primary: true },
      { meaning: "Outside", primary: false },
    ]);
    expect(screen.getByText("Alternative Meanings:")).toBeTruthy();
    expect(screen.getByText("Outside")).toBeTruthy();
  });
});
