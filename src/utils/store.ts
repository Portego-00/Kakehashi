import { removeBunproKey } from "./bunpro-credentials";
import { DEFAULT_STUDY_SHORTCUTS, normalizeStudyShortcuts, type StudyShortcuts } from "./bunpro-study-shortcuts";
import { normalizeReviewPromptTextColor } from "./review-prompt-color";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import {
  User,
  clearApiToken,
  clearInMemoryCache,
  getStoredApiToken,
  recoverAuthentication,
  saveApiToken,
} from "./api";
import {
  clearBadgeCount,
  invalidateBadgeNotificationUpdatesForLogout,
} from "./badgeNotifications";
import { clearCache } from "./cache";
import {
  PERMANENT_KEYS,
  permanentStorage,
  removeFromPermanentStorage,
} from "./permanentStorage";
import {
  DEFAULT_CUSTOM_REVIEW_ORDER,
  DEFAULT_REVIEW_ORDER,
  type ReviewOrderSetting,
  DEFAULT_REVIEW_TYPE_ORDER,
  type ReviewTypeOrderSetting,
} from "./reviewOrdering";
import {
  DEFAULT_LESSON_ORDER,
  type LessonOrderSetting,
  DEFAULT_LESSON_TYPE_ORDER,
  type LessonTypeOrderSetting,
} from "./lessonOrdering";
import {
  DEFAULT_REVIEW_CORRECT_KEYBOARD_SHORTCUTS,
  DEFAULT_REVIEW_INCORRECT_KEYBOARD_SHORTCUTS,
  type ReviewCorrectKeyboardShortcutSettings,
  type ReviewIncorrectKeyboardShortcutSettings,
} from "./reviewKeyboardShortcuts";
import {
  cancelAllNotificationsForLogout,
  invalidateReviewNotificationWorkForLogout,
} from "./reviewNotifications";
import { invalidateReviewNotificationSyncsForLogout } from "./reviewNotificationIntegration";
import {
  resumeNotificationSession,
  suspendNotificationSessionForLogout,
} from "./notificationSession";
import {
  DEFAULT_WIDGET_CARD_STYLE_COLORS,
  type WidgetCardStyleColorKey,
} from "./widgetCardStyles";
import {
  DEFAULT_ANALYTICS_WIDGET_STYLE_COLORS,
  type AnalyticsWidgetStyleColorKey,
} from "./analyticsWidgetStyles";
import {
  DEFAULT_HOME_WIDGET_ORDER,
  type HomeWidgetId,
  normalizeHomeWidgetOrder,
} from "./homeWidgets";
import {
  DEFAULT_HOME_EXTRA_STUDY_MODE_ORDER,
  type ExtraStudyModeId,
  normalizeHomeExtraStudyHiddenModeIds,
} from "./extraStudyModes";
import {
  DEFAULT_APP_TEXT_SIZE_SCALE,
  normalizeAppTextSizeScale,
} from "./appTextSize";
import { normalizeLessonSrsThreshold } from "./lessonSrsThreshold";
import { normalizeReviewPresets, type ReviewPreset } from "./review-presets";
import { normalizeLearningPages, type LearningPage } from "./learningPages";
import { type RecentLessonsWindow } from "./recentLessonsWindow";
import { clearOfflineVocabularyAudioCache } from "../services/offlineVocabularyAudioService";
import {
  invalidateAssignmentCacheWrites,
  withAssignmentCacheLock,
} from "../services/assignmentCacheCoordinator";

export {
  APP_TEXT_SIZE_OPTIONS,
  APP_TEXT_SIZE_SCALE_MAX,
  APP_TEXT_SIZE_SCALE_MIN,
  DEFAULT_APP_TEXT_SIZE_SCALE,
  formatAppTextSizeScale,
} from "./appTextSize";

export type VocabularyAudioVoicePreference =
  | "female"
  | "male"
  | "random"
  | "both";
export type StudyModePreference = "none" | "wk" | "full";
export type NewsSourcePreference = "easy" | "regular" | "both";
export type SongLyricsStudyModePreference = StudyModePreference | "quiz";
export type SongsPlaybackSource = "youtube" | "appleMusic" | "spotify";
export type SpotifyAuthStatus =
  | "authorized"
  | "notConnected"
  | "notConfigured"
  | "unknown";
export type SrsProgressionCardDisplayMode = "normal" | "compact" | "hidden";
export type LessonPickerViewMode = "cards" | "list";

export type WidgetContentMode = "reviews" | "critical" | "streak";
export type WidgetStreakGradientPreset =
  | "sunset"
  | "ocean"
  | "emerald"
  | "violet"
  | "rose"
  | "amber"
  | "aurora"
  | "slate"
  | "skyline"
  | "obsidian"
  | "graphite"
  | "midnightBloom"
  | "automatic"
  | "defaults";
export type HomeSrsBreakdownDisplayMode =
  | "combined"
  | "split"
  | "graph"
  | "details";
export type CustomTabId =
  | "home"
  | "progress"
  | "extra-study"
  | "news"
  | "songs"
  | "items"
  | "analytics"
  | "epubs"
  | "videos"
  | "mangas"
  | "notebooks"
  | "bunpro";

const ALL_CUSTOM_TAB_IDS: CustomTabId[] = [
  "home",
  "progress",
  "extra-study",
  "news",
  "songs",
  "items",
  "analytics",
  "epubs",
  "videos",
  "mangas",
  "notebooks",
  "bunpro",
];
const DEFAULT_CUSTOM_TAB_ORDER: CustomTabId[] = [
  "home",
  "progress",
  "bunpro",
  "news",
  "songs",
];

const REVIEW_WRAP_UP_TARGET_SUBJECTS_MIN = 5;
const REVIEW_WRAP_UP_TARGET_SUBJECTS_MAX = 20;
const REVIEW_WRAP_UP_TARGET_SUBJECTS_STEP = 5;
export const DEFAULT_REVIEW_CHARACTER_FONT_SCALE = 1;
export const REVIEW_CHARACTER_FONT_SCALE_MIN = 0.3;
export const REVIEW_CHARACTER_FONT_SCALE_MAX = 1.4;
export const REVIEW_CHARACTER_FONT_SCALE_STEP = 0.1;
export const DEFAULT_REVIEW_INPUT_FONT_SCALE = 1;
export const REVIEW_INPUT_FONT_SCALE_MIN = 0.7;
export const REVIEW_INPUT_FONT_SCALE_MAX = 1.2;
export const REVIEW_INPUT_FONT_SCALE_STEP = 0.1;
// Scales for the paused-answer card (correct answer + verdict) and the
// Mark Wrong / Skip / Mark Correct buttons shown under it.
export const DEFAULT_REVIEW_PAUSED_UI_SCALE = 1;
export const REVIEW_PAUSED_UI_SCALE_MIN = 1;
export const REVIEW_PAUSED_UI_SCALE_MAX = 2;
export const REVIEW_PAUSED_UI_SCALE_STEP = 0.25;
const AUTH_STORE_SCHEMA_VERSION = 1;
const SETTINGS_STORE_SCHEMA_VERSION = 24;
const LEGACY_DEFAULT_HOME_EXTRA_STUDY_MODE_ORDER_V5: ExtraStudyModeId[] = [
  "recent-lessons",
  "random-test",
  "reading-test",
  "kana-kanji-test",
  "listening-practice",
  "context-sentence-practice",
  "writing-practice",
  "custom-review",
  "custom-lessons",
];

function createDurableSettingsStorage(): StateStorage<void | Promise<void>> {
  return {
    getItem: (name) => {
      try {
        const durableValue = permanentStorage.getString(name);
        if (durableValue !== undefined) {
          return durableValue;
        }
      } catch (error) {
        console.warn("Failed to read settings from durable storage:", error);
      }

      return AsyncStorage.getItem(name).then((legacyValue) => {
        try {
          const durableValue = permanentStorage.getString(name);
          if (durableValue !== undefined) {
            return durableValue;
          }
        } catch (error) {
          console.warn("Failed to re-check durable settings storage:", error);
        }

        if (legacyValue !== null) {
          try {
            permanentStorage.set(name, legacyValue);
          } catch (error) {
            console.warn("Failed to migrate settings to durable storage:", error);
          }
        }

        return legacyValue;
      });
    },
    setItem: (name, value) => {
      try {
        permanentStorage.set(name, value);
      } catch (error) {
        console.warn("Failed to write settings to durable storage:", error);
        return AsyncStorage.setItem(name, value);
      }

      AsyncStorage.setItem(name, value).catch((error) => {
        console.warn("Failed to mirror settings to AsyncStorage:", error);
      });
    },
    removeItem: (name) => {
      try {
        permanentStorage.delete(name);
      } catch (error) {
        console.warn("Failed to remove settings from durable storage:", error);
      }

      return AsyncStorage.removeItem(name);
    },
  };
}

function migratePersistedObject<TState extends object>(
  persistedState: unknown
): TState {
  if (
    persistedState &&
    typeof persistedState === "object" &&
    !Array.isArray(persistedState)
  ) {
    return persistedState as TState;
  }

  // Fall back to defaults from the store initializer when persisted payload is invalid.
  return {} as TState;
}

function normalizeNewsSourcePreference(
  value: unknown
): NewsSourcePreference {
  return value === "regular" || value === "both" ? value : "easy";
}

function normalizeReviewWrapUpTargetSubjects(value: number): number {
  const finiteValue = Number.isFinite(value)
    ? value
    : REVIEW_WRAP_UP_TARGET_SUBJECTS_MIN;
  const normalizedToStep =
    Math.round(finiteValue / REVIEW_WRAP_UP_TARGET_SUBJECTS_STEP) *
    REVIEW_WRAP_UP_TARGET_SUBJECTS_STEP;

  return Math.min(
    REVIEW_WRAP_UP_TARGET_SUBJECTS_MAX,
    Math.max(REVIEW_WRAP_UP_TARGET_SUBJECTS_MIN, normalizedToStep)
  );
}

function normalizeReviewCharacterFontScale(value: unknown): number {
  const numericValue =
    typeof value === "number" && Number.isFinite(value)
      ? value
      : DEFAULT_REVIEW_CHARACTER_FONT_SCALE;
  const normalizedToStep =
    Math.round(numericValue / REVIEW_CHARACTER_FONT_SCALE_STEP) *
    REVIEW_CHARACTER_FONT_SCALE_STEP;

  return Number(
    Math.min(
      REVIEW_CHARACTER_FONT_SCALE_MAX,
      Math.max(REVIEW_CHARACTER_FONT_SCALE_MIN, normalizedToStep)
    ).toFixed(2)
  );
}

export function normalizeReviewPausedUiScale(value: unknown): number {
  const numericValue =
    typeof value === "number" && Number.isFinite(value)
      ? value
      : DEFAULT_REVIEW_PAUSED_UI_SCALE;
  const normalizedToStep =
    Math.round(numericValue / REVIEW_PAUSED_UI_SCALE_STEP) *
    REVIEW_PAUSED_UI_SCALE_STEP;

  return Number(
    Math.min(
      REVIEW_PAUSED_UI_SCALE_MAX,
      Math.max(REVIEW_PAUSED_UI_SCALE_MIN, normalizedToStep)
    ).toFixed(2)
  );
}

function normalizeReviewInputFontScale(value: unknown): number {
  const numericValue =
    typeof value === "number" && Number.isFinite(value)
      ? value
      : DEFAULT_REVIEW_INPUT_FONT_SCALE;
  const normalizedToStep =
    Math.round(numericValue / REVIEW_INPUT_FONT_SCALE_STEP) *
    REVIEW_INPUT_FONT_SCALE_STEP;

  return Number(
    Math.min(
      REVIEW_INPUT_FONT_SCALE_MAX,
      Math.max(REVIEW_INPUT_FONT_SCALE_MIN, normalizedToStep)
    ).toFixed(2)
  );
}

