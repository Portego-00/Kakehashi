import { usePausedDetailsSheet } from "./usePausedDetailsSheet";
import { ExtraStudyQuestionBody } from "./ExtraStudyQuestionBody";
import { BunproStageIndicator } from "./bunpro/bunpro-stage-indicator";
import type { BunproProgression } from "../utils/bunpro-progression";
import { ANSWERED_ITEM_BOX_HEIGHT, previousAnswerStyles } from "./previous-answer-styles";
import { ReviewSettingsSheet } from "./ReviewSettingsSheet";
import { scheduleIdleTask } from "../utils/scheduleIdleTask";
import { showStudyMaterialPermissionAlert } from "../utils/study-material-permission-alert";
import { useLearningDisplay } from "../features/translation-packages/display";
import { Ionicons } from "@expo/vector-icons";
import { Audio, type AudioSound } from "@/src/utils/expoAvCompat";
import { BlurView } from "expo-blur";
import * as Haptics from "@/src/utils/haptics";
import { router, useFocusEffect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from "expo-speech-recognition";
import React, { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  AppState,
  type GestureResponderEvent,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputSubmitEditingEvent,
  TouchableOpacity,
  useWindowDimensions,
  View,
  type ViewInstance,
} from "react-native";
import Animated, {
  Easing,
  LinearTransition,
  SlideInDown,
  SlideOutDown,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import {
  resolveBottomActionPadding,
  resolveReviewOverlayTopAnchor,
} from "../utils/safe-area";
import {
  FOLDABLE_LAYOUT_METRICS,
  getIosDuoPosture,
  IPHONE_DUO_METRICS,
} from "../utils/foldable-posture";
import { useSystemOcclusion } from "../utils/system-occlusion";
import { SvgXml } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import AudioSessionManager from "../modules/AudioSessionManager";
import { VoiceAnswerStatus } from "./VoiceAnswerStatus";
import AnkiAnswerScrollView from "./AnkiAnswerScrollView";
import { Subject as WKSubject } from "../types/wanikani";
import {
  AnswerCheckerResult,
  checkAnswerWithDetails,
  convertKatakanaToHiragana,
  convertRomajiToHiragana,
  getAnswerFeedback,
} from "../utils/answerChecker";
import { getReadableTextColor, getSubjectTypeColor } from "../utils/subjectColors";
import { resolveReadingModeResult } from "../utils/readingAnswerMode";
import { formatKanjiReadingAnswer } from "../utils/katakanaMadness";
import {
  createStudyMaterial,
  updateStudyMaterial,
  getStudyMaterials,
} from "../utils/api";
import { saveMeaningSynonyms } from "../utils/studyMaterialSynonyms";
import {
  clearStudyMaterialsCache,
  getAllSubjects,
  getSubjectById,
} from "../utils/cache";
import { getAssignmentsFromPermanentStorage } from "../utils/permanentStorage";
import { fontStyles } from "../utils/fonts";
import { pickPreferredPronunciationAudios } from "../utils/pronunciationAudio";
import { useOptionalScreenIsFocused } from "../utils/navigation-focus";
import { useIsNoteSubjectPreviewOpen } from "../utils/note-subject-preview-state";
import { pickBestImage, useRemoteSvg } from "../utils/radicalSvg";
import { getNiaiSimilarKanjiSubjects } from "../utils/niaiSimilarKanji";
import {
  formatPitchAccentNotation,
  getWaniKaniPitchAccent,
  type WaniKaniPitchAccentEntry,
} from "../utils/pitchAccent";
import { shouldShowAnkiPitchAccent } from "../utils/ankiAnswerVisibility";
import { resolveOfflineVocabularyAudioUri } from "../services/offlineVocabularyAudioService";
import { resolveCustomVocabularyAudioForPlayback } from "../features/custom-srs/audio-cache";
import {
  type EnglishJapaneseAnswerOption,
  matchesAcceptedJapaneseAnswer,
} from "../utils/englishJapanesePractice";
import {
  doesReviewShortcutMatchKey,
  resolveAnkiReviewShortcutAction,
  resolveReviewCorrectKeyboardShortcuts,
  resolveReviewIncorrectKeyboardShortcuts,
} from "../utils/reviewKeyboardShortcuts";
import {
  createReviewSubmissionGuard,
  releaseQuestionSubmissionForRetry,
  tryAdvanceQuestionOccurrence,
  tryRecordAnswerEmission,
  tryStartQuestionSubmission,
} from "../utils/reviewSubmissionGuard";
import { useAuthStore, useSettingsStore } from "../utils/store";
import { normalizeAppTextSizeScale } from "../utils/appTextSize";
import { useFeatureFlag } from "../hooks/useFeatureFlags";
import { buildReviewPausedUiStyles } from "../utils/reviewPausedUiScale";
import { useTheme } from "../utils/theme";
import {
  createReviewAnswerChoices,
  type ReviewAnswerChoice,
} from "../utils/review-multiple-choice";
import KanjiDetails from "./KanjiDetails";
import { ReviewShortcuts } from "./review-shortcuts";
import ReviewAnswerChoices from "./review-answer-choices";
import ReviewKeyboardAvoidingView from "./ReviewKeyboardAvoidingView";
import {
  ReviewKeyboardContext,
  type ReviewKeyboardInfo,
} from "../contexts/ReviewKeyboardContext";
import { useReviewKeyboardLayout } from "../hooks/useReviewKeyboardLayout";
import { IOS_SUSPICIOUS_KEYBOARD_HEIGHT_RATIO } from "../utils/keyboard-frame";
import {
  FLOATING_REVIEW_TOOL_BUTTON_COVER_SIZE,
  FLOATING_REVIEW_TOOL_BUTTON_SIZE,
  resolveReviewFloatingToolsLayout,
  resolveReviewPausedDetailsHeight,
  resolveReviewRetryOverlayLayout,
  resolveReviewRightRailReclaim,
  reviewPromptBottomLeading,
  REVIEW_ANSWER_INPUT_HEIGHT,
  REVIEW_TOP_STATUS_POPUP_OFFSET,
} from "../utils/review-layout";
import ReviewPromptCharacters from "./ReviewPromptCharacters";
import RadicalDetails from "./RadicalDetails";
import SrsLevelIcon, { type SrsLevelName } from "./SrsLevelIcon";
import KanaInput, { type KanaInputHandle } from "./TextToKanaInput";
import PitchAccentVisualization from "./PitchAccentVisualization";
import VocabularyDetails from "./VocabularyDetails";
import VocabularyFrequencyBadge from "./VocabularyFrequencyBadge";
import JLPTLevelChip from "./JLPTLevelChip";
import { getJLPTLevelForSubject } from "../utils/jlptClassification";
import { AnkiDroidExportButton } from "./AnkiDroidExportButton";
import {
  FormattedNoteEditor,
  type FormattedNoteEditorHandle,
} from "./formatted-note";
import { parseFormattedNote } from "../utils/note-formatting";
import { getNoteVisualEditorRunsSignature } from "./note-visual-editor-model";

const ANSWER_INPUT_HEIGHT = REVIEW_ANSWER_INPUT_HEIGHT;
const HEADER_ACTION_WIDTH = 44;
const HEADER_SIDE_PADDING = 16;
const MAX_STAT_WIDTH = 90;
const MIN_INLINE_STAT_WIDTH = 78; // 24pt icon, 5pt gap, and room for 100% or four digits.
const ANDROID_AUTOFOCUS_DELAY_MS = 200;
const ANKI_REVEAL_DURATION_MS = 200;
const SKIP_CUE_VISIBLE_MS = 2000;
const SRS_CARD_SIDE_OFFSET = 18;
const TOP_STATUS_POPUP_OFFSET = REVIEW_TOP_STATUS_POPUP_OFFSET;
const PAUSED_SHORTCUT_GUARD_MS = 300;
const ANSWERED_ITEM_RADICAL_SIZE = 34;
const ANSWERED_ITEM_ESTIMATED_HALF_WIDTH = 48;
const FALLBACK_REVIEW_KEYBOARD_CONTEXT = React.createContext<ReviewKeyboardInfo | null>(null);
const BUTTONLESS_TAP_MOVE_TOLERANCE_PX = 14;
const BUTTONLESS_SWIPE_TRIGGER_PX = 56;
const BUTTONLESS_VERTICAL_DOMINANCE_RATIO = 1.2;
const VOCABULARY_AUDIO_MAX_PLAYBACK_MS = 15000;
const DARK_MODE_MEANING_BANNER_BG = "#b8b8b8";
const DARK_MODE_MEANING_BANNER_TEXT = "#1f1f1f";
const DARK_MODE_READING_BANNER_BG = "#2b2b2b";
const FLOATING_REVIEW_TOOL_BUTTON_RADIUS = FLOATING_REVIEW_TOOL_BUTTON_SIZE / 2;
const FLOATING_REVIEW_TOOL_BUTTON_COVER_RADIUS = FLOATING_REVIEW_TOOL_BUTTON_COVER_SIZE / 2;

type QuestionType = "meaning" | "reading";

type StudyMaterialNoteType = "meaning" | "reading";

function getQuestionTypeDisplayLabel(
  subject: WKSubject,
  questionType: QuestionType,
): "Name" | "Meaning" | "Reading" {
  if (subject.object === "radical" && questionType === "meaning") {
    return "Name";
  }

  return questionType === "meaning" ? "Meaning" : "Reading";
}

interface ReviewStudyMaterials {
  meaning_synonyms?: string[];
  meaning_note?: string;
  reading_note?: string;
}

interface ReviewItem {
  id: number;
  subject: WKSubject;
  srsStage?: number;
}

type ContextHintTranslationMode = "visible" | "toggle" | "hidden";
type ContextHintDisplayMode = "toggle" | "visible";

interface PreviousAnswerItem {
  id: number;
  // The review item id passed to onAnswer (not always the subject id).
  answerItemId?: number;
  // True for typed/multiple-choice correct answers that the parent may still
  // let the user mark wrong from the previous-answer card.
  correctable?: boolean;
  subject: WKSubject;
  characters: string;
  meaning: string;
  backgroundColor: string;
  isCorrect: boolean;
  questionType: QuestionType;
}

interface AnkiSupplementaryAnswerRow {
  key: string;
  label: string;
  values?: string[];
  japanese?: boolean;
  pitchAccentGraph?: WaniKaniPitchAccentEntry;
}

interface SRSProgressionInfo {
  newLevel: string;
  newStage: number;
  isCorrect: boolean;
  show: boolean;
  nextReviewInterval: string;
}

export interface AnkiReviewSettings {
  enabled: boolean;
  scope: "both" | "meaning" | "reading";
  groupQuestions: boolean;
}

export type MixedReviewHeader = {
  onOpenSettings: () => void;
  settingsDisabled: boolean;
  progression?: BunproProgression | null;
};

interface ReviewQuestionProps {
  item: ReviewItem;
  questionType: QuestionType;
  onAnswer: (
    item: ReviewItem,
    questionType: QuestionType,
    isCorrect: boolean,
    wasIncorrect: boolean,
    isGroupedAnswer?: boolean,
  ) => void;
  onAskAgain?: (item: ReviewItem, questionType: QuestionType) => void;
  onSkip?: (item: ReviewItem, questionType: QuestionType) => void;
  onUndoLastAnswer?: () => void;
  ankiUndoEnabled?: boolean;
  onExit?: () => void;
  extraStudyComplete?: boolean;
  reviewActive?: boolean;
  mixedHeader?: MixedReviewHeader;
  hidePreviousAnswer?: boolean;
  mixedPrevious?: { title: string; correct: boolean; source: "wanikani" | "bunpro" } | null;
  // Custom subjects open their own detail route, not a WaniKani subject ID.
  onViewSubjectDetails?: (subjectId: number) => void;
  showHeader?: boolean;
  showBackgroundColor?: boolean;
  // Progress stats
  totalItems?: number;
  currentItem?: number; // number of answered questions
  completedCount?: number; // items with both meaning and reading correct
  correctAnswersCount?: number; // individual correct answers
  // SRS progression
  srsProgression?: SRSProgressionInfo;
  onSRSCardDismiss?: () => void;
  // Force disable Anki grouped questions (for random tests)
  forceDisableAnkiGrouping?: boolean;
  forceTypedAnswer?: boolean;
  // Session-specific review mode without changing the learner's global settings.
  ankiSettingsOverride?: AnkiReviewSettings;
  // Hide accuracy for lesson flow
  isLessonFlow?: boolean;
  // When provided, overrides the central prompt display text (e.g., show meaning instead of characters)
  overridePromptText?: string;
  // Replaces the written prompt with recording controls for audio-only recall.
  audioPrompt?: React.ReactNode;
  audioPromptReading?: string;
  // Optional subtext shown below the override prompt (e.g., alternative meanings)
  overridePromptSubtext?: string;
  // Optional style hint when override prompt is Japanese text (e.g., kana prompt).
  overridePromptUsesJapaneseFont?: boolean;
  // Optional override for the paused-card "Correct answer" text.
  overridePausedCorrectAnswerText?: string;
  // Mark the previous correct answer wrong from the previous-answer card.
  // Returns false when that answer can no longer be changed.
  onMarkPreviousAnswerWrong?: (
    item: { id: number; subject: WKSubject },
    questionType: QuestionType,
  ) => boolean;
  // Wrap up functionality
  isWrapUpAvailable?: boolean;
  isWrapUpMode?: boolean;
  wrapUpTargetSubjects?: number;
  remainingSubjectsCount?: number;
  onWrapUp?: () => void;
  // Study materials for user synonyms and embedded pause details.
  studyMaterials?: ReviewStudyMaterials;
  // Callback when a synonym is added (to update parent's studyMaterialsMap)
  onSynonymAdded?: (subjectId: number, newSynonyms: string[]) => void;
  onStudyMaterialNoteUpdated?: (
    subjectId: number,
    noteType: StudyMaterialNoteType,
    noteText: string,
  ) => void;
  // Context sentence hints to help disambiguate similar meanings.
  contextSentencesHint?: { ja?: string; en?: string }[];
  // Maximum number of hint rows shown in the expandable hint panel.
  contextHintMaxItems?: number;
  // Controls whether the Japanese hint panel is always visible or user-toggled.
  contextHintDisplayMode?: ContextHintDisplayMode;
  // Controls how English translations in the hint panel are shown.
  contextHintTranslationMode?: ContextHintTranslationMode;
  // For custom modes (e.g., English -> Japanese), allow entering subject characters
  // on reading questions as a correct answer.
  acceptCharactersAsCorrectForReading?: boolean;
  // Additional exact Japanese answers accepted by custom reading modes. This is
  // used when one prompt can legitimately map to more than one subject.
  customAcceptedReadingAnswers?: string[];
  // Human-readable version of the custom accepted answers for reveal cards.
  customAcceptedReadingAnswerDisplayText?: string;
  // Per-translation audio metadata so a correct alternative plays its own audio.
  customAcceptedReadingAnswerOptions?: EnglishJapaneseAnswerOption[];
  // For strict custom modes (e.g., Kana -> Kanji), require subject characters on reading questions.
  requireSubjectCharactersForReading?: boolean;
  // For custom reading modes (e.g., English -> Japanese), display both subject
  // characters and reading together in the answer reveal/paused cards.
  showCharactersAndReadingForReadingQuestion?: boolean;
  // Warning shown when review submission fails due to missing token permissions.
  reviewPermissionWarning?: string | null;
  onDismissReviewPermissionWarning?: () => void;
}

const RETRYABLE_ANSWER_RESULTS = new Set<AnswerCheckerResult>([
  AnswerCheckerResult.OtherKanjiReading,
  AnswerCheckerResult.WrongReadingType,
  AnswerCheckerResult.MismatchingOkurigana,
  AnswerCheckerResult.ContainsInvalidCharacters,
  AnswerCheckerResult.IsKanjiButWantReading,
  AnswerCheckerResult.IsReadingButWantMeaning,
  AnswerCheckerResult.IsMeaningButWantReading,
  AnswerCheckerResult.IncorrectNConversion,
]);

const KANJI_CHARACTER_REGEX = /[\u3400-\u4DBF\u4E00-\u9FFF]/;
const KANA_CHARACTER_REGEX = /[\u3040-\u309F\u30A0-\u30FF]/;
const TRANSCRIPT_PUNCTUATION_REGEX =
  /[。、，,．\.!?！？:：;；'"`´「」『』（）\(\)\[\]【】{}…・]/g;
const DIGIT_SEQUENCE_REGEX = /\d+/g;
const ARABIC_NUMBER_REGEX = /^\d+$/;
const KANJI_DIGITS = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
const LARGE_NUMBER_UNITS = ["", "万", "億", "兆", "京"];
const VOICE_READING_SCRIPT_MISMATCH_ERROR =
  "Recognized kanji text instead of kana. Please try speaking the reading again.";

interface VoiceReadingLookup {
  wordReadings: Record<string, string[]>;
  singleKanjiReadings: Record<string, string[]>;
}

interface VoiceCapture {
  questionKey: string;
  phase: "preparing" | "starting" | "listening" | "submitting";
}

type ReviewDetailProgressionStatus = "loading" | "success" | "offline";

interface ReviewDetailRelatedSubjects {
  componentSubjects: WKSubject[];
  amalgamationSubjects: WKSubject[];
  visuallySimilarSubjects: WKSubject[];
}

const EMPTY_REVIEW_DETAIL_RELATED_SUBJECTS: ReviewDetailRelatedSubjects = {
  componentSubjects: [],
  amalgamationSubjects: [],
  visuallySimilarSubjects: [],
};

let voiceReadingLookupCache: VoiceReadingLookup | null = null;
let voiceReadingLookupPromise: Promise<VoiceReadingLookup> | null = null;

function getSubjectDataRecord(subject: WKSubject): Record<string, any> {
  return (subject.data ?? {}) as Record<string, any>;
}

function getSubjectIdList(value: unknown): number[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter(
    (id): id is number => typeof id === "number" && Number.isFinite(id),
  );
}

function getSubjectMeanings(
  subject: WKSubject,
): { meaning: string; primary: boolean }[] {
  const meanings = getSubjectDataRecord(subject).meanings;
  if (!Array.isArray(meanings)) {
    return [];
  }

  return meanings
    .map((meaning) => ({
      meaning: typeof meaning?.meaning === "string" ? meaning.meaning : "",
      primary: meaning?.primary === true,
    }))
    .filter((meaning) => meaning.meaning.length > 0);
}

function getSubjectReadings(
  subject: WKSubject,
): {
  reading: string;
  primary: boolean;
  type: "onyomi" | "kunyomi" | "nanori";
}[] {
  const readings = getSubjectDataRecord(subject).readings;
  if (!Array.isArray(readings)) {
    return [];
  }

  return readings
    .map((reading) => {
      const readingType =
        reading?.type === "kunyomi" || reading?.type === "nanori"
          ? reading.type
          : "onyomi";
      return {
        reading: typeof reading?.reading === "string" ? reading.reading : "",
        primary: reading?.primary === true,
        type: readingType,
      };
    })
    .filter((reading) => reading.reading.length > 0);
}

function normalizeCachedSubject(value: unknown): WKSubject | null {
  if (
    value &&
    typeof value === "object" &&
    typeof (value as WKSubject).id === "number" &&
    (value as WKSubject).data
  ) {
    return value as WKSubject;
  }

  return null;
}

async function loadCachedSubjectsByIds(ids: number[]): Promise<WKSubject[]> {
  if (ids.length === 0) {
    return [];
  }

  const subjects = await Promise.all(ids.map((id) => getSubjectById(id)));
  return subjects
    .map(normalizeCachedSubject)
    .filter((subject): subject is WKSubject => Boolean(subject));
}

function mapSubjectForDetailGrid(subject: WKSubject) {
  const data = getSubjectDataRecord(subject);
  const characterImages = Array.isArray(data.character_images)
    ? data.character_images
    : [];

  return {
    id: subject.id,
    characters: typeof data.characters === "string" ? data.characters : null,
    meanings: getSubjectMeanings(subject).map((meaning) => meaning.meaning),
    readings: getSubjectReadings(subject).map((reading) => ({
      reading: reading.reading,
      primary: reading.primary,
    })),
    characterImages,
    imageUrl: characterImages[0]?.url || null,
    level: Number(data.level ?? 0),
    mnemonic:
      typeof data.meaning_mnemonic === "string" ? data.meaning_mnemonic : "",
    documentUrl:
      typeof data.document_url === "string" ? data.document_url : null,
  };
}

function compactJapaneseText(text: string | null | undefined): string {
  return (text ?? "")
    .normalize("NFKC")
    .trim()
    .replace(TRANSCRIPT_PUNCTUATION_REGEX, "")
    .replace(/\s+/g, "");
}

function isSingleKanjiVocabularySubject(subject: WKSubject): boolean {
  const subjectCharacters = compactJapaneseText(subject?.data?.characters);
  return (
    subject.object === "vocabulary" &&
    subjectCharacters.length === 1 &&
    KANJI_CHARACTER_REGEX.test(subjectCharacters)
  );
}

function matchesJapaneseAnswer(input: string, expected: string): boolean {
  return (
    input === expected ||
    input.replace(/^〜/, "") === expected.replace(/^〜/, "")
  );
}

function normalizeJapaneseReading(text: string | null | undefined): string {
  const compactText = compactJapaneseText(text);
  if (!compactText) {
    return "";
  }

  const hiraganaCandidate = convertKatakanaToHiragana(compactText);
  if (/[A-Za-z]/.test(hiraganaCandidate)) {
    return convertRomajiToHiragana(hiraganaCandidate);
  }

  return hiraganaCandidate;
}

function convertFourDigitGroupToKanji(groupDigits: string): string {
  const paddedGroup = groupDigits.padStart(4, "0");
  const unitByIndex = ["千", "百", "十", ""];
  let result = "";

  for (let index = 0; index < 4; index += 1) {
    const digitValue = Number.parseInt(paddedGroup[index] || "0", 10);
    if (!Number.isFinite(digitValue) || digitValue <= 0) {
      continue;
    }

    const unit = unitByIndex[index] || "";
    if (digitValue === 1 && unit) {
      result += unit;
    } else {
      result += `${KANJI_DIGITS[digitValue]}${unit}`;
    }
  }

  return result;
}

function convertArabicNumberToKanji(value: string): string | null {
  if (!ARABIC_NUMBER_REGEX.test(value)) {
    return null;
  }

  const normalizedValue = value.replace(/^0+(?=\d)/, "");
  if (normalizedValue === "0") {
    return "零";
  }

  const groups: string[] = [];
  for (let cursor = normalizedValue.length; cursor > 0; cursor -= 4) {
    const start = Math.max(0, cursor - 4);
    groups.unshift(normalizedValue.slice(start, cursor));
  }

  if (groups.length > LARGE_NUMBER_UNITS.length) {
    return null;
  }

  let result = "";
  for (let groupIndex = 0; groupIndex < groups.length; groupIndex += 1) {
    const groupKanji = convertFourDigitGroupToKanji(groups[groupIndex] || "");
    if (!groupKanji) {
      continue;
    }

    const unitIndex = groups.length - 1 - groupIndex;
    const groupUnit = LARGE_NUMBER_UNITS[unitIndex] || "";
    result += `${groupKanji}${groupUnit}`;
  }

  return result || "零";
}

function replaceArabicNumbersWithKanji(text: string): string {
  return text.replace(DIGIT_SEQUENCE_REGEX, (digits) => {
    return convertArabicNumberToKanji(digits) || digits;
  });
}

function normalizeAnswerKey(answer: string): string {
  return answer.trim().toLowerCase();
}

function getSrsStageDisplayInfo(
  stage: number,
): { label: string; iconLevel: SrsLevelName } {
  switch (stage) {
    case 1:
      return { label: "Apprentice I", iconLevel: "Apprentice I" };
    case 2:
      return { label: "Apprentice II", iconLevel: "Apprentice II" };
    case 3:
      return { label: "Apprentice III", iconLevel: "Apprentice III" };
    case 4:
      return { label: "Apprentice IV", iconLevel: "Apprentice IV" };
    case 5:
      return { label: "Guru I", iconLevel: "Guru I" };
    case 6:
      return { label: "Guru II", iconLevel: "Guru II" };
    case 7:
      return { label: "Master", iconLevel: "Master" };
    case 8:
      return { label: "Enlightened", iconLevel: "Enlightened" };
    default:
      if (stage >= 9) {
        return { label: "Burned", iconLevel: "Burned" };
      }
      return { label: "Lesson", iconLevel: "Apprentice I" };
  }
}

function uniqueNonEmptyAnswers(
  answers: (string | null | undefined)[],
): string[] {
  const deduped = new Map<string, string>();

  answers.forEach((answer) => {
    if (typeof answer !== "string") {
      return;
    }

    const trimmed = answer.trim();
    if (!trimmed) {
      return;
    }

    const key = normalizeAnswerKey(trimmed);
    if (!deduped.has(key)) {
      deduped.set(key, trimmed);
    }
  });

  return Array.from(deduped.values());
}

function extractAnkiPartOfSpeechValues(
  partsOfSpeech: (string | null | undefined)[] | null | undefined,
): string[] {
  if (!Array.isArray(partsOfSpeech) || partsOfSpeech.length === 0) {
    return [];
  }

  return uniqueNonEmptyAnswers(
    partsOfSpeech.filter(
      (partOfSpeech): partOfSpeech is string => typeof partOfSpeech === "string",
    ),
  );
}

type HighlightedTextChunk = {
  text: string;
  highlighted: boolean;
};

function splitTextByNeedle(text: string, needle: string): HighlightedTextChunk[] {
  if (!needle || !text.includes(needle)) {
    return [{ text, highlighted: false }];
  }

  const chunks: HighlightedTextChunk[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const matchIndex = text.indexOf(needle, cursor);

    if (matchIndex === -1) {
      chunks.push({ text: text.slice(cursor), highlighted: false });
      break;
    }

    if (matchIndex > cursor) {
      chunks.push({ text: text.slice(cursor, matchIndex), highlighted: false });
    }

    chunks.push({ text: needle, highlighted: true });
    cursor = matchIndex + needle.length;
  }

  return chunks;
}

interface SubjectPartsOfSpeechLookup {
  byId: Record<number, string[]>;
}

let subjectPartsOfSpeechLookupCache: SubjectPartsOfSpeechLookup | null = null;
let subjectPartsOfSpeechLookupPromise: Promise<SubjectPartsOfSpeechLookup> | null =
  null;

function buildSubjectPartsOfSpeechLookup(
  subjects: WKSubject[],
): SubjectPartsOfSpeechLookup {
  const byId: Record<number, string[]> = {};

  for (const subject of subjects) {
    const subjectId = Number(subject?.id);
    if (!Number.isFinite(subjectId)) {
      continue;
    }

    const partOfSpeechValues = extractAnkiPartOfSpeechValues(
      (
        subject?.data as {
          parts_of_speech?: (string | null | undefined)[] | null;
        }
      )?.parts_of_speech,
    );

    if (partOfSpeechValues.length > 0) {
      byId[subjectId] = partOfSpeechValues;
    }
  }

  return { byId };
}

async function ensureSubjectPartsOfSpeechLookup(): Promise<SubjectPartsOfSpeechLookup> {
  if (subjectPartsOfSpeechLookupCache) {
    return subjectPartsOfSpeechLookupCache;
  }

  if (!subjectPartsOfSpeechLookupPromise) {
    subjectPartsOfSpeechLookupPromise = (async () => {
      const subjects = await getAllSubjects();
      if (!Array.isArray(subjects) || subjects.length === 0) {
        const emptyLookup = { byId: {} };
        subjectPartsOfSpeechLookupCache = emptyLookup;
        return emptyLookup;
      }

      const lookup = buildSubjectPartsOfSpeechLookup(subjects as WKSubject[]);
      subjectPartsOfSpeechLookupCache = lookup;
      return lookup;
    })().catch((error) => {
      subjectPartsOfSpeechLookupPromise = null;
      throw error;
    });
  }

  return subjectPartsOfSpeechLookupPromise;
}

function buildVoiceReadingLookupFromSubjects(subjects: WKSubject[]): VoiceReadingLookup {
  const wordReadings = new Map<string, Set<string>>();
  const singleKanjiReadings = new Map<string, Set<string>>();

  for (const subject of subjects) {
    const subjectCharacters = compactJapaneseText(subject?.data?.characters);
    if (!subjectCharacters) {
      continue;
    }

    const readings = Array.isArray(subject?.data?.readings)
      ? subject.data.readings
      : [];
    if (readings.length === 0) {
      continue;
    }

    if (!wordReadings.has(subjectCharacters)) {
      wordReadings.set(subjectCharacters, new Set<string>());
    }

    const knownWordReadings = wordReadings.get(subjectCharacters);
    if (!knownWordReadings) {
      continue;
    }

    for (const readingEntry of readings) {
      const normalizedReading = normalizeJapaneseReading(readingEntry?.reading);
      if (normalizedReading) {
        knownWordReadings.add(normalizedReading);
      }
    }

    if (
      subject.object !== "kanji" ||
      subjectCharacters.length !== 1 ||
      !KANJI_CHARACTER_REGEX.test(subjectCharacters)
    ) {
      continue;
    }

    if (!singleKanjiReadings.has(subjectCharacters)) {
      singleKanjiReadings.set(subjectCharacters, new Set<string>());
    }

    const knownKanjiReadings = singleKanjiReadings.get(subjectCharacters);
    if (!knownKanjiReadings) {
      continue;
    }

    for (const readingEntry of readings) {
      const normalizedReading = normalizeJapaneseReading(readingEntry?.reading);
      if (normalizedReading) {
        knownKanjiReadings.add(normalizedReading);
      }
    }
  }

  const wordReadingsRecord: Record<string, string[]> = {};
  wordReadings.forEach((readings, characters) => {
    wordReadingsRecord[characters] = Array.from(readings);
  });

  const singleKanjiReadingsRecord: Record<string, string[]> = {};
  singleKanjiReadings.forEach((readings, characters) => {
    singleKanjiReadingsRecord[characters] = Array.from(readings);
  });

  return {
    wordReadings: wordReadingsRecord,
    singleKanjiReadings: singleKanjiReadingsRecord,
  };
}

async function ensureVoiceReadingLookup(): Promise<VoiceReadingLookup> {
  if (voiceReadingLookupCache) {
    return voiceReadingLookupCache;
  }

  if (!voiceReadingLookupPromise) {
    voiceReadingLookupPromise = (async () => {
      const subjects = await getAllSubjects();
      if (!Array.isArray(subjects) || subjects.length === 0) {
        throw new Error("No cached subjects available for voice reading lookup.");
      }

      const lookup = buildVoiceReadingLookupFromSubjects(subjects as WKSubject[]);
      if (Object.keys(lookup.wordReadings).length === 0) {
        throw new Error("Failed to build voice reading lookup from cached subjects.");
      }

      voiceReadingLookupCache = lookup;
      return lookup;
    })().catch((error) => {
      voiceReadingLookupPromise = null;
      throw error;
    });
  }

  return voiceReadingLookupPromise;
}

function getTokenReadings(
  token: string,
  singleKanjiReadings: Record<string, string[]>,
): string[] {
  if (KANJI_CHARACTER_REGEX.test(token)) {
    return Array.from(new Set(singleKanjiReadings[token] ?? []));
  }

  if (KANA_CHARACTER_REGEX.test(token)) {
    const normalizedKana = normalizeJapaneseReading(token);
    return normalizedKana ? [normalizedKana] : [];
  }

  return token ? [token] : [];
}

function canComposeExpectedReading(
  tokenReadings: string[][],
  expectedReading: string,
): boolean {
  const memo = new Map<string, boolean>();

  const search = (tokenIndex: number, readingIndex: number): boolean => {
    const memoKey = `${tokenIndex}:${readingIndex}`;
    const memoizedResult = memo.get(memoKey);
    if (memoizedResult !== undefined) {
      return memoizedResult;
    }

    if (tokenIndex >= tokenReadings.length) {
      const matches = readingIndex === expectedReading.length;
      memo.set(memoKey, matches);
      return matches;
    }

    const options = tokenReadings[tokenIndex] ?? [];
    for (const option of options) {
      if (!option || !expectedReading.startsWith(option, readingIndex)) {
        continue;
      }

      if (search(tokenIndex + 1, readingIndex + option.length)) {
        memo.set(memoKey, true);
        return true;
      }
    }

    memo.set(memoKey, false);
    return false;
  };

  return search(0, 0);
}

function resolveExpectedReadingFromKanji(
  lookupKey: string,
  expectedReadings: string[],
  lookup: VoiceReadingLookup,
): string | null {
  if (!lookupKey || expectedReadings.length === 0) {
    return null;
  }

  const wkReadings = lookup.wordReadings[lookupKey] ?? [];
  if (wkReadings.length > 0) {
    const wkReadingSet = new Set(wkReadings);
    for (const expectedReading of expectedReadings) {
      if (wkReadingSet.has(expectedReading)) {
        return expectedReading;
      }
    }
  }

  if (!KANJI_CHARACTER_REGEX.test(lookupKey)) {
    return null;
  }

  const tokenReadings = Array.from(lookupKey).map((token) =>
    getTokenReadings(token, lookup.singleKanjiReadings),
  );

  if (tokenReadings.some((options) => options.length === 0)) {
    return null;
  }

  for (const expectedReading of expectedReadings) {
    if (!expectedReading) {
      continue;
    }

    if (canComposeExpectedReading(tokenReadings, expectedReading)) {
      return expectedReading;
    }
  }

  return null;
}

// Custom hook for animating percentage values (used for progress bar) - Reanimated version
const useAnimatedPercentage = (
  total: number,
  current: number,
  duration = 300,
) => {
  const percentage = total > 0 ? (current / total) * 100 : 0;
  const animatedValue = useSharedValue(percentage);

  // Update the animated value when the input values change
  useEffect(() => {
    const newPercentage = total > 0 ? (current / total) * 100 : 0;
    animatedValue.value = withTiming(newPercentage, {
      duration,
      easing: Easing.out(Easing.ease),
    });
  }, [total, current, duration, animatedValue]);

  return animatedValue;
};

const AnsweredItemCharacterDisplay = React.memo(function AnsweredItemCharacterDisplay({
  subject,
  fallbackText,
}: {
  subject: WKSubject;
  fallbackText: string;
}) {
  const { width: windowWidth } = useWindowDimensions();
  const isRadical = subject.object === "radical";
  const bestImg =
    isRadical && subject.data.character_images?.length
      ? pickBestImage(subject.data.character_images)
      : null;
  const svgUrl = bestImg?.type === "svg" ? bestImg.url : null;
  const svgXml = useRemoteSvg(svgUrl, "#ffffff");

  if (subject.data.characters) {
    return (
      <Text
        key={`${subject.id}-${subject.data.characters}`}
        style={[previousAnswerStyles.character, { fontSize: Math.min(windowWidth * 0.07, 30) }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.5}
      >
        {subject.data.characters}
      </Text>
    );
  }

  if (svgXml) {
    return (
      <SvgXml
        xml={svgXml}
        width={ANSWERED_ITEM_RADICAL_SIZE}
        height={ANSWERED_ITEM_RADICAL_SIZE}
      />
    );
  }

  if (svgUrl) {
    return null;
  }

  return (
    <Text
      style={styles.answeredItemCharacterFallback}
      numberOfLines={1}
      adjustsFontSizeToFit
    >
      {fallbackText}
    </Text>
  );
});

function ReviewQuestionBody({
  extraStudyComplete,
  children,
  ...keyboardProps
}: React.ComponentProps<typeof ReviewKeyboardAvoidingView> & { extraStudyComplete?: boolean }) {
  // Android compares a parent-relative layout with the keyboard's screen Y.
  // Keep the fade inside the pane so the header counts toward its position.
  if (Platform.OS === "android" && extraStudyComplete !== undefined) {
    return (
      <ReviewKeyboardAvoidingView {...keyboardProps}>
        <ExtraStudyQuestionBody complete={extraStudyComplete}>
          {children}
        </ExtraStudyQuestionBody>
      </ReviewKeyboardAvoidingView>
    );
  }

  return (
    <ExtraStudyQuestionBody complete={extraStudyComplete}>
      <ReviewKeyboardAvoidingView {...keyboardProps}>{children}</ReviewKeyboardAvoidingView>
    </ExtraStudyQuestionBody>
  );
}

export default function ReviewQuestionScreen({
  item,
  questionType,
  onAnswer,
  onAskAgain,
  onSkip,
  onUndoLastAnswer,
  ankiUndoEnabled = false,
  onExit,
  extraStudyComplete,
  mixedPrevious,
  reviewActive: activeLane,
  mixedHeader,
  hidePreviousAnswer = false,
  onViewSubjectDetails,
  showHeader = true,
  showBackgroundColor = true,
  totalItems = 0,
  currentItem = 0,
  completedCount = 0,
  correctAnswersCount = 0,
  srsProgression,
  onSRSCardDismiss,
  forceDisableAnkiGrouping = false,
  forceTypedAnswer = false,
  ankiSettingsOverride,
  isLessonFlow = false,
  overridePromptText,
  audioPrompt,
  audioPromptReading,
  overridePromptSubtext,
  overridePromptUsesJapaneseFont = false,
  overridePausedCorrectAnswerText,
  onMarkPreviousAnswerWrong,
  isWrapUpAvailable = false,
  isWrapUpMode = false,
  wrapUpTargetSubjects = 10,
  remainingSubjectsCount = 0,
  onWrapUp,
  studyMaterials,
  onSynonymAdded,
  onStudyMaterialNoteUpdated,
  contextSentencesHint,
  contextHintMaxItems = 3,
  contextHintDisplayMode = "toggle",
  contextHintTranslationMode = "visible",
  acceptCharactersAsCorrectForReading = false,
  customAcceptedReadingAnswers,
  customAcceptedReadingAnswerDisplayText,
  customAcceptedReadingAnswerOptions,
  requireSubjectCharactersForReading = false,
  showCharactersAndReadingForReadingQuestion = false,
  reviewPermissionWarning,
  onDismissReviewPermissionWarning,
}: ReviewQuestionProps) {
  // Kana has no reading question; reveal its pronunciation only after the meaning answer.
  const isCustomKanaAudioQuestion = item.subject.id < 0 && item.subject.object === "kana_vocabulary";
  const isPronunciationAnswerQuestion = questionType === "reading" || isCustomKanaAudioQuestion;
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const noteModalInsets = useSafeAreaInsets();
  const systemOcclusion = useSystemOcclusion(
    noteModalInsets,
    windowWidth,
    windowHeight,
  );
  const { apiToken, userData } = useAuthStore();
  const {
    reviewMultipleChoiceEnabled,
    ankiCardMode,
    ankiGroupQuestions,
    ankiAskIncorrectPart,
    ankiCardModeScope,
    ankiHideAnswerCompletely,
    ankiButtonlessMode,
    ankiShowReplayAudioButton,
    ankiShowOtherAcceptedAnswersAndUserSynonyms,
    ankiReadingAbovePrompt,
    ankiKeyboardShortcuts = true,
    reviewConvertOnSubmit,
    ankiShowKanjiComposition,
    ankiShowWaniKaniGrammarTags,
    ankiShowPitchAccentNumbers,
    ankiShowPitchAccentGraph,
    autoplayVocabularyAudio,
    vocabularyAudioVoice,
    allowSkippingReviews,
    disableAutoProgressOnWrong,
    disableAutoProgressOnCloseAnswer,
    disableAutoProgressOnCorrect,
    acceptUserSynonymsAsAnswers,
    showAddSynonymButton,
    acceptAnyKanjiOnyomiReading,
    showOnyomiInKatakana,
    jitaiEnabled,
    jitaiMatchContextSentenceFont,
    jitaiCycleAllFonts,
    autoSwitchKeyboard,
    voiceReviewAnswersEnabled,
    reviewIncorrectKeyboardShortcuts,
    reviewCorrectKeyboardShortcuts,
    showAnswerStopSubjectDetails,
    showReviewItemLevelAndSrsStage,
    showJLPTLevel,
    reviewAnimatePreviousQuestion,
    reviewSearchButtonEnabled,
    hideReviewWrapUpButton,
    showVocabularyFrequency,
    reviewAnswerRevealScale,
    reviewCorrectionButtonScale,
    allowMarkingCorrectAnswersWrong,
    reviewLeftHandedMode,
    reviewCharacterFontScale,
    reviewAutoShrinkPrompt,
    reviewPromptTextColor,
    reviewInputFontScale,
    srsProgressionCardDisplayMode,
    visuallySimilarKanjiSource,
    appTextSizeScale,
  } = useSettingsStore();
  const normalizedAppTextScale = normalizeAppTextSizeScale(appTextSizeScale);
  const { theme } = useTheme();
  const adaptiveDuoReviewLayout = useFeatureFlag("adaptive_duo_review_layout");
  // Floor at 240pt so typography scaling doesn't collapse on narrow split-screen panes.
  const safeContentWidth = Math.max(
    240,
    windowWidth - noteModalInsets.left - noteModalInsets.right,
  );
  const duoPosture = getIosDuoPosture(
    noteModalInsets,
    windowWidth,
    windowHeight,
    systemOcclusion,
  );
  const {
    headerTopPadding: reviewHeaderTopPadding,
    headerBottom: reviewHeaderBottom,
    previousAnswerTop: answeredItemTopMargin,
    isDuoCoverPortraitSideRail,
    inlineHeaderPadding: duoUnfoldedInlineHeaderPadding,
  } = resolveReviewOverlayTopAnchor(
    noteModalInsets,
    windowWidth,
    windowHeight,
    systemOcclusion.topRightHeaderOcclusionWidth,
    normalizedAppTextScale,
  );
  const duoCoverProgressBarTopOffset = isDuoCoverPortraitSideRail ? 8 : 0;
  const reviewPromptCharacterSize = useMemo(
    () => Math.min(safeContentWidth * 0.25, 120) * reviewCharacterFontScale,
    [reviewCharacterFontScale, safeContentWidth],
  );
  const reviewAnswerInputFontSize = useMemo(
    () => Math.min(safeContentWidth * 0.045, 18) * reviewInputFontScale,
    [reviewInputFontScale, safeContentWidth],
  );
  // Avoid compounding a second paused reveal/button multiplier on top of
  // StyleSheet's global font scaling when appTextSizeScale is already >=1.2x,
  // so the Incorrect card and Paused Details buttons never wrap mid-word or
  // cover the prompt on either Duo Cover or standard tall iPhones.
  const compactPausedScaleCap =
    windowHeight <= 720
      ? normalizedAppTextScale >= 1.2
        ? 1.0
        : normalizedAppTextScale > 1
          ? 1.1
          : 1.2
      : normalizedAppTextScale >= 1.2
        ? 1.05
        : normalizedAppTextScale > 1
          ? 1.25
          : 1.45;
  const effectivePausedRevealScale = adaptiveDuoReviewLayout
    ? Math.min(reviewAnswerRevealScale ?? 1, compactPausedScaleCap)
    : (reviewAnswerRevealScale ?? 1);
  const effectivePausedButtonScale = adaptiveDuoReviewLayout
    ? Math.min(reviewCorrectionButtonScale ?? 1, compactPausedScaleCap)
    : (reviewCorrectionButtonScale ?? 1);
  const pausedUi = useMemo(
    () =>
      buildReviewPausedUiStyles(
        effectivePausedRevealScale,
        effectivePausedButtonScale,
      ),
    [effectivePausedRevealScale, effectivePausedButtonScale],
  );
  const pausedScaleExtraHeight = Math.round(
    Math.max(
      0,
      Math.max(effectivePausedRevealScale, effectivePausedButtonScale) - 1,
    ) *
      210 +
      Math.max(0, normalizedAppTextScale - 1) * 115,
  );
  const canMarkCorrectAnswerWrong = allowMarkingCorrectAnswersWrong === true;
  const effectiveShowAnswerStopSubjectDetails = showAnswerStopSubjectDetails;
  const isVoiceReviewEnabled = !forceTypedAnswer && Platform.OS === "ios" && voiceReviewAnswersEnabled;
  const resolvedReviewIncorrectKeyboardShortcuts = useMemo(
    () =>
      resolveReviewIncorrectKeyboardShortcuts(reviewIncorrectKeyboardShortcuts),
    [reviewIncorrectKeyboardShortcuts],
  );
  const resolvedReviewCorrectKeyboardShortcuts = useMemo(
    () => resolveReviewCorrectKeyboardShortcuts(reviewCorrectKeyboardShortcuts),
    [reviewCorrectKeyboardShortcuts],
  );

  const resolvedAnkiScope = ankiSettingsOverride?.scope ?? ankiCardModeScope;
  const ankiModeMatchesQuestionType =
    resolvedAnkiScope === "both" || resolvedAnkiScope === questionType;

  const effectiveAnkiCardMode =
    !forceTypedAnswer && (ankiSettingsOverride?.enabled ?? ankiCardMode) && ankiModeMatchesQuestionType;
  const effectiveAnkiGroupQuestions = forceDisableAnkiGrouping
    ? false
    : effectiveAnkiCardMode &&
      resolvedAnkiScope === "both" &&
      (ankiSettingsOverride?.groupQuestions ?? ankiGroupQuestions);
  const effectiveAnkiButtonlessMode =
    effectiveAnkiCardMode && ankiButtonlessMode;
  // Regular reviews may also accept kanji, but still support kana choices.
  // Only exercises requiring characters or custom answer sets need typed input.
  const supportsMultipleChoice =
    questionType === "meaning" ||
    (!requireSubjectCharactersForReading &&
      !customAcceptedReadingAnswers?.length);
  const usesMultipleChoice = Boolean(
    !forceTypedAnswer &&
      reviewMultipleChoiceEnabled &&
      !effectiveAnkiCardMode &&
      supportsMultipleChoice,
  );
  const [choiceCatalog, setChoiceCatalog] = useState<{
    subjects: WKSubject[];
    learnedSubjectIds: ReadonlySet<number>;
  } | null>(null);
  const [choiceSeed] = useState(() => String(Math.random()));
  const [selectedChoice, setSelectedChoice] = useState<{
    questionKey: string;
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!usesMultipleChoice || choiceCatalog !== null) return;
    let cancelled = false;
    void Promise.all([
      getAllSubjects(),
      getAssignmentsFromPermanentStorage({ ignoreTTL: true }),
    ])
      .then(([subjects, assignments]) => {
        if (!cancelled) {
          setChoiceCatalog({
            subjects,
            learnedSubjectIds: new Set<number>(
              (assignments ?? [])
                .filter((assignment) => assignment.data?.srs_stage > 0)
                .map((assignment) => assignment.data.subject_id),
            ),
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setChoiceCatalog({ subjects: [], learnedSubjectIds: new Set() });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [usesMultipleChoice, choiceCatalog]);

  // The input owns its text; keep only a synchronous fallback for submissions.
  const userAnswerRef = useRef("");
  const [answered, setAnswered] = useState(false);
  const [answerResult, setAnswerResult] = useState<AnswerCheckerResult | null>(
    null,
  );
  const [retryCount, setRetryCount] = useState(0);
  const [navigatingToDetail, setNavigatingToDetail] = useState(false);
  const kanaInputRef = useRef<KanaInputHandle | null>(null);
  const [showRetryFeedback, setShowRetryFeedback] = useState(false);
  const retryShakeTokenRef = useRef(0);
  const [answerFeedback, setAnswerFeedback] = useState<
    "correct" | "incorrect" | "close" | null
  >(null);
  const [ankiAnswerRevealed, setAnkiAnswerRevealed] = useState(false);
  const [ankiPreCardOverlayHeight, setAnkiPreCardOverlayHeight] = useState(0);
  const [ankiWrongOptionsVisible, setAnkiWrongOptionsVisible] = useState(false);
  useEffect(() => {
    if (ankiAskIncorrectPart !== true || !effectiveAnkiGroupQuestions) {
      setAnkiWrongOptionsVisible(false);
    }
  }, [ankiAskIncorrectPart, effectiveAnkiGroupQuestions]);
  const [ankiRevealQuestionKey, setAnkiRevealQuestionKey] = useState<string | null>(
    null,
  );
  const [isPausedOnWrong, setIsPausedOnWrong] = useState(false);
  const [isPausedOnCloseAnswer, setIsPausedOnCloseAnswer] = useState(false);
  const [isPausedOnCorrect, setIsPausedOnCorrect] = useState(false);
  const [pausedDetailsSheetVisible, setPausedDetailsSheetVisible] =
    useState(false);
  const [wrongAnswerText, setWrongAnswerText] = useState<string | null>(null);
  const [closeAnswerText, setCloseAnswerText] = useState<string | null>(null);
  const [correctAnswerText, setCorrectAnswerText] = useState<string | null>(null);
  const [reviewDetailSubject, setReviewDetailSubject] =
    useState<WKSubject | null>(null);
  const [reviewDetailRelatedSubjects, setReviewDetailRelatedSubjects] =
    useState<ReviewDetailRelatedSubjects>(
      EMPTY_REVIEW_DETAIL_RELATED_SUBJECTS,
    );
  const [isAddingSynonym, setIsAddingSynonym] = useState(false);
  const [editingStudyMaterialNoteType, setEditingStudyMaterialNoteType] =
    useState<StudyMaterialNoteType>("meaning");
  const [editingStudyMaterialNoteText, setEditingStudyMaterialNoteText] =
    useState("");
  const [studyMaterialNoteModalVisible, setStudyMaterialNoteModalVisible] =
    useState(false);
  // Reset on open, keeping the editor intact during iOS modal dismissal.
  const [studyMaterialNoteEditorSession, setStudyMaterialNoteEditorSession] =
    useState(0);
  const studyMaterialNoteEditorRef =
    useRef<FormattedNoteEditorHandle>(null);
  const originalNoteSignatureRef = useRef("");
  const checkingNoteChangesRef = useRef(false);
  const screenFocused = useOptionalScreenIsFocused();
  const [reviewSettingsOpen, setReviewSettingsOpen] = useState(false);
  const showReviewSettings = showHeader && !isLessonFlow && (activeLane === undefined || !!mixedHeader);
  const reviewActive = extraStudyComplete || reviewSettingsOpen ? false : activeLane;
  const isScreenFocused = screenFocused && reviewActive !== false;
  const reviewActiveRef = useRef(isScreenFocused);
  reviewActiveRef.current = reviewActive === undefined || isScreenFocused;
  const focusAnswerInput = useCallback(() => {
    if (reviewActiveRef.current) kanaInputRef.current?.focus?.();
  }, []);
  useLayoutEffect(() => {
    if (reviewActive !== undefined && isScreenFocused && !effectiveAnkiCardMode && !usesMultipleChoice) focusAnswerInput();
  }, [isScreenFocused, reviewActive, effectiveAnkiCardMode, usesMultipleChoice, focusAnswerInput]);
  const noteSubjectPreviewOpen = useIsNoteSubjectPreviewOpen();
  const lastExitRequest = useRef(-Infinity);
  const requestExit = useCallback(() => {
    const now = Date.now();
    if (Platform.OS === "android" && now - lastExitRequest.current < 500) return;
    lastExitRequest.current = now;
    onExit?.();
  }, [onExit]);

  useEffect(() => {
    if (Platform.OS !== "android" || !isScreenFocused || !onExit ||
        noteSubjectPreviewOpen || studyMaterialNoteModalVisible) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!navigatingToDetail) requestExit();
      return true;
    });
    return () => subscription.remove();
  }, [isScreenFocused, navigatingToDetail, noteSubjectPreviewOpen, onExit, requestExit, studyMaterialNoteModalVisible]);
  const [isSavingStudyMaterialNote, setIsSavingStudyMaterialNote] =
    useState(false);
  const [noteImageComposerOpen, setNoteImageComposerOpen] = useState(false);
  const [localStudyMaterials, setLocalStudyMaterials] = useState<
    ReviewStudyMaterials | undefined
  >(studyMaterials);
  const [isReplayingAudio, setIsReplayingAudio] = useState(false);
  const [inputResetNonce, setInputResetNonce] = useState(0);
  const [questionOccurrenceId, setQuestionOccurrenceId] = useState(0);
  const [showContextHint, setShowContextHint] = useState(false);
  const [showContextHintTranslations, setShowContextHintTranslations] =
    useState(false);
  const [jitaiFontCycleIndex, setJitaiFontCycleIndex] = useState(0);
  const [isVoiceRecognizing, setIsVoiceRecognizing] = useState(false);
  const [voiceSessionEnabled, setVoiceSessionEnabled] = useState(false);
  const [voiceRestartNonce, setVoiceRestartNonce] = useState(0);
  const [isVocabularyAudioPlaying, setIsVocabularyAudioPlaying] = useState(false);
  const voiceLevel = useSharedValue(0);
  const [voiceInterimTranscript, setVoiceInterimTranscript] = useState("");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [skipCueText, setSkipCueText] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const promptScrollViewRef = useRef<{ scrollTo?: (opts: { y: number; animated?: boolean }) => void } | null>(null);
  const windowDimsRef = useRef({ width: windowWidth, height: windowHeight });
  useLayoutEffect(() => {
    windowDimsRef.current = { width: windowWidth, height: windowHeight };
  }, [windowWidth, windowHeight]);
  const stopVoiceRecognitionRef = useRef<() => void>(() => {});
  const buttonlessGestureContainerRef = useRef<ViewInstance | null>(null);
  const buttonlessGestureBoundsRef = useRef({ left: 0, width: windowWidth });
  const optionalReviewKeyboard = useContext(
    ReviewKeyboardContext ?? FALLBACK_REVIEW_KEYBOARD_CONTEXT,
  );
  const [retryObservedKeyboardState, setRetryObservedKeyboardState] = useState<{
    key: string;
    height: number;
  }>({ key: "", height: 0 });
  const clearRetryObservedKeyboardHeight = useCallback(() => {
    setRetryObservedKeyboardState((prev) =>
      prev.height === 0 && prev.key === "" ? prev : { key: "", height: 0 },
    );
  }, []);
  const {
    activeKeyboardHeight,
    isTrustedLiveKeyboardHeight,
    iosKeyboardVisible,
    iosKeyboardAvoidingEnabled,
    iosKeyboardAvoidingEnabledRef,
    androidKeyboardHeight,
    postureKey,
    isIpadOrMacFormFactor,
    shouldUseDockedKeyboardBudget,
    dockedKeyboardInset,
    syncAndroidKeyboardMetrics,
  } = useReviewKeyboardLayout({
    windowWidth,
    windowHeight,
    bottomInset: noteModalInsets.bottom,
    useDockedBudget: !effectiveAnkiCardMode && !audioPrompt,
    onKeyboardStateChange: clearRetryObservedKeyboardHeight,
    onAppBackground: () => stopVoiceRecognitionRef.current(),
    mountedRef,
  });
  const retryObservedKeyboardHeight =
    retryObservedKeyboardState.key === postureKey
      ? retryObservedKeyboardState.height
      : 0;
  const readLiveControllerKeyboardHeight = useCallback(() => {
    if (
      Platform.OS !== "ios" ||
      !optionalReviewKeyboard ||
      !iosKeyboardAvoidingEnabledRef.current
    ) {
      return 0;
    }
    const raw = Math.round(optionalReviewKeyboard.height.value ?? 0);
    const maxHeight = Math.round(
      Math.max(1, windowDimsRef.current.height) * IOS_SUSPICIOUS_KEYBOARD_HEIGHT_RATIO,
    );
    return Number.isFinite(raw) && raw > 0 && raw < maxHeight ? raw : 0;
  }, [optionalReviewKeyboard, iosKeyboardAvoidingEnabledRef]);
  const dismissRetryFeedback = useCallback(() => {
    retryShakeTokenRef.current += 1;
    clearRetryObservedKeyboardHeight();
    setShowRetryFeedback(false);
  }, [clearRetryObservedKeyboardHeight]);
  const revealRetryFeedbackForToken = useCallback(
    (token: number) => {
      if (mountedRef.current && retryShakeTokenRef.current === token) {
        const { width: currentWidth, height: currentHeight } = windowDimsRef.current;
        const currentPostureKey = `${Math.round(currentWidth)}x${Math.round(currentHeight)}`;
        const nextKbHeight = readLiveControllerKeyboardHeight();
        setRetryObservedKeyboardState((prev) =>
          prev.key === currentPostureKey && prev.height === nextKbHeight
            ? prev
            : { key: currentPostureKey, height: nextKbHeight },
        );
        setShowRetryFeedback(true);
      }
    },
    [readLiveControllerKeyboardHeight],
  );
  const latestVoiceResultsRef = useRef<
    { transcript: string; confidence: number }[]
  >([]);
  const voiceReadingLookupRef = useRef<VoiceReadingLookup | null>(
    voiceReadingLookupCache,
  );
  const voiceCaptureRef = useRef<VoiceCapture | null>(null);
  const nativeVoiceStateRef = useRef<"inactive" | "active" | "stopping">("inactive");
  const pendingVoiceStartRef = useRef<(() => void) | null>(null);
  const isVoiceRetryPendingRef = useRef(false);
  const voiceSessionEnabledRef = useRef(false);
  const voiceAnswerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingVoiceAnswerRef = useRef<(() => void) | null>(null);
  const skipCueHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingAnkiSubmitCallbackRef = useRef<(() => void) | null>(null);
  const pausedDetailsRevealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const buttonlessGestureStartRef = useRef({ x: 0, y: 0 });
  const buttonlessGestureDeltaRef = useRef({ dx: 0, dy: 0 });
  // Ignore a second event for the same key (e.g. Return on submit or Space
  // on reveal), but let a distinct grading shortcut through immediately.
  const shortcutGuard = useRef({ key: "", until: 0 });
  const guardShortcut = (key: string, durationMs = 220) => {
    shortcutGuard.current = { key, until: Date.now() + durationMs };
  };
  const isRepeatedShortcut = (key: string) =>
    Date.now() < shortcutGuard.current.until &&
    doesReviewShortcutMatchKey(key, shortcutGuard.current.key);

  const vocabularyAudioSoundRef = useRef<AudioSound | null>(null);
  const vocabularyAudioRequestIdRef = useRef(0);
  const vocabularyAudioFinalizeRef = useRef<(() => void) | null>(null);
  const reviewSubmissionGuardRef = useRef(createReviewSubmissionGuard());

  const clearVoiceAnswerTimer = useCallback(() => {
    if (voiceAnswerTimerRef.current) clearTimeout(voiceAnswerTimerRef.current);
    voiceAnswerTimerRef.current = null;
    pendingVoiceAnswerRef.current = null;
  }, []);

  const cancelVoiceRecognition = useCallback((retry = false) => {
    // Invalidate before asking native to cancel: queued results and delayed
    // submissions must not become answers for the next question.
    voiceCaptureRef.current = null;
    pendingVoiceStartRef.current = null;
    isVoiceRetryPendingRef.current = retry;
    latestVoiceResultsRef.current = [];
    clearVoiceAnswerTimer();
    voiceLevel.value = 0;
    if (mountedRef.current) setIsVoiceRecognizing(false);
    if (nativeVoiceStateRef.current === "active") {
      nativeVoiceStateRef.current = "stopping";
      try {
        ExpoSpeechRecognitionModule.abort();
      } catch {
        try {
          ExpoSpeechRecognitionModule.stop();
        } catch (error) {
          console.error("Error cancelling speech recognition:", error);
        }
      }
    }
  }, [clearVoiceAnswerTimer, voiceLevel]);

  useEffect(() => {
    setLocalStudyMaterials(studyMaterials);
  }, [item.subject.id, studyMaterials]);

  const effectiveStudyMaterials = localStudyMaterials ?? studyMaterials;
  const answerCheckStudyMaterials = acceptUserSynonymsAsAnswers
    ? effectiveStudyMaterials
    : undefined;

  // Maintain input focus across question changes to avoid keyboard flicker
  useEffect(() => {
    return () => {
      mountedRef.current = false;
      cancelVoiceRecognition();
      vocabularyAudioRequestIdRef.current += 1;
      if (vocabularyAudioFinalizeRef.current) {
        vocabularyAudioFinalizeRef.current();
      } else if (vocabularyAudioSoundRef.current) {
        const sound = vocabularyAudioSoundRef.current;
        vocabularyAudioSoundRef.current = null;
        sound.setOnPlaybackStatusUpdate(null);
        void sound.unloadAsync();
      }
      pendingAnkiSubmitCallbackRef.current = null;
      if (skipCueHideTimerRef.current) {
        clearTimeout(skipCueHideTimerRef.current);
      }
      if (pausedDetailsRevealTimerRef.current) {
        clearTimeout(pausedDetailsRevealTimerRef.current);
        pausedDetailsRevealTimerRef.current = null;
      }
    };
  }, [cancelVoiceRecognition]);

  // Session parents recreate subject wrappers during progress updates. Keep the
  // fallback current without restarting paused-detail hydration for the same ID.
  const latestReviewSubjectRef = useRef(item.subject);
  useEffect(() => {
    latestReviewSubjectRef.current = item.subject;
  }, [item.subject]);
  const needsPausedReviewDetails =
    effectiveShowAnswerStopSubjectDetails &&
    !effectiveAnkiCardMode &&
    (isPausedOnWrong || isPausedOnCloseAnswer || isPausedOnCorrect);

  useEffect(() => {
    let cancelled = false;

    setReviewDetailSubject(null);
    setReviewDetailRelatedSubjects(EMPTY_REVIEW_DETAIL_RELATED_SUBJECTS);

    if (!needsPausedReviewDetails) {
      return () => {
        cancelled = true;
      };
    }

    const loadReviewDetailRelatedSubjects = async () => {
      const currentSubject = latestReviewSubjectRef.current;
      const cachedSubject = currentSubject.id > 0
        ? normalizeCachedSubject(await getSubjectById(currentSubject.id))
        : null;
      if (cancelled) return;
      const detailSubject = cachedSubject ?? latestReviewSubjectRef.current;

      if (cachedSubject) {
        setReviewDetailSubject(cachedSubject);
      }

      const subjectData = getSubjectDataRecord(detailSubject);
      const componentIds = getSubjectIdList(subjectData.component_subject_ids);
      const amalgamationIds = getSubjectIdList(
        subjectData.amalgamation_subject_ids,
      );
      const visuallySimilarIds = getSubjectIdList(
        subjectData.visually_similar_subject_ids,
      );

      const [componentSubjects, amalgamationSubjects] = await Promise.all([
        loadCachedSubjectsByIds(componentIds),
        loadCachedSubjectsByIds(amalgamationIds),
      ]);
      if (cancelled) return;

      let visuallySimilarSubjects: WKSubject[] = [];
      if (detailSubject.object === "kanji") {
        if (visuallySimilarKanjiSource === "niai") {
          const kanjiCharacter = subjectData.characters;
          if (typeof kanjiCharacter === "string" && kanjiCharacter.length > 0) {
            visuallySimilarSubjects = (
              await getNiaiSimilarKanjiSubjects(kanjiCharacter)
            )
              .map(normalizeCachedSubject)
              .filter((subject): subject is WKSubject => Boolean(subject));
          }
        } else {
          visuallySimilarSubjects =
            await loadCachedSubjectsByIds(visuallySimilarIds);
        }
      }

      if (!cancelled) {
        setReviewDetailRelatedSubjects({
          componentSubjects,
          amalgamationSubjects,
          visuallySimilarSubjects,
        });
      }
    };

    void loadReviewDetailRelatedSubjects().catch(() => {
      if (!cancelled) {
        setReviewDetailRelatedSubjects(EMPTY_REVIEW_DETAIL_RELATED_SUBJECTS);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    item.subject.id,
    needsPausedReviewDetails,
    visuallySimilarKanjiSource,
  ]);

  useEffect(() => {
    promptScrollViewRef.current?.scrollTo?.({ y: 0, animated: false });
  }, [windowWidth, windowHeight]);

  // Previous answered item tracking
  const [previousAnswerItem, setPreviousAnswerItem] =
    useState<PreviousAnswerItem | null>(null);

  // Animation values - migrated to Reanimated useSharedValue
  const boxProgress = useSharedValue(1);
  const boxOpacity = useSharedValue(0);
  const shakeAnimation = useSharedValue(0);
  const feedbackOpacity = useSharedValue(0);
  const skipCueOpacity = useSharedValue(0);
  const skipCueTranslateY = useSharedValue(14);

  // SRS progression card animation
  const srsCardOpacity = useSharedValue(0);
  const srsCardTranslateY = useSharedValue(50);

  // Anki mode container animation
  const ankiContainerHeight = useSharedValue(0);

  // Paused-state Skip should not alter accuracy on its own.
  const answeredCountForAccuracy = currentItem;
  const accuracyPercent =
    answeredCountForAccuracy > 0
      ? Math.round((correctAnswersCount / answeredCountForAccuracy) * 100)
      : 0;
  // Keep only the progress bar animation
  const animatedProgressWidth = useAnimatedPercentage(
    totalItems,
    completedCount,
  );
  const display = useLearningDisplay();
  const subject = item.subject;
  const questionTypeDisplayLabel = getQuestionTypeDisplayLabel(
    subject,
    questionType,
  );
  const meaningAnswerDisplayLabel =
    subject.object === "radical" ? "name" : "meaning";
  const groupedQuestionDisplayLabel =
    effectiveAnkiGroupQuestions && subject.object !== "radical"
      ? "Meaning & Reading"
      : questionTypeDisplayLabel;
  const currentQuestionKey = `${item.id}:${questionType}:${currentItem}:${questionOccurrenceId}`;
  const studyMaterialContextRef = useRef({
    apiToken, subjectId: item.subject.id, questionKey: currentQuestionKey,
  });
  useEffect(() => {
    studyMaterialContextRef.current = {
      apiToken, subjectId: item.subject.id, questionKey: currentQuestionKey,
    };
    setIsAddingSynonym(false);
  }, [apiToken, item.subject.id, currentQuestionKey]);
  const isCurrentStudyMaterialQuestion = useCallback(() => {
    const current = studyMaterialContextRef.current;
    return mountedRef.current && current.apiToken === apiToken &&
      current.subjectId === item.subject.id && current.questionKey === currentQuestionKey;
  }, [apiToken, item.subject.id, currentQuestionKey]);
  const answerChoices = useMemo(
    () => usesMultipleChoice && choiceCatalog !== null
      ? createReviewAnswerChoices({
          subject,
          questionType,
          subjects: choiceCatalog.subjects,
          learnedSubjectIds: choiceCatalog.learnedSubjectIds,
          meaningSynonyms: localStudyMaterials?.meaning_synonyms,
          seed: `${choiceSeed}:${currentQuestionKey}`,
        })
      : [],
    [usesMultipleChoice, choiceCatalog, subject, questionType,
      localStudyMaterials?.meaning_synonyms, choiceSeed, currentQuestionKey],
  );
  const showMultipleChoiceAnswers = usesMultipleChoice && answerChoices.length === 4;
  const isLoadingChoices = usesMultipleChoice && choiceCatalog === null;
  const hideTypedAnswerInput = showMultipleChoiceAnswers || isLoadingChoices;
  const currentSelectedChoice = selectedChoice?.questionKey === currentQuestionKey
    ? selectedChoice.text
    : undefined;

  const finishQuestionOccurrence = useCallback(() => {
    if (
      !tryAdvanceQuestionOccurrence(
        reviewSubmissionGuardRef.current,
        currentQuestionKey,
      )
    ) {
      return false;
    }

    cancelVoiceRecognition();
    setQuestionOccurrenceId((occurrenceId) => occurrenceId + 1);
    return true;
  }, [cancelVoiceRecognition, currentQuestionKey]);
  const isCurrentQuestionAnkiRevealed =
    ankiAnswerRevealed && ankiRevealQuestionKey === currentQuestionKey;
  const showAnkiKanjiComposition = Boolean(
    effectiveAnkiCardMode &&
      ankiShowKanjiComposition &&
      isCurrentQuestionAnkiRevealed &&
      subject.object === "vocabulary" &&
      subject.id > 0,
  );
  const [ankiKanjiComposition, setAnkiKanjiComposition] = useState<{
    questionKey: string;
    components: { id: number; characters: string; meaning: string }[];
  } | null>(null);

  useEffect(() => {
    if (!showAnkiKanjiComposition) return;
    let cancelled = false;

    const loadComposition = async () => {
      const currentSubject = latestReviewSubjectRef.current;
      // Some review queues carry only the question fields. Recover component
      // IDs from the local catalog without requiring a connection during review.
      const compositionSubject = Array.isArray(currentSubject.data.component_subject_ids)
        ? currentSubject
        : normalizeCachedSubject(await getSubjectById(currentSubject.id)) ?? currentSubject;
      if (cancelled) return;

      const componentIds = [...new Set(
        getSubjectIdList(compositionSubject.data.component_subject_ids),
      )];
      const components = (await loadCachedSubjectsByIds(componentIds))
        .filter((component) => component.object === "kanji" && component.data.characters)
        .map((component) => {
          const meanings = getSubjectMeanings(component);
          return {
            id: component.id,
            characters: component.data.characters!,
            meaning: (meanings.find((meaning) => meaning.primary) ?? meanings[0])?.meaning ?? "",
          };
        });
      const vocabularyCharacters = compositionSubject.data.characters ?? "";
      const position = (characters: string) => {
        const index = vocabularyCharacters.indexOf(characters);
        return index < 0 ? Number.MAX_SAFE_INTEGER : index;
      };
      components.sort((left, right) => position(left.characters) - position(right.characters));

      if (!cancelled) {
        setAnkiKanjiComposition({ questionKey: currentQuestionKey, components });
      }
    };

    void loadComposition().catch(() => {
      if (!cancelled) setAnkiKanjiComposition(null);
    });
    return () => {
      cancelled = true;
    };
  }, [currentQuestionKey, showAnkiKanjiComposition]);

  const currentAnkiKanjiComposition =
    showAnkiKanjiComposition && ankiKanjiComposition?.questionKey === currentQuestionKey
      ? ankiKanjiComposition.components
      : [];
  const emitAnswer = useCallback(
    (
      answeredQuestionType: QuestionType,
      isCorrect: boolean,
      wasIncorrect: boolean,
      isGroupedAnswer: boolean,
    ) => {
      if (
        !tryRecordAnswerEmission(
          reviewSubmissionGuardRef.current,
          currentQuestionKey,
          answeredQuestionType,
        )
      ) {
        return;
      }

      // The same item/type can be re-presented without visible progress changing
      // (for example, after getting the final lesson question wrong). Give that
      // next presentation its own guard key while retaining the completed key so
      // delayed callbacks from this occurrence remain blocked.
      if (
        (!isGroupedAnswer || answeredQuestionType === "reading") &&
        !finishQuestionOccurrence()
      ) {
        return;
      }

      onAnswer(
        item,
        answeredQuestionType,
        isCorrect,
        wasIncorrect,
        isGroupedAnswer,
      );
    },
    [currentQuestionKey, finishQuestionOccurrence, item, onAnswer],
  );
  const subjectJLPTLevel = showJLPTLevel
    ? getJLPTLevelForSubject(subject)
    : null;
  const reviewSubjectLevel =
    typeof subject.data.level === "number" && subject.data.level > 0
      ? subject.data.level : null;
  const reviewSrsStage =
    typeof item.srsStage === "number" ? item.srsStage : null;
  const reviewSrsStageInfo =
    reviewSrsStage !== null ? getSrsStageDisplayInfo(reviewSrsStage) : null;
  const shouldShowReviewItemMetadata =
    showReviewItemLevelAndSrsStage &&
    !isLessonFlow &&
    (reviewSubjectLevel !== null || subject.id <= 0) &&
    reviewSrsStageInfo !== null;
  const displayedContextSentencesHint = useMemo(
    () => (contextSentencesHint ?? []).slice(0, contextHintMaxItems),
    [contextHintMaxItems, contextSentencesHint],
  );
  const hasContextHint = !audioPrompt && displayedContextSentencesHint.length > 0;
  const isContextHintVisible =
    hasContextHint && (contextHintDisplayMode === "visible" || showContextHint);
  const PromptScrollView = effectiveAnkiCardMode ? Animated.ScrollView : ScrollView;
  const shouldShowReviewItemMetadataInLayout =
    subjectJLPTLevel !== null ||
    (shouldShowReviewItemMetadata &&
      (!isContextHintVisible ||
        (adaptiveDuoReviewLayout &&
          !effectiveAnkiCardMode &&
          windowWidth > windowHeight &&
          safeContentWidth >= 700)));
  const shouldShowAnkiReviewItemMetadata =
    effectiveAnkiCardMode &&
    (shouldShowReviewItemMetadata || subjectJLPTLevel !== null);
  const contextHintPromptSize = isContextHintVisible
    ? Math.min(reviewPromptCharacterSize, 96)
    : reviewPromptCharacterSize;
  const hasContextHintTranslations = displayedContextSentencesHint.some(
    (sentence) => typeof sentence.en === "string" && sentence.en.trim().length > 0,
  );
  const canToggleContextHintTranslations =
    contextHintTranslationMode === "toggle" && hasContextHintTranslations;
  const shouldShowContextHintToggle = contextHintDisplayMode === "toggle";
  const shouldShowContextHintControls =
    shouldShowContextHintToggle ||
    (isContextHintVisible && canToggleContextHintTranslations);
  const shouldShowContextHintTranslations =
    contextHintTranslationMode === "visible" ||
    (contextHintTranslationMode === "toggle" && showContextHintTranslations);
  const contextHintHighlightTerms = useMemo(() => {
    const subjectCharacters =
      typeof subject.data.characters === "string"
        ? subject.data.characters.trim()
        : "";
    const unwrappedCharacters = subjectCharacters.replace(/^〜+/, "");

    return Array.from(
      new Set([subjectCharacters, unwrappedCharacters].filter(Boolean)),
    ).sort((a, b) => b.length - a.length);
  }, [subject.data.characters]);

  useEffect(() => {
    setShowContextHint(false);
    setShowContextHintTranslations(false);
  }, [currentQuestionKey]);

  const normalizedVoiceReadingHints = useMemo(() => {
    if (questionType !== "reading") {
      return [];
    }

    const acceptedReadings =
      subject.data.readings
        ?.filter((reading: any) => reading.accepted_answer)
        ?.map((reading: any) => normalizeJapaneseReading(reading.reading))
        .filter((reading: string) => reading.length > 0) || [];

    if (acceptedReadings.length > 0) {
      return Array.from(new Set(acceptedReadings));
    }

    const fallbackReadings =
      subject.data.readings
        ?.map((reading: any) => normalizeJapaneseReading(reading.reading))
        .filter((reading: string) => reading.length > 0) || [];

    return Array.from(new Set(fallbackReadings));
  }, [questionType, subject.data.readings]);

  const normalizedVoiceReadingHintSet = useMemo(
    () => new Set(normalizedVoiceReadingHints),
    [normalizedVoiceReadingHints],
  );

  const ensureVoiceReadingLookupLoaded = useCallback(async () => {
    if (questionType !== "reading" || voiceReadingLookupRef.current) {
      return;
    }

    try {
      voiceReadingLookupRef.current = await ensureVoiceReadingLookup();
    } catch (error) {
      console.error("Error loading voice reading lookup:", error);
    }
  }, [questionType]);

  const normalizeVoiceTranscript = (transcript: string): string => {
    const normalizedWidth = transcript.normalize("NFKC").trim();
    if (!normalizedWidth) {
      return "";
    }

    if (questionType === "meaning") {
      return normalizedWidth.replace(/\s+/g, " ");
    }

    const compactTranscript = compactJapaneseText(normalizedWidth);
    if (!compactTranscript) {
      return "";
    }

    const numericKanjiTranscript = replaceArabicNumbersWithKanji(compactTranscript);

    const subjectCharacters = compactJapaneseText(subject.data.characters);
    if (
      subjectCharacters &&
      (matchesJapaneseAnswer(compactTranscript, subjectCharacters) ||
        matchesJapaneseAnswer(numericKanjiTranscript, subjectCharacters))
    ) {
      const hintedReading = normalizedVoiceReadingHints[0];
      if (hintedReading) {
        return hintedReading;
      }
    }

    const hiraganaCandidate = convertKatakanaToHiragana(compactTranscript);
    if (/[A-Za-z]/.test(hiraganaCandidate)) {
      return convertRomajiToHiragana(hiraganaCandidate);
    }

    if (KANJI_CHARACTER_REGEX.test(numericKanjiTranscript)) {
      const lookup = voiceReadingLookupRef.current;
      if (lookup && normalizedVoiceReadingHints.length > 0) {
        const matchedReading = resolveExpectedReadingFromKanji(
          numericKanjiTranscript,
          normalizedVoiceReadingHints,
          lookup,
        );
        if (matchedReading) {
          return matchedReading;
        }
      }
    }

    return hiraganaCandidate;
  };

  const scoreVoiceCandidate = (candidateAnswer: string): number => {
    if (!candidateAnswer) {
      return -1;
    }

    const result = resolveReadingModeResult({
      result: checkAnswerWithDetails(
        candidateAnswer,
        subject,
        questionType,
        answerCheckStudyMaterials,
        questionType === "reading"
          ? {
              singleKanjiReadings:
                voiceReadingLookupRef.current?.singleKanjiReadings,
              acceptAnyKanjiOnyomiReading,
            }
          : undefined,
      ),
      answer: candidateAnswer,
      questionType,
      acceptCharactersAsCorrectForReading,
      requireSubjectCharactersForReading,
      subjectCharacters: subject.data.characters,
      acceptedReadingAnswers: customAcceptedReadingAnswers,
    });

    if (
      result === AnswerCheckerResult.Precise ||
      result === AnswerCheckerResult.Imprecise
    ) {
      return 3;
    }

    if (RETRYABLE_ANSWER_RESULTS.has(result)) {
      return 2;
    }

    if (result === AnswerCheckerResult.Incorrect) {
      return 1;
    }

    return 0;
  };

  const selectBestVoiceCandidate = (
    results: { transcript: string; confidence: number }[],
  ): { answer: string; score: number } => {
    let selectedTranscript = "";
    let selectedScore = -1;
    let selectedConfidence = -1;

    for (const result of results) {
      const candidate = normalizeVoiceTranscript(result.transcript);
      if (!candidate) {
        continue;
      }

      const candidateScore = scoreVoiceCandidate(candidate);
      const candidateConfidence = result.confidence ?? -1;

      if (
        candidateScore > selectedScore ||
        (candidateScore === selectedScore &&
          candidateConfidence > selectedConfidence)
      ) {
        selectedTranscript = candidate;
        selectedScore = candidateScore;
        selectedConfidence = candidateConfidence;
      }
    }

    return {
      answer: selectedTranscript,
      score: selectedScore,
    };
  };

  const selectMostProbableVoiceKana = (
    results: { transcript: string; confidence: number }[],
  ): string => {
    if (questionType !== "reading") {
      return normalizeVoiceTranscript(results[0]?.transcript || "");
    }

    const kanaScores = new Map<string, number>();

    for (let index = 0; index < results.length; index += 1) {
      const result = results[index];
      const candidate = normalizeVoiceTranscript(result.transcript);
      if (!candidate || KANJI_CHARACTER_REGEX.test(candidate)) {
        continue;
      }

      const confidenceWeight =
        result.confidence >= 0
          ? result.confidence
          : Math.max(0.1, 0.35 - index * 0.05);
      const expectedBoost = normalizedVoiceReadingHintSet.has(candidate)
        ? 0.75
        : 0;
      const finalScore = confidenceWeight + expectedBoost;

      kanaScores.set(candidate, (kanaScores.get(candidate) ?? 0) + finalScore);
    }

    let bestKanaCandidate = "";
    let bestScore = -1;
    kanaScores.forEach((score, kana) => {
      if (score > bestScore) {
        bestScore = score;
        bestKanaCandidate = kana;
      }
    });

    return bestKanaCandidate;
  };

  const pickHigherScoringVoiceCandidate = (
    primary: { answer: string; score: number },
    fallbackTranscript?: string,
  ): { answer: string; score: number } => {
    const fallbackAnswer = normalizeVoiceTranscript(fallbackTranscript || "");
    if (!fallbackAnswer) {
      return primary;
    }

    const fallbackScore = scoreVoiceCandidate(fallbackAnswer);
    if (fallbackScore > primary.score) {
      return {
        answer: fallbackAnswer,
        score: fallbackScore,
      };
    }

    return primary;
  };

  const shouldRetryVoiceReadingFromScriptMismatch = (candidate: {
    answer: string;
    score: number;
  }): boolean => {
    if (questionType !== "reading" || candidate.score !== 2) {
      return false;
    }

    return KANJI_CHARACTER_REGEX.test(candidate.answer);
  };

  const getVoiceContextualStrings = () => {
    if (questionType === "reading") {
      return normalizedVoiceReadingHints.slice(0, 100);
    }

    const meanings = subject.data.meanings
      .map((meaning: any) => meaning.meaning?.trim())
      .filter((meaning: string | undefined): meaning is string =>
        Boolean(meaning),
      );
    const synonyms =
      answerCheckStudyMaterials?.meaning_synonyms?.map((synonym) =>
        synonym.trim(),
      ) || [];
    return Array.from(new Set([...meanings, ...synonyms])).slice(0, 20);
  };

  const shouldUseOnDeviceVoiceRecognition = useCallback((): boolean => {
    if (questionType !== "reading") {
      return false;
    }

    try {
      return ExpoSpeechRecognitionModule.supportsOnDeviceRecognition();
    } catch (error) {
      console.error("Error checking on-device speech support:", error);
      return false;
    }
  }, [questionType]);

  const checkVoicePermissions = useCallback(async () => {
    try {
      const available = await ExpoSpeechRecognitionModule.isRecognitionAvailable();
      if (!available) {
        setVoiceError("Speech recognition is not available on this device.");
        return false;
      }

      const useOnDeviceRecognition = shouldUseOnDeviceVoiceRecognition();
      const result = useOnDeviceRecognition
        ? await ExpoSpeechRecognitionModule.getMicrophonePermissionsAsync()
        : await ExpoSpeechRecognitionModule.getPermissionsAsync();
      if (!result.granted) {
        return false;
      }

      setVoiceError(null);
      return true;
    } catch (error) {
      console.error("Error checking speech permissions:", error);
      setVoiceError("Unable to check speech permissions.");
      return false;
    }
  }, [shouldUseOnDeviceVoiceRecognition]);

  const requestVoicePermissions = useCallback(async () => {
    try {
      const useOnDeviceRecognition = shouldUseOnDeviceVoiceRecognition();
      const result = useOnDeviceRecognition
        ? await ExpoSpeechRecognitionModule.requestMicrophonePermissionsAsync()
        : await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!result.granted) {
        setVoiceError("Microphone permission is required for voice answers.");
      } else {
        setVoiceError(null);
      }
      return result.granted;
    } catch (error) {
      console.error("Error requesting speech permissions:", error);
      setVoiceError("Unable to request speech permissions.");
      return false;
    }
  }, [shouldUseOnDeviceVoiceRecognition]);

  const canListenForVoiceAnswer = isVoiceReviewEnabled && isScreenFocused &&
    !answered && !isPausedOnWrong && !isPausedOnCloseAnswer && !isPausedOnCorrect &&
    !navigatingToDetail && !effectiveAnkiCardMode && !usesMultipleChoice &&
    !studyMaterialNoteModalVisible && !noteSubjectPreviewOpen &&
    !pausedDetailsSheetVisible && !isVocabularyAudioPlaying;

  const stopVoiceRecognition = useCallback(() => {
    voiceSessionEnabledRef.current = false;
    setVoiceSessionEnabled(false);
    cancelVoiceRecognition();
    setVoiceInterimTranscript("");
  }, [cancelVoiceRecognition]);

  const startVoiceRecognition = async () => {
    if (!voiceSessionEnabledRef.current || !canListenForVoiceAnswer ||
      AppState.currentState === "background" || voiceCaptureRef.current) {
      return;
    }

    const capture: VoiceCapture = { questionKey: currentQuestionKey, phase: "preparing" };
    voiceCaptureRef.current = capture;
    const isCurrentCapture = () => mountedRef.current && voiceCaptureRef.current === capture;
    const isPermissionAlreadyGranted = await checkVoicePermissions();
    if (!isCurrentCapture()) return;
    if (!isPermissionAlreadyGranted) {
      const granted = await requestVoicePermissions();
      if (!isCurrentCapture()) return;
      if (!granted) {
        stopVoiceRecognition();
        return;
      }
    }

    if (questionType === "reading") {
      await ensureVoiceReadingLookupLoaded();
      if (!isCurrentCapture()) return;
    }

    const startCapture = () => {
      if (!isCurrentCapture()) return;
      try {
        setVoiceError(null);
        setVoiceInterimTranscript("");
        isVoiceRetryPendingRef.current = false;
        latestVoiceResultsRef.current = [];
        const useOnDeviceRecognition = shouldUseOnDeviceVoiceRecognition();
        capture.phase = "starting";
        nativeVoiceStateRef.current = "active";
        ExpoSpeechRecognitionModule.start({
          lang: questionType === "reading" ? "ja-JP" : "en-US",
          interimResults: true,
          continuous: true,
          maxAlternatives: 5,
          contextualStrings: getVoiceContextualStrings(),
          addsPunctuation: false,
          iosTaskHint: questionType === "reading" ? "confirmation" : "search",
          requiresOnDeviceRecognition: useOnDeviceRecognition,
          volumeChangeEventOptions: { enabled: true, intervalMillis: 100 },
        });
      } catch (error) {
        voiceCaptureRef.current = null;
        nativeVoiceStateRef.current = "inactive";
        stopVoiceRecognition();
        console.error("Error starting speech recognition:", error);
        setVoiceError("Failed to start voice recognition.");
      }
    };

    // Native stop/abort return before cancellation completes. Wait for end before
    // starting another capture, since recognition events have no session IDs.
    if (nativeVoiceStateRef.current !== "inactive") {
      pendingVoiceStartRef.current = startCapture;
    } else {
      startCapture();
    }
  };

  const clearVoiceCapturedInput = () => {
    userAnswerRef.current = "";
    setVoiceInterimTranscript("");
    setVoiceError(null);
    latestVoiceResultsRef.current = [];
    if (kanaInputRef.current?.clearInput) {
      kanaInputRef.current.clearInput();
    }
  };

  const submitDetectedVoiceAnswer = async (
    detectedAnswer: string,
    shouldStopRecognition: boolean,
    submissionDelayMs = 0,
  ) => {
    const capture = voiceCaptureRef.current;
    if (
      !detectedAnswer ||
      !mountedRef.current ||
      !capture ||
      capture.questionKey !== currentQuestionKey ||
      capture.phase !== "listening"
    ) {
      return;
    }

    capture.phase = "submitting";
    clearVoiceAnswerTimer();
    isVoiceRetryPendingRef.current = false;
    setVoiceError(null);
    setVoiceInterimTranscript(
      submissionDelayMs > 0 ? detectedAnswer : "",
    );
    latestVoiceResultsRef.current = [];
    userAnswerRef.current = detectedAnswer;
    kanaInputRef.current?.setInputText?.(detectedAnswer);

    if (shouldStopRecognition && nativeVoiceStateRef.current === "active") {
      try {
        nativeVoiceStateRef.current = "stopping";
        ExpoSpeechRecognitionModule.stop();
      } catch (error) {
        nativeVoiceStateRef.current = "active";
        console.error("Error stopping speech recognition before submit:", error);
      }
    }

    if (submissionDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, submissionDelayMs));
    }

    if (!mountedRef.current || voiceCaptureRef.current !== capture) return;

    setVoiceInterimTranscript("");
    await handleSubmitAnswer({ source: "voice", answer: detectedAnswer });

    if (voiceCaptureRef.current === capture) {
      voiceCaptureRef.current = null;
    }
    if (mountedRef.current) setVoiceRestartNonce((nonce) => nonce + 1);
  };

  const handleRetryVoiceRecognition = () => {
    if (!isVoiceReviewEnabled || !isVoiceRecognizing) {
      return;
    }

    clearVoiceCapturedInput();
    cancelVoiceRecognition(true);
  };

  useEffect(() => {
    if (!isVoiceReviewEnabled) {
      void stopVoiceRecognition();
      setVoiceError(null);
      return;
    }

    void checkVoicePermissions();
  }, [isVoiceReviewEnabled, checkVoicePermissions, stopVoiceRecognition]);

  useEffect(() => {
    if (!isVoiceReviewEnabled || questionType !== "reading") {
      return;
    }

    void ensureVoiceReadingLookupLoaded();
  }, [ensureVoiceReadingLookupLoaded, isVoiceReviewEnabled, questionType]);

  useLayoutEffect(() => {
    // Reset before the new question can accept typing. A deferred clear can erase
    // characters entered immediately after advancing.
    if (!mountedRef.current) return;
    cancelVoiceRecognition();
    setIsVoiceRecognizing(false);
    if (reviewActiveRef.current && (effectiveAnkiCardMode || usesMultipleChoice)) {
      // Dismiss the keyboard before switching to tap-based answers so the first
      // answer tap is not consumed by blur.
      Keyboard.dismiss();
    }
    const wasFocused = Boolean(
      kanaInputRef.current && (kanaInputRef.current as any).focus,
    );

    userAnswerRef.current = "";
    setSelectedChoice(null);
    setAnswered(false);
    setAnswerResult(null);
    setRetryCount(0);
    setNavigatingToDetail(false);
    dismissRetryFeedback();
    setAnkiAnswerRevealed(false);
    setAnkiRevealQuestionKey(null);
    setIsPausedOnWrong(false);
    setAnkiWrongOptionsVisible(false);
    setIsPausedOnCloseAnswer(false);
    setIsPausedOnCorrect(false);
    setPausedDetailsSheetVisible(false);
    setWrongAnswerText(null);
    setCloseAnswerText(null);
    setCorrectAnswerText(null);
    setIsReplayingAudio(false);
    setAnswerFeedback(null);
    setStudyMaterialNoteModalVisible(false);
    setEditingStudyMaterialNoteText("");
    setShowContextHint(false);
    setShowContextHintTranslations(false);
    setJitaiFontCycleIndex(0);
    setVoiceInterimTranscript("");
    setVoiceError(null);
    shakeAnimation.value = 0;
    feedbackOpacity.value = 0;
    // Note: Do NOT reset SRS card animation here - let it auto-dismiss via its own timer
    // The SRS card shows for the PREVIOUS completed item and should stay visible
    // Reset anki container animation
    ankiContainerHeight.value = 0;
    kanaInputRef.current?.clearInput();
    // Restore focus to avoid keyboard flicker
    if (wasFocused && !effectiveAnkiCardMode && !usesMultipleChoice) {
      const focusDelay = Platform.OS === "android" ? ANDROID_AUTOFOCUS_DELAY_MS : 0;
      if (focusDelay > 0) {
        setTimeout(() => {
          if (mountedRef.current) {
            focusAnswerInput();
          }
        }, focusDelay);
      } else {
        requestAnimationFrame(() => {
          if (mountedRef.current) {
            focusAnswerInput();
          }
        });
      }
    }
  }, [
    cancelVoiceRecognition,
    currentQuestionKey,
    dismissRetryFeedback,
    isVoiceReviewEnabled,
    effectiveAnkiCardMode,
    usesMultipleChoice,
    shakeAnimation,
    feedbackOpacity,
    ankiContainerHeight,
    focusAnswerInput,
  ]);

  // Keep the user's hands-free choice across questions, but never carry a native
  // capture across questions or record the app's pronunciation playback.
  const startVoiceRecognitionRef = useRef(startVoiceRecognition);
  useLayoutEffect(() => {
    startVoiceRecognitionRef.current = startVoiceRecognition;
    stopVoiceRecognitionRef.current = stopVoiceRecognition;
  });

  useLayoutEffect(() => {
    if (!isVoiceReviewEnabled || !isScreenFocused || navigatingToDetail ||
      effectiveAnkiCardMode || usesMultipleChoice) {
      stopVoiceRecognition();
    } else if (!canListenForVoiceAnswer) {
      cancelVoiceRecognition();
      setVoiceInterimTranscript("");
    }
  }, [isVoiceReviewEnabled, isScreenFocused, navigatingToDetail, effectiveAnkiCardMode,
    usesMultipleChoice, canListenForVoiceAnswer, stopVoiceRecognition, cancelVoiceRecognition]);

  useEffect(() => {
    if (!voiceSessionEnabled || !canListenForVoiceAnswer) return;
    // Back off briefly if native ends an empty capture, instead of spinning.
    const timer = setTimeout(() => void startVoiceRecognitionRef.current(), 250);
    return () => clearTimeout(timer);
  }, [voiceSessionEnabled, canListenForVoiceAnswer, currentQuestionKey, voiceRestartNonce]);

  // Animate SRS progression card when it should show
  useEffect(() => {
    if (
      srsProgression &&
      (srsProgression.show || !srsProgression.hasOwnProperty("show"))
    ) {
      // Show card with slide up animation using Reanimated
      srsCardOpacity.value = withTiming(1, { duration: 300 });
      srsCardTranslateY.value = withTiming(0, { duration: 300 });

      // Auto-dismiss after 3 seconds
      const dismissTimer = setTimeout(() => {
        if (onSRSCardDismiss) {
          onSRSCardDismiss();
        }
      }, 3000);

      return () => clearTimeout(dismissTimer);
    } else {
      // Hide card using Reanimated
      srsCardOpacity.value = withTiming(0, { duration: 200 });
      srsCardTranslateY.value = withTiming(50, { duration: 200 });
    }
  }, [srsProgression, srsCardOpacity, srsCardTranslateY, onSRSCardDismiss]);

  // Restore the useFocusEffect to reset state when returning to the screen
  useFocusEffect(
    React.useCallback(() => {
      if (reviewActive === false) return;
      // Always reset navigatingToDetail when screen is focused
      if (mountedRef.current) {
        setNavigatingToDetail(false);

        // Note: Do NOT clear SRS progression here - let it auto-dismiss via its own timer

        // Force focus input when screen is focused
        // Run after navigation interactions to avoid race conditions on iPad/macOS
        // when returning with a programmatic back action.
        const focusInput = () => {
          if (kanaInputRef.current?.focus && mountedRef.current) {
            focusAnswerInput();
          }
        };

        const primaryDelay = Platform.select({
          android: ANDROID_AUTOFOCUS_DELAY_MS,
          ios: isIpadOrMacFormFactor ? 220 : 100,
          default: 100,
        });
        const fallbackDelay = Platform.select({
          android: null,
          ios: isIpadOrMacFormFactor ? 700 : 500,
          default: 500,
        });
        let t1: ReturnType<typeof setTimeout> | null = null;
        let t2: ReturnType<typeof setTimeout> | null = null;
        const interactionTask = scheduleIdleTask(() => {
          t1 = setTimeout(focusInput, primaryDelay ?? 100);
          if (fallbackDelay !== null) {
            t2 = setTimeout(focusInput, fallbackDelay);
          }
        });

        return () => {
          if (t1) {
            clearTimeout(t1);
          }
          if (t2) {
            clearTimeout(t2);
          }
          interactionTask.cancel();
        };
      }
    }, [isIpadOrMacFormFactor, reviewActive, focusAnswerInput]),
  );

  const completeAnswer = (feedbackType: "correct" | "incorrect" | "close") => {
    if (!mountedRef.current) return Promise.resolve();

    // The grading branch already set answered. Publish feedback before advancing;
    // a deferred update here can incorrectly mark the next question as answered.
    setAnswerFeedback(feedbackType);
    Haptics.notificationAsync(
      feedbackType === "correct"
        ? Haptics.NotificationFeedbackType.Success
        : feedbackType === "close"
          ? Haptics.NotificationFeedbackType.Warning
          : Haptics.NotificationFeedbackType.Error,
    );

    // Show feedback briefly using Reanimated
    feedbackOpacity.value = withSequence(
      withTiming(0.7, { duration: 100 }),
      withDelay(
        200,
        withTiming(0, { duration: 300 }, (finished) => {
          if (finished && mountedRef.current) {
            scheduleOnRN(setAnswerFeedback, null);
          }
        }),
      ),
    );

    // Return a promise to maintain compatibility with existing code
    return Promise.resolve();
  };

  const resetInputFeedback = () => {
    setAnswerFeedback(null);
    feedbackOpacity.value = 0;
  };

  const animateShake = () => {
    // Reset shake animation and mint a token so typing or changing questions
    // during the 350ms shake cancels showing a stale retry warning.
    const shakeToken = retryShakeTokenRef.current + 1;
    retryShakeTokenRef.current = shakeToken;
    shakeAnimation.value = 0;

    // Create a sequence of small movements to create a shake effect using Reanimated
    shakeAnimation.value = withSequence(
      withTiming(10, { duration: 50 }),
      withTiming(-10, { duration: 50 }),
      withTiming(8, { duration: 50 }),
      withTiming(-8, { duration: 50 }),
      withTiming(5, { duration: 50 }),
      withTiming(-5, { duration: 50 }),
      withTiming(0, { duration: 50 }, (finished) => {
        if (finished) {
          scheduleOnRN(revealRetryFeedbackForToken, shakeToken);
        }
      }),
    );

    return new Promise<void>((resolve) => {
      setTimeout(resolve, 350);
    });
  };

  const animateAnsweredItemBox = () => {
    cancelAnimation(boxProgress);
    boxOpacity.value = 1;

    if (!reviewAnimatePreviousQuestion) {
      boxProgress.value = 1;
      return;
    }

    // Animate the box from the subject prompt center (progress=0) to its corner anchor (progress=1).
    // Layout/orientation/fold changes only move the corner anchor and never replay this animation.
    boxProgress.value = 0;
    boxProgress.value = withTiming(1, { duration: 600 });
  };

  useEffect(() => {
    if (mixedPrevious) animateAnsweredItemBox();
    // Mixed answers arrive independently of this provider's own submissions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mixedPrevious]);

  const handleAnswerChange = (text: string) => {
    if (!reviewActiveRef.current) return;
    if (mountedRef.current) {
      if (isPausedOnWrong || isPausedOnCloseAnswer || isPausedOnCorrect) {
        return;
      }
      // If the previous question left us in an answered state (e.g., same id/type back-to-back),
      // reset so the user can answer again
      if (answered) {
        setAnswered(false);
        setAnswerResult(null);
      }
      const previousText = userAnswerRef.current;
      userAnswerRef.current = text;
      // Invalidate any in-flight shake reveal and hide retry feedback as soon as
      // the user types non-empty text (or deletes non-empty text). Ignore empty
      // change events emitted by post-shake clearInput() after userAnswerRef is cleared.
      if (text.length > 0) {
        retryShakeTokenRef.current += 1;
        if (showRetryFeedback) {
          dismissRetryFeedback();
        }
      } else if (previousText.length > 0 && showRetryFeedback) {
        dismissRetryFeedback();
      }
    }
  };

  const getItemColor = (itemType: string) => {
    return getSubjectTypeColor(itemType as any);
  };

  const finalizeCurrentVocabularyAudio = () => {
    const finalize = vocabularyAudioFinalizeRef.current;
    if (finalize) {
      finalize();
      return;
    }

    const currentSound = vocabularyAudioSoundRef.current;
    if (!currentSound) {
      return;
    }

    vocabularyAudioSoundRef.current = null;
    currentSound.setOnPlaybackStatusUpdate(null);
    void currentSound.stopAsync().catch(() => {});
    void currentSound.unloadAsync().catch(() => {});
  };

  const waitForVocabularySoundToFinish = (
    sound: AudioSound,
    requestId: number
  ): Promise<void> =>
    new Promise((resolve) => {
      let settled = false;
      let timeout: ReturnType<typeof setTimeout> | null = null;

      const finalize = () => {
        if (settled) {
          return;
        }
        settled = true;

        if (timeout) {
          clearTimeout(timeout);
          timeout = null;
        }
        if (vocabularyAudioFinalizeRef.current === finalize) {
          vocabularyAudioFinalizeRef.current = null;
        }
        if (vocabularyAudioSoundRef.current === sound) {
          vocabularyAudioSoundRef.current = null;
        }

        sound.setOnPlaybackStatusUpdate(null);
        void sound.unloadAsync().finally(resolve);
      };

      vocabularyAudioFinalizeRef.current = finalize;
      timeout = setTimeout(finalize, VOCABULARY_AUDIO_MAX_PLAYBACK_MS);

      sound.setOnPlaybackStatusUpdate((status: any) => {
        if (requestId !== vocabularyAudioRequestIdRef.current) {
          finalize();
          return;
        }

        if (!status.isLoaded) {
          if (status.error) {
            finalize();
          }
          return;
        }

        if (status.didJustFinish) {
          finalize();
        }
      });
    });

  const playVocabularyAudio = async (options?: {
    force?: boolean;
    showReplayLoading?: boolean;
    answer?: string;
  }) => {
    const shouldForcePlayback = options?.force ?? false;
    const showReplayLoading = options?.showReplayLoading ?? false;
    const matchingCustomAnswerOptions = options?.answer
      ? (customAcceptedReadingAnswerOptions ?? []).filter((answerOption) =>
          matchesAcceptedJapaneseAnswer(options.answer ?? "", [
            answerOption.characters,
            ...answerOption.readings,
          ]),
        )
      : [];
    const customAudioSource =
      matchingCustomAnswerOptions.find(
        (answerOption) => answerOption.pronunciationAudios.length > 0,
      ) ??
      matchingCustomAnswerOptions[0] ??
      (customAcceptedReadingAnswerOptions ?? []).find(
        (answerOption) =>
          answerOption.subjectId === item.subject.id &&
          answerOption.pronunciationAudios.length > 0,
      ) ??
      (customAcceptedReadingAnswerOptions ?? []).find(
        (answerOption) => answerOption.pronunciationAudios.length > 0,
      );
    const audioSubjectType = customAudioSource?.subjectType ?? item.subject.object;
    const isVocabularySubject =
      audioSubjectType === "vocabulary" || audioSubjectType === "kana_vocabulary";

    if (!isVocabularySubject) {
      return;
    }

    if (!shouldForcePlayback && !autoplayVocabularyAudio) {
      return;
    }

    const pronunciation_audios = customAudioSource
      ? customAudioSource.pronunciationAudios
      : (item.subject.data as any).pronunciation_audios;
    if (!pronunciation_audios || pronunciation_audios.length === 0) {
      return;
    }

    const audioFiles = pickPreferredPronunciationAudios(
      pronunciation_audios,
      customAudioSource
        ? customAudioSource.readings.map((reading) => ({
            reading,
            primary: true,
            accepted_answer: true,
          }))
        : item.subject.data.readings ?? null,
      vocabularyAudioVoice || "female",
      { preferredContentType: "audio/mpeg" },
    );
    if (audioFiles.length === 0) return;

    const requestId = ++vocabularyAudioRequestIdRef.current;
    finalizeCurrentVocabularyAudio();
    cancelVoiceRecognition();
    setIsVocabularyAudioPlaying(true);

    if (showReplayLoading && mountedRef.current) {
      setIsReplayingAudio(true);
    }

    for (const audioFile of audioFiles) {
      try {
        if (requestId !== vocabularyAudioRequestIdRef.current) {
          return;
        }

        // Set up audio session for playback through speaker (iOS only)
        if (Platform.OS === "ios") {
          try {
            await AudioSessionManager.overrideSpeaker();
          } catch {
            // Silent failure for audio session override
          }
        }

        const audioSubjectId = customAudioSource?.subjectId ?? item.subject.id;
        const resolveAudio = audioSubjectId < 0
          ? resolveCustomVocabularyAudioForPlayback
          : resolveOfflineVocabularyAudioUri;
        const cachedAudioUri = await resolveAudio(
          audioSubjectId,
          audioFile
        );

        if (requestId !== vocabularyAudioRequestIdRef.current) {
          return;
        }

        const { sound } = await Audio.Sound.createAsync(
          { uri: cachedAudioUri ?? audioFile.url },
          {
            shouldPlay: true,
            volume: 1.0,
          },
        );

        if (requestId !== vocabularyAudioRequestIdRef.current) {
          sound.setOnPlaybackStatusUpdate(null);
          await sound.unloadAsync();
          return;
        }

        vocabularyAudioSoundRef.current = sound;
        if (showReplayLoading && mountedRef.current) {
          setIsReplayingAudio(false);
        }

        await waitForVocabularySoundToFinish(sound, requestId);
      } catch (error) {
        if (requestId !== vocabularyAudioRequestIdRef.current) {
          return;
        }
        console.error("Failed to play vocabulary audio clip:", error);
      }
    }

    if (showReplayLoading && mountedRef.current) {
      setIsReplayingAudio(false);
    }
    if (mountedRef.current && requestId === vocabularyAudioRequestIdRef.current) {
      setIsVocabularyAudioPlaying(false);
    }
  };

  const handleReplayAudio = () => {
    if (isReplayingAudio) {
      return;
    }

    void playVocabularyAudio({
      force: true,
      showReplayLoading: true,
      answer: correctAnswerText ?? closeAnswerText ?? undefined,
    });
  };

  const showSkipCue = useCallback(() => {
    if (skipCueHideTimerRef.current) {
      clearTimeout(skipCueHideTimerRef.current);
      skipCueHideTimerRef.current = null;
    }

    setSkipCueText("Skipped");

    skipCueOpacity.value = 0;
    skipCueTranslateY.value = 14;
    skipCueOpacity.value = withTiming(1, { duration: 170 });
    skipCueTranslateY.value = withTiming(0, {
      duration: 170,
      easing: Easing.out(Easing.cubic),
    });

    skipCueHideTimerRef.current = setTimeout(() => {
      skipCueOpacity.value = withTiming(0, { duration: 240 }, (finished) => {
        if (finished && mountedRef.current) {
          scheduleOnRN(setSkipCueText, null);
        }
      });
      skipCueTranslateY.value = withTiming(-10, {
        duration: 240,
        easing: Easing.in(Easing.cubic),
      });
      skipCueHideTimerRef.current = null;
    }, SKIP_CUE_VISIBLE_MS);
  }, [skipCueOpacity, skipCueTranslateY]);

  const handleSubmitAnswer = async (
    submission?:
      | { source: "keyboard" | "voice"; answer: string }
      | { source: "choice"; answer: string; choice: ReviewAnswerChoice },
  ) => {
    if (answered || !mountedRef.current || !reviewActiveRef.current) return;
    if (
      !tryStartQuestionSubmission(
        reviewSubmissionGuardRef.current,
        currentQuestionKey,
      )
    ) {
      return;
    }

    const choice = submission?.source === "choice" ? submission.choice : undefined;
    if (choice) {
      setSelectedChoice({ questionKey: currentQuestionKey, text: choice.text });
      userAnswerRef.current = choice.text;
    }
    const isVoiceSubmission = submission?.source === "voice";
    let shouldRefocusInput = !isVoiceSubmission && !choice;

    // Keyboard submits carry the input's finalized native snapshot. Button submits
    // read its synchronous ref, so neither path depends on a React render finishing.
    const answer = (
      submission?.answer ??
      kanaInputRef.current?.flushKana() ??
      userAnswerRef.current
    ).trim();

    if (!answer) {
      // When skipping is enabled, an empty submit asks this item again later
      // instead of validating an answer.
      if (!isVoiceSubmission && allowSkippingReviews && onSkip) {
        if (!finishQuestionOccurrence()) {
          return;
        }
        showSkipCue();
        onSkip(item, questionType);
      } else {
        releaseQuestionSubmissionForRetry(
          reviewSubmissionGuardRef.current,
          currentQuestionKey,
        );
      }
      return;
    }

    if (!isVoiceSubmission) {
      stopVoiceRecognition();
    }

    // Restore the initial font after submitting this question.
    setJitaiFontCycleIndex(0);

    // Needed for the single-kanji vocabulary warning when users input a kanji reading.
    if (!choice && questionType === "reading" && isSingleKanjiVocabularySubject(item.subject)) {
      await ensureVoiceReadingLookupLoaded();
    }

    // Choices have exact grading: a deliberately similar distractor is not a typo.
    let result = choice
      ? (choice.isCorrect ? AnswerCheckerResult.Precise : AnswerCheckerResult.Incorrect)
      : checkAnswerWithDetails(
          answer,
          item.subject,
          questionType,
          answerCheckStudyMaterials,
          questionType === "reading"
            ? {
                singleKanjiReadings:
                  voiceReadingLookupRef.current?.singleKanjiReadings,
                acceptAnyKanjiOnyomiReading,
              }
            : undefined,
        );

    if (!choice) {
      result = resolveReadingModeResult({
        result,
        answer,
        questionType,
        acceptCharactersAsCorrectForReading,
        requireSubjectCharactersForReading,
        subjectCharacters: item.subject.data.characters,
        acceptedReadingAnswers: customAcceptedReadingAnswers,
      });
    }

    // Remove legacy override that was incorrectly marking vocabulary readings as correct for kanji

    if (!mountedRef.current) return;
    setAnswerResult(result);

    // Handle different answer results
    switch (result) {
      case AnswerCheckerResult.Precise:
      case AnswerCheckerResult.Imprecise: {
        const shouldPauseOnCloseAnswer =
          result === AnswerCheckerResult.Imprecise &&
          disableAutoProgressOnCloseAnswer;
        // Correct answer
        setAnswered(true);
        // Complete answer with animation and haptic feedback
        await completeAnswer(
          shouldPauseOnCloseAnswer ? "close" : "correct",
        );

        if (!mountedRef.current) return;

        if (shouldPauseOnCloseAnswer) {
          setIsPausedOnCloseAnswer(true);
          setIsPausedOnWrong(false);
          setIsPausedOnCorrect(false);
          guardShortcut("Enter", PAUSED_SHORTCUT_GUARD_MS);
          setCloseAnswerText(answer);
          setWrongAnswerText(null);
          setCorrectAnswerText(null);
          shouldRefocusInput = false;
          Keyboard.dismiss();
          // Keep behavior consistent with paused-wrong flow: clear the live input while paused.
          userAnswerRef.current = "";
          if (kanaInputRef.current?.clearInput) {
            kanaInputRef.current.clearInput();
          }
          if (isPronunciationAnswerQuestion) {
            playVocabularyAudio({ answer });
          }
          break;
        }

        // If pause on correct is enabled, show accepted answers and wait for user action
        if (disableAutoProgressOnCorrect) {
          setIsPausedOnCloseAnswer(false);
          setIsPausedOnWrong(false);
          setIsPausedOnCorrect(true);
          guardShortcut("Enter", PAUSED_SHORTCUT_GUARD_MS);
          setCorrectAnswerText(answer);
          setCloseAnswerText(null);
          setWrongAnswerText(null);
          shouldRefocusInput = false;
          Keyboard.dismiss();
          // Keep behavior consistent with paused-wrong flow: clear the live input while paused.
          userAnswerRef.current = "";
          if (kanaInputRef.current?.clearInput) {
            kanaInputRef.current.clearInput();
          }
          if (isPronunciationAnswerQuestion) {
            playVocabularyAudio({ answer });
          }
          break;
        }

        // Store this item for the animation
        const characters =
          subject.data.characters ||
          (subject.data.character_images
            ? subject.data.meanings[0].meaning
            : "");
        setPreviousAnswerItem({
          id: item.subject.id,
          subject: item.subject,
          characters: characters,
          meaning: subject.data.meanings[0].meaning,
          backgroundColor: getItemColor(item.subject.object),
          isCorrect: true,
          questionType: questionType,
          answerItemId: item.id,
          correctable: true,
        });

        // Animate the item to the top left
        animateAnsweredItemBox();

        // Clear the input synchronously so the next question starts empty,
        // regardless of whether resetSignal changes (e.g. reading → meaning
        // for the same item) or races with pending IME/state updates.
        userAnswerRef.current = "";
        if (kanaInputRef.current?.clearInput) {
          kanaInputRef.current.clearInput();
        }
        setInputResetNonce((nonce) => nonce + 1);

        // Pronunciation is never played while the answer is still hidden.
        if (isPronunciationAnswerQuestion) {
          playVocabularyAudio({ answer });
        }

        emitAnswer(questionType, true, retryCount > 0, false);
        break;
      }

      case AnswerCheckerResult.OtherKanjiReading:
      case AnswerCheckerResult.WrongReadingType:
      case AnswerCheckerResult.MismatchingOkurigana:
      case AnswerCheckerResult.ContainsInvalidCharacters:
      case AnswerCheckerResult.IsKanjiButWantReading:
      case AnswerCheckerResult.IsReadingButWantMeaning:
      case AnswerCheckerResult.IsMeaningButWantReading:
      case AnswerCheckerResult.IncorrectNConversion:
        // Not correct, but we allow retrying
        if (!mountedRef.current) return;
        setRetryCount((prevCount) => prevCount + 1);
        // Show shake animation and feedback
        await animateShake();
        if (!mountedRef.current) return;
        // A mixed-script typo can be fixed in place. Don't overwrite edits
        // made while the warning was animating.
        if (result !== AnswerCheckerResult.ContainsInvalidCharacters) {
          userAnswerRef.current = "";
          kanaInputRef.current?.clearInput();
        }
        releaseQuestionSubmissionForRetry(
          reviewSubmissionGuardRef.current,
          currentQuestionKey,
        );
        break;

      case AnswerCheckerResult.Incorrect:
        // Definitely incorrect
        if (!mountedRef.current) return;
        setAnswered(true);
        // Complete answer with animation and haptic feedback
        await completeAnswer("incorrect");

        if (!mountedRef.current) return;

        // If pause on wrong is enabled, show the correct answer and wait for user action
        if (disableAutoProgressOnWrong || choice) {
          setIsPausedOnWrong(true);
          setIsPausedOnCloseAnswer(false);
          setIsPausedOnCorrect(false);
          guardShortcut("Enter", PAUSED_SHORTCUT_GUARD_MS);
          // Store the wrong answer to display it
          setWrongAnswerText(answer);
          setCloseAnswerText(null);
          setCorrectAnswerText(null);
          if (isPronunciationAnswerQuestion) {
            playVocabularyAudio();
          }
          shouldRefocusInput = false;
          Keyboard.dismiss();
          // Don't call onAnswer yet - wait for user to choose action
          break;
        }

        // Store this item for the animation
        const incorrectCharacters =
          subject.data.characters ||
          (subject.data.character_images
            ? subject.data.meanings[0].meaning
            : "");
        setPreviousAnswerItem({
          id: item.subject.id,
          subject: item.subject,
          characters: incorrectCharacters,
          meaning: subject.data.meanings[0].meaning,
          backgroundColor: getItemColor(item.subject.object),
          isCorrect: false,
          questionType: questionType,
        });

        // Animate the item to the top left
        animateAnsweredItemBox();

        // Clear the input synchronously (see matching note in the correct branch).
        userAnswerRef.current = "";
        if (kanaInputRef.current?.clearInput) {
          kanaInputRef.current.clearInput();
        }
        setInputResetNonce((nonce) => nonce + 1);

        emitAnswer(questionType, false, true, false);
        break;
    }

    // Re-focus the keyboard after answer is processed
    if (!navigatingToDetail && mountedRef.current && shouldRefocusInput) {
      // If not navigating away, keep the keyboard focused
      setTimeout(() => {
        if (kanaInputRef.current?.focus && mountedRef.current) {
          focusAnswerInput();
        }
      }, 100);
    }
  };

  const handleVoiceAnswerButton = () => {
    if (voiceSessionEnabledRef.current) {
      stopVoiceRecognition();
      return;
    }

    voiceSessionEnabledRef.current = true;
    setVoiceSessionEnabled(true);
    void startVoiceRecognition();
  };

  useSpeechRecognitionEvent("start", () => {
    const capture = voiceCaptureRef.current;
    if (!isVoiceReviewEnabled || capture?.phase !== "starting") {
      return;
    }

    capture.phase = "listening";
    setIsVoiceRecognizing(true);
    setVoiceInterimTranscript("");
    setVoiceError(null);
    latestVoiceResultsRef.current = [];
  });

  useSpeechRecognitionEvent("end", () => {
    nativeVoiceStateRef.current = "inactive";
    // Some native sessions end with only an interim result. Settle that result
    // before releasing its capture; a silent session simply starts listening again.
    pendingVoiceAnswerRef.current?.();
    clearVoiceAnswerTimer();
    const capture = voiceCaptureRef.current;
    if (capture?.phase === "starting" || capture?.phase === "listening") {
      voiceCaptureRef.current = null;
    }

    setIsVoiceRecognizing(false);
    voiceLevel.value = 0;
    // A result accepted before end still owns its 750 ms confirmation delay.
    if (capture?.phase !== "submitting") {
      setVoiceInterimTranscript("");
    }

    const pendingStart = pendingVoiceStartRef.current;
    pendingVoiceStartRef.current = null;
    if (pendingStart) {
      pendingStart();
    } else if (isVoiceRetryPendingRef.current) {
      isVoiceRetryPendingRef.current = false;
      void startVoiceRecognition();
    }
    setVoiceRestartNonce((nonce) => nonce + 1);
  });

  useSpeechRecognitionEvent("volumechange", ({ value }) => {
    if (voiceCaptureRef.current?.phase === "listening") {
      voiceLevel.value = withTiming(Math.max(0, Math.min(1, value / 10)), { duration: 100 });
    }
  });

  useSpeechRecognitionEvent("result", (event) => {
    if (!isVoiceReviewEnabled || !event.results?.length) {
      return;
    }

    const capture = voiceCaptureRef.current;
    if (
      !capture ||
      capture.questionKey !== currentQuestionKey ||
      capture.phase !== "listening"
    ) {
      return;
    }

    if (
      !canListenForVoiceAnswer
    ) {
      return;
    }

    latestVoiceResultsRef.current = event.results.map((result) => ({
      transcript: result.transcript,
      confidence: result.confidence ?? -1,
    }));
    const selected = selectBestVoiceCandidate(latestVoiceResultsRef.current);
    clearVoiceAnswerTimer();

    if (selected.answer && selected.score >= 3) {
      void submitDetectedVoiceAnswer(selected.answer, true, 750);
      return;
    }

    const interimKana = selectMostProbableVoiceKana(latestVoiceResultsRef.current);
    const interim = interimKana ||
      (selected.answer && !KANJI_CHARACTER_REGEX.test(selected.answer) ? selected.answer : "");
    setVoiceInterimTranscript(interim);
    const bestCandidate = pickHigherScoringVoiceCandidate(
      selected,
      interim || voiceInterimTranscript,
    );

    const settleAnswer = () => {
      if (voiceCaptureRef.current !== capture || capture.phase !== "listening") return;
      clearVoiceAnswerTimer();
      if (shouldRetryVoiceReadingFromScriptMismatch(bestCandidate)) {
        stopVoiceRecognition();
        setVoiceError(VOICE_READING_SCRIPT_MISMATCH_ERROR);
        return;
      }

      if (bestCandidate.answer) void submitDetectedVoiceAnswer(bestCandidate.answer, true);
    };

    if (event.isFinal) {
      settleAnswer();
    } else if (bestCandidate.answer) {
      pendingVoiceAnswerRef.current = settleAnswer;
      voiceAnswerTimerRef.current = setTimeout(settleAnswer, 3000);
    }
  });

  useSpeechRecognitionEvent("error", (event) => {
    const capture = voiceCaptureRef.current;
    if (
      !isVoiceReviewEnabled ||
      !capture ||
      capture.phase === "preparing" ||
      capture.phase === "submitting" ||
      event.error === "aborted"
    ) {
      return;
    }

    if (event.error === "no-speech" || event.error === "speech-timeout") {
      cancelVoiceRecognition();
      setVoiceInterimTranscript("");
      return;
    }

    stopVoiceRecognition();

    let message = "Speech recognition failed. Please try again.";
    if (event.error === "not-allowed") {
      message = "Microphone permission denied. Enable it in Settings.";
    } else if (event.message) {
      message = event.message;
    }

    setVoiceError(message);
  });

  const [previousAnswerMenuOpen, setPreviousAnswerMenuOpen] = useState(false);
  useEffect(() => {
    setPreviousAnswerMenuOpen(false);
  }, [previousAnswerItem]);
  const canOfferPreviousMarkWrong =
    canMarkCorrectAnswerWrong &&
    Boolean(onMarkPreviousAnswerWrong) &&
    previousAnswerItem?.isCorrect === true &&
    previousAnswerItem.correctable === true;

  const handlePreviousAnswerPress = () => {
    if (canOfferPreviousMarkWrong) {
      setPreviousAnswerMenuOpen((open) => !open);
      return;
    }
    navigateToPreviousItemDetail();
  };

  const handleMarkPreviousAnswerWrong = () => {
    const previous = previousAnswerItem;
    setPreviousAnswerMenuOpen(false);
    if (!previous || !onMarkPreviousAnswerWrong) return;
    const changed = onMarkPreviousAnswerWrong(
      { id: previous.answerItemId ?? previous.id, subject: previous.subject },
      previous.questionType,
    );
    if (changed) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setPreviousAnswerItem({ ...previous, isCorrect: false, correctable: false });
      return;
    }
    setPreviousAnswerItem({ ...previous, correctable: false });
    Alert.alert(
      "Already Saved",
      "That answer has already been saved, so it can't be marked wrong anymore.",
    );
  };

  // Improve the navigateToPreviousItemDetail function to handle repeated navigation properly
  const navigateToPreviousItemDetail = () => {
    if (!previousAnswerItem || navigatingToDetail) {
      return;
    }

    setNavigatingToDetail(true);
    Keyboard.dismiss();

    if (previousAnswerItem.id <= 0) {
      onViewSubjectDetails?.(previousAnswerItem.id);
      return;
    }

    // Navigate to the subject details page of the previous item
    setTimeout(() => {
      router.push({
        pathname: "/subject/[id]",
        params: {
          id: previousAnswerItem.id.toString(),
          returnToReview: "true",
          initialTab: previousAnswerItem.questionType,
        },
      });
    }, 300);
  };

  // Improve the handleNextQuestion function to maintain focus
  const handleNextQuestion = () => {
    if (retryCount > 0 && !answered) {
      // If they've been retrying but decide to move on, mark it as incorrect
      emitAnswer(questionType, false, true, false);
    }

    // Reset the state for the next question
    userAnswerRef.current = "";
    setAnswered(false);
    setAnswerResult(null);
    setRetryCount(0);
    dismissRetryFeedback();
    setAnkiAnswerRevealed(false);
    setAnkiRevealQuestionKey(null);
    setIsPausedOnWrong(false);
    setIsPausedOnCloseAnswer(false);
    setIsPausedOnCorrect(false);
    setWrongAnswerText(null);
    setCloseAnswerText(null);
    setCorrectAnswerText(null);
    resetInputFeedback();
    // Clear the input's native text for uncontrolled TextInput
    if (kanaInputRef.current?.clearInput) {
      kanaInputRef.current.clearInput();
    }

    // Ensure focus is maintained after animation
    setTimeout(() => {
      if (kanaInputRef.current?.focus) {
        focusAnswerInput();
      }
    }, 350);
  };

  const handleProgressAsCorrect = () => {
    // Store this item for the animation
    const characters =
      subject.data.characters ||
      (subject.data.character_images
        ? subject.data.meanings[0].meaning
        : "");
    setPreviousAnswerItem({
      id: item.subject.id,
      subject: item.subject,
      characters: characters,
      meaning: subject.data.meanings[0].meaning,
      backgroundColor: getItemColor(item.subject.object),
      isCorrect: true,
      questionType: questionType,
      answerItemId: item.id,
      correctable: true,
    });

    // Animate the item to the top left
    animateAnsweredItemBox();

    // Clear input and paused state
    userAnswerRef.current = "";
    setWrongAnswerText(null);
    setCloseAnswerText(null);
    setCorrectAnswerText(null);
    setAnswered(false);
    setAnswerResult(null);
    setRetryCount(0);
    dismissRetryFeedback();
    resetInputFeedback();
    if (kanaInputRef.current?.clearInput) {
      kanaInputRef.current.clearInput();
    }

    setIsPausedOnWrong(false);
    setIsPausedOnCloseAnswer(false);
    setIsPausedOnCorrect(false);
    // Mark as correct and progress
    emitAnswer(questionType, true, retryCount > 0, false);

    // Re-focus input for next question
    setTimeout(() => {
      focusAnswerInput();
    }, 100);
  };

  // Handler for marking a paused non-correct answer as correct (user override)
  const handleMarkCorrect = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    // Store this item for the animation
    const characters =
      subject.data.characters ||
      (subject.data.character_images
        ? subject.data.meanings[0].meaning
        : "");
    setPreviousAnswerItem({
      id: item.subject.id,
      subject: item.subject,
      characters: characters,
      meaning: subject.data.meanings[0].meaning,
      backgroundColor: getItemColor(item.subject.object),
      isCorrect: true,
      questionType: questionType,
      answerItemId: item.id,
      correctable: true,
    });

    // Animate the item to the top left
    animateAnsweredItemBox();

    // Clear input and paused-answer state
    userAnswerRef.current = "";
    setWrongAnswerText(null);
    setCloseAnswerText(null);
    setCorrectAnswerText(null);
    setAnswered(false);
    setAnswerResult(null);
    setRetryCount(0);
    dismissRetryFeedback();
    resetInputFeedback();
    if (kanaInputRef.current?.clearInput) {
      kanaInputRef.current.clearInput();
    }

    setIsPausedOnWrong(false);
    setIsPausedOnCloseAnswer(false);
    setIsPausedOnCorrect(false);
    // Mark as correct (override the wrong answer)
    emitAnswer(questionType, true, false, false);

    // Re-focus input for next question
    setTimeout(() => {
      focusAnswerInput();
    }, 100);
  };

  // Handler for skipping from paused-wrong state (re-queue when supported).
  const handlePausedSkip = () => {
    if ((onSkip || onAskAgain) && !finishQuestionOccurrence()) {
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    // Clear input and wrong answer state
    userAnswerRef.current = "";
    setWrongAnswerText(null);
    setCloseAnswerText(null);
    setRetryCount(0);
    dismissRetryFeedback();
    resetInputFeedback();
    if (kanaInputRef.current?.clearInput) {
      kanaInputRef.current.clearInput();
    }
    // Force a deterministic input reset even if the next question is the
    // same item/type and retryCount doesn't change.
    setInputResetNonce((nonce) => nonce + 1);

    // Reset local state
    setAnswered(false);
    setAnswerResult(null);
    setIsPausedOnWrong(false);
    setIsPausedOnCloseAnswer(false);

    // Prefer explicit skip behavior; fallback to legacy ask-again callback.
    if (onSkip) {
      showSkipCue();
      onSkip(item, questionType);
    } else if (onAskAgain) {
      onAskAgain(item, questionType);
    }

    // Re-focus input for next question
    setTimeout(() => {
      focusAnswerInput();
    }, 100);
  };

  const handleViewDetails = () => {
    setNavigatingToDetail(true);
    Keyboard.dismiss();
    if (onViewSubjectDetails) {
      onViewSubjectDetails(item.subject.id);
      return;
    }
    if (item.subject.id <= 0) return;
    router.push({
      pathname: "/subject/[id]",
      params: {
        id: item.subject.id.toString(),
        returnToReview: "true",
        initialTab: questionType,
      },
    });
  };

  const handleEmbeddedSubjectPress = useCallback(
    (subjectId: number) => {
      if (subjectId <= 0) {
        onViewSubjectDetails?.(subjectId);
        return;
      }
      setNavigatingToDetail(true);
      Keyboard.dismiss();
      router.push({
        pathname: "/subject/[id]",
        params: {
          id: subjectId.toString(),
          returnToReview: "true",
          initialTab: questionType,
        },
      });
    },
    [questionType, onViewSubjectDetails],
  );

  const handleReviewDetailSynonymsChange = useCallback(
    async (synonyms: string[], originalSynonyms: string[]) => {
      if (!apiToken || item.subject.id <= 0) {
        throw new Error("Missing API token");
      }

      const subjectId = item.subject.id;
      const savedMaterial = await saveMeaningSynonyms(
        apiToken, subjectId, originalSynonyms, synonyms
      );
      const savedSynonyms = savedMaterial.data.meaning_synonyms;
      if (!mountedRef.current || studyMaterialContextRef.current.apiToken !== apiToken) return;
      onSynonymAdded?.(subjectId, savedSynonyms);
      if (isCurrentStudyMaterialQuestion()) {
        setLocalStudyMaterials((previousStudyMaterials) => ({
          ...(studyMaterials || {}),
          ...(previousStudyMaterials || {}),
          meaning_synonyms: savedSynonyms,
        }));
      }
    },
    [apiToken, item.subject.id, onSynonymAdded, studyMaterials, isCurrentStudyMaterialQuestion],
  );

  const handleReviewDetailNotePress = useCallback(
    (noteType: StudyMaterialNoteType) => {
      setNoteImageComposerOpen(false);
      setStudyMaterialNoteEditorSession((session) => session + 1);
      setEditingStudyMaterialNoteType(noteType);
      const initialNoteText =
        noteType === "meaning"
          ? effectiveStudyMaterials?.meaning_note || ""
          : effectiveStudyMaterials?.reading_note || "";
      originalNoteSignatureRef.current = getNoteVisualEditorRunsSignature(
        parseFormattedNote(initialNoteText),
      );
      setEditingStudyMaterialNoteText(initialNoteText);
      setStudyMaterialNoteModalVisible(true);
    },
    [effectiveStudyMaterials],
  );

  const closeStudyMaterialNoteModal = useCallback(async () => {
    if (studyMaterialNoteEditorRef.current?.closeLinkPicker()) return;
    if (isSavingStudyMaterialNote || checkingNoteChangesRef.current) return;

    checkingNoteChangesRef.current = true;
    try {
      const currentNoteText =
        (await studyMaterialNoteEditorRef.current?.flush()) ??
        editingStudyMaterialNoteText;
      if (
        getNoteVisualEditorRunsSignature(parseFormattedNote(currentNoteText)) ===
        originalNoteSignatureRef.current
      ) {
        setStudyMaterialNoteModalVisible(false);
        return;
      }

      setEditingStudyMaterialNoteText(currentNoteText);
      Alert.alert("Discard note changes?", "Your changes will not be saved.", [
        { text: "Keep editing", style: "cancel" },
        {
          text: "Discard",
          style: "destructive",
          onPress: () => setStudyMaterialNoteModalVisible(false),
        },
      ]);
    } catch {
      Alert.alert(
        "Unable to close note",
        "Please try again. Your changes are still here.",
      );
    } finally {
      checkingNoteChangesRef.current = false;
    }
  }, [editingStudyMaterialNoteText, isSavingStudyMaterialNote]);

  const handleSaveStudyMaterialNote = useCallback(async () => {
    if (!apiToken || item.subject.id <= 0 || isSavingStudyMaterialNote) {
      return;
    }

    setIsSavingStudyMaterialNote(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      const currentNoteText =
        (await studyMaterialNoteEditorRef.current?.flush()) ??
        editingStudyMaterialNoteText;
      if (currentNoteText !== editingStudyMaterialNoteText) {
        setEditingStudyMaterialNoteText(currentNoteText);
      }

      const subjectId = item.subject.id;
      const updates =
        editingStudyMaterialNoteType === "meaning"
          ? { meaning_note: currentNoteText }
          : { reading_note: currentNoteText };

      const studyMaterialsResponse = await getStudyMaterials(
        apiToken,
        { subject_ids: [subjectId] },
        { skipCache: true },
      );
      const existingMaterial = studyMaterialsResponse?.data?.[0];

      if (existingMaterial) {
        await updateStudyMaterial(apiToken, existingMaterial.id, updates);
      } else {
        try {
          await createStudyMaterial(apiToken, {
            subject_id: subjectId,
            ...updates,
          });
        } catch (createError: any) {
          if (!createError?.message?.includes("422")) {
            throw createError;
          }

          const refreshedMaterials = await getStudyMaterials(
            apiToken,
            { subject_ids: [subjectId] },
            { skipCache: true },
          );
          const refreshedMaterial = refreshedMaterials?.data?.[0];
          if (!refreshedMaterial) {
            throw createError;
          }

          await updateStudyMaterial(apiToken, refreshedMaterial.id, updates);
        }
      }

      await clearStudyMaterialsCache(subjectId);
      setLocalStudyMaterials((previousStudyMaterials) => ({
        ...(studyMaterials || {}),
        ...(previousStudyMaterials || {}),
        ...updates,
      }));
      onStudyMaterialNoteUpdated?.(
        subjectId,
        editingStudyMaterialNoteType,
        currentNoteText,
      );
      setStudyMaterialNoteModalVisible(false);
    } catch (error) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      if (showStudyMaterialPermissionAlert(error)) return;
      Alert.alert(
        "Error",
        `Failed to save note: ${
          error instanceof Error ? error.message : "Unknown error"
        }`,
      );
    } finally {
      setIsSavingStudyMaterialNote(false);
    }
  }, [
    apiToken,
    editingStudyMaterialNoteText,
    editingStudyMaterialNoteType,
    isSavingStudyMaterialNote,
    item.subject.id,
    onStudyMaterialNoteUpdated,
    studyMaterials,
  ]);

  const renderPausedSubjectDetails = () => {
    const subject =
      reviewDetailSubject?.id === item.subject.id
        ? reviewDetailSubject
        : item.subject;
    const data = getSubjectDataRecord(subject);
    const meanings = getSubjectMeanings(subject);
    const readings = getSubjectReadings(subject);
    const userSynonyms = effectiveStudyMaterials?.meaning_synonyms || [];
    const srsStage =
      typeof item.srsStage === "number" ? item.srsStage : undefined;
    const progressionStatus: ReviewDetailProgressionStatus = "success";
    const relatedComponents =
      reviewDetailRelatedSubjects.componentSubjects.map(mapSubjectForDetailGrid);
    const relatedAmalgamations =
      reviewDetailRelatedSubjects.amalgamationSubjects.map(
        mapSubjectForDetailGrid,
      );
    const visuallySimilarSubjects =
      reviewDetailRelatedSubjects.visuallySimilarSubjects.map(
        mapSubjectForDetailGrid,
      );

    if (subject.object === "radical") {
      const characterImages = Array.isArray(data.character_images)
        ? data.character_images
        : [];

      return (
        <RadicalDetails
          embedded
          radical={{
            id: subject.id,
            object: subject.object,
            level: Number(data.level ?? 0),
            characters:
              typeof data.characters === "string" ? data.characters : null,
            meanings,
            mnemonic:
              typeof data.meaning_mnemonic === "string"
                ? data.meaning_mnemonic
                : "",
            characterImages,
            imageUrl: characterImages[0]?.url || null,
            documentUrl:
              typeof data.document_url === "string" ? data.document_url : null,
            amalgamationSubjects: relatedAmalgamations.map((relatedSubject) => ({
              id: relatedSubject.id,
              characters: relatedSubject.characters || "",
              meanings: relatedSubject.meanings,
              readings: relatedSubject.readings,
              level: relatedSubject.level,
            })),
            userSynonyms,
            srsStage,
            meaningNote: effectiveStudyMaterials?.meaning_note || "",
            onEditNote: () => handleReviewDetailNotePress("meaning"),
          }}
          progressionStatus={progressionStatus}
          onSubjectPress={handleEmbeddedSubjectPress}
          userLevel={userData?.level}
          onSynonymsChange={handleReviewDetailSynonymsChange}
        />
      );
    }

    if (subject.object === "kanji") {
      return (
        <KanjiDetails
          embedded
          kanji={{
            id: subject.id,
            object: subject.object,
            level: Number(data.level ?? 0),
            characters:
              typeof data.characters === "string" ? data.characters : "",
            meanings,
            readings,
            meaningMnemonic:
              typeof data.meaning_mnemonic === "string"
                ? data.meaning_mnemonic
                : "",
            readingMnemonic:
              typeof data.reading_mnemonic === "string"
                ? data.reading_mnemonic
                : "",
            meaningHint:
              typeof data.meaning_hint === "string" ? data.meaning_hint : null,
            readingHint:
              typeof data.reading_hint === "string" ? data.reading_hint : null,
            componentSubjects: relatedComponents,
            amalgamationSubjects: relatedAmalgamations.map((relatedSubject) => ({
              id: relatedSubject.id,
              characters: relatedSubject.characters || "",
              meanings: relatedSubject.meanings,
              readings: relatedSubject.readings,
              level: relatedSubject.level,
            })),
            visuallySimilarSubjects: visuallySimilarSubjects.map(
              (relatedSubject) => ({
                id: relatedSubject.id,
                characters: relatedSubject.characters || "",
                meanings: relatedSubject.meanings,
            readings: relatedSubject.readings,
                level: relatedSubject.level,
              }),
            ),
            userSynonyms,
            srsStage,
            meaningNote: effectiveStudyMaterials?.meaning_note || "",
            readingNote: effectiveStudyMaterials?.reading_note || "",
            onEditNote: handleReviewDetailNotePress,
          }}
          progressionStatus={progressionStatus}
          onSubjectPress={handleEmbeddedSubjectPress}
          initialTab={questionType}
          userLevel={userData?.level}
          onSynonymsChange={handleReviewDetailSynonymsChange}
        />
      );
    }

    return (
      <VocabularyDetails
        embedded
        vocabulary={{
          id: subject.id,
          object: subject.object,
          level: Number(data.level ?? 0),
          characters:
            typeof data.characters === "string" ? data.characters : "",
          meanings,
          readings,
          partsOfSpeech: Array.isArray(data.parts_of_speech)
            ? data.parts_of_speech
            : [],
          meaningMnemonic:
            typeof data.meaning_mnemonic === "string"
              ? data.meaning_mnemonic
              : "",
          readingMnemonic:
            typeof data.reading_mnemonic === "string"
              ? data.reading_mnemonic
              : "",
          meaningHint:
            typeof data.meaning_hint === "string" ? data.meaning_hint : null,
          readingHint:
            typeof data.reading_hint === "string" ? data.reading_hint : null,
          componentSubjects: relatedComponents.map((relatedSubject) => ({
            id: relatedSubject.id,
            characters: relatedSubject.characters || "",
            meanings: relatedSubject.meanings,
            readings: relatedSubject.readings,
            level: relatedSubject.level,
          })),
          contextSentences: Array.isArray(data.context_sentences)
            ? data.context_sentences.map((sentence: any) => ({
                ja: sentence?.ja || sentence?.japanese || "",
                en: sentence?.en || sentence?.english || "",
              }))
            : [],
          audioFiles: Array.isArray(data.pronunciation_audios)
            ? data.pronunciation_audios
            : [],
          userSynonyms,
          srsStage,
          meaningNote: effectiveStudyMaterials?.meaning_note || "",
          readingNote: effectiveStudyMaterials?.reading_note || "",
          onEditNote: handleReviewDetailNotePress,
        }}
        progressionStatus={progressionStatus}
        onSubjectPress={handleEmbeddedSubjectPress}
        initialTab={questionType}
        userLevel={userData?.level}
        onSynonymsChange={subject.id > 0 ? handleReviewDetailSynonymsChange : undefined}
      />
    );
  };

  const renderPausedDetailsActionButton = ({
    label,
    iconName,
    color,
    onPress,
    disabled = false,
  }: {
    label: string;
    iconName: React.ComponentProps<typeof Ionicons>["name"];
    color: string;
    onPress: () => void;
    disabled?: boolean;
  }) => (
    <TouchableOpacity
      key={label}
      style={[
        styles.pausedDetailsActionButton,
        pausedUi.buttons.detailsButton,
        isShortLandscapeReview && { minHeight: 30, paddingVertical: 5 },
        { borderColor: `${color}55`, backgroundColor: `${color}22` },
        disabled && styles.pausedActionDisabled,
      ]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.78}
    >
      <Ionicons name={iconName} size={pausedUi.buttons.detailsIconSize} color={color} />
      <Text
        numberOfLines={2}
        adjustsFontSizeToFit
        minimumFontScale={0.82}
        style={[styles.pausedDetailsActionButtonText, pausedUi.buttons.detailsText, { color }]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );

  const renderPausedDetailsActions = () => {
    if (!effectiveShowAnswerStopSubjectDetails) {
      return null;
    }

    const buttons: React.ReactNode[] = [];

    if (isPausedOnWrong) {
      buttons.push(
        renderPausedDetailsActionButton({
          label: "Mark Wrong",
          iconName: "close",
          color: "#f44336",
          onPress: handleProgressAsWrong,
        }),
        renderPausedDetailsActionButton({
          label: "Skip",
          iconName: "play-skip-forward",
          color: "#2196F3",
          onPress: handlePausedSkip,
        }),
        renderPausedDetailsActionButton({
          label: "Mark Correct",
          iconName: "checkmark",
          color: "#4caf50",
          onPress: handleMarkCorrect,
        }),
      );
    } else if (isPausedOnCloseAnswer) {
      buttons.push(
        renderPausedDetailsActionButton({
          label: "Mark Wrong",
          iconName: "close",
          color: "#f44336",
          onPress: handleProgressAsWrong,
        }),
        renderPausedDetailsActionButton({
          label: "Mark Correct",
          iconName: "checkmark",
          color: "#4caf50",
          onPress: handleProgressAsCorrect,
        }),
      );
    } else if (isPausedOnCorrect) {
      if (currentSelectedChoice !== undefined || canMarkCorrectAnswerWrong) buttons.push(
        renderPausedDetailsActionButton({ label: "Mark Wrong", iconName: "close", color: "#f44336", onPress: handleProgressAsWrong }),
      );
      buttons.push(
        renderPausedDetailsActionButton({
          label: "Continue",
          iconName: "chevron-forward",
          color: "#4caf50",
          onPress: handleProgressAsCorrect,
        }),
      );
    }

    if (reviewLeftHandedMode) {
      buttons.reverse();
    }

    if (canReplayPausedAudio) {
      buttons.push(
        renderPausedDetailsActionButton({
          label: isReplayingAudio ? "Replaying" : "Replay",
          iconName: isReplayingAudio ? "sync" : "volume-high",
          color: "#9575cd",
          onPress: () => {
            void handleReplayAudio();
          },
          disabled: isReplayingAudio,
        }),
      );
    }

    if (item.subject.id > 0 && currentSelectedChoice !== "" && showAddSynonymButton && isPausedOnWrong && questionType === "meaning") {
      buttons.push(
        renderPausedDetailsActionButton({
          label: isAddingSynonym ? "Adding" : "Synonym",
          iconName: "add-circle",
          color: "#ff9800",
          onPress: () => {
            void handleAddAsSynonym();
          },
          disabled: isAddingSynonym,
        }),
      );
    }

    // Fixed rows, because Yoga does not re-resolve a percentage flexBasis when
    // only the container width changes, as it does when the sheet is dragged.
    const rows: React.ReactNode[][] = [];
    for (let start = 0; start < buttons.length; start += 3) {
      rows.push(buttons.slice(start, start + 3));
    }

    return (
      <View style={styles.pausedDetailsActions}>
        {rows.map((row, index) => (
          <View key={index} style={styles.pausedDetailsActionRow}>{row}</View>
        ))}
      </View>
    );
  };

  const renderPausedDetailsCorrectAnswer = () => {
    if (!isPausedOnWrong && !isPausedOnCloseAnswer && !(audioPrompt && isPausedOnCorrect)) {
      return null;
    }

    const isCloseAnswer = isPausedOnCloseAnswer;
    const accentColor = isCloseAnswer ? "#ff9800" : isPausedOnCorrect ? "#4caf50" : "#f44336";
    const label = isCloseAnswer ? "Accepted" : "Correct";
    const iconName: React.ComponentProps<typeof Ionicons>["name"] =
      isCloseAnswer ? "warning" : isPausedOnCorrect ? "checkmark-circle" : "close-circle";

    return (
      <View
        style={[
          styles.pausedDetailsCorrectAnswer,
          isShortLandscapeReview && { paddingVertical: 4, marginTop: 5 },
          {
            borderColor: `${accentColor}66`,
            backgroundColor: `${accentColor}16`,
          },
        ]}
      >
        <View
          style={[
            styles.pausedDetailsCorrectAnswerBadge,
            pausedUi.reveal.detailsBadge,
            { backgroundColor: `${accentColor}22` },
          ]}
        >
          <Ionicons
            name={iconName}
            size={pausedUi.reveal.detailsBadgeIconSize}
            color={accentColor}
          />
          <Text
            style={[
              styles.pausedDetailsCorrectAnswerLabel,
              pausedUi.reveal.detailsBadgeLabel,
              { color: accentColor },
            ]}
          >
            {label}
          </Text>
        </View>
        <View style={styles.pausedDetailsAnswerContent}>
          <Text
            selectable
            numberOfLines={pausedUi.reveal.detailsAnswerLines}
            style={[
              styles.pausedDetailsCorrectAnswerText,
              pausedUi.reveal.detailsAnswerText,
              { color: theme.textColor },
              questionType === "reading" && fontStyles.japaneseText,
            ]}
          >
            {pausedCorrectAnswerText}
          </Text>
          {renderAudioAnswerReading("details")}
          {display.resolveMeaning(subject) && <Text selectable style={{color: theme.textSecondary, marginTop: 6}}>
            Meaning translation: {display.meaning(subject)}
          </Text>}
        </View>
      </View>
    );
  };

  const renderStudyMaterialNoteModal = () => (
    <Modal
      visible={studyMaterialNoteModalVisible}
      transparent
      animationType="fade"
      onRequestClose={closeStudyMaterialNoteModal}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={[
          styles.studyMaterialNoteModalOverlay,
          {
            paddingTop: Math.max(16, noteModalInsets.top),
            paddingLeft: Math.max(16, noteModalInsets.left),
            paddingRight: Math.max(16, noteModalInsets.right),
            paddingBottom: resolveBottomActionPadding(noteModalInsets.bottom, 16),
          },
        ]}
      >
        <View
          style={[
            styles.studyMaterialNoteModalContent,
            {
              backgroundColor: theme.cardBackground,
              borderColor: theme.border,
            },
          ]}
        >
          <View style={styles.studyMaterialNoteModalHeader}>
            <Text
              style={[
                styles.studyMaterialNoteModalTitle,
                { color: theme.textColor },
              ]}
            >
              {editingStudyMaterialNoteType === "meaning"
                ? "Meaning Note"
                : "Reading Note"}
            </Text>
            <TouchableOpacity
              style={styles.studyMaterialNoteModalCloseButton}
              onPress={closeStudyMaterialNoteModal}
              disabled={isSavingStudyMaterialNote}
              accessibilityRole="button"
              accessibilityLabel="Close note editor"
            >
              <Ionicons name="close" size={22} color={theme.textColor} />
            </TouchableOpacity>
          </View>

          <FormattedNoteEditor
            ref={studyMaterialNoteEditorRef}
            key={studyMaterialNoteEditorSession}
            containerStyle={styles.studyMaterialNoteEditor}
            style={[
              styles.studyMaterialNoteInput,
              windowHeight <= 700 && { minHeight: 72 },
              {
                borderColor: theme.border,
                color: theme.textColor,
                backgroundColor: theme.isDark
                  ? "rgba(255,255,255,0.05)"
                  : "#ffffff",
              },
            ]}
            autoFocus
            value={editingStudyMaterialNoteText}
            onChangeText={setEditingStudyMaterialNoteText}
            onImageComposerOpenChange={setNoteImageComposerOpen}
            editable={!isSavingStudyMaterialNote}
            onFocus={syncAndroidKeyboardMetrics}
            accessibilityLabel={`${
              editingStudyMaterialNoteType === "meaning"
                ? "Meaning"
                : "Reading"
            } note text`}
            placeholder={`Add your ${editingStudyMaterialNoteType} note here...`}
            placeholderTextColor={theme.textLight}
          />

          <View style={styles.studyMaterialNoteModalButtons}>
            <TouchableOpacity
              style={[
                styles.studyMaterialNoteModalButton,
                {
                  borderColor: theme.border,
                  backgroundColor: theme.cardBackground,
                },
              ]}
              onPress={closeStudyMaterialNoteModal}
              disabled={isSavingStudyMaterialNote}
            >
              <Text
                style={[
                  styles.studyMaterialNoteModalButtonText,
                  { color: theme.textColor },
                ]}
              >
                Cancel
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.studyMaterialNoteModalButton,
                styles.studyMaterialNoteSaveButton,
                { backgroundColor: getItemColor(item.subject.object) },
                { opacity: noteImageComposerOpen ? 0.45 : 1 },
              ]}
              onPress={handleSaveStudyMaterialNote}
              accessibilityRole="button"
              accessibilityLabel="Save note"
              disabled={isSavingStudyMaterialNote || noteImageComposerOpen}
              accessibilityState={{ disabled: isSavingStudyMaterialNote || noteImageComposerOpen }}
            >
              <Text
                style={[
                  styles.studyMaterialNoteModalButtonText,
                  { color: "#ffffff" },
                ]}
              >
                {isSavingStudyMaterialNote ? "Saving..." : "Save note"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );

  const handleOpenReviewSearch = () => {
    Keyboard.dismiss();
    router.push("/review-search");
  };

  // Handler for progressing with a paused incorrect/close answer as wrong.
  const handleProgressAsWrong = () => {
    // Store this item for the animation
    const incorrectCharacters =
      subject.data.characters ||
      (subject.data.character_images
        ? subject.data.meanings[0].meaning
        : "");
    setPreviousAnswerItem({
      id: item.subject.id,
      subject: item.subject,
      characters: incorrectCharacters,
      meaning: subject.data.meanings[0].meaning,
      backgroundColor: getItemColor(item.subject.object),
      isCorrect: false,
      questionType: questionType,
    });

    // Animate the item to the top left
    animateAnsweredItemBox();

    // Clear input and paused-answer state
    userAnswerRef.current = "";
    setWrongAnswerText(null);
    setCloseAnswerText(null);
    setCorrectAnswerText(null);
    setAnswered(false);
    setAnswerResult(null);
    setRetryCount(0);
    dismissRetryFeedback();
    resetInputFeedback();
    if (kanaInputRef.current?.clearInput) {
      kanaInputRef.current.clearInput();
    }

    setIsPausedOnWrong(false);
    setIsPausedOnCloseAnswer(false);
    setIsPausedOnCorrect(false);
    // Mark as wrong and progress
    emitAnswer(questionType, false, true, false);

    // Re-focus input for next question
    setTimeout(() => {
      focusAnswerInput();
    }, 100);
  };

  const handleSubmitOrAdvance = (submittedText?: string) => {
    if (!reviewActiveRef.current) return;
    if (Date.now() < shortcutGuard.current.until) {
      return;
    }

    if (isPausedOnWrong) {
      handleProgressAsWrong();
      return;
    }

    if (isPausedOnCloseAnswer) {
      handleProgressAsCorrect();
      return;
    }

    if (isPausedOnCorrect) {
      handleProgressAsCorrect();
      return;
    }

    if (answered) {
      handleNextQuestion();
      return;
    }

    void handleSubmitAnswer(
      submittedText === undefined
        ? undefined
        : { source: "keyboard", answer: submittedText },
    );
  };

  // Handler for adding wrong answer as a synonym and marking correct
  const handleAddAsSynonym = async () => {
    if (!apiToken || item.subject.id <= 0 || !wrongAnswerText || currentSelectedChoice === "" || isAddingSynonym) return;

    setIsAddingSynonym(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      const subjectId = item.subject.id;
      const newSynonym = wrongAnswerText.trim().toLowerCase();

      // Get existing synonyms
      const existingSynonyms = effectiveStudyMaterials?.meaning_synonyms || [];

      // Check if synonym already exists (shouldn't happen but be safe)
      if (existingSynonyms.some(s => s.toLowerCase() === newSynonym)) {
        // Already exists, just mark as correct
        handleMarkCorrect();
        return;
      }

      const savedMaterial = await saveMeaningSynonyms(
        apiToken, subjectId, existingSynonyms, [...existingSynonyms, newSynonym]
      );
      const updatedSynonyms = savedMaterial.data.meaning_synonyms;

      if (!mountedRef.current || studyMaterialContextRef.current.apiToken !== apiToken) return;
      // The parent map is scoped by subject, while this screen may already show
      // a different question by the time the save finishes.
      onSynonymAdded?.(subjectId, updatedSynonyms);
      if (!isCurrentStudyMaterialQuestion()) return;
      setLocalStudyMaterials((previousStudyMaterials) => ({
        ...(studyMaterials || {}),
        ...(previousStudyMaterials || {}),
        meaning_synonyms: updatedSynonyms,
      }));

      // Mark as correct after successfully adding synonym
      handleMarkCorrect();
    } catch {
      // Show error feedback
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      if (isCurrentStudyMaterialQuestion()) setIsAddingSynonym(false);
    }
  };

  const pronunciationAudios = (item.subject.data as any)?.pronunciation_audios;
  const hasCustomReplayableVocabularyAudio = (
    customAcceptedReadingAnswerOptions ?? []
  ).some(
    (answerOption) =>
      (answerOption.subjectType === "vocabulary" ||
        answerOption.subjectType === "kana_vocabulary") &&
      answerOption.pronunciationAudios.length > 0,
  );
  const hasReplayableVocabularyAudio =
    hasCustomReplayableVocabularyAudio ||
    ((item.subject.object === "vocabulary" ||
      item.subject.object === "kana_vocabulary") &&
      Array.isArray(pronunciationAudios) &&
      pronunciationAudios.length > 0);
  const canReplayPausedAudio =
    isPronunciationAnswerQuestion && hasReplayableVocabularyAudio;
  const canReplayAnkiAudio =
    hasReplayableVocabularyAudio &&
    (isPronunciationAnswerQuestion || effectiveAnkiGroupQuestions);

  const tryHandlePausedShortcutKey = (pressedKey: string): boolean => {
    if (
      !isScreenFocused ||
      noteSubjectPreviewOpen ||
      studyMaterialNoteModalVisible ||
      (!isPausedOnWrong && !isPausedOnCloseAnswer && !isPausedOnCorrect) ||
      navigatingToDetail
    ) {
      return false;
    }

    if (isRepeatedShortcut(pressedKey)) {
      return true;
    }

    if (!pressedKey) {
      return false;
    }

    if (isPausedOnCorrect) {
      if ((currentSelectedChoice !== undefined || canMarkCorrectAnswerWrong) && doesReviewShortcutMatchKey(pressedKey, resolvedReviewIncorrectKeyboardShortcuts.markIncorrect)) {
        guardShortcut(pressedKey);
        handleProgressAsWrong();
        return true;
      }
      if (
        canReplayPausedAudio &&
        doesReviewShortcutMatchKey(
          pressedKey,
          resolvedReviewCorrectKeyboardShortcuts.replayAudio,
        )
      ) {
        guardShortcut(pressedKey);
        void handleReplayAudio();
        return true;
      }

      if (
        doesReviewShortcutMatchKey(
          pressedKey,
          resolvedReviewCorrectKeyboardShortcuts.advanceOnCorrect,
        )
      ) {
        guardShortcut(pressedKey);
        handleProgressAsCorrect();
        return true;
      }

      if (
        doesReviewShortcutMatchKey(
          pressedKey,
          resolvedReviewIncorrectKeyboardShortcuts.openDetails,
        )
      ) {
        guardShortcut(pressedKey);
        handleViewDetails();
        return true;
      }

      return false;
    }

    if (
      canReplayPausedAudio &&
      doesReviewShortcutMatchKey(
        pressedKey,
        resolvedReviewIncorrectKeyboardShortcuts.replayAudio,
      )
    ) {
      guardShortcut(pressedKey);
      void handleReplayAudio();
      return true;
    }

    if (
      doesReviewShortcutMatchKey(
        pressedKey,
        resolvedReviewIncorrectKeyboardShortcuts.markIncorrect,
      )
    ) {
      guardShortcut(pressedKey);
      handleProgressAsWrong();
      return true;
    }

    if (
      doesReviewShortcutMatchKey(
        pressedKey,
        resolvedReviewIncorrectKeyboardShortcuts.markCorrect,
      )
    ) {
      guardShortcut(pressedKey);
      if (isPausedOnCloseAnswer) {
        handleProgressAsCorrect();
      } else {
        handleMarkCorrect();
      }
      return true;
    }

    if (
      !isPausedOnCloseAnswer &&
      doesReviewShortcutMatchKey(
        pressedKey,
        resolvedReviewIncorrectKeyboardShortcuts.askAgain,
      )
    ) {
      guardShortcut(pressedKey);
      handlePausedSkip();
      return true;
    }

    if (
      !isPausedOnCloseAnswer &&
      showAddSynonymButton &&
      questionType === "meaning" &&
      doesReviewShortcutMatchKey(
        pressedKey,
        resolvedReviewIncorrectKeyboardShortcuts.addSynonym,
      ) &&
      !isAddingSynonym
    ) {
      guardShortcut(pressedKey);
      void handleAddAsSynonym();
      return true;
    }

    if (
      doesReviewShortcutMatchKey(
        pressedKey,
        resolvedReviewIncorrectKeyboardShortcuts.openDetails,
      )
    ) {
      guardShortcut(pressedKey);
      handleViewDetails();
      return true;
    }

    return false;
  };

  const handleInputSubmitEditing = (event?: TextInputSubmitEditingEvent) => {
    if (!reviewActiveRef.current) return;
    if (Date.now() < shortcutGuard.current.until) {
      return;
    }

    if (isPausedOnWrong || isPausedOnCloseAnswer || isPausedOnCorrect) {
      tryHandlePausedShortcutKey("Enter");
      return;
    }

    handleSubmitOrAdvance(event?.nativeEvent.text);
  };

  // Get the background color based on question type
  const getBackgroundColor = () => {
    if (!showBackgroundColor) return "#f6f6f6"; // Default background if not showing colors

    // Return color based on item type instead of question type
    return getItemColor(item.subject.object);
  };

  // Helper to check if the answer is correct or only needs a retry
  const isAnswerCorrect = () => {
    return (
      answerResult === AnswerCheckerResult.Precise ||
      answerResult === AnswerCheckerResult.Imprecise
    );
  };

  // Anki mode handlers
  const handleAnkiRevealAnswer = () => {
    setAnkiRevealQuestionKey(currentQuestionKey);
    setAnkiAnswerRevealed(true);

    // In Anki mode, autoplay vocabulary audio when the answer is revealed.
    if (isPronunciationAnswerQuestion || effectiveAnkiGroupQuestions) {
      void playVocabularyAudio();
    }

    // Animate container height expansion using Reanimated with timing for less bounce
    ankiContainerHeight.value = withTiming(1, {
      duration: ANKI_REVEAL_DURATION_MS,
      easing: Easing.out(Easing.cubic),
    });
  };

  const runAnkiPostCollapseTransition = () => {
    const callback = pendingAnkiSubmitCallbackRef.current;
    pendingAnkiSubmitCallbackRef.current = null;
    if (!callback || !mountedRef.current) {
      return;
    }
    setAnkiAnswerRevealed(false);
    setAnkiRevealQuestionKey(null);
    callback();
  };

  // Helper function to submit answer after animation
  const submitAnkiAnswer = (callback: () => void) => {
    // With Undo enabled, record the tap before an exit can cancel the animation.
    if (ankiUndoEnabled) {
      setAnkiAnswerRevealed(false);
      setAnkiRevealQuestionKey(null);
      ankiContainerHeight.value = 0;
      callback();
      return;
    }
    pendingAnkiSubmitCallbackRef.current = callback;
    ankiContainerHeight.value = withTiming(
      0,
      {
        duration: 200,
        easing: Easing.in(Easing.ease),
      },
      (finished) => {
        if (finished) {
          scheduleOnRN(runAnkiPostCollapseTransition);
        }
      },
    );
  };

  const handleAnkiWrongButton = () => {
    if (ankiAskIncorrectPart === true && !isLessonFlow && effectiveAnkiGroupQuestions && (subject.data.readings?.length ?? 0) > 0) {
      setAnkiWrongOptionsVisible(true);
    } else {
      handleAnkiAnswerButton(false);
    }
  };

  const handleAnkiAnswerButton = (
    isCorrect: boolean,
    incorrectParts: "meaning" | "reading" | "both" = "both",
  ) => {
    if (
      !tryStartQuestionSubmission(
        reviewSubmissionGuardRef.current,
        currentQuestionKey,
      )
    ) {
      return;
    }

    // Restore the initial font once an answer is submitted.
    setJitaiFontCycleIndex(0);
    setAnkiWrongOptionsVisible(false);

    const characters =
      subject.data.characters ||
      (subject.data.character_images
        ? subject.data.meanings[0].meaning
        : "");

    if (isCorrect) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      const submit = () => {
        setPreviousAnswerItem({
          id: item.subject.id,
          subject: item.subject,
          characters,
          meaning: subject.data.meanings[0].meaning,
          backgroundColor: getItemColor(item.subject.object),
          isCorrect: true,
          questionType: questionType,
        });
        animateAnsweredItemBox();

        if (
          effectiveAnkiGroupQuestions &&
          (item.subject.data.readings?.length ?? 0) > 0
        ) {
          emitAnswer("meaning", true, false, true);
          emitAnswer("reading", true, false, true);
        } else {
          emitAnswer(questionType, true, false, false);
        }
      };

      // Animate collapse then submit
      submitAnkiAnswer(submit);
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);

      // Animate collapse then submit both as incorrect
      submitAnkiAnswer(() => {
        setPreviousAnswerItem({
          id: item.subject.id,
          subject: item.subject,
          characters,
          meaning: subject.data.meanings[0].meaning,
          backgroundColor: getItemColor(item.subject.object),
          isCorrect: false,
          questionType: questionType,
        });
        animateAnsweredItemBox();

        if (
          effectiveAnkiGroupQuestions &&
          (item.subject.data.readings?.length ?? 0) > 0
        ) {
          const meaningCorrect = incorrectParts === "reading";
          const readingCorrect = incorrectParts === "meaning";
          emitAnswer("meaning", meaningCorrect, !meaningCorrect, true);
          emitAnswer("reading", readingCorrect, !readingCorrect, true);
        } else {
          // Single question type
          emitAnswer(questionType, false, false, false);
        }
      });
    }
  };

  const handleAnkiDetailsButton = () => {
    setNavigatingToDetail(true);
    Keyboard.dismiss();
    setTimeout(() => {
      if (onViewSubjectDetails) {
        onViewSubjectDetails(item.subject.id);
        return;
      }
      if (item.subject.id <= 0) return;
      router.push({
        pathname: "/subject/[id]",
        params: {
          id: item.subject.id.toString(),
          returnToReview: "true",
          initialTab: questionType,
        },
      });
    }, 300);
  };

  const handleAnkiSkipButton = () => {
    if (!onSkip) {
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    submitAnkiAnswer(() => {
      if (!finishQuestionOccurrence()) {
        return;
      }
      showSkipCue();
      onSkip(item, questionType);
    });
  };

  const tryHandleAnkiShortcutKey = (pressedKey: string): boolean => {
    if (
      !effectiveAnkiCardMode ||
      !isScreenFocused ||
      navigatingToDetail ||
      noteSubjectPreviewOpen ||
      studyMaterialNoteModalVisible ||
      pendingAnkiSubmitCallbackRef.current
    ) {
      return false;
    }

    if (isRepeatedShortcut(pressedKey)) {
      return true;
    }

    const action = resolveAnkiReviewShortcutAction({
      key: pressedKey,
      isAnswerRevealed: isCurrentQuestionAnkiRevealed,
      canReplayAudio: canReplayAnkiAudio,
      canSkip: Boolean(allowSkippingReviews && onSkip),
      incorrectShortcuts: resolvedReviewIncorrectKeyboardShortcuts,
      correctShortcuts: resolvedReviewCorrectKeyboardShortcuts,
    });

    if (!action) {
      return false;
    }

    guardShortcut(pressedKey);

    switch (action) {
      case "reveal":
        handleAnkiRevealAnswer();
        break;
      case "markIncorrect":
        handleAnkiWrongButton();
        break;
      case "markCorrect":
        handleAnkiAnswerButton(true);
        break;
      case "skip":
        handleAnkiSkipButton();
        break;
      case "openDetails":
        handleAnkiDetailsButton();
        break;
      case "replayAudio":
        void handleReplayAudio();
        break;
    }

    return true;
  };

  const beginButtonlessAnkiGesture = (event: GestureResponderEvent) => {
    buttonlessGestureStartRef.current = {
      x: event.nativeEvent.pageX,
      y: event.nativeEvent.pageY,
    };
    buttonlessGestureDeltaRef.current = { dx: 0, dy: 0 };
  };

  const trackButtonlessAnkiGesture = (event: GestureResponderEvent) => {
    const start = buttonlessGestureStartRef.current;
    buttonlessGestureDeltaRef.current = {
      dx: event.nativeEvent.pageX - start.x,
      dy: event.nativeEvent.pageY - start.y,
    };
  };

  const releaseAnkiPaneGesture = (event: GestureResponderEvent) => {
    if (
      !effectiveAnkiCardMode ||
      navigatingToDetail ||
      pendingAnkiSubmitCallbackRef.current
    ) {
      return;
    }

    const { dx, dy } = buttonlessGestureDeltaRef.current;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);
    const isTapGesture =
      absDx <= BUTTONLESS_TAP_MOVE_TOLERANCE_PX &&
      absDy <= BUTTONLESS_TAP_MOVE_TOLERANCE_PX;

    // The prompt uses the space above the content-sized card. Keep that
    // background tappable without turning context-hint drags into reveals.
    if (!isCurrentQuestionAnkiRevealed) {
      if (isTapGesture) handleAnkiRevealAnswer();
      return;
    }
    if (!effectiveAnkiButtonlessMode) return;

    const isVerticalSwipe =
      absDy >= BUTTONLESS_SWIPE_TRIGGER_PX &&
      absDy > absDx * BUTTONLESS_VERTICAL_DOMINANCE_RATIO;

    if (isVerticalSwipe) {
      if (dy < 0) {
        handleAnkiDetailsButton();
      } else {
        handleAnkiSkipButton();
      }
      return;
    }

    if (!isTapGesture) {
      return;
    }

    gradeButtonlessTap(event);
  };

  const gradeButtonlessTap = (event: GestureResponderEvent) => {
    if (navigatingToDetail || pendingAnkiSubmitCallbackRef.current) return;
    // A bubbling touch can originate in a text child, so locationX is not
    // necessarily relative to the review pane.
    const { left, width: hitAreaWidth } = buttonlessGestureBoundsRef.current;
    const isLeftHalfTap = event.nativeEvent.pageX < left + hitAreaWidth / 2;
    const isWrongTap = reviewLeftHandedMode ? !isLeftHalfTap : isLeftHalfTap;
    if (isWrongTap) handleAnkiWrongButton();
    else handleAnkiAnswerButton(true);
  };

  const useCompactFloatingOffsets =
    noteModalInsets.top <= 24 || windowHeight <= 720;
  const isPausedSubjectDetailsActive =
    effectiveShowAnswerStopSubjectDetails &&
    (isPausedOnWrong || isPausedOnCloseAnswer || isPausedOnCorrect) &&
    !effectiveAnkiCardMode;
  const sessionCanToggleJitaiFont =
    jitaiEnabled &&
    !audioPrompt &&
    !overridePromptText &&
    Boolean(subject.data.characters);
  const canToggleJitaiFont = sessionCanToggleJitaiFont;
  const isUsingDefaultJitaiFont =
    !jitaiCycleAllFonts && jitaiFontCycleIndex % 2 === 1;
  const sessionShowReviewSearchButton =
    reviewSearchButtonEnabled && !isLessonFlow;
  const showReviewSearchButton = sessionShowReviewSearchButton;
  const sessionShowWrapUpButton =
    isWrapUpAvailable &&
    !isLessonFlow &&
    !isWrapUpMode &&
    !hideReviewWrapUpButton;
  const showWrapUpButton = sessionShowWrapUpButton;
  const sessionShowWrapUpIndicator = isWrapUpMode && !isLessonFlow;
  const showWrapUpIndicator = sessionShowWrapUpIndicator;
  const sessionHasFloatingWrapUpPill =
    sessionShowWrapUpButton || sessionShowWrapUpIndicator;
  const sessionHasFloatingToolButtonsRow =
    sessionShowReviewSearchButton || sessionCanToggleJitaiFont;
  const hasFloatingWrapUpPill =
    !isPausedSubjectDetailsActive && sessionHasFloatingWrapUpPill;
  const hasFloatingToolButtonsRow =
    !isPausedSubjectDetailsActive && sessionHasFloatingToolButtonsRow;
  // On Duo Cover Portrait with a right-side status cutout, idle Focus/Clock/Wi-Fi end
  // at y=174pt centered ~48pt from the right edge, whereas an active Live Activity
  // expands the vertical Dynamic Island + pushed Clock/5G ring down to y=264.3pt.
  // Dock [🏳 Wrap Up] above [Aa]/[🔍] underneath Wi-Fi ONLY when idle (no Live Activity
  // expanding the rail), no open Context Hint or Paused Details sheet, and the docked
  // stack clears the unified lower answer chrome (including tall Japanese keyboards) by >=8pt.
  // Otherwise automatically dock them cleanly left of the 84pt Dynamic Island rail.
  const isCompactShortPortraitReview =
    adaptiveDuoReviewLayout &&
    (isDuoCoverPortraitSideRail ||
      (windowHeight > windowWidth && windowHeight <= 720));
  const questionContainerTopPadding = isCompactShortPortraitReview ? 8 : 16;
  const questionContainerBaseBottomPadding = Platform.OS === "ios" ? 0 : 16;
  const isPausedForDock =
    isPausedOnWrong || isPausedOnCloseAnswer || isPausedOnCorrect;
  const {
    extraWrapUpTextHeight,
    underWifiToolsBottom,
    sessionIsDuoCoverUnderWifiTools,
    isDuoCoverUnderWifiTools,
    useCompactCoverFloatingTools,
    useSingleRowCompactCoverTools,
    floatingWrapUpTop,
    floatingTopPopupOffset,
    floatingOverlayRight,
    floatingToolButtonsTop,
    floatingToolButtonSize,
    floatingSearchButtonRight,
    floatingSearchButtonTop,
    floatingJitaiButtonRight,
    floatingJitaiButtonTop,
  } = resolveReviewFloatingToolsLayout({
    insets: noteModalInsets,
    windowHeight,
    duoPosture,
    systemOcclusion,
    adaptiveDuoReviewLayout,
    reviewHeaderBottom,
    normalizedAppTextScale,
    dockedKeyboardInset,
    pausedScaleExtraHeight,
    effectiveAnkiCardMode,
    isContextHintVisible,
    isPausedWithDetailsSheet:
      isPausedForDock &&
      effectiveShowAnswerStopSubjectDetails &&
      pausedDetailsSheetVisible &&
      !effectiveAnkiCardMode,
    sessionHasFloatingWrapUpPill,
    sessionHasFloatingToolButtonsRow,
    sessionShowReviewSearchButton,
    sessionCanToggleJitaiFont,
    useCompactFloatingOffsets,
    questionContainerBaseBottomPadding,
  });
  const directAnkiPartOfSpeechValues = useMemo(() => {
    const partsOfSpeech = (
      subject.data as {
        parts_of_speech?: (string | null | undefined)[] | null;
      }
    ).parts_of_speech;
    return extractAnkiPartOfSpeechValues(partsOfSpeech);
  }, [subject.data]);
  const [ankiPartOfSpeechValues, setAnkiPartOfSpeechValues] = useState<string[]>(
    directAnkiPartOfSpeechValues,
  );

  useEffect(() => {
    setAnkiPartOfSpeechValues(directAnkiPartOfSpeechValues);
  }, [directAnkiPartOfSpeechValues, item.id]);

  useEffect(() => {
    if (!ankiShowWaniKaniGrammarTags) {
      return;
    }

    if (directAnkiPartOfSpeechValues.length > 0) {
      return;
    }

    let cancelled = false;

    ensureSubjectPartsOfSpeechLookup()
      .then((lookup) => {
        if (cancelled || !mountedRef.current) {
          return;
        }

        const fallbackPartOfSpeechValues = lookup.byId[subject.id] ?? [];
        if (fallbackPartOfSpeechValues.length > 0) {
          setAnkiPartOfSpeechValues(fallbackPartOfSpeechValues);
        }
      })
      .catch((error) => {
        console.error("Error loading part-of-speech fallback data:", error);
      });

    return () => {
      cancelled = true;
    };
  }, [ankiShowWaniKaniGrammarTags, directAnkiPartOfSpeechValues, subject.id]);
  const acceptedMeaningAnswerOptions = useMemo(
    () =>
      uniqueNonEmptyAnswers(
        (item.subject.data.meanings ?? [])
          .filter((meaning: any) => meaning.accepted_answer)
          .map((meaning: any) => meaning.meaning),
      ),
    [item.subject.data.meanings],
  );
  const acceptedReadingAnswerOptions = useMemo(
    () =>
      uniqueNonEmptyAnswers(
        (item.subject.data.readings ?? [])
          .filter((reading: any) => reading.accepted_answer)
          .map((reading: any) => reading.reading),
      ),
    [item.subject.data.readings],
  );
  const pitchAccentCandidateReadings = useMemo(
    () =>
      uniqueNonEmptyAnswers([
        ...((item.subject.data.readings ?? [])
          .map((reading: any) => reading?.reading)
          .filter(
            (reading: unknown): reading is string => typeof reading === "string",
          )),
        item.subject.data.characters,
      ]),
    [item.subject.data.characters, item.subject.data.readings],
  );
  const ankiPitchAccentEntry = useMemo<WaniKaniPitchAccentEntry | null>(() => {
    if (
      (!ankiShowPitchAccentNumbers && !ankiShowPitchAccentGraph) ||
      (item.subject.object !== "vocabulary" &&
        item.subject.object !== "kana_vocabulary")
    ) {
      return null;
    }

    return getWaniKaniPitchAccent(item.subject.id, pitchAccentCandidateReadings);
  }, [
    ankiShowPitchAccentGraph,
    ankiShowPitchAccentNumbers,
    item.subject.id,
    item.subject.object,
    pitchAccentCandidateReadings,
  ]);
  const ankiPitchAccentDisplayValues = useMemo(() => {
    if (!ankiShowPitchAccentNumbers || !ankiPitchAccentEntry) {
      return [];
    }

    return formatPitchAccentNotation(
      ankiPitchAccentEntry.r,
      ankiPitchAccentEntry.p,
    );
  }, [ankiPitchAccentEntry, ankiShowPitchAccentNumbers]);
  const userSynonymAnswerOptions = useMemo(
    () =>
      uniqueNonEmptyAnswers(effectiveStudyMaterials?.meaning_synonyms ?? []),
    [effectiveStudyMaterials?.meaning_synonyms],
  );

  const primaryMeaningAnswer = useMemo(() => {
    const primaryMeaning = (item.subject.data.meanings ?? []).find(
      (meaning: any) => meaning.primary,
    )?.meaning;
    const fallbackMeaning = item.subject.data.meanings?.[0]?.meaning;
    return (
      uniqueNonEmptyAnswers([
        primaryMeaning,
        acceptedMeaningAnswerOptions[0],
        fallbackMeaning,
      ])[0] ?? ""
    );
  }, [acceptedMeaningAnswerOptions, item.subject.data.meanings]);

  const primaryReadingAnswer = useMemo(() => {
    const primaryReading = (item.subject.data.readings ?? []).find(
      (reading: any) => reading.primary,
    )?.reading;
    const fallbackReading = item.subject.data.readings?.[0]?.reading;
    return (
      uniqueNonEmptyAnswers([
        primaryReading,
        acceptedReadingAnswerOptions[0],
        fallbackReading,
      ])[0] ?? ""
    );
  }, [acceptedReadingAnswerOptions, item.subject.data.readings]);

  const audioAnswerReading = audioPrompt
    ? audioPromptReading?.trim() || primaryReadingAnswer || item.subject.data.characters
    : undefined;
  const renderAudioAnswerReading = (appearance: "paused" | "details" | "anki" = "paused") => audioAnswerReading ? (
    <Text
      testID="audio-answer-reading"
      selectable
      style={[
        styles.audioAnswerReading,
        fontStyles.japaneseText,
        { color: appearance === "paused" ? "#ffffff" : theme.textColor },
        appearance === "details" && styles.audioAnswerReadingCompact,
      ]}
    >
      {audioAnswerReading}
    </Text>
  ) : null;

  const otherAcceptedMeaningAnswers = useMemo(() => {
    const primaryMeaningKey = normalizeAnswerKey(primaryMeaningAnswer);
    return acceptedMeaningAnswerOptions.filter(
      (answer) => normalizeAnswerKey(answer) !== primaryMeaningKey,
    );
  }, [acceptedMeaningAnswerOptions, primaryMeaningAnswer]);

  const otherAcceptedReadingAnswers = useMemo(() => {
    const primaryReadingKey = normalizeAnswerKey(primaryReadingAnswer);
    return acceptedReadingAnswerOptions.filter(
      (answer) => normalizeAnswerKey(answer) !== primaryReadingKey,
    );
  }, [acceptedReadingAnswerOptions, primaryReadingAnswer]);

  const acceptedMeaningAnswerKeySet = useMemo(
    () => new Set(acceptedMeaningAnswerOptions.map(normalizeAnswerKey)),
    [acceptedMeaningAnswerOptions],
  );

  const userSynonymsForAnki = useMemo(
    () =>
      userSynonymAnswerOptions.filter(
        (answer) => !acceptedMeaningAnswerKeySet.has(normalizeAnswerKey(answer)),
      ),
    [acceptedMeaningAnswerKeySet, userSynonymAnswerOptions],
  );

  const acceptedMeaningAnswers = useMemo(() => {
    if (!acceptUserSynonymsAsAnswers || userSynonymAnswerOptions.length === 0) {
      return acceptedMeaningAnswerOptions;
    }

    return uniqueNonEmptyAnswers([
      ...acceptedMeaningAnswerOptions,
      ...userSynonymAnswerOptions,
    ]);
  }, [
    acceptUserSynonymsAsAnswers,
    acceptedMeaningAnswerOptions,
    userSynonymAnswerOptions,
  ]);

  const buildCharactersAndReadingAnswerText = useCallback(
    (readingText: string) => {
      const subjectCharacters = item.subject.data.characters?.trim() ?? "";
      const compactReading = readingText.trim();

      if (!subjectCharacters) {
        return compactReading;
      }
      if (!compactReading) {
        return subjectCharacters;
      }

      const normalizedCharacters = normalizeJapaneseReading(subjectCharacters);
      const normalizedReading = normalizeJapaneseReading(compactReading);
      if (
        normalizedCharacters.length > 0 &&
        normalizedCharacters === normalizedReading
      ) {
        return subjectCharacters;
      }

      return `${subjectCharacters}\n${compactReading}`;
    },
    [item.subject.data.characters],
  );

  // Get the correct answer for Anki mode
  const getCorrectAnswer = () => {
    if (effectiveAnkiGroupQuestions) {
      if (item.subject.object === "radical" || !primaryReadingAnswer) {
        // Radicals don't have readings
        return primaryMeaningAnswer;
      }

      return {
        meaning: primaryMeaningAnswer,
        reading: primaryReadingAnswer,
        isGrouped: true,
      };
    }

    if (questionType === "meaning") {
      return primaryMeaningAnswer;
    }

    if (customAcceptedReadingAnswerDisplayText) {
      return customAcceptedReadingAnswerDisplayText;
    }

    if (
      questionType === "reading" &&
      showCharactersAndReadingForReadingQuestion
    ) {
      return buildCharactersAndReadingAnswerText(primaryReadingAnswer);
    }

    if (requireSubjectCharactersForReading) {
      const subjectCharacters = item.subject.data.characters?.trim();
      if (subjectCharacters) {
        return subjectCharacters;
      }
    }

    return primaryReadingAnswer;
  };

  const ankiSupplementaryAnswerRows = useMemo<AnkiSupplementaryAnswerRow[]>(
    () => {
      const rows: AnkiSupplementaryAnswerRow[] = [];

      const shouldShowAcceptedAnswersAndSynonyms =
        ankiShowOtherAcceptedAnswersAndUserSynonyms;
      const shouldShowPartOfSpeech =
        ankiShowWaniKaniGrammarTags && ankiPartOfSpeechValues.length > 0;
      const shouldShowPitchAccentForQuestion =
        shouldShowAnkiPitchAccent(questionType, effectiveAnkiGroupQuestions);
      const shouldShowPitchAccentText =
        shouldShowPitchAccentForQuestion &&
        ankiShowPitchAccentNumbers &&
        ankiPitchAccentDisplayValues.length > 0;
      const shouldShowPitchAccentGraph =
        shouldShowPitchAccentForQuestion &&
        ankiShowPitchAccentGraph &&
        !!ankiPitchAccentEntry;

      const addPitchAccentRow = () => {
        if (!shouldShowPitchAccentText && !shouldShowPitchAccentGraph) {
          return;
        }

        rows.push({
          key: "pitch-accent",
          label: "Pitch accent",
          values: shouldShowPitchAccentText
            ? ankiPitchAccentDisplayValues
            : undefined,
          pitchAccentGraph: shouldShowPitchAccentGraph
            ? (ankiPitchAccentEntry ?? undefined)
            : undefined,
        });
      };

      if (
        !shouldShowAcceptedAnswersAndSynonyms &&
        !shouldShowPartOfSpeech &&
        !shouldShowPitchAccentText &&
        !shouldShowPitchAccentGraph
      ) {
        return rows;
      }

      if (effectiveAnkiGroupQuestions) {
        if (shouldShowAcceptedAnswersAndSynonyms && otherAcceptedMeaningAnswers.length > 0) {
          rows.push({
            key: "other-accepted-meanings",
            label: `Other ${meaningAnswerDisplayLabel} answers`,
            values: otherAcceptedMeaningAnswers,
          });
        }
        if (shouldShowAcceptedAnswersAndSynonyms && otherAcceptedReadingAnswers.length > 0) {
          rows.push({
            key: "other-accepted-readings",
            label: "Other reading answers",
            values: otherAcceptedReadingAnswers,
            japanese: true,
          });
        }
        addPitchAccentRow();
        if (shouldShowPartOfSpeech) {
          rows.push({
            key: "wanikani-part-of-speech",
            label: "Part of speech",
            values: ankiPartOfSpeechValues,
          });
        }
        if (shouldShowAcceptedAnswersAndSynonyms && userSynonymsForAnki.length > 0) {
          rows.push({
            key: "user-synonyms",
            label: "User synonyms",
            values: userSynonymsForAnki,
          });
        }
        return rows;
      }

      if (questionType === "meaning") {
        if (shouldShowAcceptedAnswersAndSynonyms && otherAcceptedMeaningAnswers.length > 0) {
          rows.push({
            key: "other-accepted-meanings",
            label:
              meaningAnswerDisplayLabel === "name"
                ? "Other accepted names"
                : "Other accepted answers",
            values: otherAcceptedMeaningAnswers,
          });
        }
        addPitchAccentRow();
        if (shouldShowPartOfSpeech) {
          rows.push({
            key: "wanikani-part-of-speech",
            label: "Part of speech",
            values: ankiPartOfSpeechValues,
          });
        }
        if (shouldShowAcceptedAnswersAndSynonyms && userSynonymsForAnki.length > 0) {
          rows.push({
            key: "user-synonyms",
            label: "User synonyms",
            values: userSynonymsForAnki,
          });
        }
        return rows;
      }

      if (shouldShowAcceptedAnswersAndSynonyms && otherAcceptedReadingAnswers.length > 0) {
        rows.push({
          key: "other-accepted-readings",
          label: "Other accepted answers",
          values: otherAcceptedReadingAnswers,
          japanese: true,
        });
      }
      addPitchAccentRow();
      if (shouldShowPartOfSpeech) {
        rows.push({
          key: "wanikani-part-of-speech",
          label: "Part of speech",
          values: ankiPartOfSpeechValues,
        });
      }

      return rows;
    },
    [
      ankiShowOtherAcceptedAnswersAndUserSynonyms,
      ankiShowWaniKaniGrammarTags,
      ankiShowPitchAccentGraph,
      ankiShowPitchAccentNumbers,
      ankiPartOfSpeechValues,
      ankiPitchAccentDisplayValues,
      ankiPitchAccentEntry,
      effectiveAnkiGroupQuestions,
      meaningAnswerDisplayLabel,
      otherAcceptedMeaningAnswers,
      otherAcceptedReadingAnswers,
      questionType,
      userSynonymsForAnki,
    ],
  );

  const acceptedReadingAnswerDisplayText = acceptedReadingAnswerOptions.map(
    (reading) => formatKanjiReadingAnswer(
      reading,
      subject.object,
      subject.data.readings ?? [],
      showOnyomiInKatakana,
    ),
  ).join(", ");

  const pausedCorrectAnswerText =
    overridePausedCorrectAnswerText ??
    (questionType === "meaning"
      ? acceptedMeaningAnswers.join(", ")
      : customAcceptedReadingAnswerDisplayText
        ? customAcceptedReadingAnswerDisplayText
      : showCharactersAndReadingForReadingQuestion
        ? buildCharactersAndReadingAnswerText(
            acceptedReadingAnswerDisplayText,
          )
        : acceptedReadingAnswerDisplayText);
  const answerInputPlaceholder =
    questionType === "reading" ? "答え" : "Your Response";

  // Get the display label for the subject type
  const getSubjectTypeLabel = () => {
    const objectType = subject.object as string;
    if (objectType === "radical") return "Radical";
    if (objectType === "kanji") return "Kanji";
    if (objectType === "vocabulary" || objectType === "kana_vocabulary") return "Vocabulary";
    return "";
  };

  // Animation styles using useAnimatedStyle for better performance
  const shakeStyle = useAnimatedStyle(() => {
    return {
      transform: [{ translateX: shakeAnimation.value }],
    };
  });

  // Animation style for progress bar
  const progressBarStyle = useAnimatedStyle(() => {
    "worklet";
    return {
      width: `${interpolate(animatedProgressWidth.value, [0, 100], [0, 100])}%`,
    };
  });

  const shouldPlaceSrsAboveMultipleChoice =
    hideTypedAnswerInput &&
    !isPausedOnWrong &&
    !isPausedOnCloseAnswer &&
    !isPausedOnCorrect;

  // Animation style for SRS card
  const srsCardStyle = useAnimatedStyle(() => {
    return {
      opacity: srsCardOpacity.value,
      transform: [{
        // Enter from above the choices; other modes keep their original motion.
        translateY:
          shouldPlaceSrsAboveMultipleChoice && srsProgressionCardDisplayMode !== "compact"
            ? -srsCardTranslateY.value
            : srsCardTranslateY.value,
      }],
    };
  });

  const skipCueStyle = useAnimatedStyle(() => {
    return {
      opacity: skipCueOpacity.value,
      transform: [{ translateY: skipCueTranslateY.value }],
    };
  });

  // Animation style for Anki container
  const ankiContainerStyle = useAnimatedStyle(() => {
    "worklet";
    return {
      minHeight: interpolate(ankiContainerHeight.value, [0, 1], [80, 130]),
    };
  });

  // Animation style for input glow (feedback)
  const inputGlowStyle = useAnimatedStyle(() => {
    "worklet";
    if (
      effectiveShowAnswerStopSubjectDetails &&
      !effectiveAnkiCardMode &&
      (isPausedOnCorrect || isPausedOnCloseAnswer || isPausedOnWrong)
    ) {
      return {
        shadowColor: "#000000",
        shadowOpacity: 0,
      };
    }
    if (isPausedOnCorrect) {
      return {
        shadowColor: "#4caf50",
        shadowOpacity: 0.9,
      };
    }
    if (isPausedOnCloseAnswer) {
      return {
        shadowColor: "#ff9800",
        shadowOpacity: 0.9,
      };
    }
    if (isPausedOnWrong) {
      return {
        shadowColor: "#f44336",
        shadowOpacity: 0.9,
      };
    }
    if (!answerFeedback) {
      return {
        shadowColor: "#000000",
        shadowOpacity: 0,
      };
    }
    return {
      shadowColor:
        answerFeedback === "correct"
          ? "#4caf50"
          : answerFeedback === "close"
            ? "#ff9800"
            : "#f44336",
      shadowOpacity: interpolate(feedbackOpacity.value, [0, 0.7], [0, 0.9]),
    };
  });

  const isPausedOnAnswer =
    isPausedOnWrong || isPausedOnCloseAnswer || isPausedOnCorrect;
  const shouldUsePausedSubjectDetailsMode =
    effectiveShowAnswerStopSubjectDetails && isPausedOnAnswer && !effectiveAnkiCardMode;
  const shouldShowPausedSubjectDetails =
    shouldUsePausedSubjectDetailsMode && pausedDetailsSheetVisible;
  // The details sheet can rise to the top of short screens, where the floating
  // Wrap Up, search and Jitai buttons would cover its next-card button. None of
  // them is needed during the pause; they return with the next card.
  const showFloatingReviewTools = !shouldUsePausedSubjectDetailsMode;
  // KeyboardAvoidingView owns the active iOS answer's movement. Applying a
  // second layout transition retimes that movement after the keyboard starts.
  const shouldAnimatePausedDetailsLayout =
    effectiveShowAnswerStopSubjectDetails &&
    (Platform.OS !== "ios" || effectiveAnkiCardMode || isPausedOnAnswer);
  const pausedDetailsLayoutTransition = LinearTransition.duration(260).easing(
    Easing.out(Easing.cubic),
  );
  const ankiLayoutTransition = useMemo(
    () => LinearTransition.duration(ANKI_REVEAL_DURATION_MS).easing(Easing.out(Easing.cubic)),
    [],
  );
  const pausedDetailsEntering = SlideInDown.duration(320).easing(
    Easing.out(Easing.cubic),
  );
  const pausedDetailsExiting = SlideOutDown.duration(240).easing(
    Easing.in(Easing.cubic),
  );

  useEffect(() => {
    if (!shouldUsePausedSubjectDetailsMode) {
      if (pausedDetailsRevealTimerRef.current) {
        clearTimeout(pausedDetailsRevealTimerRef.current);
        pausedDetailsRevealTimerRef.current = null;
      }
      if (pausedDetailsSheetVisible) {
        setPausedDetailsSheetVisible(false);
      }
      return;
    }

    if (pausedDetailsSheetVisible) {
      return;
    }

    if (pausedDetailsRevealTimerRef.current) {
      clearTimeout(pausedDetailsRevealTimerRef.current);
    }

    const revealDelayMs =
      Platform.OS === "ios" && iosKeyboardVisible
        ? 320
        : Platform.OS === "android" && androidKeyboardHeight > 0
          ? 240
          : 90;

    pausedDetailsRevealTimerRef.current = setTimeout(() => {
      pausedDetailsRevealTimerRef.current = null;
      if (mountedRef.current) {
        setPausedDetailsSheetVisible(true);
      }
    }, revealDelayMs);

    return () => {
      if (pausedDetailsRevealTimerRef.current) {
        clearTimeout(pausedDetailsRevealTimerRef.current);
        pausedDetailsRevealTimerRef.current = null;
      }
    };
  }, [
    androidKeyboardHeight,
    iosKeyboardVisible,
    pausedDetailsSheetVisible,
    shouldUsePausedSubjectDetailsMode,
  ]);

  const isCurrentAnswerCorrect = isAnswerCorrect();
  const hasCloseAccent = isPausedOnCloseAnswer;
  const hasCorrectAccent =
    isPausedOnCorrect ||
    (answered && isCurrentAnswerCorrect && !isPausedOnCloseAnswer);
  const hasIncorrectAccent =
    isPausedOnWrong ||
    (answered &&
      !isCurrentAnswerCorrect &&
      !isPausedOnCloseAnswer &&
      !isPausedOnCorrect);
  const pausedAnswerText = isPausedOnCorrect
    ? correctAnswerText
    : isPausedOnCloseAnswer
      ? closeAnswerText
      : wrongAnswerText;
  const submitIconName =
    answered || isPausedOnAnswer ? "chevron-forward" : "arrow-forward";
  const isLandscape = windowWidth > windowHeight;
  const isLargeIPadLandscape =
    Platform.OS === "ios" &&
    Platform.isPad &&
    isLandscape &&
    Math.min(windowWidth, windowHeight) >= 800;
  const shouldOffsetSrsCardToSide = isLargeIPadLandscape && iosKeyboardVisible;
  // A short landscape window has room beside the answer card, but not above
  // it once the software keyboard is open. Keep both in the same stable pane
  // across active typing AND standalone paused answer cards.
  const isShortLandscapeReview =
    (Platform.OS === "ios" || Platform.OS === "android") &&
    isLandscape &&
    windowHeight <= FOLDABLE_LAYOUT_METRICS.shortLandscapeMaxHeight;
  const useCompactTypedLayout =
    isShortLandscapeReview &&
    !effectiveAnkiCardMode &&
    !hideTypedAnswerInput &&
    !shouldShowPausedSubjectDetails &&
    !audioPrompt;
  const activeBottomInset = shouldShowPausedSubjectDetails
    ? 0
    : noteModalInsets.bottom;
  // Mirror ReviewKeyboardAvoidingView's iOS paddingBottom (+10pt matches keyboardVerticalOffset).
  // On iOS, IosReviewKeyboardAvoidingView returns { paddingBottom: 0 } when disabled/closed,
  // overriding styles.questionContainer's 16pt bottom padding; on Android, 16pt remains.
  const liveKeyboardInset =
    Platform.OS === "ios" && activeKeyboardHeight > 0
      ? Math.max(0, activeKeyboardHeight - noteModalInsets.bottom + 10)
      : activeKeyboardHeight;
  const liveKeyboardInsetForFallback =
    !shouldUseDockedKeyboardBudget && !isPausedOnAnswer && !hideTypedAnswerInput && !effectiveAnkiCardMode
      ? liveKeyboardInset
      : 0;
  const stableKeyboardInset = shouldUseDockedKeyboardBudget
    ? dockedKeyboardInset
    : liveKeyboardInsetForFallback;
  const paneHeightKeyboardClosed = Math.max(
    0,
    windowHeight -
      reviewHeaderBottom -
      noteModalInsets.bottom -
      questionContainerTopPadding -
      questionContainerBaseBottomPadding,
  );
  const verticalSpaceAboveDockedKeyboard = Math.max(
    0,
    paneHeightKeyboardClosed - stableKeyboardInset,
  );
  // Mode-invariant compact layout & metadata-row flags: NEVER branch on isPausedOnAnswer,
  // hideTypedAnswerInput, or shouldShowPausedSubjectDetails so prompt framing stays locked
  // across Typed <-> Paused Standalone <-> Paused Details <-> Multiple Choice.
  const isCompactVerticalReviewLayout =
    adaptiveDuoReviewLayout &&
    !effectiveAnkiCardMode &&
    !useCompactTypedLayout &&
    (windowHeight <= 720 ||
      effectivePausedRevealScale > 1.05 ||
      effectivePausedButtonScale > 1.05 ||
      normalizedAppTextScale > 1 ||
      (shouldUseDockedKeyboardBudget &&
        verticalSpaceAboveDockedKeyboard <= 320));
  const useCompactMetadataRow =
    adaptiveDuoReviewLayout &&
    !effectiveAnkiCardMode &&
    !useCompactTypedLayout &&
    (isCompactVerticalReviewLayout ||
      verticalSpaceAboveDockedKeyboard <= 440);
  const textScaleReserveFactor =
    1 + Math.max(0, normalizedAppTextScale - 1) * 0.85;
  const metadataWrapsTwoRowsAtLargeText =
    useCompactMetadataRow &&
    normalizedAppTextScale >= 1.2 &&
    subjectJLPTLevel !== null &&
    shouldShowReviewItemMetadata &&
    safeContentWidth <= 420;
  // Rendered vertical chrome budgets: single-row wrapping metadata pills (~34pt, or
  // ~72pt when 3 pills wrap to 2 rows at >=1.2x text scale) vs 3 stacked pills (~104pt),
  // plus ~44pt when voice-status is active. Retry warnings render as zero-layout-shift
  // overlays so triggering them never resizes the prompt or shifts the answer bar.
  const estimatedMetadataHeight = shouldShowReviewItemMetadataInLayout
    ? Math.round(
        (useCompactMetadataRow ? 34 : 104) * textScaleReserveFactor,
      ) + (metadataWrapsTwoRowsAtLargeText ? 38 : 0)
    : 0;
  // Reserve the 44pt voice-status slot steadily from Frame 0 whenever iOS voice
  // reviews are enabled so toggling the microphone or interim transcripts never
  // resizes or shifts the prompt mid-question. Include typed Undo row height
  // whenever onUndoLastAnswer renders above the answer card.
  const estimatedTypedUndoHeight =
    !effectiveAnkiCardMode && Boolean(onUndoLastAnswer)
      ? Math.round(42 * textScaleReserveFactor)
      : 0;
  const estimatedExtraAnswerHeight =
    (isVoiceReviewEnabled
      ? Platform.OS === "ios" ||
        voiceSessionEnabled ||
        voiceError ||
        voiceInterimTranscript
        ? 44
        : 0
      : 0) + estimatedTypedUndoHeight;
  const estimatedChoiceCount = Math.max(2, answerChoices.length || 4);
  const estimatedMultipleChoiceChoicesHeight = Math.round(
    (estimatedChoiceCount * (isCompactVerticalReviewLayout ? 44 : 52) +
      Math.max(0, estimatedChoiceCount - 1) *
        (isCompactVerticalReviewLayout ? 6 : 8) +
      (isCompactVerticalReviewLayout ? 20 : 24)) *
      (1 + Math.max(0, normalizedAppTextScale - 1) * 0.25),
  );
  const estimatedMultipleChoiceCardHeight = Math.round(
    ((isCompactVerticalReviewLayout ? 36 : 44) +
      (isCompactVerticalReviewLayout ? 38 : 44)) *
      (1 + Math.max(0, normalizedAppTextScale - 1) * 0.25),
  ) + estimatedMultipleChoiceChoicesHeight;
  const isCompactPausedCardLayout =
    isPausedOnAnswer && !shouldShowPausedSubjectDetails && windowHeight <= 720;
  // Single unified prompt band shared across Active Typed, Paused Standalone,
  // Paused Details Sheet, and Multiple Choice so switching between keyboard and
  // answer screen produces zero vertical jump (Δy = 0) and zero glyph resize (Δh = 0).
  const answerBarHeight =
    (isCompactVerticalReviewLayout ? 36 : 44) + ANSWER_INPUT_HEIGHT;
  const typedLowerChromeHeight =
    stableKeyboardInset +
    answerBarHeight +
    estimatedMetadataHeight +
    estimatedExtraAnswerHeight;
  const pausedStandaloneLowerChromeHeight =
    (windowHeight <= 720 ? 323 : 384) +
    pausedScaleExtraHeight +
    estimatedMetadataHeight +
    estimatedTypedUndoHeight;
  const mcLowerChromeHeight =
    estimatedMultipleChoiceCardHeight +
    estimatedMetadataHeight +
    estimatedExtraAnswerHeight;
  const hasPausedDetailsExtraActionRow =
    item.subject.id > 0 &&
    ((showAddSynonymButton && questionType === "meaning") ||
      (questionType === "reading" && Boolean(audioPromptReading)));
  // Include scaled text/button chrome and optional second action rows (+ Synonym
  // or Replay Audio) so resolveReviewPausedDetailsHeight accurately caps the sheet
  // below active Dynamic Island / Live Activity occlusion and locked prompts.
  const pausedDetailsExtraChromeHeight =
    Math.round(
      Math.max(0, normalizedAppTextScale - 1) * 135 +
        Math.max(
          0,
          Math.max(effectivePausedRevealScale, effectivePausedButtonScale) - 1,
        ) *
          65,
    ) + (hasPausedDetailsExtraActionRow ? Math.round(52 * textScaleReserveFactor) : 0);
  const detailsSheetChromeHeight =
    (isShortLandscapeReview ? 178 : windowHeight <= 720 ? 204 : 244) +
    pausedDetailsExtraChromeHeight +
    estimatedTypedUndoHeight;
  // On short landscape (height <= 500, e.g., Duo Cover Landscape 678x466 and
  // iPhone 18 Pro Landscape 874x402), Typed & Paused Standalone use the horizontal
  // side-by-side compactTypedLayout, so vertically stacked Multiple Choice and
  // Paused Details must NOT reserve pausedStandaloneLowerChromeHeight (357pt) —
  // doing so would collapse unifiedPromptBandHeight to 0 and crush prompts to 32pt.
  const shortLandscapePausedFullPaneHeight = Math.max(
    0,
    windowHeight -
      reviewHeaderBottom -
      questionContainerTopPadding -
      questionContainerBaseBottomPadding,
  );
  const shortLandscapePausedPromptTarget = Math.max(
    72,
    Math.min(92, Math.round(shortLandscapePausedFullPaneHeight * 0.24)),
  );
  const shortLandscapePausedPanelHeight = Math.max(
    64,
    Math.min(
      140,
      shortLandscapePausedFullPaneHeight -
        detailsSheetChromeHeight -
        shortLandscapePausedPromptTarget,
    ),
  );
  const shortLandscapeMcHeaderReserve = 36;
  const shortLandscapeMcDontKnowReserve = 38;
  const shortLandscapeMcVerticalBudget =
    paneHeightKeyboardClosed -
    estimatedMetadataHeight -
    estimatedExtraAnswerHeight -
    shortLandscapeMcHeaderReserve -
    shortLandscapeMcDontKnowReserve -
    86;
  const shortLandscapeMcChoicesCap = Math.max(110, shortLandscapeMcVerticalBudget);
  const shortLandscapeMcLowerChromeHeight =
    shortLandscapeMcHeaderReserve +
    Math.min(estimatedMultipleChoiceChoicesHeight, shortLandscapeMcChoicesCap) +
    shortLandscapeMcDontKnowReserve +
    estimatedMetadataHeight +
    estimatedExtraAnswerHeight;
  const unifiedLowerChromeHeight =
    isShortLandscapeReview && !useCompactTypedLayout
      ? shouldShowPausedSubjectDetails
        ? detailsSheetChromeHeight + shortLandscapePausedPanelHeight
        : hideTypedAnswerInput && !isPausedOnAnswer
          ? shortLandscapeMcLowerChromeHeight
          : Math.max(typedLowerChromeHeight, pausedStandaloneLowerChromeHeight)
      : hideTypedAnswerInput
        ? Math.max(mcLowerChromeHeight, pausedStandaloneLowerChromeHeight)
        : Math.max(typedLowerChromeHeight, pausedStandaloneLowerChromeHeight);
  const unifiedPromptBandAvailablePaneHeight =
    isShortLandscapeReview && shouldShowPausedSubjectDetails
      ? shortLandscapePausedFullPaneHeight
      : paneHeightKeyboardClosed;
  const unifiedPromptBandHeight = Math.max(
    0,
    unifiedPromptBandAvailablePaneHeight - unifiedLowerChromeHeight,
  );
  // Lock the vertical prompt band across Typed, Paused Standalone, and Multiple
  // Choice (and short <=720pt Paused Details screens) so kanji stays stationary
  // across keyboard/toast transitions, while letting tall >720pt screens (like
  // Duo Unfolded Portrait) reclaim vertical space for a full Paused Details body.
  const useUnifiedPromptBand =
    !effectiveAnkiCardMode &&
    !isContextHintVisible &&
    !useCompactTypedLayout &&
    !(shouldShowPausedSubjectDetails && windowHeight > 720) &&
    !audioPrompt &&
    unifiedPromptBandHeight > 0;
  const estimatedPromptHeight = useCompactTypedLayout
    ? verticalSpaceAboveDockedKeyboard
    : unifiedPromptBandHeight;
  const isImageRadicalPrompt =
    subject.object === "radical" &&
    !subject.data?.characters?.trim() &&
    Boolean(subject.data?.character_images?.length);
  const promptCharacterCount = Math.max(
    Array.from(subject.data?.characters?.trim() ?? "").length,
    isImageRadicalPrompt ? 1 : 0,
  );
  const isVocabularyFrequencyBadgeVisible =
    Boolean(showVocabularyFrequency) &&
    !audioPrompt &&
    !isLessonFlow &&
    (subject.object === "vocabulary" ||
      subject.object === "kana_vocabulary");
  const hasVisiblePreviousAnswerBox =
    !hidePreviousAnswer && Boolean(previousAnswerItem || mixedPrevious);
  const bunproChange = !answered && !isCurrentQuestionAnkiRevealed && srsProgressionCardDisplayMode !== "hidden"
    ? mixedHeader?.progression
    : null;
  const shouldShowSrsProgressionCard =
    !!srsProgression && !bunproChange && srsProgressionCardDisplayMode !== "hidden";
  // Actual VocabularyFrequencyBadge height is 24pt (8pt marginTop + 16pt line height),
  // or 18pt in compact mode (2pt marginTop + 16pt line height) on <=720pt viewports,
  // mode-invariant so "#---" never triggers a resize between Typed and Paused screens.
  const isCompactVocabularyFrequencyBadge =
    isCompactVerticalReviewLayout || windowHeight <= 720;
  const vocabularyFrequencyBadgeReserve =
    adaptiveDuoReviewLayout &&
    isVocabularyFrequencyBadgeVisible &&
    !isContextHintVisible
      ? Math.round(
          (isCompactVocabularyFrequencyBadge ? 18 : 24) * textScaleReserveFactor,
        )
      : 0;
  // Precompute Anki overlay & card budgets before top-clearance/prompt sizing so
  // Anki front <-> revealed never shrinks or remounts the kanji mid-animation.
  const shouldFullyHideAnkiAnswer =
    ankiHideAnswerCompletely && !isCurrentQuestionAnkiRevealed;
  const showAnkiSkipChip =
    allowSkippingReviews && onSkip && !isCurrentQuestionAnkiRevealed;
  const showAnkiReplayButton =
    ankiShowReplayAudioButton &&
    canReplayAnkiAudio &&
    isCurrentQuestionAnkiRevealed &&
    !effectiveAnkiButtonlessMode;
  // Both halves of the buttonless pane grade answers. Keep Undo outside the
  // responder and reserve its space so the stats stay put after the first grade.
  const reserveHeaderUndo = effectiveAnkiButtonlessMode && (ankiUndoEnabled || !!onUndoLastAnswer);
  const compactStats = reserveHeaderUndo || showReviewSettings;
  // Reserve Back, Settings and the optional Undo slot before sizing the three counters.
  // Base this on available space so the layout stays put as the numbers change.
  const statsWidth =
    safeContentWidth -
    HEADER_SIDE_PADDING -
    (duoUnfoldedInlineHeaderPadding?.paddingRight ?? HEADER_SIDE_PADDING) -
    HEADER_ACTION_WIDTH * (reserveHeaderUndo ? 3 : 2);
  const stackStats = showReviewSettings && statsWidth < 3 * MIN_INLINE_STAT_WIDTH * normalizedAppTextScale;
  const statIconSize = stackStats ? 18 : 24;
  const statItemStyle = [
    styles.statItem,
    compactStats && styles.flexibleStatItem,
    stackStats && styles.stackedStatItem,
  ];
  const statTextProps = compactStats
    ? {
        style: [styles.statText, styles.flexibleStatText, stackStats && styles.stackedStatText],
        numberOfLines: 1,
        adjustsFontSizeToFit: true,
      }
    : { style: styles.statText };

  function renderCardAction(
    label: string,
    accessibilityLabel: string,
    icon: "play-skip-forward" | "arrow-undo-outline",
    onPress: () => void,
  ) {
    const color = theme.isDark ? "#D1D5DB" : "#334155";
    return (
      <TouchableOpacity
        style={[
          styles.ankiCardAction,
          theme.isDark ? styles.ankiCardActionDark : styles.ankiCardActionLight,
        ]}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        hitSlop={4}
        activeOpacity={0.85}
        onPress={onPress}
      >
        <Ionicons name={icon} size={16} color={color} />
        <Text style={[styles.ankiCardActionText, { color }]}>{label}</Text>
      </TouchableOpacity>
    );
  }
  const undoAction =
    !reserveHeaderUndo &&
    onUndoLastAnswer &&
    renderCardAction("Undo", "Undo last answer", "arrow-undo-outline", onUndoLastAnswer);
  const hasCardActions = Boolean(showAnkiSkipChip || undoAction);
  // Reserve space before the first grade only when Undo belongs on the card.
  const reserveCardUndo = !reserveHeaderUndo && (ankiUndoEnabled || !!onUndoLastAnswer);
  const willShowAnkiReadingAbovePrompt = Boolean(
    ankiReadingAbovePrompt &&
      effectiveAnkiCardMode &&
      effectiveAnkiGroupQuestions &&
      !audioPrompt &&
      !overridePromptText &&
      (subject.object === "kanji" || subject.object === "vocabulary") &&
      primaryReadingAnswer,
  );
  const ankiReadingAbovePromptReserve = willShowAnkiReadingAbovePrompt
    ? Math.ceil(Math.min(windowWidth * 0.065, 28) * 1.25 * textScaleReserveFactor) + 4
    : 0;
  const willShowAnkiKanjiComposition = Boolean(
    effectiveAnkiCardMode &&
      ankiShowKanjiComposition &&
      subject.object === "vocabulary" &&
      subject.id > 0,
  );
  const willShowAnkiReplayButton = Boolean(
    effectiveAnkiCardMode &&
      ankiShowReplayAudioButton &&
      canReplayAnkiAudio &&
      !effectiveAnkiButtonlessMode,
  );
  const isCompactAnkiViewport = adaptiveDuoReviewLayout && windowHeight <= 720;
  const ankiSrsTier: "micro" | "compact" | "standard" =
    windowHeight <= 560 ||
    (shouldShowAnkiReviewItemMetadata &&
      (Boolean(allowSkippingReviews && onSkip) || reserveCardUndo) &&
      windowHeight <= 720)
      ? "micro"
      : windowHeight <= 760
        ? "compact"
        : "standard";
  const hasAnkiPreCardRowItems =
    shouldShowAnkiReviewItemMetadata || hasCardActions;
  const hasAnkiPreCardRowItemsForSizing =
    shouldShowAnkiReviewItemMetadata ||
    Boolean(allowSkippingReviews && onSkip) ||
    reserveCardUndo;
  const isAnkiCompactPromptSizing =
    effectiveAnkiCardMode && !isContextHintVisible && !audioPrompt;
  const shouldClampAnkiPromptHeight =
    isAnkiCompactPromptSizing ||
    (effectiveAnkiCardMode && isCurrentQuestionAnkiRevealed && !audioPrompt);
  const isDuoTopRightRailForAnkiCard =
    !useCompactTypedLayout &&
    duoPosture.hasReclaimableRightRail &&
    systemOcclusion.topRightRailOcclusionBottom > 0;
  const maxAnkiRevealedContentHeight = Math.min(
    Math.max(200, Math.round(windowHeight * 0.56)),
    isDuoTopRightRailForAnkiCard
      ? Math.max(
          200,
          windowHeight -
            noteModalInsets.bottom -
            Math.ceil(systemOcclusion.topRightRailOcclusionBottom) -
            44 -
            20,
        )
      : Number.POSITIVE_INFINITY,
  );
  const ankiBannerHeight = isCompactAnkiViewport ? 36 : 44;
  const ankiPrimaryAnswerContentHeight =
    (isCompactAnkiViewport ? 18 : 44) +
    (effectiveAnkiGroupQuestions && !willShowAnkiReadingAbovePrompt ? 54 : 26);
  const ankiSupplementaryContentHeight =
    ankiSupplementaryAnswerRows.length > 0
      ? (isCompactAnkiViewport ? 6 : 10) +
        ankiSupplementaryAnswerRows.reduce(
          (total, row) => total + (row.pitchAccentGraph ? 76 : 34),
          0,
        )
      : 0;
  const ankiCompositionContentHeight = willShowAnkiKanjiComposition
    ? isCompactAnkiViewport
      ? 72
      : 88
    : 0;
  const ankiReplayContentHeight = willShowAnkiReplayButton ? 42 : 0;
  const ankiButtonsContentHeight = effectiveAnkiButtonlessMode
    ? 0
    : isCompactAnkiViewport
      ? 66
      : 100;
  const rawAnkiContentHeight = Math.round(
    (ankiPrimaryAnswerContentHeight +
      ankiSupplementaryContentHeight +
      ankiCompositionContentHeight) *
      (1 + Math.max(0, normalizedAppTextScale - 1) * 0.85) +
      ankiReplayContentHeight +
      ankiButtonsContentHeight *
        (1 + Math.max(0, normalizedAppTextScale - 1) * 0.45),
  );
  const estimatedRevealedAnkiCardHeight =
    Math.min(maxAnkiRevealedContentHeight, rawAnkiContentHeight) +
    ankiBannerHeight;
  const shouldReserveAnkiInlineSrsSlot =
    effectiveAnkiCardMode &&
    !isLessonFlow &&
    srsProgressionCardDisplayMode === "normal" &&
    !isContextHintVisible &&
    !useCompactTypedLayout;
  // Deterministic pre-card row height (never driven by live onLayout state) so
  // hiding the Skip chip on Anki reveal never bumps kanji fontSize mid-animation.
  // At appTextSizeScale >= 1.2x with JLPT + Level + SRS badges, chips wrap to
  // two rows on narrow/cover widths (~78pt), so reserve that height upfront.
  const ankiPreCardWrapsTwoRows =
    shouldShowAnkiReviewItemMetadata &&
    ((showJLPTLevel && normalizedAppTextScale >= 1.2 && safeContentWidth <= 420) ||
      (Boolean(allowSkippingReviews && onSkip) &&
        reserveCardUndo &&
        safeContentWidth <= 466));
  const ankiPreCardRowHeightForSizing = hasAnkiPreCardRowItemsForSizing
    ? Math.round(
        (ankiPreCardWrapsTwoRows
          ? 88
          : normalizedAppTextScale > 1
            ? 52
            : shouldShowAnkiReviewItemMetadata &&
                (Boolean(allowSkippingReviews && onSkip) ||
                  reserveCardUndo)
              ? 44
              : 38) * textScaleReserveFactor,
      )
    : 0;
  const ankiPreCardOverlayReserveBase = effectiveAnkiCardMode
    ? ankiPreCardRowHeightForSizing +
      (shouldReserveAnkiInlineSrsSlot && !shouldOffsetSrsCardToSide
        ? Math.round(
            (ankiSrsTier === "micro"
              ? 44
              : ankiSrsTier === "compact"
                ? 52
                : 62) * textScaleReserveFactor,
          )
        : 0)
    : 0;
  // Keep top prompt corridor clear on ALL devices/postures whenever floating Wrap Up,
  // [Aa]/[Search], Previous Answer, or compact top SRS overlays would horizontally
  // intersect the centered prompt (computed from session-level flags BEFORE SRS tiering).
  const reclaimPromptRightForClearance =
    !useCompactTypedLayout &&
    duoPosture.hasReclaimableRightRail &&
    !isContextHintVisible;
  const promptViewportTopY = reviewHeaderBottom + questionContainerTopPadding;
  const promptCenterX = reclaimPromptRightForClearance
    ? windowWidth / 2
    : noteModalInsets.left +
      (windowWidth - noteModalInsets.left - noteModalInsets.right) / 2;
  const prelimSrsReserve =
    !isLessonFlow && srsProgressionCardDisplayMode === "normal"
      ? Math.round((windowHeight <= 720 ? 30 : 40) * textScaleReserveFactor)
      : 0;
  const prelimAnkiOverlayReserve = isContextHintVisible
    ? (hasAnkiPreCardRowItems
        ? ankiPreCardOverlayHeight > 0
          ? ankiPreCardOverlayHeight
          : Math.max(ankiPreCardRowHeightForSizing, 38)
        : 0) + 14
    : ankiPreCardOverlayReserveBase;
  const prelimPromptHeightForWidth = shouldClampAnkiPromptHeight
    ? Math.max(
        isContextHintVisible ? 44 : 72,
        windowHeight -
          reviewHeaderBottom -
          noteModalInsets.bottom -
          estimatedRevealedAnkiCardHeight -
          prelimAnkiOverlayReserve -
          ankiReadingAbovePromptReserve -
          (questionContainerTopPadding + questionContainerBaseBottomPadding),
      )
    : Math.max(
        40,
        unifiedPromptBandHeight -
          prelimSrsReserve -
          vocabularyFrequencyBadgeReserve,
      );
  const promptTextScaleMultiplier = isImageRadicalPrompt ? 1 : normalizedAppTextScale;
  // Keep the original size limits for open hints and short landscape layouts.
  const baselinePromptCharacterSize = useCompactTypedLayout
    ? Math.min(contextHintPromptSize, 64)
    : contextHintPromptSize;
  // Reserve clearance around the floating tools using the full prompt width
  // whenever the prompt won't shrink to fit the available height.
  const prelimRenderedCharSize =
    !reviewAutoShrinkPrompt || (effectiveAnkiCardMode && !shouldClampAnkiPromptHeight)
      ? baselinePromptCharacterSize * promptTextScaleMultiplier
      : Math.min(
          contextHintPromptSize * promptTextScaleMultiplier,
          Math.max(32, Math.floor((prelimPromptHeightForWidth * 0.92) / 1.45)),
        );
  const estimatedPromptRenderedWidth = Math.min(
    Math.max(120, safeContentWidth - 24),
    promptCharacterCount * prelimRenderedCharSize,
  );
  const floatingWrapUpEstimatedWidth = useCompactCoverFloatingTools
    ? Math.ceil((isWrapUpMode ? 92 : 86) * normalizedAppTextScale)
    : isWrapUpMode
      ? Math.ceil(186 * normalizedAppTextScale)
      : Math.ceil(114 * normalizedAppTextScale);
  // On Duo Cover Portrait and compact short portrait screens (<=720pt), evaluate
  // prompt clearance against the deterministic single-row top tool envelope
  // ([Wrap Up] [Aa] [Search] at reviewHeaderBottom + 6..40) even while Duo Cover
  // tools are parked under Wi-Fi (0-LA) so mid-question Dynamic Island expansions
  // (Dictation mic or incoming Live Activity) never move or resize the prompt,
  // while keeping top clearance to ~36pt instead of stealing ~72-130pt.
  const coverEnvelopeOverlayRight =
    isDuoCoverPortraitSideRail &&
    noteModalInsets.right >= IPHONE_DUO_METRICS.sideRailInsetThreshold
      ? noteModalInsets.right + 12
      : 16 + noteModalInsets.right;
  const coverEnvelopeWrapUpTop = reviewHeaderBottom + 8;
  const coverEnvelopeToolButtonsTop = reviewHeaderBottom + 6;
  const coverEnvelopeToolButtonSize = 34;
  const coverEnvelopeToolSlotWidth =
    (sessionShowReviewSearchButton ? coverEnvelopeToolButtonSize + 6 : 0) +
    (sessionCanToggleJitaiFont ? coverEnvelopeToolButtonSize + 6 : 0);
  const coverEnvelopeWrapUpRight =
    coverEnvelopeOverlayRight + coverEnvelopeToolSlotWidth;
  const coverEnvelopeToolRowRight =
    coverEnvelopeOverlayRight +
    (sessionCanToggleJitaiFont && sessionShowReviewSearchButton
      ? coverEnvelopeToolButtonSize + 6
      : 0);
  const floatingWrapUpLeftX = sessionHasFloatingWrapUpPill
    ? useCompactCoverFloatingTools
      ? windowWidth - coverEnvelopeWrapUpRight - floatingWrapUpEstimatedWidth
      : !sessionIsDuoCoverUnderWifiTools
        ? windowWidth - floatingOverlayRight - floatingWrapUpEstimatedWidth
        : windowWidth
    : windowWidth;
  const floatingToolRowLeftX = sessionHasFloatingToolButtonsRow
    ? useCompactCoverFloatingTools
      ? windowWidth - coverEnvelopeToolRowRight - coverEnvelopeToolButtonSize
      : !sessionIsDuoCoverUnderWifiTools
        ? windowWidth -
          (sessionCanToggleJitaiFont
            ? floatingJitaiButtonRight
            : floatingSearchButtonRight) -
          floatingToolButtonSize
        : windowWidth
    : windowWidth;
  const coverEnvelopeSingleRowBottomY = Math.max(
    sessionHasFloatingToolButtonsRow
      ? coverEnvelopeToolButtonsTop + coverEnvelopeToolButtonSize
      : 0,
    sessionHasFloatingWrapUpPill
      ? coverEnvelopeWrapUpTop + Math.ceil(30 + extraWrapUpTextHeight)
      : 0,
  );
  const floatingRow1BottomY = useCompactCoverFloatingTools
    ? coverEnvelopeSingleRowBottomY
    : sessionIsDuoCoverUnderWifiTools
      ? floatingTopPopupOffset + 46
      : floatingWrapUpTop + Math.ceil(36 + extraWrapUpTextHeight);
  const floatingRow2BottomY = useCompactCoverFloatingTools
    ? coverEnvelopeSingleRowBottomY
    : floatingToolButtonsTop + floatingToolButtonSize;
  const promptHalfWidth = estimatedPromptRenderedWidth / 2;
  const promptHorizontallyReachesRow2 =
    sessionHasFloatingToolButtonsRow &&
    (useCompactCoverFloatingTools || !sessionIsDuoCoverUnderWifiTools) &&
    promptHalfWidth > Math.max(0, floatingToolRowLeftX - promptCenterX - 8);
  const promptHorizontallyReachesPreviousBox =
    hasVisiblePreviousAnswerBox &&
    promptHalfWidth >
      Math.max(0, promptCenterX - (noteModalInsets.left + 84) - 8);
  const promptHorizontallyReachesRow1Base =
    (sessionHasFloatingWrapUpPill &&
      (useCompactCoverFloatingTools || !sessionIsDuoCoverUnderWifiTools) &&
      promptHalfWidth > Math.max(0, floatingWrapUpLeftX - promptCenterX - 8)) ||
    promptHorizontallyReachesPreviousBox;
  const shouldReserveTopCompactSrsSlotBase =
    !isLessonFlow &&
    !effectiveAnkiCardMode &&
    !useCompactTypedLayout &&
    !isContextHintVisible &&
    srsProgressionCardDisplayMode === "compact";
  const computeCoverWrapUpPromptTopPadding = (reserveTopCompactSrs: boolean) => {
    if (
      !adaptiveDuoReviewLayout ||
      (effectiveAnkiCardMode && !isAnkiCompactPromptSizing) ||
      isContextHintVisible ||
      useCompactTypedLayout ||
      audioPrompt ||
      promptCharacterCount < 1
    ) {
      return 0;
    }
    // Single-row compact tools end ~40pt below the header, while the scaled
    // previous-answer box extends ~58pt below answeredItemTopMargin; reserve the
    // deeper edge when wide 5+ character prompts reach the left column.
    let clearanceBottomY =
      useSingleRowCompactCoverTools && promptHorizontallyReachesPreviousBox
        ? answeredItemTopMargin + 62
        : 0;
    if (promptHorizontallyReachesRow2) {
      clearanceBottomY = Math.max(clearanceBottomY, floatingRow2BottomY + 6);
    } else if (promptHorizontallyReachesRow1Base || reserveTopCompactSrs) {
      clearanceBottomY = Math.max(
        clearanceBottomY,
        (reserveTopCompactSrs
          ? Math.max(
              floatingRow1BottomY,
              floatingTopPopupOffset + Math.ceil(38 * normalizedAppTextScale),
            )
          : floatingRow1BottomY) + 4,
      );
    }
    return clearanceBottomY > 0
      ? Math.max(0, clearanceBottomY - promptViewportTopY)
      : 0;
  };
  const baseCoverWrapUpPromptTopPadding = computeCoverWrapUpPromptTopPadding(
    shouldReserveTopCompactSrsSlotBase,
  );
  const rawBelowWordAfterTopPad = Math.max(
    0,
    unifiedPromptBandHeight -
      baseCoverWrapUpPromptTopPadding -
      vocabularyFrequencyBadgeReserve,
  );
  const rawBelowWordNoPad = Math.max(
    0,
    unifiedPromptBandHeight - vocabularyFrequencyBadgeReserve,
  );
  // On tight Duo Cover / short portrait screens (<=720pt) where top tools +
  // metadata leave <138pt (or <105pt at >=1.2x text scale), route the brief
  // SRS progression toast cleanly into the top corridor (mode-invariant!) so
  // reserving a below-word toast slot never crushes vocabulary prompts.
  const shouldRouteTightSrsToTopCorridor =
    adaptiveDuoReviewLayout &&
    !effectiveAnkiCardMode &&
    !isContextHintVisible &&
    !useCompactTypedLayout &&
    (useCompactCoverFloatingTools || !sessionIsDuoCoverUnderWifiTools) &&
    ((useCompactCoverFloatingTools &&
      unifiedPromptBandHeight - baseCoverWrapUpPromptTopPadding < 138) ||
      ((sessionHasFloatingWrapUpPill || sessionHasFloatingToolButtonsRow) &&
        normalizedAppTextScale >= 1.2 &&
        rawBelowWordAfterTopPad < 105));
  const shouldReserveTopCompactSrsSlot =
    shouldReserveTopCompactSrsSlotBase ||
    (!isLessonFlow &&
      srsProgressionCardDisplayMode === "normal" &&
      shouldRouteTightSrsToTopCorridor);
  const coverWrapUpPromptTopPadding = shouldReserveTopCompactSrsSlot
    ? computeCoverWrapUpPromptTopPadding(true)
    : baseCoverWrapUpPromptTopPadding;
  // Keep normal SRS progression toast below the word on typed, MC, paused, and Anki
  // screens; reserve top-corridor compact popup for explicit "compact" setting, open
  // context hints, ultra-short landscape (<=500pt), or extreme tight stacks.
  const shouldUseCompactSrsProgressionCard =
    shouldShowSrsProgressionCard &&
    (srsProgressionCardDisplayMode === "compact" ||
      isContextHintVisible ||
      useCompactTypedLayout ||
      isShortLandscapeReview ||
      shouldRouteTightSrsToTopCorridor);
  // The locked band budgets for a tall Kana keyboard and a paused answer.
  // A plain portrait prompt can instead center in the full visible pane when
  // the space on either side already clears the tools and progression card.
  const visiblePromptHeight = questionContainerTopPadding + (
    hideTypedAnswerInput
      ? unifiedPromptBandHeight
      : paneHeightKeyboardClosed - liveKeyboardInset - answerBarHeight -
        estimatedMetadataHeight - estimatedExtraAnswerHeight
  );
  const promptLineHeightRatio = isImageRadicalPrompt ? 1.15 : 1.45;
  const scaledPromptSize = baselinePromptCharacterSize * promptTextScaleMultiplier;
  const canCenterPrompt =
    useUnifiedPromptBand &&
    !isLandscape &&
    !isCompactVerticalReviewLayout &&
    duoPosture.kind === "none" &&
    !isPausedOnAnswer &&
    !isLessonFlow &&
    !overridePromptText &&
    !hasContextHint &&
    !isVocabularyFrequencyBadgeVisible &&
    coverWrapUpPromptTopPadding === 0;
  const centeredPromptClearance = canCenterPrompt
    ? (visiblePromptHeight - scaledPromptSize * promptLineHeightRatio) / 2 +
      (isImageRadicalPrompt ? 0 : reviewPromptBottomLeading(scaledPromptSize))
    : 0;
  const standardSrsReserve = Math.round(54 * textScaleReserveFactor) + 10;
  const srsBelowWordTier: "micro" | "compact" | "standard" =
    rawBelowWordAfterTopPad < 160 ||
    (windowHeight <= 720 && rawBelowWordNoPad < 180)
      ? "micro"
      : rawBelowWordAfterTopPad < 260 && centeredPromptClearance < standardSrsReserve
        ? "compact"
        : "standard";
  const shouldRenderBelowWordSrsProgressionCard =
    shouldShowSrsProgressionCard && !shouldUseCompactSrsProgressionCard;
  // Pre-reserve the below-word SRS toast slot continuously across Typed, Paused
  // Standalone, Paused Details, and MC whenever "normal" SRS cards are enabled
  // so kanji never shifts or resizes on toast pop-in/out or mode transitions.
  const shouldReserveBelowWordSrsSlot =
    !isLessonFlow &&
    srsProgressionCardDisplayMode === "normal" &&
    !effectiveAnkiCardMode &&
    !useCompactTypedLayout &&
    !isShortLandscapeReview &&
    !isContextHintVisible &&
    !shouldRouteTightSrsToTopCorridor;
  const belowWordSrsReserveHeight =
    (shouldRenderBelowWordSrsProgressionCard || shouldReserveBelowWordSrsSlot) &&
    !effectiveAnkiCardMode &&
    !useCompactTypedLayout &&
    !isShortLandscapeReview &&
    !isContextHintVisible
      ? srsBelowWordTier === "standard"
        ? standardSrsReserve
        : Math.round((srsBelowWordTier === "micro" ? 30 : 40) * textScaleReserveFactor) + 6
      : 0;
  const centerInVisiblePane =
    centeredPromptClearance > 0 && centeredPromptClearance >= belowWordSrsReserveHeight;
  const hasAnkiInlineSrsOverlay =
    effectiveAnkiCardMode &&
    shouldShowSrsProgressionCard &&
    !shouldUseCompactSrsProgressionCard &&
    Boolean(srsProgression);
  const ankiInlineSrsReserveHeight =
    (hasAnkiInlineSrsOverlay || shouldReserveAnkiInlineSrsSlot) &&
    !shouldOffsetSrsCardToSide
      ? Math.round(
          (ankiSrsTier === "micro"
            ? 44
            : ankiSrsTier === "compact"
              ? 52
              : 62) * textScaleReserveFactor,
        )
      : 0;
  const ankiPreCardOverlayInset = effectiveAnkiCardMode
    ? (hasAnkiPreCardRowItems
        ? Math.max(ankiPreCardOverlayHeight, ankiPreCardRowHeightForSizing, 38)
        : 0) + ankiInlineSrsReserveHeight
    : 0;
  // For scrollable Anki + open context hints, clip PromptScrollView right
  // above the measured overlay row height (instead of the worst-case 2-row
  // sizing budget) so revealed 1-row metadata never wastes ~55pt of dead space.
  const ankiContextScrollBottomInset = effectiveAnkiCardMode
    ? (hasAnkiPreCardRowItems
        ? ankiPreCardOverlayHeight > 0
          ? ankiPreCardOverlayHeight
          : Math.max(ankiPreCardRowHeightForSizing, 38)
        : 0) + ankiInlineSrsReserveHeight
    : 0;
  const ankiPreCardOverlayInsetForSizing = effectiveAnkiCardMode
    ? ankiPreCardRowHeightForSizing + ankiInlineSrsReserveHeight
    : 0;
  const ankiPreCardOverlayJustification =
    shouldShowAnkiReviewItemMetadata && hasCardActions
      ? "space-between"
      : hasCardActions
        ? "flex-end"
        : "flex-start";
  // On wide foldable landscape screens (e.g., Duo Unfolded Landscape 951x669),
  // place the kanji/Translate column beside the context sentences card so the
  // card stays roomy even with the keyboard up and expands when dismissed.
  const isWideFoldableSideContextHint =
    adaptiveDuoReviewLayout &&
    isContextHintVisible &&
    !effectiveAnkiCardMode &&
    !useCompactTypedLayout &&
    !isPausedOnAnswer &&
    !hideTypedAnswerInput &&
    isLandscape &&
    safeContentWidth >= 700;
  // Reserve top clearance whenever open context sentences top-align the prompt
  // (`characterWrapperWithOpenHint`), including Anki mode (where PR #152 also
  // pairs Jitai toggling with open vocabulary context hints). Clear Row 2
  // ([Aa]/[Search]) whenever the estimated prompt width reaches it horizontally
  // (or when a wide foldable side-by-side context column spans the right half).
  const openContextHintTopPadding = isContextHintVisible
    ? isDuoCoverUnderWifiTools
      ? shouldUseCompactSrsProgressionCard && srsProgression
        ? Math.max(56, Math.ceil(52 * normalizedAppTextScale))
        : hasVisiblePreviousAnswerBox
          ? 48
          : 8
      : hasFloatingToolButtonsRow &&
          (promptHorizontallyReachesRow2 || isWideFoldableSideContextHint)
        ? Math.max(
            hasFloatingWrapUpPill ? 74 : 44,
            floatingRow2BottomY + 6 - promptViewportTopY,
          )
        : hasFloatingWrapUpPill ||
            hasFloatingToolButtonsRow ||
            hasVisiblePreviousAnswerBox ||
            (shouldUseCompactSrsProgressionCard && srsProgression)
          ? Math.max(
              44,
              (shouldUseCompactSrsProgressionCard && srsProgression
                ? Math.max(
                    floatingRow1BottomY,
                    floatingTopPopupOffset +
                      Math.ceil(38 * normalizedAppTextScale),
                  )
                : floatingRow1BottomY) +
                4 -
                promptViewportTopY,
            )
          : 8
    : 0;
  const ankiRevealedAvailablePromptHeight =
    shouldClampAnkiPromptHeight
      ? Math.max(
          isContextHintVisible ? 44 : 72,
          windowHeight -
            reviewHeaderBottom -
            noteModalInsets.bottom -
            estimatedRevealedAnkiCardHeight -
            (isContextHintVisible
              ? ankiContextScrollBottomInset + 14
              : ankiPreCardOverlayInsetForSizing) -
            ankiReadingAbovePromptReserve -
            Math.max(coverWrapUpPromptTopPadding, openContextHintTopPadding) -
            (questionContainerTopPadding + questionContainerBaseBottomPadding),
        )
      : Number.POSITIVE_INFINITY;
  const pausedSubjectDetailsPanelHeight = resolveReviewPausedDetailsHeight({
    windowWidth,
    windowHeight,
    insets: noteModalInsets,
    duoPosture,
    systemOcclusion,
    adaptiveDuoReviewLayout,
    isShortLandscapeReview,
    shortLandscapePausedPanelHeight,
    reviewHeaderBottom,
    sessionIsDuoCoverUnderWifiTools,
    useUnifiedPromptBand,
    promptViewportTopY,
    unifiedPromptBandHeight,
    belowWordSrsReserveHeight,
    detailsSheetChromeHeight,
    openContextHintReserveHeight: isContextHintVisible
      ? openContextHintTopPadding + Math.round(92 * textScaleReserveFactor)
      : 0,
  });
  const pausedDetailsAvailablePromptHeight = Math.max(
    64,
    windowHeight -
      reviewHeaderBottom -
      noteModalInsets.bottom -
      detailsSheetChromeHeight -
      pausedSubjectDetailsPanelHeight -
      coverWrapUpPromptTopPadding -
      vocabularyFrequencyBadgeReserve -
      belowWordSrsReserveHeight -
      (questionContainerTopPadding + questionContainerBaseBottomPadding),
  );
  // Compute prompt height purely from deterministic precomputed budgets (never from
  // live-animating PromptScrollView onLayout frames) so keyboard pop-up/dismiss
  // and Paused Answer transitions never shrink or bounce kanji mid-flight.
  const availablePromptHeight =
    !effectiveAnkiCardMode && !audioPrompt
      ? shouldShowPausedSubjectDetails &&
        windowHeight > 720 &&
        !useCompactTypedLayout
        ? pausedDetailsAvailablePromptHeight
        : Math.max(
            0,
            estimatedPromptHeight -
              coverWrapUpPromptTopPadding -
              vocabularyFrequencyBadgeReserve -
              belowWordSrsReserveHeight,
          )
      : shouldClampAnkiPromptHeight
        ? ankiRevealedAvailablePromptHeight
        : Number.POSITIVE_INFINITY;
  // Convert available box height into an unscaled font size using the measured CJK
  // glyph line-box ratio (1.45 * fontSize) while accounting for StyleSheet's global
  // appTextSizeScale preprocessor, keeping glyphs cleanly inside the locked box.
  // Image-only SVG radicals render via <SvgXml width={size} height={size}> which is
  // NOT scaled by the Text fontSize preprocessor, so keep promptTextScaleMultiplier = 1.
  const isLargeTextSingleCharacter =
    promptCharacterCount === 1 && promptTextScaleMultiplier > 1;
  const heightConstrainedPromptSize = Number.isFinite(availablePromptHeight)
    ? Math.max(
        Math.round(32 / promptTextScaleMultiplier),
        Math.floor(
          (availablePromptHeight * (isLargeTextSingleCharacter ? 0.98 : 0.95)) /
            ((isImageRadicalPrompt
              ? 1.15
              : isShortLandscapeReview && shouldShowPausedSubjectDetails
                ? 1.45
                : isLargeTextSingleCharacter
                  ? 1.04
                  : 1.28) *
              promptTextScaleMultiplier),
        ),
      )
    : contextHintPromptSize;
  // In side-by-side Short Landscape (flex 1 prompt + flex 2 answer), cap multi-char
  // prompts against the actual left-column width so 5-8 char words never overflow
  // behind the previous-answer chip or into the answer pane.
  const compactTypedLeftColumnWidthCap =
    useCompactTypedLayout && promptCharacterCount >= 4
      ? Math.max(
          20,
          Math.floor(
            Math.max(120, (safeContentWidth - 48) / 3) /
              (promptCharacterCount * promptTextScaleMultiplier),
          ),
        )
      : Number.POSITIVE_INFINITY;
  // Apply height clamping on short/compact viewports (<=720pt, landscape, tight
  // precomputed keyboard space), Anki cards, or whenever text/character scaling
  // would exceed the available vertical box.
  const needsCompactHeightClamp =
    useCompactTypedLayout ||
    isCompactVerticalReviewLayout ||
    windowHeight <= 720 ||
    isLandscape ||
    shouldClampAnkiPromptHeight ||
    promptTextScaleMultiplier > 1 ||
    (Number.isFinite(availablePromptHeight) &&
      contextHintPromptSize *
        promptTextScaleMultiplier *
        (isImageRadicalPrompt ? 1.15 : 1.45) >
        availablePromptHeight);
  const isCompactShortContextHint =
    isContextHintVisible &&
    (windowHeight <= 720 ||
      (stableKeyboardInset > 0 && verticalSpaceAboveDockedKeyboard <= 440)) &&
    !effectiveAnkiCardMode;
  const isTypedContextHint =
    isContextHintVisible && !effectiveAnkiCardMode && !isPausedOnAnswer && !hideTypedAnswerInput;
  const isContextHintKeyboardDownExpanded =
    isCompactShortContextHint && isTypedContextHint && activeKeyboardHeight === 0;
  // Open hints are outside the locked prompt band. Use the actual keyboard
  // on this display so a shorter keyboard can give space back to the examples.
  // Side-by-side layouts keep the answer bar in a separate column.
  const effectiveContextHintPaneHeight =
    isContextHintKeyboardDownExpanded ||
    (isCompactShortContextHint && isTypedContextHint && isTrustedLiveKeyboardHeight)
      ? Math.max(
          0,
          paneHeightKeyboardClosed -
            liveKeyboardInset -
            (useCompactTypedLayout ? 0 : answerBarHeight + estimatedMetadataHeight + estimatedExtraAnswerHeight),
        )
      : estimatedPromptHeight;
  // Share the available height between the prompt and the scrollable examples.
  // Reserve at least one translated sentence, then keep the selected font size
  // whenever it fits. A dismissed keyboard gives that space back to the prompt.
  const stackedContextHeight =
    effectiveContextHintPaneHeight -
    openContextHintTopPadding -
    (isVocabularyFrequencyBadgeVisible ? Math.round(24 * textScaleReserveFactor) : 0) -
    (shouldShowContextHintControls ? 48 : 12) -
    20;
  const contextHintPromptCap = (() => {
    if (!isContextHintVisible || effectiveAnkiCardMode) return Number.POSITIVE_INFINITY;
    if (isWideFoldableSideContextHint) return Math.round(58 / normalizedAppTextScale);
    if (isCompactShortContextHint) {
      const minHeight = shouldUseCompactSrsProgressionCard && srsProgression ? 34 : 38;
      if (!isTypedContextHint || useCompactTypedLayout || !adaptiveDuoReviewLayout) {
        return Math.round(minHeight / normalizedAppTextScale);
      }
      // Additional sentences can scroll. Give them up to half of a short pane.
      const sentenceReserve = displayedContextSentencesHint.length > 1
        ? Math.max(56, Math.min(96, stackedContextHeight / 2))
        : 56;
      const availableSize = (stackedContextHeight - sentenceReserve) / 1.32;
      return Math.floor(Math.max(minHeight, availableSize) / normalizedAppTextScale);
    }
    if (normalizedAppTextScale > 1) return Math.round(52 / normalizedAppTextScale);
    if (isTypedContextHint && adaptiveDuoReviewLayout) return Number.POSITIVE_INFINITY;
    return stableKeyboardInset > 0 && verticalSpaceAboveDockedKeyboard <= 540
      ? 48
      : Number.POSITIVE_INFINITY;
  })();
  const effectivePromptCharacterSize = (() => {
    if (!reviewAutoShrinkPrompt) return baselinePromptCharacterSize;

    const rawSize = !adaptiveDuoReviewLayout
      ? baselinePromptCharacterSize
      : useCompactTypedLayout
        ? Math.min(
            contextHintPromptSize,
            64,
            heightConstrainedPromptSize,
            compactTypedLeftColumnWidthCap,
          )
        : (!effectiveAnkiCardMode || shouldClampAnkiPromptHeight) && needsCompactHeightClamp
          ? Math.min(contextHintPromptSize, heightConstrainedPromptSize)
          : contextHintPromptSize;
    const compactAnkiDetailCap =
      shouldClampAnkiPromptHeight &&
      windowHeight <= 720 &&
      (willShowAnkiKanjiComposition || currentAnkiKanjiComposition.length > 0)
        ? Math.round(52 / normalizedAppTextScale)
        : Number.POSITIVE_INFINITY;
    return Math.min(
      rawSize,
      contextHintPromptCap,
      compactAnkiDetailCap,
    );
  })();
  const renderedPromptGlyphHeight = Math.ceil(
    effectivePromptCharacterSize * promptTextScaleMultiplier * promptLineHeightRatio,
  );
  const promptContentHeight = centerInVisiblePane
    ? visiblePromptHeight
    : Number.isFinite(availablePromptHeight) ? availablePromptHeight : estimatedPromptHeight;
  const estimatedPromptTopY =
    (centerInVisiblePane ? reviewHeaderBottom : promptViewportTopY + coverWrapUpPromptTopPadding) +
    Math.max(0, (promptContentHeight - renderedPromptGlyphHeight) / 2);
  const answeredItemLeft = noteModalInsets.left;
  const answeredItemEstimatedHalfWidth = (() => {
    if (mixedPrevious) {
      const charCount = Math.max(1, Array.from(mixedPrevious.title.trim()).length);
      return Math.min(200, Math.max(80, charCount * 22 + 24)) / 2;
    }
    if (previousAnswerItem) {
      const isRadicalImg =
        previousAnswerItem.subject.object === "radical" &&
        !previousAnswerItem.subject.data?.characters?.trim();
      const charCount = Math.max(
        1,
        Array.from(previousAnswerItem.characters?.trim() ?? "").length,
      );
      return (isRadicalImg ? 80 : Math.min(200, Math.max(80, charCount * 30 + 24))) / 2;
    }
    return ANSWERED_ITEM_ESTIMATED_HALF_WIDTH;
  })();
  const answeredItemPromptCenterX = useCompactTypedLayout
    ? noteModalInsets.left +
      16 +
      Math.max(0, windowWidth - noteModalInsets.left - noteModalInsets.right - 48) / 6
    : promptCenterX;
  const answeredItemPromptCenterY = (() => {
    if (audioPrompt) {
      return Math.min(
        windowHeight * 0.42,
        promptViewportTopY + Math.max(60, estimatedPromptHeight / 2),
      );
    }
    if (useCompactTypedLayout) {
      return promptViewportTopY + Math.max(40, verticalSpaceAboveDockedKeyboard / 2);
    }
    const rawCenterY = estimatedPromptTopY + renderedPromptGlyphHeight / 2;
    return Math.min(
      Math.max(answeredItemTopMargin + ANSWERED_ITEM_BOX_HEIGHT / 2, rawCenterY),
      windowHeight * 0.45,
    );
  })();
  const answeredItemStartOffsetX = Math.max(
    0,
    answeredItemPromptCenterX - answeredItemEstimatedHalfWidth - answeredItemLeft,
  );
  const answeredItemStartOffsetY = Math.max(
    0,
    answeredItemPromptCenterY - ANSWERED_ITEM_BOX_HEIGHT / 2 - answeredItemTopMargin,
  );
  // Animation style for the answered item box
  const answeredItemBoxStyle = useAnimatedStyle(() => {
    const remaining = 1 - boxProgress.value;
    return {
      transform: [
        { translateX: remaining === 0 ? 0 : answeredItemStartOffsetX * remaining },
        { translateY: remaining === 0 ? 0 : answeredItemStartOffsetY * remaining },
        { scale: 1 - 0.4 * boxProgress.value },
      ],
      opacity: boxOpacity.value,
    };
  }, [answeredItemStartOffsetX, answeredItemStartOffsetY]);
  const shouldPlaceSkipCueBelowWord =
    Boolean(skipCueText) &&
    !effectiveAnkiCardMode &&
    !isContextHintVisible &&
    !useCompactTypedLayout &&
    !shouldRenderBelowWordSrsProgressionCard &&
    estimatedPromptTopY < floatingTopPopupOffset + 42;
  // Use the spare space ahead of the counters, or the first row below the
  // divider. The previous answer is rendered by the mixed session, outside
  // this screen, and can be up to 120pt wide after its animation.
  const headerStageWidth = statsWidth - 3 * MAX_STAT_WIDTH - 16;
  const stageInHeader = headerStageWidth >= 200;
  const stageLeft = noteModalInsets.left + HEADER_SIDE_PADDING + 120 + 16;
  const stageRight = noteModalInsets.right + HEADER_SIDE_PADDING;
  const firstToolLeft = Math.min(floatingWrapUpLeftX, floatingToolRowLeftX);
  const stageRightWithTools = isDuoCoverUnderWifiTools || !showFloatingReviewTools
    ? stageRight
    : Math.max(stageRight, windowWidth - firstToolLeft + 8);
  const yieldToolsForStage = !!bunproChange && !stageInHeader &&
    windowWidth - stageLeft - stageRightWithTools < 96 * normalizedAppTextScale;
  const stageEndInset = yieldToolsForStage ? stageRight : stageRightWithTools;
  const bunproIndicator = bunproChange && (
    <BunproStageIndicator
      progression={bunproChange}
      foregroundColor={getReadableTextColor(getBackgroundColor())}
      compact={!stageInHeader && windowWidth - stageLeft - stageEndInset < 150 * normalizedAppTextScale}
    />
  );
  // When single-row top tools occupy the top corridor (Duo Cover 1-LA / Dictation
  // or short <=720pt portrait phones), yield that row briefly while a top SRS or
  // skip toast is visible so the toast never overlaps Wrap Up / [Aa] / [Search].
  const hideFloatingToolsForTopToast =
    useSingleRowCompactCoverTools &&
    ((shouldUseCompactSrsProgressionCard && Boolean(srsProgression)) ||
      (Boolean(skipCueText) && !shouldPlaceSkipCueBelowWord));
  // On short landscape screens (<=500pt height, e.g., standard iPhone Landscape
  // 874x402 and Duo Cover Landscape 678x466), hiding floating tools while the
  // keyboard is open prevents Wrap Up / [Aa] / [Search] from overlapping the
  // right-column answer banner/input in the narrow band above the keyboard.
  const hideFloatingToolsForShortLandscapeKeyboard =
    useCompactTypedLayout && activeKeyboardHeight > 0;
  const shouldRenderFloatingReviewTools =
    !extraStudyComplete &&
    showFloatingReviewTools &&
    !yieldToolsForStage &&
    !hideFloatingToolsForTopToast &&
    !hideFloatingToolsForShortLandscapeKeyboard;
  const promptOverflowsUnifiedBand =
    useUnifiedPromptBand &&
    availablePromptHeight < renderedPromptGlyphHeight;
  const compactContextHintScrollMaxHeight = isWideFoldableSideContextHint
    ? Math.max(
        110,
        Math.floor(
          effectiveContextHintPaneHeight -
            openContextHintTopPadding -
            24,
        ),
      )
    : Math.max(
        48,
        Math.min(
          isContextHintKeyboardDownExpanded
            ? 320
            : displayedContextSentencesHint.length > 1
              ? 128
              : 136,
          Math.floor(
            stackedContextHeight -
              Math.ceil(effectivePromptCharacterSize * normalizedAppTextScale * 1.32),
          ),
        ),
      );
  const multipleChoiceMaxHeight = (() => {
    const headerReserve = isCompactVerticalReviewLayout ? 36 : 44;
    const dontKnowReserve = isCompactVerticalReviewLayout ? 38 : 44;
    const minPromptReserve =
      (isCompactVerticalReviewLayout ? 86 : 120) +
      belowWordSrsReserveHeight +
      vocabularyFrequencyBadgeReserve;
    const verticalBudget =
      windowHeight -
      reviewHeaderBottom -
      activeBottomInset -
      (questionContainerTopPadding + questionContainerBaseBottomPadding) -
      estimatedMetadataHeight -
      headerReserve -
      dontKnowReserve -
      minPromptReserve;
    return Math.max(
      useCompactTypedLayout ||
        windowHeight <= FOLDABLE_LAYOUT_METRICS.shortLandscapeMaxHeight
        ? Math.max(110, verticalBudget)
        : isCompactVerticalReviewLayout
          ? Math.ceil(236 * (1 + Math.max(0, normalizedAppTextScale - 1) * 0.25))
          : Math.ceil(272 * (1 + Math.max(0, normalizedAppTextScale - 1) * 0.35)),
      verticalBudget,
    );
  })();
  const {
    reclaimPortraitRightSafeArea,
    reclaimAnswerRightSafeArea,
    rightRailObstacleBottom,
    reviewMetadataNeedsRightRailClearance,
    typedUndoNeedsRightRailClearance,
    srsBelowWordNeedsRightRailClearance,
    reclaimAnkiCardRightSafeArea,
    ankiMetadataNeedsRightRailClearance,
    ankiCardActionsNeedsRightRailClearance,
    srsAnkiNeedsRightRailClearance,
    reclaimPromptRightSafeArea,
    duoCoverPromptHorizontalPadding,
    srsTopPopupLeftInset,
    srsTopPopupRightInset,
  } = resolveReviewRightRailReclaim({
    windowWidth,
    windowHeight,
    safeContentWidth,
    insets: noteModalInsets,
    duoPosture,
    systemOcclusion,
    useCompactTypedLayout,
    isPausedOnAnswer,
    shouldShowPausedSubjectDetails,
    hideTypedAnswerInput,
    activeBottomInset,
    pausedSubjectDetailsPanelHeight,
    detailsSheetChromeHeight,
    pausedScaleExtraHeight,
    questionContainerBaseBottomPadding,
    estimatedMultipleChoiceCardHeight,
    estimatedExtraAnswerHeight,
    estimatedTypedUndoHeight,
    stableKeyboardInset,
    answerBarHeight,
    estimatedMetadataHeight,
    belowWordSrsReserveHeight,
    sessionIsDuoCoverUnderWifiTools,
    underWifiToolsBottom,
    isCurrentQuestionAnkiRevealed,
    estimatedRevealedAnkiCardHeight,
    hasAnkiPreCardRowItems: Boolean(hasAnkiPreCardRowItems),
    ankiPreCardOverlayHeight,
    isContextHintVisible,
    sessionHasFloatingWrapUpPill,
    hasVisiblePreviousAnswerBox,
    hideFloatingToolsForTopToast,
    normalizedAppTextScale,
  });
  const activeRetryFeedbackMessage =
    showRetryFeedback &&
    answerResult &&
    !isPausedOnAnswer &&
    !hideTypedAnswerInput &&
    !effectiveAnkiCardMode
      ? getAnswerFeedback(answerResult, questionType)
      : null;
  const {
    isCompactRetryFeedback,
    retryFeedbackMarginBottom,
    retryFeedbackPillMaxWidth,
    shouldShowRetryFeedbackBelowWord,
    shouldShowRetryFeedbackBannerOverlay,
    retryFeedbackBannerOverlayRightInset,
  } = resolveReviewRetryOverlayLayout({
    activeRetryFeedbackMessage,
    windowWidth,
    windowHeight,
    safeContentWidth,
    insets: noteModalInsets,
    normalizedAppTextScale,
    isCompactVerticalReviewLayout,
    useCompactTypedLayout,
    isContextHintVisible,
    audioPrompt: Boolean(audioPrompt),
    srsBelowWordTier,
    iosKeyboardAvoidingEnabled,
    activeKeyboardHeight,
    retryObservedKeyboardHeight,
    activeBottomInset,
    questionContainerBaseBottomPadding,
    estimatedMetadataHeight,
    estimatedExtraAnswerHeight,
    reclaimAnswerRightSafeArea,
    rightRailObstacleBottom,
    overridePromptText: Boolean(overridePromptText),
    isImageRadicalPrompt,
    effectivePromptCharacterSize,
    estimatedPromptTopY,
    renderedPromptGlyphHeight,
    isVocabularyFrequencyBadgeVisible,
    vocabularyFrequencyBadgeReserve,
  });

  const renderReviewMetadata = (inRow = false, clearRightRail = false) => {
    const showLevelAndSrs =
      shouldShowReviewItemMetadata &&
      (inRow || !isContextHintVisible || isWideFoldableSideContextHint);
    if (!showLevelAndSrs && subjectJLPTLevel === null) {
      return null;
    }

    return (
      <View
        style={[
          styles.reviewMetadataStack,
          ((!inRow && useCompactMetadataRow) ||
            (inRow && (windowHeight <= 720 || safeContentWidth >= 320))) &&
            styles.reviewMetadataStackCompactRow,
          inRow && styles.reviewMetadataStackInRow,
          clearRightRail && { paddingRight: noteModalInsets.right },
        ]}
        pointerEvents="none"
      >
        <JLPTLevelChip level={subjectJLPTLevel} />
        {showLevelAndSrs && reviewSubjectLevel !== null && <View style={styles.reviewMetadataPill}>
          <Ionicons name="school-outline" size={13} color="white" />
          <Text style={styles.reviewMetadataText}>{`Level ${reviewSubjectLevel}${subject.id <= 0 ? "+" : ""}`}</Text>
        </View>}
        {showLevelAndSrs && reviewSrsStageInfo && <View style={styles.reviewMetadataPill}>
          <View style={styles.reviewMetadataSrsIcon}>
            <SrsLevelIcon level={reviewSrsStageInfo.iconLevel} size={14} color="white" />
          </View>
          <Text style={styles.reviewMetadataText}>{reviewSrsStageInfo.label}</Text>
        </View>}
      </View>
    );
  };

  const renderSrsProgressionToastCard = (
    tier: "micro" | "compact" | "standard" | "topCompact",
    clearRightRail = false,
  ) => {
    if (!srsProgression) {
      return null;
    }

    const isMicro = tier === "micro";
    const isCompactTier = tier === "compact" || tier === "topCompact";
    const intervalText =
      srsProgression.newStage >= 9
        ? "🔥 Burned!"
        : tier === "standard" || tier === "compact"
          ? `Next: ${srsProgression.nextReviewInterval}`
          : srsProgression.nextReviewInterval;
    const maxToastWidth = clearRightRail
      ? Math.max(
          160,
          Math.min(
            safeContentWidth - 24,
            windowWidth - 2 * (noteModalInsets.right + 8),
          ),
        )
      : Math.max(200, safeContentWidth - 24);

    return (
      <TouchableOpacity
        testID={`srs-progression-card-${tier}`}
        style={[
          styles.srsProgressionCardInline,
          isMicro
            ? styles.srsProgressionCardMicro
            : isCompactTier
              ? styles.srsProgressionCardCompact
              : styles.srsProgressionCardStandard,
          {
            maxWidth: maxToastWidth,
            backgroundColor: srsProgression.isCorrect ? "#4caf50" : "#f44336",
          },
        ]}
        onPress={onSRSCardDismiss}
        activeOpacity={0.8}
      >
        <View
          style={[
            styles.srsCardContent,
            isMicro
              ? styles.srsCardContentMicro
              : isCompactTier
                ? styles.srsCardContentCompact
                : null,
          ]}
        >
          <View
            style={[
              styles.srsIconContainer,
              isMicro
                ? styles.srsIconContainerMicro
                : isCompactTier
                  ? styles.srsIconContainerCompact
                  : null,
            ]}
          >
            <SrsLevelIcon
              level={srsProgression.newLevel}
              size={isMicro ? 12 : isCompactTier ? 15 : 22}
              color="white"
            />
          </View>
          {isMicro ? (
            <View style={[styles.srsArrowAndLevel, styles.srsTextContainerCentered]}>
              <Ionicons
                name={srsProgression.isCorrect ? "arrow-up" : "arrow-down"}
                size={10}
                color="white"
              />
              <Text
                style={[styles.srsCardLevel, styles.srsCardLevelMicro]}
                numberOfLines={1}
              >
                {`${srsProgression.newLevel} · ${intervalText}`}
              </Text>
            </View>
          ) : (
            <View style={isCompactTier ? styles.srsTextContainerCentered : styles.srsTextContainer}>
              <View style={styles.srsArrowAndLevel}>
                <Ionicons
                  name={srsProgression.isCorrect ? "arrow-up" : "arrow-down"}
                  size={isCompactTier ? 11 : 12}
                  color="white"
                />
                <Text
                  style={[
                    styles.srsCardLevel,
                    isCompactTier && styles.srsCardLevelCompact,
                  ]}
                >
                  {srsProgression.newLevel}
                </Text>
              </View>
              <Text
                style={[
                  styles.srsNextReview,
                  isCompactTier && styles.srsNextReviewCompact,
                ]}
                numberOfLines={1}
              >
                {intervalText}
              </Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const handleContextHintToggle = () => {
    if (showContextHint) {
      setShowContextHintTranslations(false);
    }

    setShowContextHint((current) => !current);
  };

  const renderContextHintJapaneseSentence = (sentenceText: string, matchesPromptFont: boolean) => {
    const highlightTerm = contextHintHighlightTerms.find((term) =>
      sentenceText.includes(term),
    );
    const chunks = splitTextByNeedle(sentenceText, highlightTerm ?? "");

    return chunks.map((chunk, index) => (
      <Text
        key={`${chunk.text}-${index}`}
        style={chunk.highlighted && [
          styles.contextHintSentenceHighlight,
          matchesPromptFont && { fontWeight: "400" },
        ]}
      >
        {chunk.text}
      </Text>
    ));
  };

  const renderOverridePrompt = () => (
    <>
      <Text
        style={[
          styles.placeholderText,
          { fontSize: Math.min(safeContentWidth * 0.09, 36) },
          overridePromptUsesJapaneseFont && fontStyles.japaneseText,
          reviewPromptTextColor ? { color: reviewPromptTextColor } : undefined,
        ]}
        numberOfLines={2}
        adjustsFontSizeToFit
      >
        {overridePromptText}
      </Text>
      {!!overridePromptSubtext && (
        <Text
          style={[styles.placeholderSubtext, { fontSize: Math.min(safeContentWidth * 0.05, 18) }]}
          numberOfLines={3}
          adjustsFontSizeToFit
        >
          {overridePromptSubtext}
        </Text>
      )}
    </>
  );

  const readingAbovePrompt =
    ankiReadingAbovePrompt && effectiveAnkiCardMode && effectiveAnkiGroupQuestions &&
    isCurrentQuestionAnkiRevealed && !ankiWrongOptionsVisible && !audioPrompt && !overridePromptText &&
    (subject.object === "kanji" || subject.object === "vocabulary") && primaryReadingAnswer;

  const renderPromptContent = (prompt: React.ReactNode, promptFont?: string) => {
    const fontFamily =
      jitaiMatchContextSentenceFont &&
      canToggleJitaiFont &&
      effectiveAnkiCardMode &&
      (subject.object === "vocabulary" || subject.object === "kana_vocabulary")
        ? promptFont
        : undefined;

    const contextHintControls = shouldShowContextHintControls ? (
      <View style={styles.contextHintButtonRow}>
        {shouldShowContextHintToggle && (
          <TouchableOpacity
            style={styles.contextHintButton}
            onPress={handleContextHintToggle}
            activeOpacity={0.7}
          >
            <Ionicons
              name={showContextHint ? "chevron-up" : "help-circle-outline"}
              size={18}
              color="rgba(255, 255, 255, 0.8)"
            />
            <Text style={styles.contextHintButtonText}>
              {showContextHint ? "Hide Hint" : "Show Context Hint"}
            </Text>
          </TouchableOpacity>
        )}

        {isContextHintVisible && canToggleContextHintTranslations && (
          <TouchableOpacity
            style={styles.contextHintButton}
            onPress={() =>
              setShowContextHintTranslations((current) => !current)
            }
            activeOpacity={0.7}
          >
            <Ionicons
              name={
                showContextHintTranslations
                  ? "eye-off-outline"
                  : "language-outline"
              }
              size={18}
              color="rgba(255, 255, 255, 0.8)"
            />
            <Text style={styles.contextHintButtonText}>
              {showContextHintTranslations ? "Hide Translation" : "Translate"}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    ) : null;

    const useCompactHintTypography =
      isCompactShortContextHint &&
      !isContextHintKeyboardDownExpanded &&
      !isWideFoldableSideContextHint;
    const contextHintCard = isContextHintVisible ? (
      <View
        testID="context-hint-card"
        style={[
          styles.contextHintContent,
          isWideFoldableSideContextHint && {
            marginTop: 0,
            maxWidth: "100%",
          },
          !isWideFoldableSideContextHint &&
            isCompactShortContextHint && {
              marginTop: isContextHintKeyboardDownExpanded ? 10 : 4,
              maxWidth: isLandscape ? Math.min(560, safeContentWidth - 32) : "100%",
            },
        ]}
      >
        {(() => {
          const HintContentContainer = isCompactShortContextHint
            ? ScrollView
            : View;
          const hintInnerStyle = [
            styles.contextHintContentInner,
            useCompactHintTypography && {
              paddingHorizontal: 10,
              paddingVertical: 6,
            },
          ];
          return (
            <HintContentContainer
              {...(isCompactShortContextHint
                ? {
                    testID: "context-hint-scroll",
                    nestedScrollEnabled: true,
                    showsVerticalScrollIndicator: true,
                    style: { maxHeight: compactContextHintScrollMaxHeight },
                    contentContainerStyle: hintInnerStyle,
                  }
                : { style: hintInnerStyle })}
            >
              {displayedContextSentencesHint.map((sentence, index) => (
                <View
                  key={`${index}-${sentence.ja ?? ""}-${sentence.en ?? ""}`}
                  style={[
                    styles.contextHintSentenceGroup,
                    isCompactShortContextHint && {
                      marginBottom:
                        index === displayedContextSentencesHint.length - 1
                          ? 0
                          : useCompactHintTypography
                            ? 8
                            : 10,
                    },
                  ]}
                >
                  {!!sentence.ja && (
                    <Text
                      selectable
                      style={[
                        styles.contextHintSentence,
                        styles.contextHintSentenceJapanese,
                        fontStyles.japaneseText,
                        fontFamily && { fontFamily, fontWeight: "400" },
                        useCompactHintTypography && {
                          fontSize: 12,
                          lineHeight: 16,
                        },
                      ]}
                    >
                      <Text>• </Text>
                      {renderContextHintJapaneseSentence(sentence.ja, !!fontFamily)}
                    </Text>
                  )}
                  {shouldShowContextHintTranslations && !!sentence.en && (
                    <Text
                      selectable
                      style={[
                        styles.contextHintSentence,
                        useCompactHintTypography && {
                          fontSize: 11,
                          lineHeight: 15,
                        },
                      ]}
                    >
                      • {sentence.en}
                    </Text>
                  )}
                  {shouldShowContextHintTranslations &&
                    !!sentence.ja &&
                    !!sentence.en && (
                      <AnkiDroidExportButton
                        japanese={sentence.ja}
                        english={sentence.en}
                        compact
                        style={styles.contextHintAnkiButton}
                      />
                    )}
                </View>
              ))}
            </HintContentContainer>
          );
        })()}
      </View>
    ) : null;

    const readingAbovePromptElement = readingAbovePrompt ? (
      <Text
        testID="anki-reading-above"
        style={[
          fontStyles.japaneseText,
          {
            color: showBackgroundColor ? "white" : theme.textColor,
            textAlign: "center",
            fontSize: Math.min(windowWidth * 0.065, 28),
            marginBottom: 4,
          },
        ]}
        adjustsFontSizeToFit
        numberOfLines={1}
      >
        {readingAbovePrompt}
      </Text>
    ) : null;

    if (isWideFoldableSideContextHint && hasContextHint) {
      return (
        <View
          testID="wide-foldable-context-row"
          style={styles.wideFoldableContextRow}
        >
          <View style={styles.wideFoldableContextPromptCol}>
            {readingAbovePromptElement}
            <View style={styles.characterContainer}>{prompt}</View>
            {!audioPrompt &&
              !isLessonFlow &&
              (subject.object === "vocabulary" ||
                subject.object === "kana_vocabulary") && (
                <VocabularyFrequencyBadge subject={subject} />
              )}
            {contextHintControls && (
              <View style={{ marginTop: 10 }}>{contextHintControls}</View>
            )}
          </View>
          <View style={styles.wideFoldableContextHintCol}>
            {contextHintCard}
          </View>
        </View>
      );
    }

    return (
      <>
        {readingAbovePromptElement}
        <View
          style={[
            styles.characterContainer,
            isDuoCoverUnderWifiTools &&
              isContextHintVisible && {
                paddingHorizontal: duoCoverPromptHorizontalPadding,
              },
          ]}
        >
          {prompt}
        </View>

        {!audioPrompt &&
          !isLessonFlow &&
          (subject.object === "vocabulary" ||
            subject.object === "kana_vocabulary") && (
            <VocabularyFrequencyBadge
              subject={subject}
              compact={isCompactVocabularyFrequencyBadge}
            />
          )}

        {/* Context Hint - review mode can show Japanese text immediately. */}
        {hasContextHint && (
          <View
            style={[
              styles.contextHintContainer,
              !isCompactShortContextHint && { flexShrink: 0 },
              isDuoCoverUnderWifiTools && {
                alignSelf: "stretch",
                paddingHorizontal: 16,
                ...(isCompactShortContextHint ? { marginTop: 14 } : null),
              },
              !isDuoCoverUnderWifiTools &&
                isCompactShortContextHint && {
                  alignSelf: "stretch",
                  paddingHorizontal: 0,
                  marginTop: 4,
                },
            ]}
          >
            {contextHintControls}
            {contextHintCard}
          </View>
        )}
      </>
    );
  };

  // Animation style for Anki button section
  const ankiButtonSectionStyle = useAnimatedStyle(() => {
    "worklet";
    return {
      opacity: interpolate(ankiContainerHeight.value, [0, 0.5, 1], [0, 0, 1]),
      transform: [
        {
          translateY: interpolate(ankiContainerHeight.value, [0, 1], [20, 0]),
        },
      ],
    };
  });

  const safeAreaReclaimsRightRail =
    reclaimPortraitRightSafeArea && noteModalInsets.right > 0;
  const detailsSheet = usePausedDetailsSheet(
    shouldShowPausedSubjectDetails ? currentQuestionKey : null,
    pausedSubjectDetailsPanelHeight,
    {
      rightInset: safeAreaReclaimsRightRail && reclaimAnswerRightSafeArea ? noteModalInsets.right : 0,
      railBottom: systemOcclusion.topRightRailOcclusionBottom,
      windowHeight,
    },
  );
  const promptHostReclaimsRightSafeArea =
    safeAreaReclaimsRightRail &&
    (reclaimPromptRightSafeArea ||
      (effectiveAnkiCardMode && reclaimAnkiCardRightSafeArea));
  const ankiPreCardRowNeedsRightRailInset =
    promptHostReclaimsRightSafeArea &&
    (!reclaimAnkiCardRightSafeArea ||
      ankiMetadataNeedsRightRailClearance ||
      ankiCardActionsNeedsRightRailClearance);

  // On iOS Fabric, claiming JS responder on an ancestor of PromptScrollView
  // sets ancestor.isJSResponder = YES, causing RCTScrollViewComponentView
  // ._shouldDisableScrollInteraction to block native UIScrollView panning.
  // When open context sentences make PromptScrollView scrollable before Anki
  // reveal, defer tap-to-reveal to a child Pressable inside PromptScrollView
  // so vertical drags scroll freely while taps still reveal the card.
  const deferPreRevealTapToPromptContent =
    effectiveAnkiCardMode &&
    !isCurrentQuestionAnkiRevealed &&
    isContextHintVisible &&
    !ankiWrongOptionsVisible &&
    !navigatingToDetail;

  return (
    <SafeAreaView
      pointerEvents={extraStudyComplete ? "none" : undefined}
      testID="review-safe-area"
      style={[styles.container, { backgroundColor: getBackgroundColor() }]}
      edges={
        shouldShowPausedSubjectDetails
          ? safeAreaReclaimsRightRail
            ? ["left"]
            : ["left", "right"]
          : safeAreaReclaimsRightRail
            ? ["left", "bottom"]
            : ["left", "right", "bottom"]
      }
    >
      <StatusBar
        style={
          !showBackgroundColor || (Platform.OS === "android" && reviewSettingsOpen)
            ? theme.statusBarStyle
            : "light"
        }
      />
      {/* Stats Header */}
      <View
        style={[
          styles.statsHeader,
          {
            paddingTop: reviewHeaderTopPadding,
            ...(duoUnfoldedInlineHeaderPadding !== null
              ? {
                  paddingRight: duoUnfoldedInlineHeaderPadding.paddingRight,
                  paddingBottom: Math.max(
                    10,
                    reviewHeaderBottom - reviewHeaderTopPadding - 44,
                  ),
                }
              : safeAreaReclaimsRightRail
                ? { paddingRight: HEADER_SIDE_PADDING + noteModalInsets.right }
                : null),
          },
        ]}
      >
        <View style={styles.headerActions}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={styles.headerButton}
            hitSlop={{ top: 2, bottom: 2 }}
            disabled={extraStudyComplete}
            onPress={requestExit}
          >
            <Ionicons name="arrow-back" size={24} color="white" />
          </TouchableOpacity>
          {showReviewSettings && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={mixedHeader ? "Mixed review settings" : "Review settings"}
              style={styles.headerButton}
              hitSlop={{ top: 2, bottom: 2 }}
              disabled={extraStudyComplete || (answered && !isPausedOnAnswer) || mixedHeader?.settingsDisabled}
              onPress={() => {
                Keyboard.dismiss();
                if (mixedHeader) mixedHeader.onOpenSettings();
                else setReviewSettingsOpen(true);
              }}
            >
              <Ionicons name="settings-outline" size={23} color="white" />
            </TouchableOpacity>
          )}
        </View>

        {stageInHeader && bunproIndicator ? (
          <View testID="mixed-header-stage" pointerEvents="none" style={{ maxWidth: headerStageWidth, marginHorizontal: 8 }}>
            {bunproIndicator}
          </View>
        ) : null}

        {!isLessonFlow && (
          <View
            style={statItemStyle}
            accessibilityLabel={`${accuracyPercent}% answer accuracy`}
          >
            <Ionicons name="pie-chart" size={statIconSize} color="white" />
            <Text {...statTextProps}>{accuracyPercent}%</Text>
          </View>
        )}

        <View
          style={[statItemStyle, !compactStats && { marginHorizontal: 20 }]}
          accessibilityLabel={`${completedCount} items completed`}
        >
          <Ionicons name="checkmark-done" size={statIconSize} color="white" />
          <Text {...statTextProps}>{completedCount}</Text>
        </View>

        <View
          style={statItemStyle}
          accessibilityLabel={`${totalItems} total items`}
        >
          <Ionicons name="folder-open" size={statIconSize} color="white" />
          <Text {...statTextProps}>{totalItems - completedCount}</Text>
        </View>
        {reserveHeaderUndo && (
          <View style={styles.headerUndoSlot}>
            {!extraStudyComplete && onUndoLastAnswer && (
              <TouchableOpacity
                style={styles.headerUndoButton}
                accessibilityRole="button"
                accessibilityLabel="Undo last answer"
                hitSlop={2}
                onPress={onUndoLastAnswer}
              >
                <Ionicons name="arrow-undo-outline" size={22} color="white" />
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>

      {/* Animated Progress bar */}
      <View
        testID="review-progress-bar-track"
        style={[
          styles.progressBarContainer,
          isDuoCoverPortraitSideRail && {
            marginTop: duoCoverProgressBarTopOffset,
          },
          safeAreaReclaimsRightRail
            ? {
                width: "auto",
                alignSelf: "stretch",
                marginRight: noteModalInsets.right,
              }
            : { width: "100%" },
        ]}
      >
        <Animated.View style={[styles.progressBar, progressBarStyle]} />
      </View>

      {reviewPermissionWarning && (
        <View
          style={[
            styles.permissionWarningBanner,
            safeAreaReclaimsRightRail && {
              marginRight: 16 + noteModalInsets.right,
            },
            {
              backgroundColor: theme.isDark
                ? "rgba(255, 193, 7, 0.2)"
                : "rgba(255, 193, 7, 0.9)",
              borderColor: theme.isDark
                ? "rgba(255, 224, 130, 0.55)"
                : "rgba(95, 67, 0, 0.35)",
            },
          ]}
        >
          <Ionicons
            name="warning-outline"
            size={18}
            color={theme.isDark ? "#FFE082" : "#5F4300"}
          />
          <Text
            style={[
              styles.permissionWarningText,
              { color: theme.isDark ? "#FFF8E1" : "#5F4300" },
            ]}
          >
            {reviewPermissionWarning}
          </Text>
          {onDismissReviewPermissionWarning && (
            <TouchableOpacity
              onPress={onDismissReviewPermissionWarning}
              style={styles.permissionWarningDismiss}
              accessibilityLabel="Dismiss permission warning"
            >
              <Ionicons
                name="close"
                size={16}
                color={theme.isDark ? "#FFE082" : "#5F4300"}
              />
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Floating Wrap Up Button - positioned below header */}
      {showWrapUpButton && shouldRenderFloatingReviewTools && (
        <TouchableOpacity
          style={[
            styles.floatingWrapUpButton,
            (isDuoCoverUnderWifiTools || useCompactCoverFloatingTools) &&
              styles.floatingWrapUpButtonCover,
            isDuoCoverUnderWifiTools && { maxWidth: 86 },
            { top: floatingWrapUpTop, right: floatingOverlayRight },
          ]}
          onPress={onWrapUp}
          accessibilityLabel={`Wrap up after at least ${wrapUpTargetSubjects} more subjects. ${remainingSubjectsCount} subjects remaining.`}
        >
          <View style={styles.floatingWrapUpButtonInner} />
          <Ionicons
            name="flag"
            size={isDuoCoverUnderWifiTools || useCompactCoverFloatingTools ? 14 : 18}
            color="white"
          />
          <Text
            style={[
              styles.floatingWrapUpButtonText,
              (isDuoCoverUnderWifiTools || useCompactCoverFloatingTools) &&
                styles.floatingWrapUpButtonTextCover,
            ]}
          >
            Wrap Up
          </Text>
        </TouchableOpacity>
      )}

      {showReviewSearchButton && shouldRenderFloatingReviewTools && (
        <TouchableOpacity
          style={[
            styles.floatingReviewToolButton,
            (isDuoCoverUnderWifiTools || useCompactCoverFloatingTools) &&
              styles.floatingReviewToolButtonCover,
            { top: floatingSearchButtonTop, right: floatingSearchButtonRight },
          ]}
          onPress={handleOpenReviewSearch}
          accessibilityLabel="Open search"
        >
          <View
            style={[
              styles.floatingReviewToolButtonInner,
              (isDuoCoverUnderWifiTools || useCompactCoverFloatingTools) &&
                styles.floatingReviewToolButtonInnerCover,
            ]}
          />
          <Ionicons
            name="search"
            size={isDuoCoverUnderWifiTools || useCompactCoverFloatingTools ? 16 : 18}
            color="white"
          />
        </TouchableOpacity>
      )}

      {/* Floating Wrap Up Mode Toggle */}
      {showWrapUpIndicator && shouldRenderFloatingReviewTools && (
        <TouchableOpacity
          style={[
            styles.floatingWrapUpIndicator,
            (isDuoCoverUnderWifiTools || useCompactCoverFloatingTools) &&
              styles.floatingWrapUpButtonCover,
            isDuoCoverUnderWifiTools && { maxWidth: 86 },
            { top: floatingWrapUpTop, right: floatingOverlayRight },
          ]}
          onPress={onWrapUp}
          disabled={!onWrapUp}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={`Exit wrap up mode. ${remainingSubjectsCount} subjects remaining.`}
        >
          <View style={styles.floatingWrapUpIndicatorInner} />
          <Ionicons
            name="flag"
            size={isDuoCoverUnderWifiTools || useCompactCoverFloatingTools ? 14 : 18}
            color="#ffd700"
          />
          <Text
            style={[
              styles.floatingWrapUpIndicatorText,
              (isDuoCoverUnderWifiTools || useCompactCoverFloatingTools) &&
                styles.floatingWrapUpButtonTextCover,
            ]}
            numberOfLines={1}
          >
            {isDuoCoverUnderWifiTools || useCompactCoverFloatingTools
              ? `${remainingSubjectsCount} left`
              : `Wrapping Up (${remainingSubjectsCount} left)`}
          </Text>
        </TouchableOpacity>
      )}

      {skipCueText && !shouldPlaceSkipCueBelowWord && (
        <Animated.View
          testID="skip-cue-top-container"
          pointerEvents="none"
          style={[
            styles.skipCueContainer,
            {
              top: floatingTopPopupOffset,
              left:
                reclaimPromptRightSafeArea && safeContentWidth > 430
                  ? Math.max(noteModalInsets.left, noteModalInsets.right)
                  : noteModalInsets.left,
              right: noteModalInsets.right,
            },
            skipCueStyle,
          ]}
        >
          <View
            style={[
              styles.skipCuePill,
              {
                backgroundColor: theme.isDark
                  ? "rgba(15, 15, 15, 0.94)"
                  : "rgba(255, 255, 255, 0.96)",
                borderColor: theme.isDark
                  ? "rgba(255, 255, 255, 0.18)"
                  : "rgba(0, 0, 0, 0.1)",
              },
            ]}
          >
            <Ionicons
              name="play-skip-forward"
              size={16}
              color={theme.isDark ? "#9bd7ff" : "#1565c0"}
            />
            <Text
              style={[
                styles.skipCueText,
                { color: theme.isDark ? "#ffffff" : "#121212" },
              ]}
            >
              {skipCueText}
            </Text>
          </View>
        </Animated.View>
      )}

      {shouldUseCompactSrsProgressionCard && srsProgression && (
        <Animated.View
          testID="srs-top-popup-container"
          style={[
            styles.srsTopPopupContainer,
            {
              top: floatingTopPopupOffset,
              left: srsTopPopupLeftInset,
              right: srsTopPopupRightInset,
            },
            srsCardStyle,
          ]}
          pointerEvents="box-none"
        >
          {renderSrsProgressionToastCard("topCompact")}
        </Animated.View>
      )}

      {canToggleJitaiFont && shouldRenderFloatingReviewTools && (
        <TouchableOpacity
          style={[
            styles.floatingReviewToolButton,
            (isDuoCoverUnderWifiTools || useCompactCoverFloatingTools) &&
              styles.floatingReviewToolButtonCover,
            { top: floatingJitaiButtonTop, right: floatingJitaiButtonRight },
          ]}
          onPress={() =>
            setJitaiFontCycleIndex((current) =>
              jitaiCycleAllFonts ? current + 1 : (current + 1) % 2,
            )
          }
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={
            jitaiCycleAllFonts
              ? "Switch to next font for this question"
              : isUsingDefaultJitaiFont
                ? "Switch to random font for this question"
                : "Switch to default font for this question"
          }
        >
          <View
            style={[
              styles.floatingReviewToolButtonInner,
              (isDuoCoverUnderWifiTools || useCompactCoverFloatingTools) &&
                styles.floatingReviewToolButtonInnerCover,
            ]}
          />
          <Ionicons
            name={isUsingDefaultJitaiFont ? "shuffle" : "text"}
            size={isDuoCoverUnderWifiTools || useCompactCoverFloatingTools ? 16 : 18}
            color="white"
          />
        </TouchableOpacity>
      )}

      {!detailsSheet.raised && !stageInHeader && bunproIndicator ? (
        <View
          testID="mixed-stage-row"
          pointerEvents="none"
          style={{
            position: "absolute",
            top: reviewHeaderBottom + 6,
            left: stageLeft,
            right: stageEndInset,
            alignItems: "flex-end",
            zIndex: 20,
          }}
        >
          {bunproIndicator}
        </View>
      ) : null}

      {/* Previous Answered Item Box */}
      {!detailsSheet.raised && !hidePreviousAnswer && (mixedPrevious ? (
        <Animated.View testID="previous-answer-flying-box" style={[styles.answeredItemBox, { top: answeredItemTopMargin, left: answeredItemLeft }, answeredItemBoxStyle]} accessibilityLabel={`Previous ${mixedPrevious.source === "bunpro" ? "Bunpro" : "WaniKani"} answer: ${mixedPrevious.title}, ${mixedPrevious.correct ? "correct" : "incorrect"}`}>
          <View style={[previousAnswerStyles.card, { backgroundColor: mixedPrevious.source === "bunpro" ? "#cc5b5d" : theme.primary }]}>
            <Text numberOfLines={2} style={{ color: "white", fontSize: 18, textAlign: "center" }}>{mixedPrevious.title}</Text>
            <View style={[previousAnswerStyles.statusIndicator, { backgroundColor: mixedPrevious.correct ? "#4caf50" : "#f44336" }]}>
              <Ionicons name={mixedPrevious.correct ? "checkmark" : "close"} size={20} color="white" />
            </View>
          </View>
        </Animated.View>
      ) : previousAnswerItem && (
        <Animated.View testID="previous-answer-flying-box" style={[styles.answeredItemBox, { top: answeredItemTopMargin, left: answeredItemLeft }, answeredItemBoxStyle]}>
          <TouchableOpacity
            style={[
              previousAnswerStyles.card,
              { backgroundColor: previousAnswerItem.backgroundColor },
              navigatingToDetail && styles.disabledTouchable,
            ]}
            onPress={handlePreviousAnswerPress}
            activeOpacity={0.7}
            disabled={extraStudyComplete || navigatingToDetail}
            accessibilityRole={extraStudyComplete ? "text" : "button"}
            accessibilityLabel={`Previous answer: ${previousAnswerItem.characters}, ${previousAnswerItem.isCorrect ? "correct" : "incorrect"}`}
            accessibilityHint={extraStudyComplete ? undefined :
              canOfferPreviousMarkWrong
                ? "Shows options to mark this answer wrong"
                : "Opens subject details"
            }
          >
            <AnsweredItemCharacterDisplay
              subject={previousAnswerItem.subject}
              fallbackText={previousAnswerItem.characters}
            />
            <View
              style={[
                previousAnswerStyles.statusIndicator,
                {
                  backgroundColor: previousAnswerItem.isCorrect
                    ? "#4caf50"
                    : "#f44336",
                },
              ]}
            >
              <Ionicons
                name={previousAnswerItem.isCorrect ? "checkmark" : "close"}
                size={20}
                color="white"
              />
            </View>
          </TouchableOpacity>
        </Animated.View>
      ))}

      {!detailsSheet.raised && !hidePreviousAnswer &&
        !mixedPrevious &&
        previousAnswerMenuOpen &&
        canOfferPreviousMarkWrong && (
          <View
            style={[
              styles.previousAnswerMenu,
              {
                top:
                  noteModalInsets.top <= 0 || windowHeight <= 520
                    ? reviewHeaderBottom + 67
                    : Math.max(190, reviewHeaderBottom + 60),
                left: 8 + noteModalInsets.left,
                backgroundColor: theme.cardBackground,
                borderColor: theme.border,
              },
            ]}
          >
            <TouchableOpacity
              style={[
                styles.previousAnswerMenuButton,
                pausedUi.buttons.secondaryButton,
                styles.pausedButtonIncorrect,
              ]}
              onPress={handleMarkPreviousAnswerWrong}
              accessibilityRole="button"
              accessibilityLabel="Mark previous answer wrong"
            >
              <Ionicons
                name="close"
                size={pausedUi.buttons.secondaryIconSize}
                color="#f44336"
              />
              <Text
                style={[
                  styles.pausedSecondaryActionText,
                  pausedUi.buttons.secondaryText,
                  { color: "#f44336" },
                ]}
              >
                Mark Wrong
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.previousAnswerMenuButton,
                pausedUi.buttons.secondaryButton,
                { backgroundColor: theme.isDark ? "#ffffff14" : "#0000000d" },
              ]}
              onPress={() => {
                setPreviousAnswerMenuOpen(false);
                navigateToPreviousItemDetail();
              }}
              accessibilityRole="button"
              accessibilityLabel="Previous answer details"
            >
              <Ionicons
                name="information-circle"
                size={pausedUi.buttons.secondaryIconSize}
                color={theme.textSecondary}
              />
              <Text
                style={[
                  styles.pausedSecondaryActionText,
                  pausedUi.buttons.secondaryText,
                  { color: theme.textSecondary },
                ]}
              >
                Details
              </Text>
            </TouchableOpacity>
          </View>
        )}

      <ReviewQuestionBody
        extraStudyComplete={extraStudyComplete}
        style={[
          styles.questionContainer,
          {
            paddingHorizontal: 0,
            paddingTop: centerInVisiblePane ? 0 : questionContainerTopPadding,
          },
          (Platform.OS === "ios" || shouldShowPausedSubjectDetails) && {
            paddingBottom: 0,
          },
        ]}
        bottomInset={shouldShowPausedSubjectDetails ? 0 : noteModalInsets.bottom}
        windowHeight={windowHeight}
        settledKeyboardHeight={isTrustedLiveKeyboardHeight ? activeKeyboardHeight : 0}
        behavior={
          Platform.OS === "ios" &&
          iosKeyboardAvoidingEnabled &&
          (!isPausedOnAnswer || (shouldUsePausedSubjectDetailsMode && !pausedDetailsSheetVisible))
            ? "padding"
            : Platform.OS === "android" &&
                (!isPausedOnAnswer || (shouldUsePausedSubjectDetailsMode && !pausedDetailsSheetVisible))
              ? "height"
              : undefined
        }
        enabled={
          (Platform.OS !== "ios" || iosKeyboardAvoidingEnabled) &&
          (!isPausedOnAnswer || (shouldUsePausedSubjectDetailsMode && !pausedDetailsSheetVisible)) &&
          !hideTypedAnswerInput &&
          !effectiveAnkiCardMode
        }
        keyboardVerticalOffset={Platform.OS === "ios" ? 10 : 0}
      >
        <Animated.View
          testID="review-interaction-pane"
          ref={buttonlessGestureContainerRef}
          onLayout={(event) => {
            detailsSheet.onPaneLayout(event.nativeEvent.layout.height);
            buttonlessGestureBoundsRef.current.width = event.nativeEvent.layout.width;
            buttonlessGestureContainerRef.current?.measureInWindow((left, _top, paneWidth) => {
              if (paneWidth > 0) {
                buttonlessGestureBoundsRef.current = { left, width: paneWidth };
              }
            });
          }}
          onStartShouldSetResponder={() =>
            effectiveAnkiCardMode &&
            !ankiWrongOptionsVisible &&
            !deferPreRevealTapToPromptContent &&
            (!isCurrentQuestionAnkiRevealed || effectiveAnkiButtonlessMode) &&
            !navigatingToDetail &&
            !pendingAnkiSubmitCallbackRef.current
          }
          onMoveShouldSetResponder={() => false}
          onResponderGrant={beginButtonlessAnkiGesture}
          onResponderMove={trackButtonlessAnkiGesture}
          onResponderRelease={releaseAnkiPaneGesture}
          onResponderTerminate={() => {
            buttonlessGestureDeltaRef.current = { dx: 0, dy: 0 };
          }}
          onResponderTerminationRequest={() => !isCurrentQuestionAnkiRevealed}
          accessibilityLabel={
            effectiveAnkiCardMode && !isCurrentQuestionAnkiRevealed
              ? "Reveal anki answer"
              : effectiveAnkiButtonlessMode && isCurrentQuestionAnkiRevealed
                ? "Buttonless anki controls"
                : undefined
          }
          accessibilityHint={
            effectiveAnkiButtonlessMode && isCurrentQuestionAnkiRevealed && !ankiWrongOptionsVisible
              ? reviewLeftHandedMode
                ? "Tap a kanji card for its details. Elsewhere, tap left for correct, tap right for wrong, swipe up for details, swipe down to skip"
                : "Tap a kanji card for its details. Elsewhere, tap left for wrong, tap right for correct, swipe up for details, swipe down to skip"
              : undefined
          }
          layout={
            shouldAnimatePausedDetailsLayout
              ? pausedDetailsLayoutTransition
              : undefined
          }
          style={[
            styles.reviewInteractionPane,
            useCompactTypedLayout && styles.compactTypedPane,
            effectiveAnkiCardMode && styles.ankiContentSizedPane,
            ankiWrongOptionsVisible && styles.ankiWrongChoicePane,
            shouldShowPausedSubjectDetails &&
              styles.reviewInteractionPaneWithDetails,
          ]}
        >
        {/* Character display (or overridden prompt) */}
        <Animated.View
          testID="review-prompt-host"
          layout={effectiveAnkiCardMode ? ankiLayoutTransition : undefined}
          style={[
            styles.characterScrollView,
            styles.ankiPromptOverlayHost,
            {
              marginLeft: 16,
              marginRight: useCompactTypedLayout
                ? 0
                : 16 +
                  (safeAreaReclaimsRightRail && !promptHostReclaimsRightSafeArea
                    ? noteModalInsets.right
                    : 0),
            },
            useCompactTypedLayout && styles.compactTypedPrompt,
            ankiWrongOptionsVisible && { display: "none" },
            effectiveAnkiCardMode && styles.ankiContentSizedPrompt,
            effectiveAnkiCardMode && isContextHintVisible && styles.ankiContextHintPrompt,
            effectiveAnkiCardMode && ankiPreCardOverlayInset > 0 && { minHeight: 120 + ankiPreCardOverlayInset },
            isCompactPausedCardLayout && { minHeight: 108 },
            hideTypedAnswerInput && !isPausedOnAnswer && { minHeight: isCompactVerticalReviewLayout ? 84 : Math.max(110, windowHeight * 0.17) },
            isCompactShortContextHint && {
              marginBottom: isDuoCoverUnderWifiTools ? 0 : 4,
            },
          ]}
        >
        <PromptScrollView
          testID="review-prompt-scroll"
          ref={promptScrollViewRef as any}
          key={currentQuestionKey}
          layout={effectiveAnkiCardMode ? ankiLayoutTransition : undefined}
          style={[
            styles.characterScrollView,
            promptHostReclaimsRightSafeArea &&
              !reclaimPromptRightSafeArea && {
                marginRight: noteModalInsets.right,
              },
            useCompactTypedLayout && styles.compactTypedPrompt,
            ankiWrongOptionsVisible && { display: "none" },
            effectiveAnkiCardMode && styles.ankiContentSizedPrompt,
            effectiveAnkiCardMode && isContextHintVisible && styles.ankiContextHintPrompt,
            effectiveAnkiCardMode &&
              ankiPreCardOverlayInset > 0 &&
              !isContextHintVisible && { minHeight: 120 + ankiPreCardOverlayInset },
            // When open context sentences make the Anki prompt scrollable, end
            // the ScrollView frame above the absolute-positioned metadata/Skip
            // row so scrolled context cards never bleed underneath those pills.
            effectiveAnkiCardMode &&
              isContextHintVisible &&
              ankiContextScrollBottomInset > 0 && {
                marginBottom: ankiContextScrollBottomInset + 4,
              },
            isCompactPausedCardLayout && { minHeight: 108 },
            hideTypedAnswerInput && !isPausedOnAnswer && { minHeight: isCompactVerticalReviewLayout ? 84 : Math.max(110, windowHeight * 0.17) },
          ]}
          contentContainerStyle={[
            styles.characterWrapper,
            // Keep the fixed band when the prompt needs clearance for overlays.
            useUnifiedPromptBand && !centerInVisiblePane && {
              flexGrow: 0,
              minHeight: unifiedPromptBandHeight,
            },
            useCompactTypedLayout &&
              !isContextHintVisible &&
              verticalSpaceAboveDockedKeyboard > 0 && {
                flexGrow: 0,
                minHeight: verticalSpaceAboveDockedKeyboard,
              },
            useCompactTypedLayout &&
              hasVisiblePreviousAnswerBox &&
              !isContextHintVisible && {
                paddingTop: 52,
              },
            !isContextHintVisible &&
              duoCoverPromptHorizontalPadding > 0 && {
                paddingHorizontal: duoCoverPromptHorizontalPadding,
              },
            coverWrapUpPromptTopPadding > 0 && { paddingTop: coverWrapUpPromptTopPadding },
            isContextHintVisible && styles.characterWrapperWithOpenHint,
            openContextHintTopPadding > 0 && {
              paddingTop: openContextHintTopPadding,
              paddingBottom: isCompactShortContextHint
                ? isDuoCoverUnderWifiTools
                  ? 2
                  : 6
                : effectiveAnkiCardMode
                  ? 14
                  : 8,
            },
            shouldShowPausedSubjectDetails &&
              !useUnifiedPromptBand &&
              styles.characterWrapperWithDetails,
            !centerInVisiblePane && belowWordSrsReserveHeight > 0
              ? { paddingBottom: belowWordSrsReserveHeight }
              : isVocabularyFrequencyBadgeVisible &&
                  !isContextHintVisible &&
                  ankiPreCardOverlayInset === 0 && {
                    paddingBottom: isCompactShortPortraitReview ? 4 : 10,
                  },
            ankiPreCardOverlayInset > 0 &&
              !isContextHintVisible && {
                paddingBottom: ankiPreCardOverlayInset,
              },
          ]}
          alwaysBounceVertical={false}
          bounces={isContextHintVisible}
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustKeyboardInsets={false}
          keyboardDismissMode="none"
          keyboardShouldPersistTaps="handled"
          scrollEnabled={
            isContextHintVisible ||
            useCompactTypedLayout ||
            promptOverflowsUnifiedBand ||
            Boolean(readingAbovePrompt) ||
            (!useUnifiedPromptBand && (isCompactVerticalReviewLayout || isPausedOnAnswer))
          }
          showsVerticalScrollIndicator={isContextHintVisible}
        >
          <Pressable
            testID="anki-prompt-tap-to-reveal"
            disabled={!deferPreRevealTapToPromptContent}
            onPress={() => {
              if (!pendingAnkiSubmitCallbackRef.current) {
                handleAnkiRevealAnswer();
              }
            }}
            style={[
              styles.promptScrollTapTarget,
              isContextHintVisible && styles.promptScrollTapTargetTopAligned,
            ]}
          >
            {audioPrompt
              ? renderPromptContent(audioPrompt)
              : overridePromptText
                ? renderPromptContent(renderOverridePrompt())
                : (
                  <ReviewPromptCharacters
                    subject={subject}
                    size={effectivePromptCharacterSize}
                    fontCycleIndex={jitaiFontCycleIndex}
                    renderContent={renderPromptContent}
                  />
                )}
          </Pressable>
        </PromptScrollView>

        {/* Traditional below-word overlays sit inside the prompt host's bottom
            padding zone (never bottom:"100%" outside review-answer-container)
            so tappable SRS toast and retry-feedback-pill stay 100% inside every
            ancestor's UIKit hit-test bounds. */}
        {!effectiveAnkiCardMode &&
          !useCompactTypedLayout &&
          skipCueText &&
          shouldPlaceSkipCueBelowWord &&
          !activeRetryFeedbackMessage && (
            <Animated.View
              testID="skip-cue-below-word-container"
              pointerEvents="none"
              style={[
                styles.srsBelowWordOverlay,
                styles.srsBelowWordOverlayCentered,
                promptHostReclaimsRightSafeArea &&
                  !reclaimAnswerRightSafeArea && {
                    right: noteModalInsets.right,
                  },
                {
                  marginBottom: srsBelowWordTier === "micro" ? 4 : srsBelowWordTier === "compact" ? 6 : 10,
                },
                skipCueStyle,
              ]}
            >
              <View
                style={[
                  styles.skipCuePill,
                  srsBelowWordTier === "micro" && {
                    paddingVertical: 4,
                    paddingHorizontal: 11,
                  },
                  {
                    backgroundColor: theme.isDark
                      ? "rgba(15, 15, 15, 0.94)"
                      : "rgba(255, 255, 255, 0.96)",
                    borderColor: theme.isDark
                      ? "rgba(255, 255, 255, 0.18)"
                      : "rgba(0, 0, 0, 0.1)",
                  },
                ]}
              >
                <Ionicons
                  name="play-skip-forward"
                  size={srsBelowWordTier === "micro" ? 13 : 16}
                  color={theme.isDark ? "#9bd7ff" : "#1565c0"}
                />
                <Text
                  style={[
                    styles.skipCueText,
                    srsBelowWordTier === "micro" && { fontSize: 11 },
                    { color: theme.isDark ? "#ffffff" : "#121212" },
                  ]}
                >
                  {skipCueText}
                </Text>
              </View>
            </Animated.View>
          )}
        {!effectiveAnkiCardMode &&
          !useCompactTypedLayout &&
          shouldRenderBelowWordSrsProgressionCard &&
          srsProgression &&
          !activeRetryFeedbackMessage && (
            <Animated.View
              testID="srs-below-word-popup-container"
              style={[
                styles.srsBelowWordOverlay,
                shouldOffsetSrsCardToSide
                  ? styles.srsBelowWordOverlaySide
                  : styles.srsBelowWordOverlayCentered,
                promptHostReclaimsRightSafeArea &&
                  !reclaimAnswerRightSafeArea && {
                    right: noteModalInsets.right,
                  },
                {
                  marginBottom: srsBelowWordTier === "standard" ? 10 : 6,
                },
                srsCardStyle,
              ]}
              pointerEvents="box-none"
            >
              {renderSrsProgressionToastCard(srsBelowWordTier, srsBelowWordNeedsRightRailClearance)}
            </Animated.View>
          )}
        {!effectiveAnkiCardMode &&
          !useCompactTypedLayout &&
          shouldShowRetryFeedbackBelowWord &&
          activeRetryFeedbackMessage && (
            <View
              testID="retry-feedback-below-word-container"
              pointerEvents="box-none"
              style={[
                styles.srsBelowWordOverlay,
                styles.srsBelowWordOverlayCentered,
                promptHostReclaimsRightSafeArea &&
                  !reclaimAnswerRightSafeArea && {
                    right: noteModalInsets.right,
                  },
                {
                  marginBottom: retryFeedbackMarginBottom,
                },
              ]}
            >
              <TouchableOpacity
                testID="retry-feedback-pill"
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
                activeOpacity={0.85}
                onPress={dismissRetryFeedback}
                style={[
                  styles.retryFeedbackFloating,
                  isCompactRetryFeedback && styles.retryFeedbackFloatingCompact,
                  { maxWidth: retryFeedbackPillMaxWidth },
                ]}
              >
                <Text
                  style={[
                    styles.retryFeedbackText,
                    isCompactRetryFeedback && styles.retryFeedbackTextCompact,
                  ]}
                >
                  {activeRetryFeedbackMessage}
                </Text>
              </TouchableOpacity>
            </View>
          )}

        {/* Anki pre-card overlays sit inside the prompt host's bottom padding zone
            (never overflowing Reveal answer's bounds) so Skip/SRS/JLPT stay 100%
            inside every ancestor's hit-test frame while preserving zero-shift sizing. */}
        {effectiveAnkiCardMode &&
          !ankiWrongOptionsVisible &&
          shouldShowSrsProgressionCard &&
          !shouldUseCompactSrsProgressionCard &&
          srsProgression && (
            <Animated.View
              testID="srs-anki-popup-container"
              style={[
                styles.ankiSrsProgressionOverlay,
                shouldOffsetSrsCardToSide
                  ? styles.ankiSrsProgressionOverlaySide
                  : styles.ankiSrsProgressionOverlayCentered,
                promptHostReclaimsRightSafeArea &&
                  !reclaimAnkiCardRightSafeArea && {
                    right: noteModalInsets.right,
                  },
                hasAnkiPreCardRowItems && !shouldOffsetSrsCardToSide
                  ? {
                      bottom:
                        Math.max(ankiPreCardOverlayHeight, ankiPreCardRowHeightForSizing) +
                        (isCompactAnkiViewport ? 0 : 4),
                    }
                  : { bottom: 6 },
                srsCardStyle,
              ]}
              pointerEvents="box-none"
            >
              {renderSrsProgressionToastCard(ankiSrsTier, srsAnkiNeedsRightRailClearance)}
            </Animated.View>
          )}
        {effectiveAnkiCardMode &&
          !ankiWrongOptionsVisible &&
          ((shouldShowSrsProgressionCard && !shouldUseCompactSrsProgressionCard) ||
            hasCardActions ||
            shouldShowAnkiReviewItemMetadata) && (
            <View
              testID="anki-pre-card-overlay-row"
              pointerEvents="box-none"
              onLayout={(event) => {
                const nextHeight =
                  Math.ceil(event.nativeEvent.layout.height) +
                  styles.ankiPreCardOverlayRow.marginBottom;
                setAnkiPreCardOverlayHeight((current) =>
                  current === nextHeight ? current : nextHeight,
                );
              }}
              style={[
                styles.ankiPreCardOverlayRow,
                isCompactAnkiViewport && { marginBottom: 6 },
                ankiPreCardRowNeedsRightRailInset && {
                  right: noteModalInsets.right,
                },
                { justifyContent: ankiPreCardOverlayJustification },
              ]}
            >
              {shouldShowAnkiReviewItemMetadata && renderReviewMetadata(true, false)}
              {hasCardActions && (
                <View style={styles.ankiCardActions}>
                  {undoAction}
                  {showAnkiSkipChip &&
                    renderCardAction(
                      "Skip",
                      "Skip this card",
                      "play-skip-forward",
                      handleAnkiSkipButton,
                    )}
                </View>
              )}
            </View>
          )}
        </Animated.View>

        {effectiveAnkiCardMode ? (
          /* Anki Card Mode */
          <Animated.View
            testID="anki-card-container"
            key={`anki-card-${currentQuestionKey}`}
            layout={ankiLayoutTransition}
            style={[
              styles.ankiContentSizedCard,
              {
                marginLeft: 16,
                marginRight:
                  16 +
                  (safeAreaReclaimsRightRail && !reclaimAnkiCardRightSafeArea
                    ? noteModalInsets.right
                    : 0),
              },
            ]}
          >
            <TouchableOpacity
              style={[styles.ankiContentSizedCard, styles.ankiAnswerContainer]}
              onPress={
                !isCurrentQuestionAnkiRevealed ? handleAnkiRevealAnswer : undefined
              }
              activeOpacity={1}
              disabled={isCurrentQuestionAnkiRevealed}
              accessible={!isCurrentQuestionAnkiRevealed}
              accessibilityRole={isCurrentQuestionAnkiRevealed ? undefined : "button"}
              accessibilityLabel={isCurrentQuestionAnkiRevealed ? undefined : "Reveal answer"}
            >
            <View
              style={[
                styles.banner,
                isCompactAnkiViewport && styles.compactBanner,
                effectiveAnkiGroupQuestions
                  ? styles.bannerGrouped
                  : questionType === "meaning"
                    ? styles.bannerMeaning
                    : styles.bannerReading,
                !effectiveAnkiGroupQuestions &&
                  questionType === "meaning" &&
                  theme.isDark && {
                    backgroundColor: DARK_MODE_MEANING_BANNER_BG,
                  },
                !effectiveAnkiGroupQuestions &&
                  questionType === "reading" &&
                  theme.isDark && {
                    backgroundColor: DARK_MODE_READING_BANNER_BG,
                  },
              ]}
            >
              <Text
                style={[
                  styles.bannerText,
                  ankiWrongOptionsVisible && fontStyles.japaneseText,
                  effectiveAnkiGroupQuestions
                    ? styles.bannerTextGrouped
                    : questionType === "meaning"
                      ? styles.bannerTextMeaning
                      : styles.bannerTextReading,
                  !effectiveAnkiGroupQuestions &&
                    questionType === "meaning" &&
                    theme.isDark && {
                      color: DARK_MODE_MEANING_BANNER_TEXT,
                    },
                ]}
              >
                {ankiWrongOptionsVisible ? (subject.data.characters || subject.data.meanings?.[0]?.meaning || "") : <>{getSubjectTypeLabel()}{" "}
                <Text style={styles.bannerTextBold}>
                  {groupedQuestionDisplayLabel}
                </Text></>}
              </Text>
            </View>

            <Animated.View
              layout={ankiLayoutTransition}
              style={[
                styles.ankiContentContainer,
                ankiContainerStyle,
                (isCompactAnkiViewport || effectiveAnkiButtonlessMode) &&
                  isCurrentQuestionAnkiRevealed &&
                  !ankiWrongOptionsVisible && {
                    maxHeight: maxAnkiRevealedContentHeight,
                  },
                theme.isDark && { backgroundColor: "#000000" },
              ]}
            >
              {/* Answer display area */}
              {!ankiWrongOptionsVisible ? (
              <AnkiAnswerScrollView
                key={currentQuestionKey}
                revealed={isCurrentQuestionAnkiRevealed}
                buttonless={effectiveAnkiButtonlessMode}
                onGradeTap={gradeButtonlessTap}
                style={styles.ankiAnswerScroll}
                contentContainerStyle={[
                  styles.ankiAnswerSection,
                  isCompactAnkiViewport && {
                    paddingTop: 4,
                    paddingBottom: 6,
                  },
                ]}
              >
                <View
                  style={[
                    styles.ankiBlurContainer,
                    isCompactAnkiViewport &&
                      isCurrentQuestionAnkiRevealed && {
                        paddingVertical: 4,
                      },
                  ]}
                >
                  {!shouldFullyHideAnkiAnswer && (
                    <>
                      {(() => {
                        const answer = getCorrectAnswer();
                        if (typeof answer === "object" && answer.isGrouped) {
                          return (
                            <>
                              <Text
                                style={[
                                  styles.ankiAnswerText,
                                  {
                                    fontSize: Math.min(
                                      windowWidth * 0.05,
                                      isCompactAnkiViewport &&
                                        (ankiSupplementaryAnswerRows.length > 0 ||
                                          currentAnkiKanjiComposition.length > 0)
                                        ? 18
                                        : 20,
                                    ),
                                  },
                                  theme.isDark && { color: "#ffffff" },
                                ]}
                              >
                                {answer.meaning}
                              </Text>
                              {!readingAbovePrompt && <Text
                                style={[
                                  styles.ankiAnswerText,
                                  {
                                    fontSize: Math.min(
                                      windowWidth * 0.05,
                                      isCompactAnkiViewport &&
                                        (ankiSupplementaryAnswerRows.length > 0 ||
                                          currentAnkiKanjiComposition.length > 0)
                                        ? 18
                                        : 20,
                                    ),
                                  },
                                  fontStyles.japaneseText,
                                  { marginTop: isCompactAnkiViewport ? 4 : 8 },
                                  theme.isDark && { color: "#ffffff" },
                                ]}
                              >
                                {answer.reading}
                              </Text>}
                            </>
                          );
                        }
                        return (
                          <Text
                            style={[
                              styles.ankiAnswerText,
                              { fontSize: Math.min(windowWidth * 0.05, 20) },
                              questionType === "reading"
                                ? fontStyles.japaneseText
                                : null,
                              theme.isDark && { color: "#ffffff" },
                            ]}
                          >
                            {typeof answer === "string" ? answer : ""}
                          </Text>
                        );
                      })()}
                      {isCurrentQuestionAnkiRevealed && renderAudioAnswerReading("anki")}
                      {isCurrentQuestionAnkiRevealed &&
                        ankiSupplementaryAnswerRows.length > 0 && (
                          <View
                            style={[
                              styles.ankiSupplementaryAnswersContainer,
                              isCompactAnkiViewport && { marginTop: 6, gap: 4 },
                            ]}
                          >
                            {ankiSupplementaryAnswerRows.map((row) => (
                              <View
                                key={row.key}
                                style={styles.ankiSupplementaryAnswerRow}
                              >
                                <Text
                                  style={[
                                    styles.ankiSupplementaryAnswerLabel,
                                    theme.isDark && {
                                      color: "rgba(255, 255, 255, 0.62)",
                                    },
                                  ]}
                                >
                                  {row.label}
                                </Text>
                                {row.values && row.values.length > 0 && (
                                  <Text
                                    style={[
                                      styles.ankiSupplementaryAnswerValue,
                                      row.japanese && fontStyles.japaneseText,
                                      theme.isDark && { color: "#F4F4F5" },
                                    ]}
                                  >
                                    {row.values.join(", ")}
                                  </Text>
                                )}
                                {row.pitchAccentGraph && (
                                  <PitchAccentVisualization
                                    reading={row.pitchAccentGraph.r}
                                    accents={row.pitchAccentGraph.p}
                                    compact
                                    showHeader={
                                      !row.values || row.values.length === 0
                                    }
                                    containerStyle={styles.ankiPitchAccentGraph}
                                  />
                                )}
                              </View>
                            ))}
                          </View>
                        )}
                      {currentAnkiKanjiComposition.length > 0 && (
                        <View
                          style={[
                            styles.ankiSupplementaryAnswersContainer,
                            isCompactAnkiViewport && { marginTop: 6, gap: 4 },
                          ]}
                        >
                          <Text
                            style={[
                              styles.ankiSupplementaryAnswerLabel,
                              theme.isDark && { color: "rgba(255, 255, 255, 0.62)" },
                            ]}
                          >
                            Kanji Composition
                          </Text>
                          <View style={styles.ankiKanjiComposition}>
                            {currentAnkiKanjiComposition.map((component) => (
                              <TouchableOpacity
                                key={component.id}
                                style={[
                                  styles.ankiKanjiComponent,
                                  isCompactAnkiViewport && {
                                    height: 48,
                                    paddingVertical: 2,
                                  },
                                  {
                                    backgroundColor: getSubjectTypeColor("kanji"),
                                    width: Math.min(68 + component.meaning.length * 2, 108),
                                  },
                                ]}
                                onPress={() => {
                                  if (!navigatingToDetail && !pendingAnkiSubmitCallbackRef.current) {
                                    handleEmbeddedSubjectPress(component.id);
                                  }
                                }}
                                disabled={navigatingToDetail}
                                activeOpacity={0.7}
                                accessibilityRole="button"
                                accessibilityLabel={`View kanji ${component.characters}: ${component.meaning}`}
                              >
                                <Text
                                  style={[
                                    styles.ankiKanjiCharacter,
                                    isCompactAnkiViewport && { fontSize: 17 },
                                  ]}
                                  numberOfLines={1}
                                  adjustsFontSizeToFit
                                  minimumFontScale={0.75}
                                >
                                  {component.characters}
                                </Text>
                                <Text
                                  style={styles.ankiKanjiMeaning}
                                  numberOfLines={2}
                                  ellipsizeMode="tail"
                                >
                                  {component.meaning}
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                        </View>
                      )}
                      {!isCurrentQuestionAnkiRevealed &&
                        (Platform.OS === "ios" ? (
                          <BlurView
                            intensity={80}
                            style={styles.ankiBlurOverlay}
                            tint={theme.isDark ? "dark" : "light"}
                          />
                        ) : (
                          // Android: BlurView doesn't work well, use opaque overlay instead
                          <View
                            style={[
                              styles.ankiBlurOverlay,
                              {
                                backgroundColor: theme.isDark
                                  ? "#000000"
                                  : "#ffffff",
                              },
                            ]}
                          />
                        ))}
                    </>
                  )}
                </View>
                {!isCurrentQuestionAnkiRevealed && (
                  <View style={styles.ankiTapHint}>
                    <Ionicons
                      name="finger-print-outline"
                      size={18}
                      color={theme.isDark ? "rgba(255,255,255,0.6)" : "rgba(0,0,0,0.6)"}
                    />
                    <Text style={[styles.ankiTapToReveal, theme.isDark && { color: "rgba(255,255,255,0.6)" }]}>
                      Tap anywhere to see the answer
                    </Text>
                  </View>
                )}
              </AnkiAnswerScrollView>
              ) : null}

              {showAnkiReplayButton && !ankiWrongOptionsVisible && (
                <View style={styles.ankiReplaySection}>
                  <TouchableOpacity
                    style={[
                      styles.ankiReplayButton,
                      theme.isDark && styles.ankiReplayButtonDark,
                      isReplayingAudio && styles.ankiReplayButtonDisabled,
                    ]}
                    onPress={() => {
                      void handleReplayAudio();
                    }}
                    activeOpacity={0.75}
                    disabled={isReplayingAudio}
                    accessibilityLabel="Replay vocabulary audio"
                  >
                    <Ionicons
                      name={isReplayingAudio ? "sync" : "volume-high"}
                      size={16}
                      color={theme.isDark ? "#DDD6FE" : "#6D28D9"}
                    />
                    <Text
                      style={[
                        styles.ankiReplayButtonText,
                        { color: theme.isDark ? "#DDD6FE" : "#6D28D9" },
                      ]}
                    >
                      {isReplayingAudio ? "Replaying..." : "Replay"}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Buttons (animated in when revealed) */}
              {isCurrentQuestionAnkiRevealed && ankiWrongOptionsVisible && (
                <View style={[styles.ankiWrongOptionsContainer, { maxHeight: windowHeight * 0.65 }]} accessibilityViewIsModal>
                <ScrollView
                  style={styles.ankiWrongOptionsScroll}
                  contentContainerStyle={styles.ankiWrongOptionsContent}
                  keyboardShouldPersistTaps="handled"
                  nestedScrollEnabled
                  bounces={false}
                >
                  <Text accessibilityRole="header" accessibilityLabel={`What was incorrect for ${subject.data.characters || subject.data.meanings?.[0]?.meaning || "this card"}?`} style={[styles.ankiWrongTitle, { color: theme.textColor }]}>What was incorrect?</Text>
                  <View style={styles.ankiWrongRows}>
                    {([
                      { part: "meaning", label: "Meaning", icon: "book-outline" },
                      { part: "reading", label: "Reading", icon: "volume-medium-outline" },
                      { part: "both", label: "Both", icon: "layers-outline" },
                    ] as const).map(({ part, label, icon }) => (
                      <TouchableOpacity
                        key={part}
                        accessibilityRole="button"
                        accessibilityLabel={`${part === "both" ? "Both" : part === "meaning" ? "Meaning" : "Reading"} wrong`}
                        style={[styles.ankiWrongOptionRow, styles.ankiButtonWrong, theme.isDark && { backgroundColor: "#3D1F1F", borderColor: "#5C2B2B" }]}
                        onPress={() => handleAnkiAnswerButton(false, part)}
                      >
                        <Ionicons name={icon} size={22} color={theme.isDark ? "#FF8A80" : "#B91C1C"} accessible={false} accessibilityElementsHidden importantForAccessibility="no" />
                        <Text style={[styles.ankiWrongOptionText, { color: theme.isDark ? "#FF8A80" : "#B91C1C" }]}>
                          {label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </ScrollView>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Cancel mistake selection"
                    onPress={() => setAnkiWrongOptionsVisible(false)}
                    style={styles.ankiWrongCancel}
                  >
                    <Text style={{ color: theme.textSecondary, fontSize: 14 }}>Cancel</Text>
                  </TouchableOpacity>
                </View>
              )}
              {isCurrentQuestionAnkiRevealed && !effectiveAnkiButtonlessMode && !ankiWrongOptionsVisible && (
                <Animated.View
                  style={[
                    styles.ankiButtonSection,
                    isCompactAnkiViewport && styles.ankiButtonSectionCompact,
                    {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: theme.isDark
                        ? "rgba(255, 255, 255, 0.14)"
                        : "rgba(0, 0, 0, 0.1)",
                      paddingTop: isCompactAnkiViewport ? 8 : 10,
                    },
                    reviewLeftHandedMode && styles.mirroredReviewActions,
                    ankiButtonSectionStyle,
                  ]}
                >
                  <TouchableOpacity
                    style={[
                      styles.ankiButton,
                      isCompactAnkiViewport && styles.ankiButtonCompact,
                      styles.ankiButtonWrong,
                      theme.isDark && { backgroundColor: "#3D1F1F", borderColor: "#5C2B2B" },
                    ]}
                    onPress={handleAnkiWrongButton}
                    accessibilityRole="button"
                    accessibilityLabel="Wrong"
                    activeOpacity={0.7}
                  >
                    <View
                      style={[
                        styles.ankiButtonIconContainer,
                        isCompactAnkiViewport && styles.ankiButtonIconContainerCompact,
                      ]}
                    >
                      <Ionicons name="close" size={isCompactAnkiViewport ? 20 : 24} color="#D92C2C" />
                    </View>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.78}
                      style={[styles.ankiButtonText, { color: "#D92C2C" }]}
                    >
                      Wrong
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.ankiButton,
                      isCompactAnkiViewport && styles.ankiButtonCompact,
                      styles.ankiButtonDetails,
                      theme.isDark && { backgroundColor: "#1A2F3D", borderColor: "#254559" },
                    ]}
                    onPress={handleAnkiDetailsButton}
                    accessibilityRole="button"
                    accessibilityLabel="Details"
                    activeOpacity={0.7}
                  >
                    <View
                      style={[
                        styles.ankiButtonIconContainer,
                        isCompactAnkiViewport && styles.ankiButtonIconContainerCompact,
                      ]}
                    >
                      <Ionicons
                        name="information-circle"
                        size={isCompactAnkiViewport ? 20 : 24}
                        color="#0096FF"
                      />
                    </View>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.78}
                      style={[styles.ankiButtonText, { color: "#0096FF" }]}
                    >
                      Details
                    </Text>
                  </TouchableOpacity>

                  {allowSkippingReviews && onSkip && (
                    <TouchableOpacity
                      style={[
                        styles.ankiButton,
                        isCompactAnkiViewport && styles.ankiButtonCompact,
                        styles.ankiButtonSkip,
                        theme.isDark && { backgroundColor: "#2A2E35", borderColor: "#3A4250" },
                      ]}
                      onPress={handleAnkiSkipButton}
                      accessibilityRole="button"
                      accessibilityLabel="Skip"
                      activeOpacity={0.7}
                    >
                      <View
                        style={[
                          styles.ankiButtonIconContainer,
                          isCompactAnkiViewport && styles.ankiButtonIconContainerCompact,
                        ]}
                      >
                        <Ionicons
                          name="play-skip-forward"
                          size={isCompactAnkiViewport ? 20 : 24}
                          color={theme.isDark ? "#CBD5E1" : "#4A5568"}
                        />
                      </View>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.78}
                        style={[
                          styles.ankiButtonText,
                          { color: theme.isDark ? "#CBD5E1" : "#4A5568" },
                        ]}
                      >
                        Skip
                      </Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[
                      styles.ankiButton,
                      isCompactAnkiViewport && styles.ankiButtonCompact,
                      styles.ankiButtonCorrect,
                      theme.isDark && { backgroundColor: "#1F3D1F", borderColor: "#2B5C2B" },
                    ]}
                    onPress={() => handleAnkiAnswerButton(true)}
                    accessibilityRole="button"
                    accessibilityLabel="Correct"
                    activeOpacity={0.7}
                  >
                    <View
                      style={[
                        styles.ankiButtonIconContainer,
                        isCompactAnkiViewport && styles.ankiButtonIconContainerCompact,
                      ]}
                    >
                      <Ionicons name="checkmark" size={isCompactAnkiViewport ? 20 : 24} color="#00B300" />
                    </View>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.78}
                      style={[styles.ankiButtonText, { color: "#00B300" }]}
                    >
                      Correct
                    </Text>
                  </TouchableOpacity>
                </Animated.View>
              )}

            </Animated.View>
            </TouchableOpacity>
          </Animated.View>
        ) : (
          /* Traditional WaniKani Mode */
          <Animated.View
            testID="review-answer-container"
            layout={
              shouldAnimatePausedDetailsLayout && !shouldShowPausedSubjectDetails
                ? pausedDetailsLayoutTransition
                : undefined
            }
            style={[
              styles.answerContainer,
              shouldShowPausedSubjectDetails && { maxHeight: "100%" },
              useCompactTypedLayout && styles.compactTypedAnswer,
              useCompactTypedLayout &&
                shouldRenderFloatingReviewTools &&
                activeKeyboardHeight === 0 &&
                (showWrapUpButton ||
                  showWrapUpIndicator ||
                  showReviewSearchButton ||
                  canToggleJitaiFont) && {
                  paddingTop: Math.max(
                    0,
                    (hasFloatingToolButtonsRow
                      ? floatingRow2BottomY
                      : floatingRow1BottomY) +
                      8 -
                      promptViewportTopY,
                  ),
                },
              hideTypedAnswerInput && !isPausedOnAnswer && { flexShrink: 1 },
              // SafeAreaView already spans the full width when Duo has a
              // reclaimable right rail; apply a positive right margin only when
              // active occlusion requires protecting the rail (zero negative
              // margin overflow so right-side buttons stay inside ancestor bounds).
              safeAreaReclaimsRightRail &&
                !reclaimAnswerRightSafeArea && {
                  marginRight: noteModalInsets.right,
                },
            ]}
          >
            {undoAction && (
              <View
                style={[
                  styles.typedUndoRow,
                  (typedUndoNeedsRightRailClearance ||
                    (detailsSheet.raised && safeAreaReclaimsRightRail && reclaimAnswerRightSafeArea)) && {
                    marginRight: 14 + noteModalInsets.right,
                  },
                ]}
              >
                {undoAction}
              </View>
            )}
            <View
              onLayout={(event) => {
                if (shouldShowPausedSubjectDetails) detailsSheet.setSheetTop(event.nativeEvent.layout.y);
              }}
              testID={
                shouldShowPausedSubjectDetails
                  ? "paused-unified-details-sheet"
                  : undefined
              }
              style={[
                hideTypedAnswerInput && !isPausedOnAnswer && { flexShrink: 1 },
                shouldShowPausedSubjectDetails
                  ? [
                      styles.pausedUnifiedDetailsSheet,
                      isShortLandscapeReview && { paddingTop: 8 },
                      {
                        backgroundColor: theme.backgroundColor,
                        borderColor: theme.border,
                      },
                    ]
                  : {
                      paddingLeft: useCompactTypedLayout ? 0 : 16,
                      paddingRight: 16,
                    },
              ]}
            >
            {detailsSheet.handle}
            {!shouldUsePausedSubjectDetailsMode &&
              shouldShowReviewItemMetadataInLayout &&
              renderReviewMetadata(false, reviewMetadataNeedsRightRailClearance)}

            {/* Paused on wrong answer - show correct answer and actions */}
            {isPausedOnWrong && !shouldUsePausedSubjectDetailsMode && (
              <View
                style={[
                  styles.pausedCard,
                  isCompactPausedCardLayout && styles.pausedCardCompact,
                ]}
              >
                <View
                  style={[
                    styles.pausedCardHeader,
                    isCompactPausedCardLayout && styles.pausedCardHeaderCompact,
                  ]}
                >
                  <View style={[styles.pausedCardIconContainer, pausedUi.reveal.iconContainer]}>
                    <Ionicons name="close-circle" size={pausedUi.reveal.iconSize} color="#f44336" />
                  </View>
                  <Text style={[styles.pausedCardTitle, pausedUi.reveal.title]}>Incorrect</Text>
                </View>

                <View
                  style={[
                    styles.correctAnswerSection,
                    isCompactPausedCardLayout &&
                      styles.correctAnswerSectionCompact,
                  ]}
                >
                  <Text style={[styles.correctAnswerLabel, pausedUi.reveal.answerLabel]}>Correct answer:</Text>
                  <Text
                    style={[
                      styles.correctAnswerText,
                      pausedUi.reveal.answerText,
                      questionType === "reading" && fontStyles.japaneseText,
                    ]}
                  >
                    {pausedCorrectAnswerText}
                  </Text>
                  {renderAudioAnswerReading()}
                </View>

                <View
                  style={[
                    styles.pausedPrimaryActions,
                    reviewLeftHandedMode && styles.mirroredReviewActions,
                  ]}
                >
                  <TouchableOpacity
                    style={[styles.pausedActionButton, pausedUi.buttons.primaryButton, styles.pausedButtonIncorrect]}
                    onPress={handleProgressAsWrong}
                  >
                    <Ionicons name="close" size={pausedUi.buttons.primaryIconSize} color="#f44336" />
                    <Text style={[styles.pausedActionButtonText, pausedUi.buttons.primaryText, { color: "#f44336" }]}>
                      Mark Incorrect
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.pausedActionButton, pausedUi.buttons.primaryButton, styles.pausedButtonSkip]}
                    onPress={handlePausedSkip}
                  >
                    <Ionicons name="play-skip-forward" size={pausedUi.buttons.primaryIconSize} color="#2196F3" />
                    <Text style={[styles.pausedActionButtonText, pausedUi.buttons.primaryText, { color: "#2196F3" }]}>
                      Skip
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.pausedActionButton, pausedUi.buttons.primaryButton, styles.pausedButtonCorrect]}
                    onPress={handleMarkCorrect}
                  >
                    <Ionicons name="checkmark" size={pausedUi.buttons.primaryIconSize} color="#4caf50" />
                    <Text style={[styles.pausedActionButtonText, pausedUi.buttons.primaryText, { color: "#4caf50" }]}>
                      Mark Correct
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.pausedSecondaryActions}>
                  {canReplayPausedAudio && (
                    <TouchableOpacity
                      style={[
                        styles.pausedSecondaryAction,
                        pausedUi.buttons.secondaryButton,
                        styles.pausedButtonReplay,
                        isReplayingAudio && styles.pausedActionDisabled,
                      ]}
                      onPress={() => {
                        void handleReplayAudio();
                      }}
                      disabled={isReplayingAudio}
                    >
                      <Ionicons
                        name={isReplayingAudio ? "sync" : "volume-high"}
                        size={pausedUi.buttons.secondaryIconSize}
                        color="#9575cd"
                      />
                      <Text
                        style={[
                          styles.pausedSecondaryActionText,
                          pausedUi.buttons.secondaryText,
                          { color: "#9575cd" },
                        ]}
                      >
                        {isReplayingAudio
                          ? "Replaying..."
                          : `Replay`}
                      </Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[styles.pausedSecondaryAction, pausedUi.buttons.secondaryButton, styles.pausedButtonDetails]}
                    onPress={handleViewDetails}
                  >
                    <Ionicons name="information-circle" size={pausedUi.buttons.secondaryIconSize} color="#9E9E9E" />
                    <Text style={[styles.pausedSecondaryActionText, pausedUi.buttons.secondaryText, { color: "#9E9E9E" }]}>
                      Details
                    </Text>
                  </TouchableOpacity>

                  {item.subject.id > 0 && currentSelectedChoice !== "" && showAddSynonymButton && questionType === "meaning" && (
                    <TouchableOpacity
                      style={[styles.pausedSecondaryAction, pausedUi.buttons.secondaryButton, styles.pausedButtonSynonym]}
                      onPress={handleAddAsSynonym}
                      disabled={isAddingSynonym}
                    >
                      <Ionicons name="add-circle" size={pausedUi.buttons.secondaryIconSize} color="#ff9800" />
                      <Text style={[styles.pausedSecondaryActionText, pausedUi.buttons.secondaryText, { color: "#ff9800" }]}>
                        {isAddingSynonym ? "Adding..." : "Synonym"}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            )}

            {isPausedOnCloseAnswer && !shouldUsePausedSubjectDetailsMode && (
              <View
                style={[
                  styles.pausedCard,
                  isCompactPausedCardLayout && styles.pausedCardCompact,
                ]}
              >
                <View
                  style={[
                    styles.pausedCardHeader,
                    isCompactPausedCardLayout && styles.pausedCardHeaderCompact,
                  ]}
                >
                  <View
                    style={[
                      styles.pausedCardIconContainer,
                      pausedUi.reveal.iconContainer,
                      styles.pausedCardIconContainerClose,
                    ]}
                  >
                    <Ionicons name="warning" size={Math.round(pausedUi.reveal.iconSize * 0.92)} color="#ff9800" />
                  </View>
                  <Text
                    style={[styles.pausedCardTitle, styles.pausedCardTitleClose, pausedUi.reveal.title]}
                  >
                    Close Match
                  </Text>
                </View>

                <View
                  style={[
                    styles.correctAnswerSection,
                    isCompactPausedCardLayout && styles.correctAnswerSectionCompact,
                  ]}
                >
                  <Text style={[styles.correctAnswerLabel, pausedUi.reveal.answerLabel]}>Accepted answers:</Text>
                  <Text
                    style={[
                      styles.correctAnswerText,
                      pausedUi.reveal.answerText,
                      styles.correctAnswerTextClose,
                      questionType === "reading" && fontStyles.japaneseText,
                    ]}
                  >
                    {pausedCorrectAnswerText}
                  </Text>
                  {renderAudioAnswerReading()}
                </View>

                <View
                  style={[
                    styles.pausedPrimaryActions,
                    reviewLeftHandedMode && styles.mirroredReviewActions,
                  ]}
                >
                  <TouchableOpacity
                    style={[styles.pausedActionButton, pausedUi.buttons.primaryButton, styles.pausedButtonIncorrect]}
                    onPress={handleProgressAsWrong}
                  >
                    <Ionicons name="close" size={pausedUi.buttons.primaryIconSize} color="#f44336" />
                    <Text style={[styles.pausedActionButtonText, pausedUi.buttons.primaryText, { color: "#f44336" }]}>
                      Mark Incorrect
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.pausedActionButton, pausedUi.buttons.primaryButton, styles.pausedButtonCorrect]}
                    onPress={handleProgressAsCorrect}
                  >
                    <Ionicons name="checkmark" size={pausedUi.buttons.primaryIconSize} color="#4caf50" />
                    <Text style={[styles.pausedActionButtonText, pausedUi.buttons.primaryText, { color: "#4caf50" }]}>
                      Mark Correct
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.pausedSecondaryActions}>
                  {canReplayPausedAudio && (
                    <TouchableOpacity
                      style={[
                        styles.pausedSecondaryAction,
                        pausedUi.buttons.secondaryButton,
                        styles.pausedButtonReplay,
                        isReplayingAudio && styles.pausedActionDisabled,
                      ]}
                      onPress={() => {
                        void handleReplayAudio();
                      }}
                      disabled={isReplayingAudio}
                    >
                      <Ionicons
                        name={isReplayingAudio ? "sync" : "volume-high"}
                        size={pausedUi.buttons.secondaryIconSize}
                        color="#9575cd"
                      />
                      <Text
                        style={[
                          styles.pausedSecondaryActionText,
                          pausedUi.buttons.secondaryText,
                          { color: "#9575cd" },
                        ]}
                      >
                        {isReplayingAudio
                          ? "Replaying..."
                          : `Replay`}
                      </Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[styles.pausedSecondaryAction, pausedUi.buttons.secondaryButton, styles.pausedButtonDetails]}
                    onPress={handleViewDetails}
                  >
                    <Ionicons name="information-circle" size={pausedUi.buttons.secondaryIconSize} color="#9E9E9E" />
                    <Text style={[styles.pausedSecondaryActionText, pausedUi.buttons.secondaryText, { color: "#9E9E9E" }]}>
                      Details
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {isPausedOnCorrect && !shouldUsePausedSubjectDetailsMode && (
              <View
                style={[
                  styles.pausedCard,
                  isCompactPausedCardLayout && styles.pausedCardCompact,
                ]}
              >
                <View
                  style={[
                    styles.pausedCardHeader,
                    isCompactPausedCardLayout && styles.pausedCardHeaderCompact,
                  ]}
                >
                  <View
                    style={[
                      styles.pausedCardIconContainer,
                      pausedUi.reveal.iconContainer,
                      styles.pausedCardIconContainerCorrect,
                    ]}
                  >
                    <Ionicons name="checkmark-circle" size={pausedUi.reveal.iconSize} color="#4caf50" />
                  </View>
                  <Text
                    style={[styles.pausedCardTitle, styles.pausedCardTitleCorrect, pausedUi.reveal.title]}
                  >
                    Correct
                  </Text>
                </View>

                <View
                  style={[
                    styles.correctAnswerSection,
                    isCompactPausedCardLayout && styles.correctAnswerSectionCompact,
                  ]}
                >
                  <Text style={[styles.correctAnswerLabel, pausedUi.reveal.answerLabel]}>Accepted answers:</Text>
                  <Text
                    style={[
                      styles.correctAnswerText,
                      pausedUi.reveal.answerText,
                      questionType === "reading" && fontStyles.japaneseText,
                    ]}
                  >
                    {pausedCorrectAnswerText}
                  </Text>
                  {renderAudioAnswerReading()}
                </View>

                <View style={styles.pausedSecondaryActions}>
                  {(currentSelectedChoice !== undefined || canMarkCorrectAnswerWrong) && (
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Mark Wrong"
                      style={[styles.pausedSecondaryAction, pausedUi.buttons.secondaryButton, styles.pausedButtonDetails]} onPress={handleProgressAsWrong}>
                      <Ionicons name="close" size={pausedUi.buttons.secondaryIconSize} color="#f44336" />
                      <Text style={[styles.pausedSecondaryActionText, pausedUi.buttons.secondaryText, { color: "#f44336" }]}>Mark Wrong</Text>
                    </TouchableOpacity>
                  )}
                  {(currentSelectedChoice !== undefined || canMarkCorrectAnswerWrong) && (
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Continue"
                      style={[styles.pausedSecondaryAction, pausedUi.buttons.secondaryButton]} onPress={handleProgressAsCorrect}>
                      <Text style={[styles.pausedSecondaryActionText, pausedUi.buttons.secondaryText, { color: "#4caf50" }]}>Continue</Text>
                    </TouchableOpacity>
                  )}
                  {canReplayPausedAudio && (
                    <TouchableOpacity
                      style={[
                        styles.pausedSecondaryAction,
                        pausedUi.buttons.secondaryButton,
                        styles.pausedButtonReplay,
                        isReplayingAudio && styles.pausedActionDisabled,
                      ]}
                      onPress={() => {
                        void handleReplayAudio();
                      }}
                      disabled={isReplayingAudio}
                    >
                      <Ionicons
                        name={isReplayingAudio ? "sync" : "volume-high"}
                        size={pausedUi.buttons.secondaryIconSize}
                        color="#9575cd"
                      />
                      <Text
                        style={[
                          styles.pausedSecondaryActionText,
                          pausedUi.buttons.secondaryText,
                          { color: "#9575cd" },
                        ]}
                      >
                        {isReplayingAudio
                          ? "Replaying..."
                          : `Replay`}
                      </Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[styles.pausedSecondaryAction, pausedUi.buttons.secondaryButton, styles.pausedButtonDetails]}
                    onPress={handleViewDetails}
                  >
                    <Ionicons name="information-circle" size={pausedUi.buttons.secondaryIconSize} color="#9E9E9E" />
                    <Text style={[styles.pausedSecondaryActionText, pausedUi.buttons.secondaryText, { color: "#9E9E9E" }]}>
                      Details
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            <Animated.View
              testID={shouldShowPausedSubjectDetails ? "paused-answer-controls" : undefined}
              onLayout={({ nativeEvent: { layout } }) => {
                if (shouldShowPausedSubjectDetails) detailsSheet.setControlsBottom(layout.y + layout.height);
              }}
              style={[
                styles.inputContainer,
                hideTypedAnswerInput && !isPausedOnAnswer && { flexShrink: 1 },
                shakeStyle,
                shouldShowPausedSubjectDetails && [
                  styles.pausedAnswerControlArea,
                  detailsSheet.controlsStyle,
                  isShortLandscapeReview && { paddingBottom: 6 },
                ],
              ]}
            >
              <Animated.View style={[styles.inputGlowContainer, inputGlowStyle, hideTypedAnswerInput && !isPausedOnAnswer && { flexShrink: 1 }]}>
                <View
                  style={[
                    styles.banner,
                    isCompactVerticalReviewLayout && styles.compactBanner,
                    questionType === "meaning"
                      ? styles.bannerMeaning
                      : styles.bannerReading,
                    questionType === "meaning" &&
                      theme.isDark && {
                        backgroundColor: DARK_MODE_MEANING_BANNER_BG,
                      },
                    questionType === "reading" &&
                      theme.isDark && {
                        backgroundColor: DARK_MODE_READING_BANNER_BG,
                      },
                    shouldShowRetryFeedbackBannerOverlay &&
                      retryFeedbackBannerOverlayRightInset > 0 && {
                        opacity: 0,
                      },
                  ]}
                >
                  <Text
                    style={[
                      styles.bannerText,
                      questionType === "meaning"
                        ? styles.bannerTextMeaning
                        : styles.bannerTextReading,
                      questionType === "meaning" &&
                        theme.isDark && {
                          color: DARK_MODE_MEANING_BANNER_TEXT,
                        },
                    ]}
                  >
                    {getSubjectTypeLabel()}{" "}
                    <Text style={styles.bannerTextBold}>
                      {questionTypeDisplayLabel}
                    </Text>
                  </Text>
                </View>

                {hideTypedAnswerInput && !isPausedOnAnswer ? (
                  <View
                    style={[
                      styles.multipleChoiceContentContainer,
                      theme.isDark && { backgroundColor: "#000000" },
                    ]}
                  >
                    {isLoadingChoices ? (
                      <Text style={{ padding: 20, textAlign: "center", color: theme.textSecondary }}>
                        Preparing choices…
                      </Text>
                    ) : (
                      <ReviewAnswerChoices
                        questionKey={currentQuestionKey}
                        keyboardEnabled={isScreenFocused && !studyMaterialNoteModalVisible && !noteSubjectPreviewOpen}
                        choices={answerChoices}
                        selectedAnswer={currentSelectedChoice}
                        disabled={answered || currentSelectedChoice !== undefined || navigatingToDetail}
                        isReading={questionType === "reading"}
                        fontSize={Math.max(18, reviewAnswerInputFontSize)}
                        maxHeight={multipleChoiceMaxHeight}
                        compact={isCompactVerticalReviewLayout || useCompactTypedLayout}
                        onSelect={(choice) => { void handleSubmitAnswer({ source: "choice", answer: choice.text, choice }); }}
                        onDontKnow={() => { void handleSubmitAnswer({ source: "choice", answer: "I don't know", choice: { text: "", isCorrect: false } }); }}
                      />
                    )}
                  </View>
                ) : (
                <View style={styles.inputWrapper}>
                  <KanaInput
                    ref={kanaInputRef}
                    style={[
                      styles.answerInput,
                      questionType === "reading" && styles.answerInputReading,
                      isVoiceReviewEnabled &&
                        (isVoiceRecognizing
                          ? styles.answerInputVoiceModeDual
                          : styles.answerInputVoiceMode),
                      isVoiceReviewEnabled &&
                        isVoiceRecognizing &&
                        reviewLeftHandedMode &&
                        styles.answerInputVoiceModeDualMirrored,
                      {
                        backgroundColor: theme.isDark ? "#000000" : "white",
                        color: theme.isDark ? "#ffffff" : "#000000",
                        fontSize: reviewAnswerInputFontSize,
                      },
                      isPausedOnAnswer ? styles.pausedInputTextHidden : null,
                    ]}
                    onKanaChange={handleAnswerChange}
                    onFocus={syncAndroidKeyboardMetrics}
                    placeholder={
                      isPausedOnAnswer ? undefined : answerInputPlaceholder
                    }
                    editable={!navigatingToDetail && !isPausedOnAnswer}
                    showSoftInputOnFocus={!isPausedOnAnswer}
                    caretHidden={isPausedOnAnswer}
                    returnKeyType="done"
                    onSubmitEditing={handleInputSubmitEditing}
                    enableKanaConversion={questionType === "reading"}
                    convertOnSubmitOnly={reviewConvertOnSubmit}
                    preferEnglishKeyboard={autoSwitchKeyboard && questionType === "meaning"}
                    useJapaneseKeyboard={autoSwitchKeyboard && questionType === "reading"}
                    preserveKeyboardOnHandoff={activeLane !== undefined}
                    resetSignal={`${currentQuestionKey}-${inputResetNonce}`}
                    submitBehavior="submit"
                  />

                  {isPausedOnAnswer && (
                    <View
                      pointerEvents="none"
                      style={[styles.pausedAnswerOverlay]}
                    >
                      <TextInput
                        value={pausedAnswerText || ""}
                        editable={false}
                        caretHidden
                        showSoftInputOnFocus={false}
                        selectTextOnFocus={false}
                        underlineColorAndroid="transparent"
                        style={[
                          styles.answerInput,
                          questionType === "reading" && styles.answerInputReading,
                          isVoiceReviewEnabled &&
                            (isVoiceRecognizing
                              ? styles.answerInputVoiceModeDual
                              : styles.answerInputVoiceMode),
                          isVoiceReviewEnabled &&
                            isVoiceRecognizing &&
                            reviewLeftHandedMode &&
                            styles.answerInputVoiceModeDualMirrored,
                          {
                            backgroundColor: theme.isDark ? "#000000" : "white",
                            fontSize: reviewAnswerInputFontSize,
                          },
                          hasCorrectAccent
                            ? styles.correctPausedAnswerInput
                            : hasCloseAccent
                              ? styles.closePausedAnswerInput
                            : styles.wrongAnswerInput,
                          questionType === "reading" && fontStyles.japaneseText,
                        ]}
                      />
                    </View>
                  )}

                  {isVoiceReviewEnabled && (
                    <>
                      <TouchableOpacity
                        style={[
                          styles.voiceButtonInside,
                          reviewLeftHandedMode && styles.voiceButtonInsideMirrored,
                          voiceSessionEnabled ? styles.voiceButtonActive : null,
                        ]}
                        onPress={handleVoiceAnswerButton}
                        accessibilityRole="button"
                        accessibilityLabel={voiceSessionEnabled ? "Stop voice answers" : "Start voice answers"}
                        disabled={!voiceSessionEnabled && !canListenForVoiceAnswer}
                      >
                        <Ionicons
                          name={voiceSessionEnabled ? "stop" : "mic"}
                          size={20}
                          color="#fff"
                        />
                      </TouchableOpacity>

                      {isVoiceRecognizing && (
                        <TouchableOpacity
                          style={[
                            styles.voiceRetryButtonInside,
                            reviewLeftHandedMode && styles.voiceRetryButtonInsideMirrored,
                          ]}
                          onPress={handleRetryVoiceRecognition}
                          accessibilityRole="button"
                          accessibilityLabel="Retry voice answer"
                          disabled={navigatingToDetail || isPausedOnAnswer || answered}
                        >
                          <Ionicons
                            name="refresh"
                            size={18}
                            color="#fff"
                          />
                        </TouchableOpacity>
                      )}
                    </>
                  )}

                  <TouchableOpacity
                    testID="review-submit-button"
                    accessibilityRole="button"
                    accessibilityLabel={
                      answered || isPausedOnAnswer
                        ? "Next question"
                        : allowSkippingReviews && onSkip
                          ? "Submit or skip answer"
                          : "Submit answer"
                    }
                    style={[
                      styles.submitButtonInside,
                      reviewLeftHandedMode && styles.submitButtonInsideMirrored,
                      hasCorrectAccent
                        ? styles.correctButton
                        : hasCloseAccent
                          ? styles.closeButton
                        : hasIncorrectAccent
                          ? styles.incorrectButton
                          : null,
                    ]}
                    onPress={() => handleSubmitOrAdvance()}
                  >
                    <Ionicons
                      name={submitIconName}
                      size={20}
                      color="#fff"
                    />
                  </TouchableOpacity>
                </View>
                )}

                {shouldShowRetryFeedbackBannerOverlay && activeRetryFeedbackMessage && (
                  <TouchableOpacity
                    testID="retry-feedback-banner-overlay"
                    accessibilityRole="alert"
                    accessibilityLiveRegion="polite"
                    activeOpacity={0.85}
                    onPress={dismissRetryFeedback}
                    style={[
                      styles.retryFeedbackBannerOverlay,
                      isCompactRetryFeedback && styles.retryFeedbackBannerOverlayCompact,
                      {
                        top: 0,
                        bottom: ANSWER_INPUT_HEIGHT,
                        right: retryFeedbackBannerOverlayRightInset,
                      },
                    ]}
                  >
                    <Text
                      numberOfLines={3}
                      adjustsFontSizeToFit
                      minimumFontScale={0.68}
                      style={[
                        styles.retryFeedbackBannerOverlayText,
                        isCompactRetryFeedback && styles.retryFeedbackBannerOverlayTextCompact,
                      ]}
                    >
                      {activeRetryFeedbackMessage}
                    </Text>
                  </TouchableOpacity>
                )}
              </Animated.View>
              {usesMultipleChoice && !isLoadingChoices && !showMultipleChoiceAnswers && !isPausedOnAnswer && (
                <Text style={{ paddingTop: 8, color: showBackgroundColor ? "white" : theme.textSecondary, fontSize: 13, textAlign: "center" }}>
                  Not enough distinct choices for this question. Type your answer.
                </Text>
              )}

              {shouldShowPausedSubjectDetails && renderPausedDetailsCorrectAnswer()}

              {shouldShowPausedSubjectDetails && renderPausedDetailsActions()}

              {isVoiceReviewEnabled &&
                (voiceSessionEnabled || voiceError || voiceInterimTranscript) && (
                  <VoiceAnswerStatus
                    listening={isVoiceRecognizing}
                    paused={!canListenForVoiceAnswer}
                    transcript={voiceInterimTranscript}
                    error={voiceError}
                    level={voiceLevel}
                  />
                )}
            </Animated.View>

            {shouldShowPausedSubjectDetails && (
              <Animated.View
                entering={pausedDetailsEntering}
                exiting={pausedDetailsExiting}
                testID="paused-details-panel"
                style={[
                  styles.pausedSubjectDetailsPanel,
                  detailsSheet.panelStyle,
                  { backgroundColor: theme.backgroundColor },
                ]}
              >
                {renderPausedSubjectDetails()}
              </Animated.View>
            )}
            </View>
          </Animated.View>
        )}
        </Animated.View>

        {isScreenFocused && !navigatingToDetail && !noteSubjectPreviewOpen &&
          !studyMaterialNoteModalVisible && !ankiWrongOptionsVisible &&
          (effectiveAnkiCardMode ? ankiKeyboardShortcuts : isPausedOnAnswer) && (
            <ReviewShortcuts
              enabled
              questionKey={currentQuestionKey}
              onKey={effectiveAnkiCardMode ? tryHandleAnkiShortcutKey : tryHandlePausedShortcutKey}
            />
          )}
      </ReviewQuestionBody>
      {renderStudyMaterialNoteModal()}
      {reviewSettingsOpen && (
        <ReviewSettingsSheet
          provider="wanikani"
          visible
          onClose={() => setReviewSettingsOpen(false)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  statsHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 10,
    paddingBottom: 10,
    paddingHorizontal: HEADER_SIDE_PADDING,
  },
  statItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minWidth: 70,
  },
  flexibleStatItem: {
    flex: 1,
    minWidth: 0,
    maxWidth: MAX_STAT_WIDTH,
  },
  flexibleStatText: {
    flexShrink: 1,
  },
  stackedStatItem: {
    flexDirection: "column",
    height: 40,
    paddingHorizontal: 3,
  },
  stackedStatText: {
    marginLeft: 0,
    fontSize: 16,
    includeFontPadding: false,
  },
  headerUndoSlot: {
    width: HEADER_ACTION_WIDTH,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  headerUndoButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.3)",
  },
  statText: {
    color: "white",
    fontSize: 18,
    fontWeight: "bold",
    marginLeft: 5,
  },
  progressBarContainer: {
    height: 4,
    backgroundColor: "rgba(255, 255, 255, 0.3)",
    alignSelf: "stretch",
  },
  progressBar: {
    height: "100%",
    backgroundColor: "white",
  },
  permissionWarningBanner: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
    marginHorizontal: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    zIndex: 120,
  },
  permissionWarningText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    marginLeft: 8,
  },
  permissionWarningDismiss: {
    marginLeft: 8,
    padding: 2,
  },
  skipCueContainer: {
    position: "absolute",
    top: TOP_STATUS_POPUP_OFFSET,
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 150,
  },
  srsTopPopupContainer: {
    position: "absolute",
    top: TOP_STATUS_POPUP_OFFSET,
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 149,
  },
  skipCuePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.2,
        shadowRadius: 16,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  skipCueText: {
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  answeredItemBox: {
    position: "absolute",
    zIndex: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  previousAnswerMenu: {
    // Sits just under the previous-answer card once it settles top-left
    // (see animateAnsweredItemBox).
    position: "absolute",
    top: 190,
    left: 8,
    zIndex: 30,
    flexDirection: "row",
    gap: 8,
    padding: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 6,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  previousAnswerMenuButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
  },
  answeredItemCharacterFallback: {
    color: "white",
    fontSize: 16,
    fontWeight: "600",
    flexShrink: 1,
    textAlign: "center",
    paddingHorizontal: 4,
  },
  inputContainer: {
    width: "100%",
  },
  banner: {
    padding: 12,
    alignSelf: "stretch",
    alignItems: "center",
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  compactBanner: {
    paddingVertical: 8,
  },
  bannerMeaning: {
    backgroundColor: "rgba(255, 255, 255, 0.7)", // Semitransparent white for meaning
  },
  bannerReading: {
    backgroundColor: "#333333", // Black for reading questions
  },
  bannerGrouped: {
    backgroundColor: "#333333", // Dark gray for grouped questions (same as reading)
  },
  bannerText: {
    fontSize: 16,
  },
  bannerTextBold: {
    fontWeight: "bold",
  },
  bannerTextMeaning: {
    color: "#333", // Dark text for white background
  },
  bannerTextReading: {
    color: "white", // White text for black background
  },
  bannerTextGrouped: {
    color: "white", // White text for dark gray background
  },
  inputWrapper: {
    position: "relative",
    alignSelf: "stretch",
  },
  inputGlowContainer: {
    borderRadius: 8,
    ...Platform.select({
      ios: {
        shadowOffset: { width: 0, height: 0 },
        shadowRadius: 25,
      },
      android: {
        elevation: 15,
      },
    }),
  },
  multipleChoiceContentContainer: {
    flexShrink: 1,
    backgroundColor: "white",
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    overflow: "hidden",
    marginTop: -1,
  },
  submitButtonInside: {
    position: "absolute",
    right: 8,
    top: 8,
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#333",
    elevation: 2,
  },
  voiceButtonInside: {
    position: "absolute",
    left: 8,
    top: 8,
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#333",
    elevation: 2,
  },
  voiceButtonActive: {
    backgroundColor: "#d32f2f",
  },
  submitButtonInsideMirrored: {
    left: 8,
    right: "auto",
  },
  voiceButtonInsideMirrored: {
    left: "auto",
    right: 8,
  },
  voiceRetryButtonInsideMirrored: {
    left: "auto",
    right: 52,
  },
  mirroredReviewActions: {
    flexDirection: "row-reverse",
  },
  voiceRetryButtonInside: {
    position: "absolute",
    left: 52,
    top: 8,
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#1976d2",
    elevation: 2,
  },
  questionContainer: {
    flex: 1,
    padding: 16,
  },
  reviewInteractionPane: {
    flex: 1,
  },
  compactTypedPane: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  compactTypedPrompt: {
    alignSelf: "stretch",
    minWidth: 0,
  },
  compactTypedAnswer: {
    flex: 2,
    alignSelf: "center",
    marginTop: 0,
  },
  reviewInteractionPaneWithDetails: {
    justifyContent: "space-between",
    minHeight: 220,
  },
  characterScrollView: {
    flex: 1,
    minHeight: 0,
  },
  characterWrapper: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    minHeight: 0,
  },
  characterWrapperWithOpenHint: {
    justifyContent: "flex-start",
    paddingTop: 8,
    paddingBottom: 8,
  },
  promptScrollTapTarget: {
    width: "100%",
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  promptScrollTapTargetTopAligned: {
    justifyContent: "flex-start",
  },
  wideFoldableContextRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    width: "100%",
    gap: 20,
    paddingHorizontal: 8,
  },
  wideFoldableContextPromptCol: {
    flex: 2,
    minWidth: 0,
    alignItems: "center",
  },
  wideFoldableContextHintCol: {
    flex: 3,
    minWidth: 0,
    alignItems: "stretch",
  },
  characterWrapperWithDetails: {
    minHeight: 96,
    paddingBottom: 10,
  },
  characterContainer: {
    alignItems: "center",
    justifyContent: "center",
    maxWidth: "100%",
  },
  reviewMetadataStack: {
    alignSelf: "flex-start",
    gap: 8,
    marginBottom: 10,
    marginLeft: 2,
  },
  reviewMetadataStackCompactRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 6,
  },
  reviewMetadataStackInRow: {
    // Allow metadata chips to shrink and wrap onto a second line beside the
    // Anki Skip chip on narrow screens at 1.3x text scale instead of pushing
    // the Skip chip past the right edge of the viewport.
    flexShrink: 1,
    minWidth: 0,
    marginBottom: 0,
    marginLeft: 0,
    alignItems: "flex-start",
    backgroundColor: "transparent",
  },
  reviewMetadataPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.25)",
    backgroundColor: "rgba(0, 0, 0, 0.18)",
  },
  reviewMetadataSrsIcon: {
    width: 14,
    height: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  reviewMetadataText: {
    color: "white",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  floatingReviewToolButton: {
    position: "absolute",
    right: 16,
    width: FLOATING_REVIEW_TOOL_BUTTON_SIZE,
    height: FLOATING_REVIEW_TOOL_BUTTON_SIZE,
    borderRadius: FLOATING_REVIEW_TOOL_BUTTON_RADIUS,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.15)",
    zIndex: 100,
    overflow: "hidden",
    ...Platform.select({
      ios: {
        shadowColor: "rgba(0, 0, 0, 0.4)",
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 1,
        shadowRadius: 16,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  floatingReviewToolButtonCover: {
    width: FLOATING_REVIEW_TOOL_BUTTON_COVER_SIZE,
    height: FLOATING_REVIEW_TOOL_BUTTON_COVER_SIZE,
    borderRadius: FLOATING_REVIEW_TOOL_BUTTON_COVER_RADIUS,
  },
  floatingReviewToolButtonInner: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderRadius: FLOATING_REVIEW_TOOL_BUTTON_RADIUS,
    borderWidth: 0.5,
    borderColor: "rgba(255, 255, 255, 0.06)",
  },
  floatingReviewToolButtonInnerCover: {
    borderRadius: FLOATING_REVIEW_TOOL_BUTTON_COVER_RADIUS,
  },
  placeholderText: {
    fontSize: 36,
    color: "white",
    fontWeight: "500",
    textAlign: "center",
  },
  placeholderSubtext: {
    marginTop: 8,
    fontSize: 18,
    color: "rgba(255,255,255,0.9)",
    textAlign: "center",
    paddingHorizontal: 12,
  },
  answerContainer: {
    alignSelf: "stretch",
    justifyContent: "flex-end",
    marginTop: "auto",
  },
  pausedUnifiedDetailsSheet: {
    flexShrink: 1,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
    paddingTop: 12,
    overflow: "hidden",
  },
  pausedAnswerControlArea: {
    paddingLeft: 12,
    paddingBottom: 10,
  },
  pausedDetailsCorrectAnswer: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 8,
    marginTop: 7,
  },
  pausedDetailsCorrectAnswerBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  pausedDetailsCorrectAnswerLabel: {
    fontSize: 10,
    fontWeight: "800",
    textTransform: "uppercase",
  },
  pausedDetailsCorrectAnswerText: {
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 18,
  },
  pausedDetailsAnswerContent: {
    flex: 1,
    minWidth: 0,
  },
  audioAnswerReading: {
    fontSize: 20,
    lineHeight: 28,
    marginTop: 4,
    textAlign: "center",
  },
  audioAnswerReadingCompact: {
    fontSize: 16,
    lineHeight: 22,
    textAlign: "left",
  },
  pausedSubjectDetailsPanel: {
    flexShrink: 1,
    alignSelf: "stretch",
    overflow: "hidden",
  },
  pausedDetailsActions: {
    gap: 6,
    marginTop: 8,
  },
  pausedDetailsActionRow: {
    flexDirection: "row",
    gap: 6,
  },
  pausedDetailsActionButton: {
    flex: 1,
    minHeight: 34,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 7,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  pausedDetailsActionButtonText: {
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
    flexShrink: 1,
  },
  studyMaterialNoteModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-start",
    alignItems: "center",
    padding: 16,
  },
  studyMaterialNoteModalContent: {
    flex: 1,
    width: "100%",
    maxWidth: 460,
    maxHeight: 640,
    flexShrink: 1,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
  },
  studyMaterialNoteModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  studyMaterialNoteModalTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: "700",
  },
  studyMaterialNoteModalCloseButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  studyMaterialNoteInput: {
    minHeight: 120,
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    textAlignVertical: "top",
  },
  studyMaterialNoteEditor: {
    flex: 1,
    minHeight: 0,
  },
  studyMaterialNoteModalButtons: {
    marginTop: 16,
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  studyMaterialNoteModalButton: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
    borderWidth: 1,
    minWidth: 88,
    alignItems: "center",
    justifyContent: "center",
  },
  studyMaterialNoteSaveButton: {
    borderColor: "transparent",
    marginLeft: 8,
  },
  studyMaterialNoteModalButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
  answerInput: {
    alignSelf: "stretch",
    height: ANSWER_INPUT_HEIGHT,
    paddingHorizontal: 16,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    marginTop: Platform.OS === "android" ? -StyleSheet.hairlineWidth : 0,
    textAlign: "center",
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  answerInputReading: {
    ...fontStyles.japaneseText,
  },
  answerInputVoiceMode: {
    paddingLeft: 56,
    paddingRight: 56,
  },
  answerInputVoiceModeDual: {
    paddingLeft: 100,
    paddingRight: 56,
  },
  answerInputVoiceModeDualMirrored: {
    paddingLeft: 56,
    paddingRight: 100,
  },
  correctButton: {
    backgroundColor: "#4caf50",
  },
  closeButton: {
    backgroundColor: "#ff9800",
  },
  incorrectButton: {
    backgroundColor: "#f44336",
  },
  retryFeedbackFloating: {
    backgroundColor: "rgba(230, 126, 0, 0.96)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.24)",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.28,
        shadowRadius: 6,
      },
      android: {
        elevation: 6,
      },
    }),
  },
  retryFeedbackFloatingCompact: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  retryFeedbackBannerOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 20,
    backgroundColor: "#e67e00",
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  retryFeedbackBannerOverlayCompact: {
    paddingVertical: 3,
    paddingHorizontal: 10,
  },
  retryFeedbackText: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: "600",
    color: "white",
    textAlign: "center",
  },
  retryFeedbackTextCompact: {
    fontSize: 12,
    lineHeight: 16,
  },
  retryFeedbackBannerOverlayText: {
    fontSize: 13,
    fontWeight: "600",
    color: "white",
    textAlign: "center",
  },
  retryFeedbackBannerOverlayTextCompact: {
    fontSize: 11.5,
  },
  headerActions: {
    flexDirection: "row",
    marginRight: "auto",
  },
  headerButton: {
    width: HEADER_ACTION_WIDTH,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  disabledTouchable: {
    opacity: 0.7, // Slightly dim the button when disabled
  },
  srsBelowWordOverlay: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 1000,
  },
  srsBelowWordOverlayCentered: {
    alignItems: "center",
  },
  srsBelowWordOverlaySide: {
    alignItems: "flex-end",
    paddingRight: SRS_CARD_SIDE_OFFSET,
  },
  srsProgressionCardStandard: {
    width: "auto",
    minWidth: 170,
    borderRadius: 24,
  },
  srsProgressionCardCompact: {
    width: "auto",
    minWidth: 112,
    borderRadius: 18,
  },
  srsProgressionCardMicro: {
    width: "auto",
    minWidth: 108,
    borderRadius: 999,
  },
  srsCardContent: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  srsCardContentCompact: {
    paddingVertical: 5,
    paddingHorizontal: 11,
    gap: 7,
  },
  srsCardContentMicro: {
    paddingVertical: 3,
    paddingHorizontal: 10,
    gap: 5,
  },
  srsIconContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    justifyContent: "center",
    alignItems: "center",
  },
  srsIconContainerCompact: {
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  srsIconContainerMicro: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  srsTextContainer: {
    alignItems: "flex-start",
    flexGrow: 1,
    flexShrink: 1,
  },
  srsTextContainerCentered: {
    flex: 0,
    flexShrink: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  srsArrowAndLevel: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  srsCardLevel: {
    color: "white",
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
  },
  srsCardLevelCompact: {
    fontSize: 11,
  },
  srsCardLevelMicro: {
    fontSize: 10.5,
  },
  srsNextReview: {
    color: "rgba(255, 255, 255, 0.92)",
    fontSize: 10,
    fontWeight: "500",
    marginTop: 2,
    textAlign: "center",
  },
  srsNextReviewCompact: {
    fontSize: 9,
    marginTop: 1,
  },
  // Anki Card Mode Styles
  ankiAnswerContainer: {
    alignSelf: "stretch",
    justifyContent: "flex-end",
  },
  // Center the prompt in all space above the card, including before reveal.
  // As answers expand, reserve the prompt's intrinsic height before scrolling.
  // The pane handles background taps so a compact card keeps tap-to-reveal.
  ankiContentSizedPane: {
    justifyContent: "space-between",
  },
  ankiContentSizedPrompt: {
    flex: 0,
    flexGrow: 1,
    flexShrink: 0,
    flexBasis: "auto",
  },
  ankiContextHintPrompt: {
    // Fill the space above the card, yielding to its contents as it expands.
    flexBasis: 0,
    flexShrink: 1,
    minHeight: 120,
  },
  ankiContentSizedCard: {
    flex: 0,
    flexGrow: 0,
    flexShrink: 1,
    flexBasis: "auto",
  },
  ankiPromptOverlayHost: {
    position: "relative",
  },
  ankiSrsProgressionOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 15,
  },
  ankiSrsProgressionOverlayCentered: {
    alignItems: "center",
  },
  ankiSrsProgressionOverlaySide: {
    alignItems: "flex-end",
    paddingRight: SRS_CARD_SIDE_OFFSET,
  },
  srsProgressionCardInline: {
    width: "auto",
    borderRadius: 22,
    zIndex: 1000,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
      android: {
        elevation: 6,
      },
    }),
  },
  ankiPreCardOverlayRow: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "transparent",
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    marginBottom: 10,
    zIndex: 10,
  },
  ankiCardActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginLeft: "auto",
    marginRight: 14,
    flexShrink: 0,
  },
  typedUndoRow: {
    alignSelf: "flex-end",
    marginRight: 14,
    marginBottom: 10,
  },
  ankiCardAction: {
    flexShrink: 0,
    zIndex: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 999,
    borderWidth: 1,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.14,
        shadowRadius: 5,
      },
      android: {
        elevation: 5,
      },
    }),
  },
  ankiCardActionLight: {
    backgroundColor: "rgba(248, 250, 252, 0.95)",
    borderColor: "rgba(71, 85, 105, 0.2)",
  },
  ankiCardActionDark: {
    backgroundColor: "rgba(15, 23, 42, 0.94)",
    borderColor: "rgba(148, 163, 184, 0.4)",
  },
  ankiCardActionText: {
    fontSize: 12,
    fontWeight: "700",
  },
  ankiContentContainer: {
    flexShrink: 1,
    backgroundColor: "white",
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    overflow: "hidden",
    marginTop: -1, // Remove potential gap
  },
  ankiAnswerSection: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  ankiAnswerScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  ankiBlurContainer: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  ankiAnswerText: {
    fontSize: 20,
    fontWeight: "500",
    textAlign: "center",
    paddingHorizontal: 20,
    color: "#333",
  },
  ankiSupplementaryAnswersContainer: {
    marginTop: 10,
    width: "100%",
    gap: 6,
  },
  ankiSupplementaryAnswerRow: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  ankiSupplementaryAnswerLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "rgba(0, 0, 0, 0.55)",
    textAlign: "center",
    marginBottom: 2,
  },
  ankiSupplementaryAnswerValue: {
    fontSize: 13,
    fontWeight: "500",
    color: "#2A2A2A",
    textAlign: "center",
  },
  ankiPitchAccentGraph: {
    alignSelf: "center",
    marginTop: 6,
    maxWidth: "100%",
  },
  ankiKanjiComposition: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 6,
  },
  ankiKanjiComponent: {
    height: 64,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
    paddingHorizontal: 4,
    flexShrink: 0,
    maxWidth: "100%",
  },
  ankiKanjiCharacter: {
    ...fontStyles.japaneseBold,
    fontSize: 20,
    color: "white",
  },
  ankiKanjiMeaning: {
    fontSize: 11,
    lineHeight: 13,
    color: "white",
    textAlign: "center",
    fontWeight: "500",
    marginTop: 2,
    paddingHorizontal: 2,
  },
  ankiBlurOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 6,
    overflow: "hidden",
  },
  ankiTapHint: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 8,
  },
  ankiTapToReveal: {
    fontSize: 14,
    color: "rgba(0,0,0,0.6)",
    fontWeight: "500",
  },
  ankiReplaySection: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  ankiReplayButton: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    backgroundColor: "#F5F3FF",
    borderColor: "rgba(109, 40, 217, 0.2)",
  },
  ankiReplayButtonDark: {
    backgroundColor: "rgba(76, 29, 149, 0.28)",
    borderColor: "rgba(221, 214, 254, 0.42)",
  },
  ankiReplayButtonDisabled: {
    opacity: 0.6,
  },
  ankiReplayButtonText: {
    fontSize: 13,
    fontWeight: "700",
  },
  ankiButtonSection: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 20,
    paddingTop: 4,
    gap: 12,
  },
  ankiButtonSectionCompact: {
    paddingHorizontal: 12,
    paddingBottom: 10,
    paddingTop: 2,
    gap: 8,
  },
  ankiButton: {
    flex: 1,
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 16, // More rounded
    minHeight: 70,
    backgroundColor: "#F2F4F7", // Light grey background
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 3,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  ankiButtonCompact: {
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRadius: 12,
    minHeight: 48,
  },
  ankiButtonIconContainer: {
    marginBottom: 6,
  },
  ankiButtonIconContainerCompact: {
    marginBottom: 3,
  },
  ankiButtonWrong: {
    backgroundColor: "#FEF2F2", // Very light red
    borderWidth: 1,
    borderColor: "rgba(244, 67, 54, 0.1)",
  },
  ankiButtonDetails: {
    backgroundColor: "#F0F9FF", // Very light blue
    borderWidth: 1,
    borderColor: "rgba(33, 150, 243, 0.1)",
  },
  ankiButtonSkip: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "rgba(71, 85, 105, 0.15)",
  },
  ankiButtonCorrect: {
    backgroundColor: "#F0FDF4", // Very light green
    borderWidth: 1,
    borderColor: "rgba(76, 175, 80, 0.1)",
  },
  ankiButtonText: {
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
  },
  ankiWrongOptionsContainer: {
    flexGrow: 0,
    flexShrink: 1,
    width: "100%",
  },
  ankiWrongChoicePane: {
    justifyContent: "flex-end",
  },
  ankiWrongOptionsScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  ankiWrongOptionsContent: {
    padding: 16,
    gap: 8,
  },
  ankiWrongTitle: {
    textAlign: "left",
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    marginBottom: 4,
  },
  ankiWrongRows: {
    gap: 8,
  },
  ankiWrongOptionRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
  },
  ankiWrongOptionText: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "600",
  },
  ankiWrongCancel: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  ankiButtonOption: {
    flex: 1,
    minHeight: 60,
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  ankiButtonOptionReading: {
    flex: 1, // Reading button
    minHeight: 60,
    backgroundColor: "#2c2c2c",
    borderWidth: 1,
    borderColor: "#1a1a1a",
  },
  ankiButtonOptionMeaning: {
    flex: 1, // Meaning button
    minHeight: 60,
    backgroundColor: "#f0f0f0",
    borderWidth: 1,
    borderColor: "#e0e0e0",
  },
  ankiButtonOptionFull: {
    backgroundColor: "#FEF2F2", // Light red for "Both"
    borderColor: "rgba(244, 67, 54, 0.2)",
  },
  ankiButtonOptionText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#333",
    textAlign: "center",
  },
  ankiButtonOptionTextLight: {
    fontSize: 12,
    fontWeight: "600",
    color: "white",
    textAlign: "center",
  },
  ankiButtonOptionTextDark: {
    fontSize: 12,
    fontWeight: "600",
    color: "#333",
    textAlign: "center",
  },
  ankiCancelButton: {
    alignItems: "center",
    paddingVertical: 10,
    marginBottom: -20,
  },
  ankiCancelText: {
    color: "#666",
    fontSize: 14,
    fontWeight: "500",
  },
  floatingWrapUpButton: {
    position: "absolute",
    top: 140, // Same height as previous answer card
    right: 16,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    zIndex: 100,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.15)",
    overflow: "hidden",
    ...Platform.select({
      ios: {
        shadowColor: "rgba(0, 0, 0, 0.4)",
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 1,
        shadowRadius: 16,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  floatingWrapUpButtonInner: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderRadius: 20,
    borderWidth: 0.5,
    borderColor: "rgba(255, 255, 255, 0.06)",
  },
  floatingWrapUpButtonText: {
    color: "white",
    fontSize: 13,
    fontWeight: "600",
    marginLeft: 6,
    textShadowColor: "rgba(0, 0, 0, 0.1)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  floatingWrapUpButtonCover: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 16,
    minWidth: 76,
    justifyContent: "center",
  },
  floatingWrapUpButtonTextCover: {
    fontSize: 11,
    marginLeft: 4,
  },
  floatingWrapUpIndicator: {
    position: "absolute",
    top: 140, // Same height as previous answer card
    right: 16,
    backgroundColor: "rgba(255, 215, 0, 0.15)",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    zIndex: 100,
    borderWidth: 1,
    borderColor: "rgba(255, 215, 0, 0.3)",
    overflow: "hidden",
    ...Platform.select({
      ios: {
        shadowColor: "rgba(0, 0, 0, 0.4)",
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 1,
        shadowRadius: 16,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  floatingWrapUpIndicatorInner: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(255, 215, 0, 0.08)",
    borderRadius: 20,
    borderWidth: 0.5,
    borderColor: "rgba(255, 215, 0, 0.15)",
  },
  floatingWrapUpIndicatorText: {
    color: "#ffd700",
    fontSize: 13,
    fontWeight: "600",
    marginLeft: 6,
    textShadowColor: "rgba(0, 0, 0, 0.2)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  // Paused on wrong answer styles
  pausedCard: {
    backgroundColor: "rgba(0, 0, 0, 0.85)",
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  pausedCardCompact: {
    padding: 9,
    marginBottom: 6,
  },
  pausedCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  pausedCardHeaderCompact: {
    marginBottom: 6,
  },
  pausedCardIconContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(244, 67, 54, 0.15)",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
  },
  pausedCardIconContainerCorrect: {
    backgroundColor: "rgba(76, 175, 80, 0.15)",
  },
  pausedCardIconContainerClose: {
    backgroundColor: "rgba(255, 152, 0, 0.2)",
  },
  pausedCardTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#f44336",
  },
  pausedCardTitleClose: {
    color: "#ff9800",
  },
  pausedCardTitleCorrect: {
    color: "#4caf50",
  },
  correctAnswerSection: {
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
  },
  correctAnswerSectionCompact: {
    padding: 7,
    marginBottom: 6,
  },
  correctAnswerLabel: {
    fontSize: 13,
    color: "rgba(255, 255, 255, 0.6)",
    marginBottom: 6,
    textAlign: "center",
  },
  correctAnswerText: {
    fontSize: 22,
    fontWeight: "600",
    color: "#4caf50",
    textAlign: "center",
  },
  correctAnswerTextClose: {
    color: "#ff9800",
  },
  pausedPrimaryActions: {
    flexDirection: "row",
    gap: 8,
  },
  pausedActionButton: {
    flex: 1,
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 12,
    gap: 4,
  },
  pausedButtonCorrect: {
    backgroundColor: "rgba(76, 175, 80, 0.15)",
  },
  pausedButtonSkip: {
    backgroundColor: "rgba(33, 150, 243, 0.15)",
  },
  pausedButtonIncorrect: {
    backgroundColor: "rgba(244, 67, 54, 0.15)",
  },
  pausedButtonSynonym: {
    backgroundColor: "rgba(255, 152, 0, 0.15)",
  },
  pausedButtonDetails: {
    backgroundColor: "rgba(255, 255, 255, 0.08)",
  },
  pausedButtonReplay: {
    backgroundColor: "rgba(149, 117, 205, 0.2)",
  },
  pausedActionButtonText: {
    fontSize: 11,
    fontWeight: "600",
    textAlign: "center",
  },
  pausedActionDisabled: {
    opacity: 0.55,
  },
  pausedSecondaryActions: {
    marginTop: 8,
    flexDirection: "row",
    gap: 8,
  },
  pausedSecondaryAction: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  pausedSecondaryActionText: {
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
    flexShrink: 1,
  },
  wrongAnswerDisplay: {
    justifyContent: "center",
    alignItems: "center",
  },
  pausedAnswerOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  pausedInputTextHidden: {
    color: "transparent",
  },
  wrongAnswerInput: {
    backgroundColor: "transparent",
    color: "#f44336",
    textAlign: "center",
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  correctPausedAnswerInput: {
    backgroundColor: "transparent",
    color: "#4caf50",
    textAlign: "center",
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  closePausedAnswerInput: {
    backgroundColor: "transparent",
    color: "#ff9800",
    textAlign: "center",
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  // Context hint styles
  contextHintContainer: {
    marginTop: 16,
    alignItems: "center",
    width: "100%",
    paddingHorizontal: 20,
    flexShrink: 1,
  },
  contextHintButtonRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  contextHintButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    gap: 8,
  },
  contextHintButtonText: {
    color: "rgba(255, 255, 255, 0.9)",
    fontSize: 14,
    fontWeight: "500",
  },
  contextHintContent: {
    marginTop: 12,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    borderRadius: 12,
    width: "100%",
    maxWidth: 350,
    overflow: "hidden",
  },
  contextHintContentInner: {
    padding: 14,
    paddingBottom: 6,
  },
  contextHintSentenceGroup: {
    marginBottom: 10,
  },
  contextHintSentence: {
    color: "rgba(255, 255, 255, 0.9)",
    fontSize: 14,
    lineHeight: 20,
    fontStyle: "italic",
  },
  contextHintSentenceJapanese: {
    fontStyle: "normal",
    color: "rgba(255, 255, 255, 0.95)",
  },
  contextHintAnkiButton: {
    alignSelf: "flex-end",
    marginTop: 6,
  },
  contextHintSentenceHighlight: {
    color: "#FFD166",
    fontWeight: "800",
  },
});
