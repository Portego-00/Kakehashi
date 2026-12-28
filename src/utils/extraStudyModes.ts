import { type Ionicons } from "@expo/vector-icons";
import { EXTRA_STUDY_SESSION_STORAGE_KEYS } from "./extraStudySessionPersistence";

export type ExtraStudyModeId =
  | "immersion"
  | "recent-lessons"
  | "random-test"
  | "reading-test"
  | "hiragana-vocab-meaning"
  | "similar-kanji"
  | "kana-kanji-test"
  | "listening-practice"
  | "audio-vocab"
  | "context-sentence-practice"
  | "jlpt-quiz"
  | "text-analysis"
  | "writing-practice"
  | "crossword"
  | "word-search"
  | "wordle"
  | "custom-review"
  | "custom-lessons"
  | "subject-lists"
  | "asr-reading-debug";

const STUDY_SECTIONS = [
  "Vocabulary",
  "Kanji",
  "Listening",
  "Sentences",
  "Review & tests",
  "Word games",
  "Custom study",
] as const;

export type StudySection = (typeof STUDY_SECTIONS)[number];

export type ExtraStudyModeDefinition = {
  tab: {
    section: StudySection;
    title: string;
    subtitle: string;
    iconText?: string;
    icon?: keyof typeof Ionicons.glyphMap;
  };
  id: ExtraStudyModeId;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconText?: string;
  route: string;
  hiddenByDefault?: boolean;
  requiresUsername?: string;
};