function normalizeHomeSrsBreakdownDisplayMode(
  value: unknown
): HomeSrsBreakdownDisplayMode {
  switch (value) {
    case "combined":
    case "split":
    case "graph":
    case "details":
      return value;
    default:
      return "combined";
  }
}

function normalizeSrsProgressionCardDisplayMode(
  value: unknown
): SrsProgressionCardDisplayMode {
  switch (value) {
    case "normal":
    case "compact":
    case "hidden":
      return value;
    default:
      return "normal";
  }
}

function normalizeLessonPickerViewMode(value: unknown): LessonPickerViewMode {
  switch (value) {
    case "cards":
    case "list":
      return value;
    default:
      return "cards";
  }
}

export function normalizeCustomTabOrder(value: unknown): CustomTabId[] {
  if (!Array.isArray(value)) {
    return [...DEFAULT_CUSTOM_TAB_ORDER];
  }

  const seen = new Set<CustomTabId>();
  const normalizedTabs: CustomTabId[] = [];

  value.forEach((tabIdCandidate) => {
    if (typeof tabIdCandidate !== "string") {
      return;
    }

    if (!ALL_CUSTOM_TAB_IDS.includes(tabIdCandidate as CustomTabId)) {
      return;
    }

    const tabId = tabIdCandidate as CustomTabId;
    if (seen.has(tabId)) {
      return;
    }

    seen.add(tabId);
    normalizedTabs.push(tabId);
  });

  if (normalizedTabs.length === 0) {
    return [...DEFAULT_CUSTOM_TAB_ORDER];
  }

  return normalizedTabs;
}

type AuthState = {
  apiToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  userData: User | null;
  needsPostLoginCaching: boolean;
  learnedKanjiCount: number | null;
  lastWrappedLevel: number | null;
  setApiToken: (token: string | null) => Promise<void>;
  loadStoredToken: () => Promise<string | null>;
  setUserData: (userData: User | null) => void;
  setNeedsPostLoginCaching: (needs: boolean) => void;
  setLearnedKanjiCount: (count: number) => void;
  setLastWrappedLevel: (level: number) => void;
  logout: () => Promise<void>;
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      apiToken: null,
      isAuthenticated: false,
      isLoading: true,
      userData: null,
      needsPostLoginCaching: false,
      learnedKanjiCount: null,
      lastWrappedLevel: null,

      setApiToken: async (token) => {
        if (token) {
          await saveApiToken(token);
          set({ apiToken: token, isAuthenticated: true });
        } else {
          const account = get().userData;
          await clearApiToken();
          set({ apiToken: null, isAuthenticated: false });
          await removeBunproKey(account).catch(() => {});
        }
      },

      loadStoredToken: async () => {
        try {
          set({ isLoading: true });
          const token = await getStoredApiToken();
          if (token) {
            resumeNotificationSession();
            set({ apiToken: token, isAuthenticated: true });
            set({ isLoading: false });
            return token;
          } else {
            // Try to recover authentication using fallback mechanisms
            const recoveredToken = await recoverAuthentication();
            if (recoveredToken) {
              set({ apiToken: recoveredToken, isAuthenticated: true });
              set({ isLoading: false });
              return recoveredToken;
            } else {
              set({ apiToken: null, isAuthenticated: false });
              set({ isLoading: false });
              return null;
            }
          }
        } catch {

          // If token loading fails, ensure we're in a clean unauthenticated state
          set({
            apiToken: null,
            isAuthenticated: false,
            isLoading: false,
          });

          // Don't throw - let the app continue in unauthenticated state
          return null;
        }
      },

      setUserData: (userData) => set({ userData }),

      setNeedsPostLoginCaching: (needs) =>
        set({ needsPostLoginCaching: needs }),

      setLearnedKanjiCount: (count) => set({ learnedKanjiCount: count }),

      setLastWrappedLevel: (level) => set({ lastWrappedLevel: level }),

      logout: async () => {
        const account = get().userData;
        // Invalidate synchronously so requests started by the outgoing account
        // cannot recreate its assignment cache after the clear finishes.
        invalidateAssignmentCacheWrites();
        suspendNotificationSessionForLogout();
        // Invalidate first, then wait for any native bridge call already in
        // progress so the cancellation below is the final notification update.
        const notificationDrains = Promise.all([
          invalidateBadgeNotificationUpdatesForLogout(),
          invalidateReviewNotificationSyncsForLogout(),
          invalidateReviewNotificationWorkForLogout(),
        ]);
        await clearApiToken();
        await notificationDrains;
        await clearBadgeCount(); // Clear the app badge when logging out
        await cancelAllNotificationsForLogout();

        // Clear user-scoped caches so a subsequent login never hydrates data
        // from a previous account.
        clearInMemoryCache();
        await withAssignmentCacheLock(async () => {
          await clearCache();
          await Promise.all(
            [
              PERMANENT_KEYS.DASHBOARD_DATA,
              PERMANENT_KEYS.ALL_ASSIGNMENTS,
              PERMANENT_KEYS.ALL_SUBJECTS,
              PERMANENT_KEYS.SUBJECTS_METADATA,
              PERMANENT_KEYS.STUDY_MATERIALS,
              PERMANENT_KEYS.REVIEW_STATISTICS,
              PERMANENT_KEYS.LEVEL_PROGRESSIONS,
              PERMANENT_KEYS.SRS_SYSTEMS,
            ].map((key) =>
              removeFromPermanentStorage(key).catch(() => {})
            )
          );
        });
        await clearOfflineVocabularyAudioCache().catch(() => {});

        set({
          apiToken: null,
          isAuthenticated: false,
          userData: null,
          needsPostLoginCaching: false,
          learnedKanjiCount: null,
          lastWrappedLevel: null,
        });
        // Block new account-scoped writes before draining any pending key save.
        await removeBunproKey(account).catch(() => {});
      },
    }),
    {
      name: "wanikani-auth",
      storage: createJSONStorage(() => AsyncStorage),
      version: AUTH_STORE_SCHEMA_VERSION,
      migrate: (persistedState) =>
        migratePersistedObject<AuthState>(persistedState),
      partialize: (state) => ({
        // Note: We don't persist apiToken here because it's stored securely in SecureStore
        // The token will be reloaded from SecureStore via loadStoredToken()
        // We only persist user data and settings that don't contain sensitive info
        userData: state.userData,
        learnedKanjiCount: state.learnedKanjiCount,
        lastWrappedLevel: state.lastWrappedLevel,
      }),
    }
  )
);