export const EXTRA_STUDY_MODE_DEFINITIONS: ExtraStudyModeDefinition[] = [
  {
    id: "recent-lessons",
    tab: {
      section: "Review & tests",
      title: "Review recent lessons",
      subtitle: "Revisit items you recently learned",
      icon: "time-outline",
    },
    title: "Recent Lessons",
    subtitle: "Practice your recently unlocked items",
    icon: "time",
    route: "/recent-lessons-review",
  },
  {
    id: "random-test",
    tab: {
      section: "Review & tests",
      title: "Take a random test",
      subtitle: "Quiz yourself on learned items",
      icon: "dice-outline",
    },
    title: "Random Test",
    subtitle: "Test yourself on any learned items",
    icon: "dice",
    route: "/test-config",
  },
  {
    id: "reading-test",
    tab: {
      section: "Vocabulary",
      title: "Recall the reading",
      subtitle: "English word → kana reading",
      iconText: "あ",
    },
    title: "Vocab Reading",
    subtitle: "English to Kana reading practice",
    icon: "language",
    route: "/meaning-reading-config",
  },
  {
    id: "hiragana-vocab-meaning",
    tab: {
      section: "Vocabulary",
      title: "Recall the meaning",
      subtitle: "Hiragana → English meaning",
      iconText: "A",
    },
    title: "Hiragana Vocab",
    subtitle: "Read hiragana prompts and answer in English",
    icon: "text",
    iconText: "あ",
    route: "/hiragana-vocab-meaning-config",
  },
  {
    id: "immersion",
    tab: {
      section: "Vocabulary",
      title: "Immersion",
      subtitle: "Study shows, words and real dialogue",
      icon: "film-outline",
    },
    title: "Immersion",
    subtitle: "Explore episodes, examples and readings",
    icon: "film",
    route: "/immersion",
  },
  {
    id: "similar-kanji",
    tab: {
      section: "Kanji",
      title: "Tell kanji apart",
      subtitle: "Match similar kanji to meanings",
      iconText: "比",
    },
    title: "Similar Kanji",
    subtitle: "Match lookalike kanji to their meanings",
    icon: "git-compare",
    route: "/similar-kanji-config",
  },
  {
    id: "kana-kanji-test",
    tab: {
      section: "Kanji",
      title: "Type the kanji",
      subtitle: "Turn a kana reading into kanji",
      iconText: "水",
    },
    title: "Kana to Kanji",
    subtitle: "Read kana prompts and answer in kanji",
    icon: "swap-horizontal",
    route: "/kana-kanji-config",
  },
  {
    id: "audio-vocab",
    tab: {
      section: "Listening",
      title: "Identify a word",
      subtitle: "Hear a word and give its meaning",
      icon: "volume-high-outline",
    },
    title: "Audio Vocab",
    subtitle: "Listen to a word and recall its English meaning",
    icon: "volume-high",
    route: "/audio-vocab",
  },
  {
    id: "listening-practice",
    tab: {
      section: "Listening",
      title: "Listening practice",
      subtitle: "Catch words in anime, drama and games",
      icon: "film-outline",
    },
    title: "Listening Practice",
    subtitle: "Listen to anime, drama and games",
    icon: "headset",
    route: "/listening-practice-config",
  },
  {
    id: "context-sentence-practice",
    tab: {
      section: "Sentences",
      title: "Fill in the blank",
      subtitle: "Choose the word that fits",
      icon: "chatbox-ellipses-outline",
    },
    title: "Context Sentences",
    subtitle: "Fill the missing vocab from sentence context",
    icon: "chatbubble-ellipses",
    route: "/context-sentence-practice-config",
  },
  {
    id: "jlpt-quiz",
    tab: {
      section: "Review & tests",
      title: "Practice for the JLPT",
      subtitle: "Try a quiz or timed exam, N5–N1",
      icon: "school-outline",
    },
    title: "JLPT Quiz",
    subtitle: "Quick quizzes and timed N5–N1 mock exams",
    icon: "school",
    route: "/jlpt",
  },
  {
    id: "text-analysis",
    tab: {
      section: "Sentences",
      title: "Analyze text",
      subtitle: "Explore grammar and vocabulary",
      icon: "document-text-outline",
    },
    title: "Japanese Text",
    subtitle: "Analyze pasted grammar and vocabulary",
    icon: "document-text",
    route: "/text-reader",
  },
  {
    id: "writing-practice",
    tab: {
      section: "Kanji",
      title: "Practice stroke order",
      subtitle: "Draw kanji one stroke at a time",
      icon: "pencil-outline",
    },
    title: "Kanji Writing",
    subtitle: "Practice stroke order by drawing",
    icon: "brush",
    route: "/writing-practice-config",
  },
  {
    id: "crossword",
    tab: {
      section: "Word games",
      title: "Crossword",
      subtitle: "Solve English clues in hiragana",
      icon: "extension-puzzle-outline",
    },
    title: "Crossword",
    subtitle: "Solve a hiragana crossword from English clues",
    icon: "grid",
    route: "/crossword-config",
  },
  {
    id: "word-search",
    tab: {
      section: "Word games",
      title: "Word search",
      subtitle: "Find hidden kana or kanji",
    },
    title: "Word Search",
    subtitle: "Find kana readings or kanji from vocabulary clues",
    icon: "search",
    route: "/word-search-config",
  },
  {
    id: "wordle",
    tab: {
      section: "Word games",
      title: "Kana Wordle",
      subtitle: "Guess a reading in limited tries",
    },
    title: "Kana Wordle",
    subtitle: "Guess the target reading in limited tries",
    icon: "game-controller",
    route: "/wordle-config",
    requiresUsername: "Portego",
  },
  {
    id: "custom-review",
    tab: {
      section: "Custom study",
      title: "Build a review",
      subtitle: "Choose specific items to practice",
    },
    title: "Custom Review",
    subtitle: "Study specific items of your choice",
    icon: "options",
    route: "/custom-review-selection",
  },
  {
    id: "custom-lessons",
    tab: {
      section: "Custom study",
      title: "Choose lessons",
      subtitle: "Pick which items to learn next",
      icon: "book-outline",
    },
    title: "Custom Lessons",
    subtitle: "Learn specific items of your choice",
    icon: "book",
    route: "/custom-lesson-selection",
  },
  {
    id: "subject-lists",
    tab: {
      section: "Custom study",
      title: "Manage lists",
      subtitle: "Organize your saved study items",
    },
    title: "Subject Lists",
    subtitle: "Manage saved collections for custom study",
    icon: "list",
    route: "/subject-lists",
  },
  {
    id: "asr-reading-debug",
    tab: {
      section: "Listening",
      title: "ASR Reading Debug",
      subtitle: "Inspect Japanese ASR alternatives",
    },
    title: "ASR Reading Debug",
    subtitle: "Inspect Japanese ASR alternatives",
    icon: "mic",
    route: "/asr-reading-debug",
    hiddenByDefault: true,
    requiresUsername: "Portego",
  },
];

export const DEFAULT_HOME_EXTRA_STUDY_MODE_ORDER: ExtraStudyModeId[] =
  EXTRA_STUDY_MODE_DEFINITIONS.filter((mode) => !mode.hiddenByDefault).map(
    (mode) => mode.id,
  );

export const RESUMABLE_EXTRA_STUDY_MODE_SESSION_KEYS: Partial<
  Record<ExtraStudyModeId, string>