// Type for settings state
type SettingsState = {
  // Lesson settings
  lessonBatchSize: number;
  dailyLessonLimit: number; // Maximum lessons per day in the user's timezone (0 = unlimited)
  apprenticeLessonThreshold: number; // Block home-page lessons above this Apprentice count (0 = disabled)
  guruLessonThreshold: number; // Block home-page lessons above this Guru count (0 = disabled)
  lessonPickerViewMode: LessonPickerViewMode; // Default visual style for lesson picker subject selection
  lessonPickerHighestLevelFirst: boolean;
  singlePageLessonView: boolean; // Show all lesson content in a single scrollable page instead of tabs
  limitLessonCardSwipes: boolean;
  lessonSearchButtonEnabled: boolean; // Show quick search on lesson details cards
  showLessonVocabularyUnlockCounts: boolean; // Saved key retained for radical and kanji lesson unlock badges
  skipCustomLessonQuiz: boolean; // Skip custom lesson quiz and jump straight to batch completion
  honorReviewExclusions: boolean;
  setHonorReviewExclusions: (enabled: boolean) => void;
  excludeKanaVocabularyFromLessons: boolean; // Hide kana vocabulary from lesson queue and lesson counts

  // Review settings
  reviewBatchSizeEnabled: boolean; // Toggle to cap the review queue size
  reviewBatchSize: number; // Number of items per review session when enabled (5-100, step 5)
  reviewPresetsEnabled: boolean;
  reviewPresets: ReviewPreset[];
  learningPages: LearningPage[]; // Filtered Home pages, switchable at the top of Home
  activeLearningPageId: string | null; // null (or a deleted page) shows the unfiltered Home
  reviewWrapUpTargetSubjects: number; // Subjects left after tapping Wrap Up (5-20, step 5)
  reviewSearchButtonEnabled: boolean; // Show quick search button below Wrap Up during reviews
  hideReviewWrapUpButton: boolean; // Hide the floating Wrap Up button during reviews
  reviewAnswerRevealScale: number; // Scale for the correct answer and verdict shown when paused on an answer
  reviewCorrectionButtonScale: number; // Scale for Mark Wrong / Skip / Mark Correct buttons
  allowMarkingCorrectAnswersWrong: boolean; // Pause after correct answers and offer Mark Wrong
  reviewLeftHandedMode: boolean; // Mirror review controls for left-handed use
  bunproHideFurigana: boolean;
  bunproHideExampleTranslations: boolean;
  showDetailsOnWrongAnswer: boolean;
  answerFeedbackSoundEnabled: boolean;
  reviewKeyboardShortcutsEnabled: boolean;
  bunproStudyShortcuts: StudyShortcuts;
  reviewCharacterFontScale: number; // Scale for the large Japanese prompt during reviews
  reviewAutoShrinkPrompt: boolean;
  reviewPromptTextColor: string;
  bunproReviewPromptTextColor: string;
  reviewInputFontScale: number; // Scale for answer text entered during reviews
  backToBackImmediateRetryIncorrect: boolean; // In back-to-back mode, immediately re-ask incorrect questions (legacy behavior)
  allowSkippingReviews: boolean; // Allow skipping a review item by submitting an empty answer
  meaningFirst: boolean;
  reviewQuestionOrderEnabled: boolean; // Force meaning/reading order when available
  skipKanjiReadings: boolean;
  minimizeReviewPenalty: boolean;
  reviewMultipleChoiceEnabled: boolean; // Offer answer choices for questions not using Anki
  requireTypingBeforeBurn: boolean;
  ankiDroidExportEnabled: boolean;
  ankiCardMode: boolean;
  ankiGroupQuestions: boolean;
  ankiUndoEnabled: boolean;
  ankiAskIncorrectPart: boolean;
  ankiCardModeScope: "both" | "meaning" | "reading";
  ankiHideAnswerCompletely: boolean;
  ankiShowOtherAcceptedAnswersAndUserSynonyms: boolean;
  ankiReadingAbovePrompt: boolean;
  reviewConvertOnSubmit: boolean;
  ankiKeyboardShortcuts: boolean;
  customStudyHideMeanings: boolean;
  customStudyListOrder: "level" | "addedDesc" | "addedAsc";
  criticalAccuracyThreshold: number;
  // Voice identifiers belong to one device and aren't exported in settings backups.
  jlptSystemVoice: string | null;
  jlptSentencePauseMs: number;
  ankiShowKanjiComposition: boolean;
  ankiShowWaniKaniGrammarTags: boolean;
  ankiShowPitchAccentNumbers: boolean;
  ankiShowPitchAccentGraph: boolean;
  ankiButtonlessMode: boolean;
  ankiShowReplayAudioButton: boolean;
  reviewOrder: ReviewOrderSetting;
  customReviewOrder: ReviewOrderSetting;
  reviewTypeOrderEnabled: boolean;
  reviewTypeOrder: ReviewTypeOrderSetting[];
  lessonOrder: LessonOrderSetting;
  lessonTypeOrderEnabled: boolean;
  lessonTypeOrder: LessonTypeOrderSetting[];
  interleaveLessonTypesEnabled: boolean;
  minimumRadicalKanjiPerBatchEnabled: boolean; // Keep at least one radical and one kanji in each lesson batch when available
  prioritizeCriticalItems: boolean;
  autoplayVocabularyAudio: boolean;
  autoplayLessonReadingAudio: boolean; // Auto-play vocabulary audio when opening the Reading tab in lessons
  vocabularyAudioVoice: VocabularyAudioVoicePreference;
  offlineVocabularyAudioEnabled: boolean; // Pre-download vocabulary pronunciation audio for offline playback
  autoSwitchKeyboard: boolean; // Auto-switch to Japanese keyboard for Japanese answer entry
  voiceReviewAnswersEnabled: boolean; // Enable speech recognition for review answers
  reviewIncorrectKeyboardShortcuts: ReviewIncorrectKeyboardShortcutSettings; // Shortcuts used while paused on incorrect answers
  reviewCorrectKeyboardShortcuts: ReviewCorrectKeyboardShortcutSettings; // Shortcuts used while paused on correct answers
  showAnswerStopSubjectDetails: boolean; // Show subject details inline while paused after an answer
  showReviewItemLevelAndSrsStage: boolean; // Show subject level and current SRS stage during reviews
  showVocabContextSentencesInReviews: boolean; // Show the on-demand context sentence hint on vocabulary review questions
  reviewAnimatePreviousQuestion: boolean; // Animate the previous answered card from center to top-left during reviews
  hapticFeedbackEnabled: boolean; // Enable haptic feedback throughout the app
  advancedNoteEditorEnabled: boolean; // Enable formatting and subject links for plain study notes
  noteLinkIncludeCharacters: boolean; // Append subject characters when linking selected note text

  // UI settings
  appTextSizeScale: number;
  srsProgressionCardDisplayMode: SrsProgressionCardDisplayMode;
  radicalColor: string;
  kanjiColor: string;
  vocabularyColor: string;
  forecastShowSubjectColors: boolean;
  showPitchAccent: boolean;
  showVocabularyFrequency: boolean;
  showJLPTLevel: boolean;
  showPatternsOfUse: boolean;
  showSimilarVocabulary: boolean;
  showSingleKanjiVocabularySimilarKanji: boolean;
  showMediaContextSentences: boolean;
  showYouGlishContext: boolean;
  hideContextSentenceTranslations: boolean;
  hideContextSentenceTranslationsCompletely: boolean;
  showContextSentenceSpeedControl: boolean;
  showMnemonicIllustrations: boolean; // Show radical mnemonic illustrations in subject details and lessons
  showInlineRadicalReminders: boolean; // Expand radical mnemonics inline from kanji details
  showKanjiEtymology: boolean; // Show kanji etymology in subject details and lessons
  showSubjectHistory: boolean;
  showMatchingKanjiAndRadicals: boolean;
  kanjiReadingTextToSpeechEnabled: boolean; // Make kanji reading chips speak their Japanese pronunciation
  myAnimeListUsername: string | null;
  aniListUsername: string | null;
  immersionKitAnimes: string[] | null;

  // Notification settings
  showBadgeNotifications: boolean;
  enableReviewNotifications: boolean;
  dailyReviewReminderEnabled: boolean;
  dailyReviewReminderHour: number;
  dailyReviewReminderMinute: number;
  dailyLessonReminderEnabled: boolean;
  dailyLessonReminderMinimum: number;
  dailyLessonReminderIncludeWeekends: boolean;

  // User Profile settings
  gravatarEmail: string | null;

  // New features
  vocabTooltipEnabled: boolean;
  jitaiEnabled: boolean;
  jitaiCycleAllFonts: boolean;
  jitaiMatchContextSentenceFont: boolean;
  jitaiSelectedFontIds: string[]; // Font IDs to include in Jitai randomization
  showStrokeOrder: boolean;
  disableAutoProgressOnWrong: boolean;
  disableAutoProgressOnCloseAnswer: boolean;
  disableAutoProgressOnCorrect: boolean;
  acceptUserSynonymsAsAnswers: boolean;
  showAddSynonymButton: boolean;
  acceptAnyKanjiOnyomiReading: boolean;
  showOnyomiInKatakana: boolean;
  groupKanjiVocabularyExamplesByReading: boolean;
  backToBackQuestions: boolean;
  strokeLeniency: number; // 0.8 = very strict, 1.2 = strict, 1.8 = lenient, 2.5 = very lenient
  visuallySimilarKanjiSource: "wanikani" | "niai"; // Source for visually similar kanji data

  // Listening practice settings
  listeningAutoPlayAudio: boolean; // Auto-play audio when moving between questions

  // Reading settings
  newsSourcePreference: NewsSourcePreference;
  newsDefaultStudyMode: StudyModePreference;
  hideNewsFuriganaByDefault: boolean;
  hideVocabularyTooltipMeanings: boolean;
  hideVocabularyTooltipReadings: boolean;

  // Songs settings
  songsMusicSource: "spotify" | "apple";
  songsPlaybackSource: SongsPlaybackSource;
  songsLyricsDefaultStudyMode: SongLyricsStudyModePreference;
  songsLyricsLineTranslationsEnabled: boolean;
  appleMusicAuthStatus:
    | "authorized"
    | "denied"
    | "notDetermined"
    | "restricted"
    | "unknown";
  spotifyAuthStatus: SpotifyAuthStatus;
  spotifyDisplayName: string | null;
  spotifyClientId: string;

  // Patch notes tracking
  lastSeenPatchNotesVersion: string | null;
  bunproSurveyCompleted: boolean;

  // Tab customization
  // Default: ['home', 'progress', 'bunpro', 'news', 'songs'] - items and analytics are accessed from progress tab
  // Tab limits are enforced by device/OS in tab settings and layout.
  customTabOrder: CustomTabId[];

  // Home screen customization
  homeWidgetOrder: HomeWidgetId[];
  homeStudyPacePlannerEnabled: boolean;
  homeExtraStudyModeOrder: ExtraStudyModeId[];
  homeExtraStudyHiddenModeIds: ExtraStudyModeId[];
  homeRecentLessonsWindow: RecentLessonsWindow;
  homeSrsBreakdownDisplayMode: HomeSrsBreakdownDisplayMode;

  // Widget customization
  widgetContentMode: WidgetContentMode;
  widgetStreakGradient: WidgetStreakGradientPreset;
  widgetBackgroundRefreshEnabled: boolean;
  widgetCardsFollowTheme: boolean;
  widgetLessonCardFollowTheme: boolean;
  widgetReviewCardFollowTheme: boolean;
  widgetStreakCardFollowTheme: boolean;
  widgetSrsBreakdownGroupStages: boolean;
  widgetSrsBreakdownGraphGroupStages: boolean;
  widgetSrsBreakdownDetailsGroupStages: boolean;
  widgetLessonCardGradientStart: string;
  widgetLessonCardGradientEnd: string;
  widgetReviewCardGradientStart: string;
  widgetReviewCardGradientEnd: string;
  widgetStreakCardGradientStart: string;
  widgetStreakCardGradientMiddle: string;
  widgetStreakCardGradientEnd: string;
  widgetReviewHeatmapLevel1Color: string;
  widgetReviewHeatmapLevel2Color: string;
  widgetReviewHeatmapLevel3Color: string;
  widgetReviewHeatmapLevel4Color: string;
  widgetLevelTimingFastColor: string;
  widgetLevelTimingAverageColor: string;
  widgetLevelTimingSlowColor: string;
  widgetLevelTimingCurrentColor: string;
  widgetLevelTimingResetColor: string;
  widgetReviewStatsExcellentColor: string;
  widgetReviewStatsGoodColor: string;
  widgetReviewStatsWarningColor: string;
  widgetReviewStatsPoorColor: string;
  widgetReviewStatsBadColor: string;
  widgetReviewStatsMeaningAccentColor: string;
  widgetReviewStatsReadingAccentColor: string;
  widgetReviewStatsTotalAccentColor: string;

  // Update functions
  setLessonBatchSize: (size: number) => void;
  setDailyLessonLimit: (limit: number) => void;
  setApprenticeLessonThreshold: (threshold: number) => void;
  setGuruLessonThreshold: (threshold: number) => void;
  setLessonPickerViewMode: (mode: LessonPickerViewMode) => void;
  setLessonPickerHighestLevelFirst: (enabled: boolean) => void;
  setSinglePageLessonView: (enabled: boolean) => void;
  setLimitLessonCardSwipes: (enabled: boolean) => void;
  setLessonSearchButtonEnabled: (enabled: boolean) => void;
  setShowLessonVocabularyUnlockCounts: (enabled: boolean) => void;
  setSkipCustomLessonQuiz: (enabled: boolean) => void;
  setExcludeKanaVocabularyFromLessons: (enabled: boolean) => void;
  setReviewBatchSizeEnabled: (enabled: boolean) => void;
  setReviewBatchSize: (size: number) => void;
  setReviewPresetsEnabled: (enabled: boolean) => void;
  setReviewPresets: (presets: ReviewPreset[]) => void;
  setLearningPages: (pages: LearningPage[]) => void;
  setActiveLearningPageId: (id: string | null) => void;
  setReviewWrapUpTargetSubjects: (target: number) => void;
  setHideReviewWrapUpButton: (hidden: boolean) => void;
  setReviewAnswerRevealScale: (scale: number) => void;
  setReviewCorrectionButtonScale: (scale: number) => void;
  setAllowMarkingCorrectAnswersWrong: (enabled: boolean) => void;
  setReviewSearchButtonEnabled: (enabled: boolean) => void;
  setReviewLeftHandedMode: (enabled: boolean) => void;
  setBunproHideFurigana: (hidden: boolean) => void;
  setBunproHideExampleTranslations: (hidden: boolean) => void;
  setShowDetailsOnWrongAnswer: (enabled: boolean) => void;
  setAnswerFeedbackSoundEnabled: (enabled: boolean) => void;
  setReviewKeyboardShortcutsEnabled: (enabled: boolean) => void;
  setBunproStudyShortcuts: (shortcuts: StudyShortcuts) => void;
  setReviewCharacterFontScale: (scale: number) => void;
  setReviewAutoShrinkPrompt: (enabled: boolean) => void;
  setReviewPromptTextColor: (color: string) => void;
  setBunproReviewPromptTextColor: (color: string) => void;
  setReviewInputFontScale: (scale: number) => void;
  setBackToBackImmediateRetryIncorrect: (enabled: boolean) => void;
  setAllowSkippingReviews: (enabled: boolean) => void;
  setMeaningFirst: (meaningFirst: boolean) => void;
  setReviewQuestionOrderEnabled: (enabled: boolean) => void;
  setSkipKanjiReadings: (skip: boolean) => void;
  setMinimizeReviewPenalty: (minimize: boolean) => void;
  setReviewMultipleChoiceEnabled: (enabled: boolean) => void;
  setRequireTypingBeforeBurn: (enabled: boolean) => void;
  setAnkiDroidExportEnabled: (enabled: boolean) => void;
  setAnkiCardMode: (ankiMode: boolean) => void;
  setAnkiGroupQuestions: (group: boolean) => void;
  setAnkiUndoEnabled: (enabled: boolean) => void;
  setAnkiAskIncorrectPart: (enabled: boolean) => void;
  setAnkiCardModeScope: (scope: "both" | "meaning" | "reading") => void;
  setAnkiHideAnswerCompletely: (hide: boolean) => void;
  setAnkiShowOtherAcceptedAnswersAndUserSynonyms: (show: boolean) => void;
  setAnkiReadingAbovePrompt: (value: boolean) => void;
  setReviewConvertOnSubmit: (value: boolean) => void;
  setAnkiKeyboardShortcuts: (value: boolean) => void;
  setCustomStudyHideMeanings: (value: boolean) => void;
  setCustomStudyListOrder: (value: "level" | "addedDesc" | "addedAsc") => void;
  setCriticalAccuracyThreshold: (value: number) => void;
  setJlptSystemVoice: (value: string | null) => void;
  setJlptSentencePauseMs: (value: number) => void;
  setAnkiShowKanjiComposition: (show: boolean) => void;
  setAnkiShowWaniKaniGrammarTags: (show: boolean) => void;
  setAnkiShowPitchAccentNumbers: (show: boolean) => void;
  setAnkiShowPitchAccentGraph: (show: boolean) => void;
  setAnkiButtonlessMode: (enabled: boolean) => void;
  setAnkiShowReplayAudioButton: (show: boolean) => void;
  setReviewOrder: (order: ReviewOrderSetting) => void;
  setCustomReviewOrder: (order: ReviewOrderSetting) => void;
  setReviewTypeOrderEnabled: (enabled: boolean) => void;
  setReviewTypeOrder: (order: ReviewTypeOrderSetting[]) => void;
  setLessonOrder: (order: LessonOrderSetting) => void;
  setLessonTypeOrderEnabled: (enabled: boolean) => void;
  setLessonTypeOrder: (order: LessonTypeOrderSetting[]) => void;
  setInterleaveLessonTypesEnabled: (enabled: boolean) => void;
  setMinimumRadicalKanjiPerBatchEnabled: (enabled: boolean) => void;
  setPrioritizeCriticalItems: (prioritize: boolean) => void;
  setAutoplayVocabularyAudio: (autoplay: boolean) => void;
  setAutoplayLessonReadingAudio: (autoplay: boolean) => void;
  setVocabularyAudioVoice: (voice: VocabularyAudioVoicePreference) => void;
  setOfflineVocabularyAudioEnabled: (enabled: boolean) => void;
  setAutoSwitchKeyboard: (enabled: boolean) => void;
  setVoiceReviewAnswersEnabled: (enabled: boolean) => void;
  setHapticFeedbackEnabled: (enabled: boolean) => void;
  setAdvancedNoteEditorEnabled: (enabled: boolean) => void;
  setNoteLinkIncludeCharacters: (enabled: boolean) => void;
  setReviewIncorrectKeyboardShortcuts: (
    shortcuts: Partial<ReviewIncorrectKeyboardShortcutSettings>,
  ) => void;
  setReviewCorrectKeyboardShortcuts: (
    shortcuts: Partial<ReviewCorrectKeyboardShortcutSettings>,
  ) => void;
  setShowAnswerStopSubjectDetails: (show: boolean) => void;
  setShowReviewItemLevelAndSrsStage: (show: boolean) => void;
  setShowVocabContextSentencesInReviews: (show: boolean) => void;
  setReviewAnimatePreviousQuestion: (enabled: boolean) => void;
  setSrsProgressionCardDisplayMode: (
    mode: SrsProgressionCardDisplayMode
  ) => void;
  setAppTextSizeScale: (scale: number) => void;
  setRadicalColor: (color: string) => void;
  setKanjiColor: (color: string) => void;
  setVocabularyColor: (color: string) => void;
  setForecastShowSubjectColors: (show: boolean) => void;
  setShowPitchAccent: (show: boolean) => void;
  setShowVocabularyFrequency: (show: boolean) => void;
  setShowJLPTLevel: (show: boolean) => void;
  setShowPatternsOfUse: (show: boolean) => void;
  setShowSimilarVocabulary: (show: boolean) => void;
  setShowSingleKanjiVocabularySimilarKanji: (show: boolean) => void;
  setShowMediaContextSentences: (show: boolean) => void;
  setShowYouGlishContext: (show: boolean) => void;
  setHideContextSentenceTranslations: (hide: boolean) => void;
  setHideContextSentenceTranslationsCompletely: (hide: boolean) => void;
  setShowContextSentenceSpeedControl: (show: boolean) => void;
  setShowMnemonicIllustrations: (show: boolean) => void;
  setShowInlineRadicalReminders: (show: boolean) => void;
  setShowKanjiEtymology: (show: boolean) => void;
  setShowSubjectHistory: (show: boolean) => void;
  setShowMatchingKanjiAndRadicals: (show: boolean) => void;
  setKanjiReadingTextToSpeechEnabled: (enabled: boolean) => void;
  setMyAnimeListUsername: (username: string | null) => void;
  setAniListUsername: (username: string | null) => void;
  setImmersionKitAnimes: (animes: string[] | null) => void;
  setShowBadgeNotifications: (show: boolean) => void;
  setEnableReviewNotifications: (enable: boolean) => void;
  setDailyReviewReminderEnabled: (enable: boolean) => void;
  setDailyReviewReminderHour: (hour: number) => void;
  setDailyReviewReminderMinute: (minute: number) => void;
  setDailyLessonReminderEnabled: (enable: boolean) => void;
  setDailyLessonReminderMinimum: (minimum: number) => void;
  setDailyLessonReminderIncludeWeekends: (include: boolean) => void;
  setGravatarEmail: (email: string | null) => void;
  setVocabTooltipEnabled: (enabled: boolean) => void;
  setJitaiEnabled: (enabled: boolean) => void;
  setJitaiCycleAllFonts: (enabled: boolean) => void;
  setJitaiMatchContextSentenceFont: (enabled: boolean) => void;
  setJitaiSelectedFontIds: (fontIds: string[]) => void;
  setShowStrokeOrder: (show: boolean) => void;
  setDisableAutoProgressOnWrong: (disable: boolean) => void;
  setDisableAutoProgressOnCloseAnswer: (disable: boolean) => void;
  setDisableAutoProgressOnCorrect: (disable: boolean) => void;
  setAcceptUserSynonymsAsAnswers: (accept: boolean) => void;
  setShowAddSynonymButton: (show: boolean) => void;
  setAcceptAnyKanjiOnyomiReading: (accept: boolean) => void;
  setShowOnyomiInKatakana: (show: boolean) => void;
  setGroupKanjiVocabularyExamplesByReading: (group: boolean) => void;
  setBackToBackQuestions: (enabled: boolean) => void;
  setStrokeLeniency: (leniency: number) => void;
  setVisuallySimilarKanjiSource: (source: "wanikani" | "niai") => void;
  setListeningAutoPlayAudio: (autoplay: boolean) => void;
  setNewsSourcePreference: (source: NewsSourcePreference) => void;
  setNewsDefaultStudyMode: (mode: StudyModePreference) => void;
  setHideNewsFuriganaByDefault: (hide: boolean) => void;
  setHideVocabularyTooltipMeanings: (hide: boolean) => void;
  setHideVocabularyTooltipReadings: (hide: boolean) => void;
  setSongsMusicSource: (source: "spotify" | "apple") => void;
  setSongsPlaybackSource: (source: SongsPlaybackSource) => void;
  setSongsLyricsDefaultStudyMode: (mode: SongLyricsStudyModePreference) => void;
  setSongsLyricsLineTranslationsEnabled: (enabled: boolean) => void;
  setAppleMusicAuthStatus: (
    status:
      | "authorized"
      | "denied"
      | "notDetermined"
      | "restricted"
      | "unknown"
  ) => void;
  setSpotifyAuthStatus: (status: SpotifyAuthStatus) => void;
  setSpotifyDisplayName: (displayName: string | null) => void;
  setSpotifyClientId: (clientId: string) => void;
  setLastSeenPatchNotesVersion: (version: string | null) => void;
  setBunproSurveyCompleted: (completed: boolean) => void;
  setCustomTabOrder: (tabs: CustomTabId[]) => void;
  setHomeWidgetOrder: (widgets: HomeWidgetId[]) => void;
  setHomeStudyPacePlannerEnabled: (enabled: boolean) => void;
  addHomeWidget: (widget: HomeWidgetId) => void;
  removeHomeWidget: (widget: HomeWidgetId) => void;
  resetHomeWidgetOrder: () => void;
  setHomeExtraStudyModeOrder: (modes: ExtraStudyModeId[]) => void;
  addHomeExtraStudyMode: (mode: ExtraStudyModeId) => void;
  removeHomeExtraStudyMode: (mode: ExtraStudyModeId) => void;
  resetHomeExtraStudyModeOrder: () => void;
  setHomeRecentLessonsWindow: (window: RecentLessonsWindow) => void;
  setHomeSrsBreakdownDisplayMode: (
    mode: HomeSrsBreakdownDisplayMode
  ) => void;
  setWidgetContentMode: (mode: WidgetContentMode) => void;
  setWidgetStreakGradient: (preset: WidgetStreakGradientPreset) => void;
  setWidgetBackgroundRefreshEnabled: (enabled: boolean) => void;
  setWidgetCardsFollowTheme: (follow: boolean) => void;
  setWidgetLessonCardFollowTheme: (follow: boolean) => void;
  setWidgetReviewCardFollowTheme: (follow: boolean) => void;
  setWidgetStreakCardFollowTheme: (follow: boolean) => void;
  setWidgetSrsBreakdownGroupStages: (grouped: boolean) => void;
  setWidgetSrsBreakdownGraphGroupStages: (grouped: boolean) => void;
  setWidgetSrsBreakdownDetailsGroupStages: (grouped: boolean) => void;
  setWidgetCardStyleColor: (
    key: WidgetCardStyleColorKey,
    color: string
  ) => void;
  setAnalyticsWidgetStyleColor: (
    key: AnalyticsWidgetStyleColorKey,
    color: string
  ) => void;
};