> = {
  "audio-vocab": EXTRA_STUDY_SESSION_STORAGE_KEYS.AUDIO_VOCAB,
  "random-test": EXTRA_STUDY_SESSION_STORAGE_KEYS.RANDOM_TEST,
  "reading-test": EXTRA_STUDY_SESSION_STORAGE_KEYS.MEANING_READING,
  "hiragana-vocab-meaning":
    EXTRA_STUDY_SESSION_STORAGE_KEYS.HIRAGANA_VOCAB_MEANING,
  "similar-kanji": EXTRA_STUDY_SESSION_STORAGE_KEYS.SIMILAR_KANJI,
  "kana-kanji-test": EXTRA_STUDY_SESSION_STORAGE_KEYS.KANA_KANJI,
  "listening-practice": EXTRA_STUDY_SESSION_STORAGE_KEYS.LISTENING_PRACTICE,
  "context-sentence-practice":
    EXTRA_STUDY_SESSION_STORAGE_KEYS.CONTEXT_SENTENCE_PRACTICE,
  "writing-practice": EXTRA_STUDY_SESSION_STORAGE_KEYS.WRITING_PRACTICE,
  crossword: EXTRA_STUDY_SESSION_STORAGE_KEYS.CROSSWORD,
  "word-search": EXTRA_STUDY_SESSION_STORAGE_KEYS.WORD_SEARCH,
  wordle: EXTRA_STUDY_SESSION_STORAGE_KEYS.WORDLE,
  "custom-review": EXTRA_STUDY_SESSION_STORAGE_KEYS.CUSTOM_REVIEW,
};

export const RESUMABLE_EXTRA_STUDY_MODE_SESSION_ENTRIES = Object.entries(
  RESUMABLE_EXTRA_STUDY_MODE_SESSION_KEYS,
) as [ExtraStudyModeId, string][];

const VALID_EXTRA_STUDY_MODE_IDS = new Set<ExtraStudyModeId>(
  EXTRA_STUDY_MODE_DEFINITIONS.map((mode) => mode.id),
);

function normalizeModeIdList(
  value: unknown,
  allowedModeIds: Set<ExtraStudyModeId>,
): ExtraStudyModeId[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const unique: ExtraStudyModeId[] = [];

  value.forEach((entry) => {
    if (!isExtraStudyModeId(entry)) {
      return;
    }

    if (!allowedModeIds.has(entry)) {
      return;
    }

    if (!unique.includes(entry)) {
      unique.push(entry);
    }
  });

  return unique;
}

export function isExtraStudyModeId(value: unknown): value is ExtraStudyModeId {
  return (
    typeof value === "string" &&
    VALID_EXTRA_STUDY_MODE_IDS.has(value as ExtraStudyModeId)
  );
}

export function getAvailableExtraStudyModes(
  username?: string | null,
): ExtraStudyModeDefinition[] {
  const normalizedUsername = username?.trim().toLowerCase() ?? "";

  return EXTRA_STUDY_MODE_DEFINITIONS.filter((mode) => {
    if (!mode.requiresUsername) {
      return true;
    }

    return mode.requiresUsername.trim().toLowerCase() === normalizedUsername;
  });
}

export function normalizeHomeExtraStudyHiddenModeIds(
  value: unknown,
): ExtraStudyModeId[] {
  return normalizeModeIdList(value, VALID_EXTRA_STUDY_MODE_IDS);
}

export function normalizeHomeExtraStudyModeOrder(
  value: unknown,
  availableModes: ExtraStudyModeDefinition[],
  hiddenModeIds: unknown = [],
): ExtraStudyModeId[] {
  const availableModeIds = availableModes.map((mode) => mode.id);
  const allowed = new Set<ExtraStudyModeId>(availableModeIds);
  const hiddenModeIdSet = new Set(
    normalizeModeIdList(hiddenModeIds, allowed),
  );
  const defaultVisibleModes = availableModes
    .filter((mode) => !mode.hiddenByDefault && !hiddenModeIdSet.has(mode.id))
    .map((mode) => mode.id);

  const unique = normalizeModeIdList(value, allowed).filter(
    (modeId) => !hiddenModeIdSet.has(modeId),
  );

  defaultVisibleModes.forEach((modeId) => {
    if (!unique.includes(modeId)) {
      unique.push(modeId);
    }
  });

  return unique;
}

// Group only the visible modes, preserving the user's relative order within each section.
export function groupExtraStudyModes(modes: ExtraStudyModeDefinition[]) {
  return STUDY_SECTIONS.map((section) => ({
    section,
    modes: modes.filter((mode) => mode.tab.section === section),
  })).filter((group) => group.modes.length > 0);
}

export function getOrderedExtraStudyModes(
  order: ExtraStudyModeId[],
  availableModes: ExtraStudyModeDefinition[],
  hidden: ExtraStudyModeId[],
) {
  const byId = new Map(availableModes.map((mode) => [mode.id, mode]));
  return normalizeHomeExtraStudyModeOrder(order, availableModes, hidden)
    .flatMap((id) => byId.get(id) ?? []);
}