// Create settings store with persistence
export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      // Default settings
      lessonBatchSize: 5,
      dailyLessonLimit: 0, // 0 means no daily limit
      apprenticeLessonThreshold: 0, // 0 means no Apprentice threshold
      guruLessonThreshold: 0, // 0 means no Guru threshold
      lessonPickerViewMode: "cards", // Default to card grid selection in lesson picker
      lessonPickerHighestLevelFirst: false,
      singlePageLessonView: false, // Default to tab-based view
      limitLessonCardSwipes: false,
      lessonSearchButtonEnabled: false,
      showLessonVocabularyUnlockCounts: false,
      skipCustomLessonQuiz: false, // Default to false - keep custom lesson review quiz enabled
      honorReviewExclusions: true,
      setHonorReviewExclusions: (enabled) => set({ honorReviewExclusions: enabled }),
      excludeKanaVocabularyFromLessons: false, // Default to disabled so kana vocabulary stays in lessons
      reviewBatchSizeEnabled: false, // Disabled by default - all reviews loaded
      reviewBatchSize: 50, // Default batch size when enabled
      reviewPresetsEnabled: false,
      reviewPresets: [],
      learningPages: [],
      activeLearningPageId: null,
      reviewWrapUpTargetSubjects: 10, // Default to wrap up after 10 subjects
      reviewSearchButtonEnabled: false, // Default to disabled - keep review header focused unless enabled
      hideReviewWrapUpButton: false,
      reviewAnswerRevealScale: DEFAULT_REVIEW_PAUSED_UI_SCALE,
      reviewCorrectionButtonScale: DEFAULT_REVIEW_PAUSED_UI_SCALE,
      allowMarkingCorrectAnswersWrong: false,
      reviewLeftHandedMode: false,
      bunproHideFurigana: false,
      bunproHideExampleTranslations: false,
      showDetailsOnWrongAnswer: false,
      answerFeedbackSoundEnabled: false,
      reviewKeyboardShortcutsEnabled: true,
      bunproStudyShortcuts: { ...DEFAULT_STUDY_SHORTCUTS },
      reviewCharacterFontScale: DEFAULT_REVIEW_CHARACTER_FONT_SCALE, // Default to the current prompt size
      reviewAutoShrinkPrompt: false,
      reviewPromptTextColor: "",
      bunproReviewPromptTextColor: "",
      reviewInputFontScale: DEFAULT_REVIEW_INPUT_FONT_SCALE, // Default to the current answer input size
      backToBackImmediateRetryIncorrect: false, // Default to disabled - keep delayed boundary-safe requeue
      allowSkippingReviews: false, // Default to disabled to match standard WaniKani review flow
      meaningFirst: true,
      reviewQuestionOrderEnabled: false, // Default to disabled - keep legacy random/back-to-back behavior
      skipKanjiReadings: false,
      minimizeReviewPenalty: true,
      reviewMultipleChoiceEnabled: false,
      requireTypingBeforeBurn: false,
      ankiDroidExportEnabled: false,
      ankiCardMode: false, // Default to disabled (traditional WaniKani mode)
      ankiGroupQuestions: false, // Default to disabled (show questions separately)
      ankiUndoEnabled: false,
      ankiAskIncorrectPart: false, // Wrong grades both grouped answers unless the chooser is enabled
      ankiCardModeScope: "both", // Default to Anki behavior for both meaning and reading
      ankiHideAnswerCompletely: false, // Default to false - keep blurred reveal style
      ankiShowOtherAcceptedAnswersAndUserSynonyms: false, // Default to false - only show primary answer on Anki cards
      ankiReadingAbovePrompt: false,
      reviewConvertOnSubmit: false,
      ankiKeyboardShortcuts: true,
      customStudyHideMeanings: false,
      customStudyListOrder: "level",
      criticalAccuracyThreshold: 75,
      jlptSystemVoice: null,
      jlptSentencePauseMs: 0,
      ankiShowKanjiComposition: false, // Show vocabulary component kanji only when enabled
      ankiShowWaniKaniGrammarTags: false, // Default to false - keep Anki cards free of grammar metadata
      ankiShowPitchAccentNumbers: false, // Default to false - keep compact pitch notation opt-in
      ankiShowPitchAccentGraph: false, // Default to false - graph stays opt-in on compact Anki reveals
      ankiButtonlessMode: false, // Default to false - show standard Anki self-grade buttons
      ankiShowReplayAudioButton: false, // Default to false - keep reveal actions focused on grading
      reviewOrder: DEFAULT_REVIEW_ORDER,
      customReviewOrder: DEFAULT_CUSTOM_REVIEW_ORDER,
      reviewTypeOrderEnabled: false, // Default to disabled - no forced type grouping
      reviewTypeOrder: [...DEFAULT_REVIEW_TYPE_ORDER], // Radical -> Kanji -> Vocabulary
      lessonOrder: DEFAULT_LESSON_ORDER,
      lessonTypeOrderEnabled: false, // Default to disabled - no forced type grouping
      lessonTypeOrder: [...DEFAULT_LESSON_TYPE_ORDER], // Radical -> Kanji -> Vocabulary
      interleaveLessonTypesEnabled: false, // Default to disabled - preserve legacy ordering unless user opts in
      minimumRadicalKanjiPerBatchEnabled: false, // Default to disabled - preserve legacy batch composition
      prioritizeCriticalItems: false, // Default to disabled (traditional SRS ordering)
      autoplayVocabularyAudio: false, // Default to disabled (no automatic audio playback)
      autoplayLessonReadingAudio: false, // Default to disabled for lesson reading tab navigation
      vocabularyAudioVoice: "female", // Default to female voice (Kyoko)
      offlineVocabularyAudioEnabled: false, // Default to disabled to avoid unexpected background downloads
      autoSwitchKeyboard: false, // Default to disabled (use wanakana romaji-to-kana conversion)
      voiceReviewAnswersEnabled: false, // Default to disabled (manual typing)
      hapticFeedbackEnabled: true, // Default to enabled for tactile feedback
      advancedNoteEditorEnabled: false,
      noteLinkIncludeCharacters: false,
      reviewIncorrectKeyboardShortcuts: {
        ...DEFAULT_REVIEW_INCORRECT_KEYBOARD_SHORTCUTS,
      },
      reviewCorrectKeyboardShortcuts: {
        ...DEFAULT_REVIEW_CORRECT_KEYBOARD_SHORTCUTS,
      },
      showAnswerStopSubjectDetails: false, // Default to existing compact pause card behavior
      showReviewItemLevelAndSrsStage: false, // Default to false - keep review prompt minimal
      showVocabContextSentencesInReviews: false, // Default to false - no context sentence hint during reviews
      reviewAnimatePreviousQuestion: true, // Default to true - keep center-to-corner animation for the previous answered card
      appTextSizeScale: DEFAULT_APP_TEXT_SIZE_SCALE, // Default to the platform's normal text size
      srsProgressionCardDisplayMode: "normal",
      radicalColor: "#3c9bff",
      kanjiColor: "#fa1f62",
      vocabularyColor: "#9c38d9",
      forecastShowSubjectColors: false, // Default to disabled (traditional single color)
      showPitchAccent: false, // Default to disabled (optional pronunciation visualization)
      showVocabularyFrequency: false, // Jiten requests stay off until the user opts in
      showJLPTLevel: false, // Optional JLPT classification in details and lessons
      showPatternsOfUse: false, // Default to disabled (optional collocation/pattern examples)
      showSimilarVocabulary: false, // Default to disabled (optional similar reading/meaning lookup)
      showSingleKanjiVocabularySimilarKanji: false, // Default to disabled (optional similar kanji for one-kanji vocabulary)
      showMediaContextSentences: true, // Default to enabled (show media context sentences)
      showYouGlishContext: false,
      hideContextSentenceTranslations: false, // Default to disabled (show translations immediately)
      hideContextSentenceTranslationsCompletely: false, // Default to keeping translations available
      showContextSentenceSpeedControl: false, // Default to disabled (hide per-sentence speed controls)
      showMnemonicIllustrations: true, // Default to enabled (show radical mnemonic illustrations)
      showInlineRadicalReminders: false, // Default to disabled (open full radical details instead)
      showKanjiEtymology: false, // Default to disabled so etymology stays opt-in
      showSubjectHistory: false,
      showMatchingKanjiAndRadicals: true,
      kanjiReadingTextToSpeechEnabled: false, // Default to disabled so reading chips remain non-interactive
      myAnimeListUsername: null, // No MyAnimeList user configured by default
      aniListUsername: null, // No AniList user configured by default
      showBadgeNotifications: true, // Default to enabled
      enableReviewNotifications: false, // Default to disabled (requires user consent)
      dailyReviewReminderEnabled: false, // Default to disabled
      dailyReviewReminderHour: 20, // Default reminder time: 20:00 local time
      dailyReviewReminderMinute: 0,
      dailyLessonReminderEnabled: false, // Default to disabled
      dailyLessonReminderMinimum: 5, // Default lesson goal for reminders
      dailyLessonReminderIncludeWeekends: true, // Preserve daily reminders on weekends unless the user opts out
      gravatarEmail: null,

      vocabTooltipEnabled: true, // Default to true
      jitaiEnabled: false, // Default to false
      jitaiCycleAllFonts: false, // Preserve the initial/default font toggle unless enabled
      jitaiMatchContextSentenceFont: false,
      jitaiSelectedFontIds: [
        "source-han-sans",
        "zen-kurenaido",
        "reggae-one",
        "yuji-syuku",
        "hachi-maru-pop",
      ], // Default to bundled fonts only
      showStrokeOrder: true, // Default to true - show stroke order animation for kanji
      disableAutoProgressOnWrong: true, // Default to true - pause on wrong answer
      disableAutoProgressOnCloseAnswer: false, // Default to false - auto-accept close meaning answers
      disableAutoProgressOnCorrect: false, // Default to false - auto-progress on correct answer
      acceptUserSynonymsAsAnswers: true,
      showAddSynonymButton: true, // Default to true - preserve the existing paused-wrong synonym action
      acceptAnyKanjiOnyomiReading: false, // Default to false - require primary reading for kanji unless enabled
      showOnyomiInKatakana: false, // Default to false - show on'yomi readings in katakana (Katakana Madness)
      groupKanjiVocabularyExamplesByReading: true, // Default to categorized On/Kun examples
      backToBackQuestions: false, // Default to false - show meaning and reading questions back-to-back
      strokeLeniency: 1.5, // Default to 1.5 (lenient) - higher values are more forgiving
      visuallySimilarKanjiSource: "wanikani", // Default to WaniKani's built-in similar kanji

      listeningAutoPlayAudio: true, // Default to true - auto-play audio when moving between questions
      newsSourcePreference: "easy", // Keep the existing beginner-friendly feed until users opt in
      newsDefaultStudyMode: "none", // Default to the rendered article view
      hideNewsFuriganaByDefault: false, // Preserve the existing behavior of showing article furigana
      hideVocabularyTooltipMeanings: false, // Default to showing tooltip meanings immediately
      hideVocabularyTooltipReadings: false, // Default to showing tooltip readings immediately
      songsMusicSource: "spotify", // Default to Spotify for backwards compatibility
      songsPlaybackSource: "youtube", // Default to existing YouTube player behavior
      songsLyricsDefaultStudyMode: "wk", // Default to WK chips for inline lyrics analysis
      songsLyricsLineTranslationsEnabled: false, // Default to hidden machine translations
      appleMusicAuthStatus: "notDetermined",
      spotifyAuthStatus: "notConfigured",
      spotifyDisplayName: null,
      spotifyClientId: "",

      immersionKitAnimes: null, // Custom list of selected animes for Immersion Kit

      lastSeenPatchNotesVersion: null, // Track which patch notes version user has seen
      bunproSurveyCompleted: false, // Keep Bunpro survey visible until the user submits it

      customTabOrder: [...DEFAULT_CUSTOM_TAB_ORDER], // Default tab order
      homeWidgetOrder: [...DEFAULT_HOME_WIDGET_ORDER],
      homeStudyPacePlannerEnabled: false,
      homeExtraStudyModeOrder: [...DEFAULT_HOME_EXTRA_STUDY_MODE_ORDER],
      homeExtraStudyHiddenModeIds: [],
      homeRecentLessonsWindow: "apprentice",
      homeSrsBreakdownDisplayMode: "combined",
      widgetContentMode: "reviews",
      widgetStreakGradient: "sunset",
      widgetBackgroundRefreshEnabled: true,
      widgetCardsFollowTheme: true,
      widgetLessonCardFollowTheme: true,
      widgetReviewCardFollowTheme: true,
      widgetStreakCardFollowTheme: true,
      widgetSrsBreakdownGroupStages: false,
      widgetSrsBreakdownGraphGroupStages: false,
      widgetSrsBreakdownDetailsGroupStages: false,
      widgetLessonCardGradientStart:
        DEFAULT_WIDGET_CARD_STYLE_COLORS.widgetLessonCardGradientStart,
      widgetLessonCardGradientEnd:
        DEFAULT_WIDGET_CARD_STYLE_COLORS.widgetLessonCardGradientEnd,
      widgetReviewCardGradientStart:
        DEFAULT_WIDGET_CARD_STYLE_COLORS.widgetReviewCardGradientStart,
      widgetReviewCardGradientEnd:
        DEFAULT_WIDGET_CARD_STYLE_COLORS.widgetReviewCardGradientEnd,
      widgetStreakCardGradientStart:
        DEFAULT_WIDGET_CARD_STYLE_COLORS.widgetStreakCardGradientStart,
      widgetStreakCardGradientMiddle:
        DEFAULT_WIDGET_CARD_STYLE_COLORS.widgetStreakCardGradientMiddle,
      widgetStreakCardGradientEnd:
        DEFAULT_WIDGET_CARD_STYLE_COLORS.widgetStreakCardGradientEnd,
      widgetReviewHeatmapLevel1Color:
        DEFAULT_ANALYTICS_WIDGET_STYLE_COLORS.widgetReviewHeatmapLevel1Color,
      widgetReviewHeatmapLevel2Color:
        DEFAULT_ANALYTICS_WIDGET_STYLE_COLORS.widgetReviewHeatmapLevel2Color,
      widgetReviewHeatmapLevel3Color:
        DEFAULT_ANALYTICS_WIDGET_STYLE_COLORS.widgetReviewHeatmapLevel3Color,
      widgetReviewHeatmapLevel4Color:
        DEFAULT_ANALYTICS_WIDGET_STYLE_COLORS.widgetReviewHeatmapLevel4Color,
      widgetLevelTimingFastColor:
        DEFAULT_ANALYTICS_WIDGET_STYLE_COLORS.widgetLevelTimingFastColor,
      widgetLevelTimingAverageColor:
        DEFAULT_ANALYTICS_WIDGET_STYLE_COLORS.widgetLevelTimingAverageColor,
      widgetLevelTimingSlowColor:
        DEFAULT_ANALYTICS_WIDGET_STYLE_COLORS.widgetLevelTimingSlowColor,
      widgetLevelTimingCurrentColor:
        DEFAULT_ANALYTICS_WIDGET_STYLE_COLORS.widgetLevelTimingCurrentColor,
      widgetLevelTimingResetColor:
        DEFAULT_ANALYTICS_WIDGET_STYLE_COLORS.widgetLevelTimingResetColor,
      widgetReviewStatsExcellentColor:
        DEFAULT_ANALYTICS_WIDGET_STYLE_COLORS.widgetReviewStatsExcellentColor,
      widgetReviewStatsGoodColor:
        DEFAULT_ANALYTICS_WIDGET_STYLE_COLORS.widgetReviewStatsGoodColor,
      widgetReviewStatsWarningColor:
        DEFAULT_ANALYTICS_WIDGET_STYLE_COLORS.widgetReviewStatsWarningColor,
      widgetReviewStatsPoorColor:
        DEFAULT_ANALYTICS_WIDGET_STYLE_COLORS.widgetReviewStatsPoorColor,
      widgetReviewStatsBadColor:
        DEFAULT_ANALYTICS_WIDGET_STYLE_COLORS.widgetReviewStatsBadColor,
      widgetReviewStatsMeaningAccentColor:
        DEFAULT_ANALYTICS_WIDGET_STYLE_COLORS.widgetReviewStatsMeaningAccentColor,
      widgetReviewStatsReadingAccentColor:
        DEFAULT_ANALYTICS_WIDGET_STYLE_COLORS.widgetReviewStatsReadingAccentColor,
      widgetReviewStatsTotalAccentColor:
        DEFAULT_ANALYTICS_WIDGET_STYLE_COLORS.widgetReviewStatsTotalAccentColor,

      // Update functions
      setLessonBatchSize: (size) => set({ lessonBatchSize: size }),
      setDailyLessonLimit: (limit) => set({ dailyLessonLimit: limit }),
      setApprenticeLessonThreshold: (threshold) =>
        set({
          apprenticeLessonThreshold: normalizeLessonSrsThreshold(threshold),
        }),
      setGuruLessonThreshold: (threshold) =>
        set({ guruLessonThreshold: normalizeLessonSrsThreshold(threshold) }),
      setLessonPickerViewMode: (mode) =>
        set({ lessonPickerViewMode: normalizeLessonPickerViewMode(mode) }),
      setLessonPickerHighestLevelFirst: (enabled) =>
        set({ lessonPickerHighestLevelFirst: enabled }),
      setSinglePageLessonView: (enabled) => set({ singlePageLessonView: enabled }),
      setLimitLessonCardSwipes: (enabled) => set({ limitLessonCardSwipes: enabled }),
      setLessonSearchButtonEnabled: (enabled) =>
        set({ lessonSearchButtonEnabled: enabled }),
      setShowLessonVocabularyUnlockCounts: (enabled) =>
        set({ showLessonVocabularyUnlockCounts: enabled }),
      setSkipCustomLessonQuiz: (enabled) => set({ skipCustomLessonQuiz: enabled }),
      setExcludeKanaVocabularyFromLessons: (enabled) =>
        set({ excludeKanaVocabularyFromLessons: enabled }),
      setReviewBatchSizeEnabled: (enabled) => set({ reviewBatchSizeEnabled: enabled }),
      setReviewBatchSize: (size) => set({ reviewBatchSize: size }),
      setReviewPresetsEnabled: (enabled) => set({ reviewPresetsEnabled: enabled }),
      setReviewPresets: (presets) => set({ reviewPresets: normalizeReviewPresets(presets) }),
      setLearningPages: (pages) => set({ learningPages: normalizeLearningPages(pages) }),
      setActiveLearningPageId: (id) => set({ activeLearningPageId: id }),
      setReviewWrapUpTargetSubjects: (target) =>
        set({
          reviewWrapUpTargetSubjects:
            normalizeReviewWrapUpTargetSubjects(target),
        }),
      setReviewSearchButtonEnabled: (enabled) =>
        set({ reviewSearchButtonEnabled: enabled }),
      setHideReviewWrapUpButton: (hidden) =>
        set({ hideReviewWrapUpButton: hidden }),
      setReviewAnswerRevealScale: (scale) =>
        set({ reviewAnswerRevealScale: normalizeReviewPausedUiScale(scale) }),
      setReviewCorrectionButtonScale: (scale) =>
        set({
          reviewCorrectionButtonScale: normalizeReviewPausedUiScale(scale),
        }),
      setAllowMarkingCorrectAnswersWrong: (enabled) =>
        set({ allowMarkingCorrectAnswersWrong: enabled }),
      setReviewLeftHandedMode: (enabled) => set({ reviewLeftHandedMode: enabled }),
      setBunproHideFurigana: (hidden) => set({ bunproHideFurigana: hidden }),
      setBunproHideExampleTranslations: (hidden) => set({ bunproHideExampleTranslations: hidden }),
      setReviewPromptTextColor: (color) => set({ reviewPromptTextColor: normalizeReviewPromptTextColor(color) }),
      setBunproReviewPromptTextColor: (color) => set({ bunproReviewPromptTextColor: normalizeReviewPromptTextColor(color) }),
      setShowDetailsOnWrongAnswer: (enabled) => set({ showDetailsOnWrongAnswer: enabled }),
      setAnswerFeedbackSoundEnabled: (enabled) => set({ answerFeedbackSoundEnabled: enabled }),
      setReviewKeyboardShortcutsEnabled: (enabled) => set({ reviewKeyboardShortcutsEnabled: enabled }),
      setBunproStudyShortcuts: (shortcuts) => set({ bunproStudyShortcuts: normalizeStudyShortcuts(shortcuts) }),
      setReviewCharacterFontScale: (scale) =>
        set({
          reviewCharacterFontScale: normalizeReviewCharacterFontScale(scale),
        }),
      setReviewAutoShrinkPrompt: (enabled) => set({ reviewAutoShrinkPrompt: enabled }),
      setReviewInputFontScale: (scale) =>
        set({
          reviewInputFontScale: normalizeReviewInputFontScale(scale),
        }),
      setBackToBackImmediateRetryIncorrect: (enabled) =>
        set({ backToBackImmediateRetryIncorrect: enabled }),
      setAllowSkippingReviews: (enabled) => set({ allowSkippingReviews: enabled }),
      setMeaningFirst: (meaningFirst) => set({ meaningFirst }),
      setReviewQuestionOrderEnabled: (enabled) =>
        set({ reviewQuestionOrderEnabled: enabled }),
      setSkipKanjiReadings: (skip) => set({ skipKanjiReadings: skip }),
      setMinimizeReviewPenalty: (minimize) =>
        set({ minimizeReviewPenalty: minimize }),
      setReviewMultipleChoiceEnabled: (enabled) => set({ reviewMultipleChoiceEnabled: enabled }),
      setRequireTypingBeforeBurn: (enabled) => set({ requireTypingBeforeBurn: enabled }),
      setAnkiDroidExportEnabled: (enabled) => set({ ankiDroidExportEnabled: enabled }),
      setAnkiCardMode: (ankiMode) => set({ ankiCardMode: ankiMode }),
      setAnkiGroupQuestions: (group) => set({ ankiGroupQuestions: group }),
      setAnkiUndoEnabled: (enabled) => set({ ankiUndoEnabled: enabled }),
      setAnkiAskIncorrectPart: (enabled) => set({ ankiAskIncorrectPart: enabled }),
      setAnkiCardModeScope: (scope) => set({ ankiCardModeScope: scope }),
      setAnkiHideAnswerCompletely: (hide) =>
        set({ ankiHideAnswerCompletely: hide }),
      setAnkiShowOtherAcceptedAnswersAndUserSynonyms: (show) =>
        set({ ankiShowOtherAcceptedAnswersAndUserSynonyms: show }),
      setAnkiReadingAbovePrompt: (value) => set({ ankiReadingAbovePrompt: value }),
      setReviewConvertOnSubmit: (value) => set({ reviewConvertOnSubmit: value }),
      setAnkiKeyboardShortcuts: (value) => set({ ankiKeyboardShortcuts: value }),
      setCustomStudyHideMeanings: (value) => set({ customStudyHideMeanings: value }),
      setCustomStudyListOrder: (value) => set({ customStudyListOrder: value }),
      setCriticalAccuracyThreshold: (value) => set({ criticalAccuracyThreshold: value }),
      setJlptSystemVoice: (value) => set({ jlptSystemVoice: value }),
      setJlptSentencePauseMs: (value) => set({ jlptSentencePauseMs: value }),
      setAnkiShowKanjiComposition: (show) =>
        set({ ankiShowKanjiComposition: show }),
      setAnkiShowWaniKaniGrammarTags: (show) =>
        set({ ankiShowWaniKaniGrammarTags: show }),
      setAnkiShowPitchAccentNumbers: (show) =>
        set({ ankiShowPitchAccentNumbers: show }),
      setAnkiShowPitchAccentGraph: (show) =>
        set({ ankiShowPitchAccentGraph: show }),
      setAnkiButtonlessMode: (enabled) => set({ ankiButtonlessMode: enabled }),
      setAnkiShowReplayAudioButton: (show) =>
        set({ ankiShowReplayAudioButton: show }),
      setReviewOrder: (reviewOrder) => set({ reviewOrder }),
      setCustomReviewOrder: (customReviewOrder) => set({ customReviewOrder }),
      setReviewTypeOrderEnabled: (reviewTypeOrderEnabled) =>
        set({ reviewTypeOrderEnabled }),
      setReviewTypeOrder: (reviewTypeOrder) => set({ reviewTypeOrder }),
      setLessonOrder: (lessonOrder) => set({ lessonOrder }),
      setLessonTypeOrderEnabled: (lessonTypeOrderEnabled) =>
        set({ lessonTypeOrderEnabled }),
      setLessonTypeOrder: (lessonTypeOrder) => set({ lessonTypeOrder }),
      setInterleaveLessonTypesEnabled: (interleaveLessonTypesEnabled) =>
        set({ interleaveLessonTypesEnabled }),
      setMinimumRadicalKanjiPerBatchEnabled: (
        minimumRadicalKanjiPerBatchEnabled
      ) => set({ minimumRadicalKanjiPerBatchEnabled }),
      setPrioritizeCriticalItems: (prioritize) =>
        set({ prioritizeCriticalItems: prioritize }),
      setAutoplayVocabularyAudio: (autoplay) =>
        set({ autoplayVocabularyAudio: autoplay }),
      setAutoplayLessonReadingAudio: (autoplay) =>
        set({ autoplayLessonReadingAudio: autoplay }),
      setVocabularyAudioVoice: (voice) => set({ vocabularyAudioVoice: voice }),
      setOfflineVocabularyAudioEnabled: (enabled) =>
        set({ offlineVocabularyAudioEnabled: enabled }),
      setAutoSwitchKeyboard: (enabled) => set({ autoSwitchKeyboard: enabled }),
      setVoiceReviewAnswersEnabled: (enabled) =>
        set({ voiceReviewAnswersEnabled: enabled }),
      setHapticFeedbackEnabled: (enabled) =>
        set({ hapticFeedbackEnabled: enabled }),
      setAdvancedNoteEditorEnabled: (enabled) =>
        set({ advancedNoteEditorEnabled: enabled }),
      setNoteLinkIncludeCharacters: (enabled) =>
        set({ noteLinkIncludeCharacters: enabled }),
      setReviewIncorrectKeyboardShortcuts: (shortcuts) =>
        set((state) => ({
          reviewIncorrectKeyboardShortcuts: {
            ...state.reviewIncorrectKeyboardShortcuts,
            ...shortcuts,
          },
        })),
      setReviewCorrectKeyboardShortcuts: (shortcuts) =>
        set((state) => ({
          reviewCorrectKeyboardShortcuts: {
            ...state.reviewCorrectKeyboardShortcuts,
            ...shortcuts,
          },
        })),
      setShowAnswerStopSubjectDetails: (show) =>
        set({ showAnswerStopSubjectDetails: show }),
      setShowReviewItemLevelAndSrsStage: (show) =>
        set({ showReviewItemLevelAndSrsStage: show }),
      setShowVocabContextSentencesInReviews: (show) =>
        set({ showVocabContextSentencesInReviews: show }),
      setReviewAnimatePreviousQuestion: (enabled) =>
        set({ reviewAnimatePreviousQuestion: enabled }),
      setSrsProgressionCardDisplayMode: (mode) =>
        set({
          srsProgressionCardDisplayMode:
            normalizeSrsProgressionCardDisplayMode(mode),
        }),
      setAppTextSizeScale: (scale) =>
        set({ appTextSizeScale: normalizeAppTextSizeScale(scale) }),
      setRadicalColor: (color) => set({ radicalColor: color }),
      setKanjiColor: (color) => set({ kanjiColor: color }),
      setVocabularyColor: (color) => set({ vocabularyColor: color }),
      setForecastShowSubjectColors: (show) =>
        set({ forecastShowSubjectColors: show }),
      setShowPitchAccent: (show) => set({ showPitchAccent: show }),
      setShowVocabularyFrequency: (show) =>
        set({ showVocabularyFrequency: show }),
      setShowJLPTLevel: (show) => set({ showJLPTLevel: show }),
      setShowPatternsOfUse: (show) => set({ showPatternsOfUse: show }),
      setShowSimilarVocabulary: (show) => set({ showSimilarVocabulary: show }),
      setShowSingleKanjiVocabularySimilarKanji: (show) =>
        set({ showSingleKanjiVocabularySimilarKanji: show }),
      setShowMediaContextSentences: (show) =>
        set({ showMediaContextSentences: show }),
      setShowYouGlishContext: (show) => set({ showYouGlishContext: show }),
      setHideContextSentenceTranslations: (hide) =>
        set({ hideContextSentenceTranslations: hide }),
      setHideContextSentenceTranslationsCompletely: (hide) =>
        set({ hideContextSentenceTranslationsCompletely: hide }),
      setShowContextSentenceSpeedControl: (show) =>
        set({ showContextSentenceSpeedControl: show }),
      setShowMnemonicIllustrations: (show) =>
        set({ showMnemonicIllustrations: show }),
      setShowInlineRadicalReminders: (show) =>
        set({ showInlineRadicalReminders: show }),
      setShowKanjiEtymology: (show) => set({ showKanjiEtymology: show }),
      setShowSubjectHistory: (show) => set({ showSubjectHistory: show }),
      setShowMatchingKanjiAndRadicals: (show) => set({ showMatchingKanjiAndRadicals: show }),
      setKanjiReadingTextToSpeechEnabled: (enabled) =>
        set({ kanjiReadingTextToSpeechEnabled: enabled }),
      setMyAnimeListUsername: (username) =>
        set({ myAnimeListUsername: username }),
      setAniListUsername: (username) =>
        set({ aniListUsername: username }),
      setImmersionKitAnimes: (animes) => set({ immersionKitAnimes: animes }),
      setShowBadgeNotifications: (show) =>
        set({ showBadgeNotifications: show }),
      setEnableReviewNotifications: (enable) =>
        set({ enableReviewNotifications: enable }),
      setDailyReviewReminderEnabled: (enable) =>
        set({ dailyReviewReminderEnabled: enable }),
      setDailyReviewReminderHour: (hour) =>
        set({ dailyReviewReminderHour: Math.min(23, Math.max(0, Math.floor(hour))) }),
      setDailyReviewReminderMinute: (minute) =>
        set({ dailyReviewReminderMinute: Math.min(59, Math.max(0, Math.floor(minute))) }),
      setDailyLessonReminderEnabled: (enable) =>
        set({ dailyLessonReminderEnabled: enable }),
      setDailyLessonReminderMinimum: (minimum) =>
        set({
          dailyLessonReminderMinimum: Math.min(
            100,
            Math.max(5, Math.floor(minimum))
          ),
        }),
      setDailyLessonReminderIncludeWeekends: (include) =>
        set({ dailyLessonReminderIncludeWeekends: include }),
      setGravatarEmail: (email) => set({ gravatarEmail: email }),
      setVocabTooltipEnabled: (enabled) =>
        set({ vocabTooltipEnabled: enabled }),
      setJitaiEnabled: (enabled) => set({ jitaiEnabled: enabled }),
      setJitaiCycleAllFonts: (enabled) => set({ jitaiCycleAllFonts: enabled }),
      setJitaiMatchContextSentenceFont: (enabled) =>
        set({ jitaiMatchContextSentenceFont: enabled }),
      setJitaiSelectedFontIds: (fontIds) => set({ jitaiSelectedFontIds: fontIds }),
      setShowStrokeOrder: (show) => set({ showStrokeOrder: show }),
      setDisableAutoProgressOnWrong: (disable) =>
        set({ disableAutoProgressOnWrong: disable }),
      setDisableAutoProgressOnCloseAnswer: (disable) =>
        set({ disableAutoProgressOnCloseAnswer: disable }),
      setDisableAutoProgressOnCorrect: (disable) =>
        set({ disableAutoProgressOnCorrect: disable }),
      setAcceptUserSynonymsAsAnswers: (accept) =>
        set({ acceptUserSynonymsAsAnswers: accept }),
      setShowAddSynonymButton: (show) =>
        set({ showAddSynonymButton: show }),
      setAcceptAnyKanjiOnyomiReading: (accept) =>
        set({ acceptAnyKanjiOnyomiReading: accept }),
      setShowOnyomiInKatakana: (show) => set({ showOnyomiInKatakana: show }),
      setGroupKanjiVocabularyExamplesByReading: (group) =>
        set({ groupKanjiVocabularyExamplesByReading: group }),
      setBackToBackQuestions: (enabled) => set({ backToBackQuestions: enabled }),
      setStrokeLeniency: (leniency) => set({ strokeLeniency: leniency }),
      setVisuallySimilarKanjiSource: (source) => set({ visuallySimilarKanjiSource: source }),
      setListeningAutoPlayAudio: (autoplay) => set({ listeningAutoPlayAudio: autoplay }),
      setNewsSourcePreference: (source) =>
        set({ newsSourcePreference: normalizeNewsSourcePreference(source) }),
      setNewsDefaultStudyMode: (mode) => set({ newsDefaultStudyMode: mode }),
      setHideNewsFuriganaByDefault: (hide) =>
        set({ hideNewsFuriganaByDefault: hide }),
      setHideVocabularyTooltipMeanings: (hide) =>
        set({ hideVocabularyTooltipMeanings: hide }),
      setHideVocabularyTooltipReadings: (hide) =>
        set({ hideVocabularyTooltipReadings: hide }),
      setSongsMusicSource: (source) => set({ songsMusicSource: source }),
      setSongsPlaybackSource: (source) => set({ songsPlaybackSource: source }),
      setSongsLyricsDefaultStudyMode: (mode) =>
        set({ songsLyricsDefaultStudyMode: mode }),
      setSongsLyricsLineTranslationsEnabled: (enabled) =>
        set({ songsLyricsLineTranslationsEnabled: enabled }),
      setAppleMusicAuthStatus: (status) => set({ appleMusicAuthStatus: status }),
      setSpotifyAuthStatus: (status) => set({ spotifyAuthStatus: status }),
      setSpotifyDisplayName: (displayName) => set({ spotifyDisplayName: displayName }),
      setSpotifyClientId: (clientId) => set({ spotifyClientId: clientId }),
      setLastSeenPatchNotesVersion: (version) => set({ lastSeenPatchNotesVersion: version }),
      setBunproSurveyCompleted: (completed) => set({ bunproSurveyCompleted: completed }),
      setCustomTabOrder: (tabs) =>
        set({ customTabOrder: normalizeCustomTabOrder(tabs) }),
      setHomeWidgetOrder: (widgets) =>
        set({ homeWidgetOrder: normalizeHomeWidgetOrder(widgets) }),
      setHomeStudyPacePlannerEnabled: (enabled) => set({ homeStudyPacePlannerEnabled: enabled }),
      addHomeWidget: (widget) =>
        set((state) => {
          if (state.homeWidgetOrder.includes(widget)) {
            return {};
          }

          return {
            homeWidgetOrder: [...state.homeWidgetOrder, widget],
          };
        }),
      removeHomeWidget: (widget) =>
        set((state) => {
          if (widget === "lessonsReviews") {
            return {};
          }

          const filtered = state.homeWidgetOrder.filter((id) => id !== widget);
          return {
            homeWidgetOrder:
              filtered.length > 0
                ? filtered
                : [...DEFAULT_HOME_WIDGET_ORDER],
          };
        }),
      resetHomeWidgetOrder: () =>
        set({ homeWidgetOrder: [...DEFAULT_HOME_WIDGET_ORDER] }),
      setHomeExtraStudyModeOrder: (modes) =>
        set((state) => {
          const normalizedModes = [...modes];
          return {
            homeExtraStudyModeOrder: normalizedModes,
            homeExtraStudyHiddenModeIds:
              state.homeExtraStudyHiddenModeIds.filter(
                (id) => !normalizedModes.includes(id),
              ),
          };
        }),
      addHomeExtraStudyMode: (mode) =>
        set((state) => {
          const hiddenWithoutMode = state.homeExtraStudyHiddenModeIds.filter(
            (id) => id !== mode,
          );

          if (state.homeExtraStudyModeOrder.includes(mode)) {
            return hiddenWithoutMode.length ===
              state.homeExtraStudyHiddenModeIds.length
              ? {}
              : { homeExtraStudyHiddenModeIds: hiddenWithoutMode };
          }

          return {
            homeExtraStudyModeOrder: [...state.homeExtraStudyModeOrder, mode],
            homeExtraStudyHiddenModeIds: hiddenWithoutMode,
          };
        }),
      removeHomeExtraStudyMode: (mode) =>
        set((state) => {
          const filtered = state.homeExtraStudyModeOrder.filter((id) => id !== mode);
          const hiddenWithMode = state.homeExtraStudyHiddenModeIds.includes(mode)
            ? state.homeExtraStudyHiddenModeIds
            : [...state.homeExtraStudyHiddenModeIds, mode];

          if (filtered.length <= 0) {
            return {
              homeExtraStudyModeOrder: [...DEFAULT_HOME_EXTRA_STUDY_MODE_ORDER],
              homeExtraStudyHiddenModeIds: [],
            };
          }

          return {
            homeExtraStudyModeOrder: filtered,
            homeExtraStudyHiddenModeIds: hiddenWithMode,
          };
        }),
      resetHomeExtraStudyModeOrder: () =>
        set({
          homeExtraStudyModeOrder: [...DEFAULT_HOME_EXTRA_STUDY_MODE_ORDER],
          homeExtraStudyHiddenModeIds: [],
        }),
      setHomeRecentLessonsWindow: (window) =>
        set({ homeRecentLessonsWindow: window }),
      setHomeSrsBreakdownDisplayMode: (mode) =>
        set({
          homeSrsBreakdownDisplayMode:
            normalizeHomeSrsBreakdownDisplayMode(mode),
        }),
      setWidgetContentMode: (mode) => set({ widgetContentMode: mode }),
      setWidgetStreakGradient: (preset) =>
        set({ widgetStreakGradient: preset }),
      setWidgetBackgroundRefreshEnabled: (enabled) =>
        set({ widgetBackgroundRefreshEnabled: enabled }),
      setWidgetCardsFollowTheme: (follow) =>
        set({ widgetCardsFollowTheme: follow }),
      setWidgetLessonCardFollowTheme: (follow) =>
        set({ widgetLessonCardFollowTheme: follow }),
      setWidgetReviewCardFollowTheme: (follow) =>
        set({ widgetReviewCardFollowTheme: follow }),
      setWidgetStreakCardFollowTheme: (follow) =>
        set({ widgetStreakCardFollowTheme: follow }),
      setWidgetSrsBreakdownGroupStages: (grouped) =>
        set({ widgetSrsBreakdownGroupStages: grouped }),
      setWidgetSrsBreakdownGraphGroupStages: (grouped) =>
        set({ widgetSrsBreakdownGraphGroupStages: grouped }),
      setWidgetSrsBreakdownDetailsGroupStages: (grouped) =>
        set({ widgetSrsBreakdownDetailsGroupStages: grouped }),
      setWidgetCardStyleColor: (key, color) =>
        set({ [key]: color } as Partial<SettingsState>),
      setAnalyticsWidgetStyleColor: (key, color) =>
        set({ [key]: color } as Partial<SettingsState>),
    }),
    {
      name: "wanikani-settings",
      storage: createJSONStorage(() => createDurableSettingsStorage()),
      version: SETTINGS_STORE_SCHEMA_VERSION,
      merge: (persistedState, currentState) => {
        const persisted = persistedState && typeof persistedState === "object"
          ? persistedState as Partial<SettingsState> : {};
        return {
          ...currentState,
          ...persisted,
          honorReviewExclusions: persisted.honorReviewExclusions !== false,
          reviewLeftHandedMode: persisted.reviewLeftHandedMode === true,
          reviewAutoShrinkPrompt: persisted.reviewAutoShrinkPrompt === true,
          showYouGlishContext: persisted.showYouGlishContext === true,
          reviewPromptTextColor: normalizeReviewPromptTextColor(persisted.reviewPromptTextColor),
          bunproReviewPromptTextColor: normalizeReviewPromptTextColor(persisted.bunproReviewPromptTextColor),
          limitLessonCardSwipes: persisted.limitLessonCardSwipes === true,
          lessonPickerHighestLevelFirst: persisted.lessonPickerHighestLevelFirst === true,
          showLessonVocabularyUnlockCounts: persisted.showLessonVocabularyUnlockCounts === true,
          ankiUndoEnabled: persisted.ankiUndoEnabled === true,
          requireTypingBeforeBurn: persisted.requireTypingBeforeBurn === true,
          ankiAskIncorrectPart: persisted.ankiAskIncorrectPart === true,
          reviewPresetsEnabled: persisted.reviewPresetsEnabled === true,
          reviewPresets: normalizeReviewPresets(persisted.reviewPresets),
          learningPages: normalizeLearningPages(persisted.learningPages),
          hideReviewWrapUpButton: persisted.hideReviewWrapUpButton === true,
          reviewAnswerRevealScale: normalizeReviewPausedUiScale(
            persisted.reviewAnswerRevealScale
          ),
          reviewCorrectionButtonScale: normalizeReviewPausedUiScale(
            persisted.reviewCorrectionButtonScale
          ),
          allowMarkingCorrectAnswersWrong:
            persisted.allowMarkingCorrectAnswersWrong === true,
        };
      },
      migrate: (persistedState, version) => {
        const migrated = migratePersistedObject<SettingsState>(persistedState);
        const migratedRecord = migrated as SettingsState & {
          homeSrsBreakdownSplitWidgets?: boolean;
          showSrsIndicator?: boolean;
          widgetSrsBreakdownGraphGroupStages?: boolean;
          widgetSrsBreakdownDetailsGroupStages?: boolean;
          backToBackImmediateRetryIncorrect?: boolean;
          reviewAnimatePreviousQuestion?: boolean;
          customTabOrder?: unknown;
          lessonPickerViewMode?: unknown;
          reviewCharacterFontScale?: unknown;
          reviewInputFontScale?: unknown;
          appTextSizeScale?: unknown;
          hideNewsFuriganaByDefault?: unknown;
          hideVocabularyTooltipMeanings?: unknown;
          hideVocabularyTooltipReadings?: unknown;
          songsPlaybackSource?: unknown;
          spotifyAuthStatus?: unknown;
          spotifyDisplayName?: unknown;
          spotifyClientId?: unknown;
          kanjiReadingTextToSpeechEnabled?: unknown;
          newsSourcePreference?: unknown;
          advancedNoteEditorEnabled?: unknown;
          noteLinkIncludeCharacters?: unknown;
        };

        if (version < 2 && typeof migratedRecord.homeSrsBreakdownDisplayMode !== "string") {
          migratedRecord.homeSrsBreakdownDisplayMode =
            migratedRecord.homeSrsBreakdownSplitWidgets === true
              ? "split"
              : "combined";
        } else {
          migratedRecord.homeSrsBreakdownDisplayMode =
            normalizeHomeSrsBreakdownDisplayMode(
              migratedRecord.homeSrsBreakdownDisplayMode
            );
        }

        if (version < 3) {
          migratedRecord.srsProgressionCardDisplayMode =
            migratedRecord.showSrsIndicator === false ? "hidden" : "normal";
        } else {
          migratedRecord.srsProgressionCardDisplayMode =
            normalizeSrsProgressionCardDisplayMode(
              migratedRecord.srsProgressionCardDisplayMode
            );
        }

        if (version < 4) {
          const fallbackGrouped =
            migratedRecord.widgetSrsBreakdownGroupStages === true;

          if (
            typeof migratedRecord.widgetSrsBreakdownGraphGroupStages !==
            "boolean"
          ) {
            migratedRecord.widgetSrsBreakdownGraphGroupStages = fallbackGrouped;
          }
          if (
            typeof migratedRecord.widgetSrsBreakdownDetailsGroupStages !==
            "boolean"
          ) {
            migratedRecord.widgetSrsBreakdownDetailsGroupStages =
              fallbackGrouped;
          }
        }

        if (version < 5) {
          migratedRecord.backToBackImmediateRetryIncorrect = false;
        } else if (
          typeof migratedRecord.backToBackImmediateRetryIncorrect !== "boolean"
        ) {
          migratedRecord.backToBackImmediateRetryIncorrect = false;
        }

        const normalizedExtraStudyOrder =
          Array.isArray(migratedRecord.homeExtraStudyModeOrder)
            ? migratedRecord.homeExtraStudyModeOrder.filter(
                (value): value is ExtraStudyModeId => typeof value === "string",
              )
            : [];

        if (version < 6) {
          const hiddenFromLegacyOptOut =
            LEGACY_DEFAULT_HOME_EXTRA_STUDY_MODE_ORDER_V5.filter(
              (modeId) => !normalizedExtraStudyOrder.includes(modeId),
            );
          migratedRecord.homeExtraStudyHiddenModeIds =
            normalizeHomeExtraStudyHiddenModeIds(hiddenFromLegacyOptOut);
        } else {
          migratedRecord.homeExtraStudyHiddenModeIds =
            normalizeHomeExtraStudyHiddenModeIds(
              migratedRecord.homeExtraStudyHiddenModeIds,
            );
        }

        if (version < 7) {
          migratedRecord.reviewAnimatePreviousQuestion = true;
        } else if (
          typeof migratedRecord.reviewAnimatePreviousQuestion !== "boolean"
        ) {
          migratedRecord.reviewAnimatePreviousQuestion = true;
        }

        migratedRecord.lessonPickerViewMode = normalizeLessonPickerViewMode(
          migratedRecord.lessonPickerViewMode
        );

        const normalizedCustomTabs = normalizeCustomTabOrder(
          migratedRecord.customTabOrder
        );

        // Add Bunpro to existing installs while preserving custom ordering.
        if (version < 8 && !normalizedCustomTabs.includes("bunpro")) {
          normalizedCustomTabs.push("bunpro");
        }
        migratedRecord.customTabOrder = normalizedCustomTabs;
        migratedRecord.reviewCharacterFontScale =
          normalizeReviewCharacterFontScale(
            migratedRecord.reviewCharacterFontScale
          );
        migratedRecord.bunproStudyShortcuts = normalizeStudyShortcuts(migratedRecord.bunproStudyShortcuts);
        for (const [key, fallback] of (Object.entries({ showDetailsOnWrongAnswer: false, answerFeedbackSoundEnabled: false, reviewKeyboardShortcutsEnabled: true }) as ["showDetailsOnWrongAnswer" | "answerFeedbackSoundEnabled" | "reviewKeyboardShortcutsEnabled", boolean][])) {
          if (typeof migratedRecord[key] !== "boolean") migratedRecord[key] = fallback;
        }
        if (typeof migratedRecord.bunproHideFurigana !== "boolean") {
          migratedRecord.bunproHideFurigana = false;
        }
        if (typeof migratedRecord.bunproHideExampleTranslations !== "boolean") {
          migratedRecord.bunproHideExampleTranslations = false;
        }
        migratedRecord.reviewInputFontScale = normalizeReviewInputFontScale(
          migratedRecord.reviewInputFontScale
        );
        migratedRecord.appTextSizeScale = normalizeAppTextSizeScale(
          migratedRecord.appTextSizeScale
        );
        if (
          version < 18 ||
          typeof migratedRecord.hideNewsFuriganaByDefault !== "boolean"
        ) {
          migratedRecord.hideNewsFuriganaByDefault = false;
        }
        if (
          version < 11 ||
          typeof migratedRecord.hideVocabularyTooltipMeanings !== "boolean"
        ) {
          migratedRecord.hideVocabularyTooltipMeanings = false;
        }
        if (
          version < 11 ||
          typeof migratedRecord.hideVocabularyTooltipReadings !== "boolean"
        ) {
          migratedRecord.hideVocabularyTooltipReadings = false;
        }
        if (
          migratedRecord.songsPlaybackSource !== "youtube" &&
          migratedRecord.songsPlaybackSource !== "appleMusic" &&
          migratedRecord.songsPlaybackSource !== "spotify"
        ) {
          migratedRecord.songsPlaybackSource = "youtube";
        }
        if (
          migratedRecord.spotifyAuthStatus !== "authorized" &&
          migratedRecord.spotifyAuthStatus !== "notConnected" &&
          migratedRecord.spotifyAuthStatus !== "notConfigured" &&
          migratedRecord.spotifyAuthStatus !== "unknown"
        ) {
          migratedRecord.spotifyAuthStatus = "notConnected";
        }
        if (typeof migratedRecord.spotifyDisplayName !== "string") {
          migratedRecord.spotifyDisplayName = null;
        }
        const restoredSpotifyClientId =
          typeof migratedRecord.spotifyClientId === "string"
            ? migratedRecord.spotifyClientId.trim()
            : "";
        migratedRecord.spotifyClientId =
          version >= 19 && /^[a-f0-9]{32}$/i.test(restoredSpotifyClientId)
            ? restoredSpotifyClientId
            : "";
        // Legacy connections used the shared app and must be linked again.
        if (!migratedRecord.spotifyClientId) {
          migratedRecord.spotifyAuthStatus = "notConfigured";
          migratedRecord.spotifyDisplayName = null;
          if (migratedRecord.songsPlaybackSource === "spotify") {
            migratedRecord.songsPlaybackSource = "youtube";
          }
        }
        if (
          typeof migratedRecord.kanjiReadingTextToSpeechEnabled !== "boolean"
        ) {
          migratedRecord.kanjiReadingTextToSpeechEnabled = false;
        }
        migratedRecord.newsSourcePreference = normalizeNewsSourcePreference(
          migratedRecord.newsSourcePreference
        );
        if (typeof migratedRecord.advancedNoteEditorEnabled !== "boolean") {
          migratedRecord.advancedNoteEditorEnabled = false;
        }
        if (typeof migratedRecord.noteLinkIncludeCharacters !== "boolean") {
          migratedRecord.noteLinkIncludeCharacters = false;
        }
        // Enable synonyms once for existing installs; preserve later opt-outs.
        if (
          version < 22 ||
          typeof migratedRecord.acceptUserSynonymsAsAnswers !== "boolean"
        ) {
          migratedRecord.acceptUserSynonymsAsAnswers = true;
        }

        return migrated;
      },
    }
  )
);
