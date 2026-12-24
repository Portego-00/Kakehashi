import { SettingsIcon } from "../ui/settings/settings-icon";
import { SettingsRowIcon } from "../ui/settings/settings-row-icon";
import type { SettingRowId } from "../ui/settings/row-icons";
import React, { useRef, useState } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View, useWindowDimensions } from "react-native";
import { useSettingsStore } from "../utils/store";
import { useOptionalSafeAreaInsets } from "../utils/safe-area";
import { useTheme } from "../utils/theme";
import {
  DEFAULT_STUDY_SHORTCUTS,
  STUDY_SHORTCUT_LABELS,
  type StudyShortcutAction,
} from "../utils/bunpro-study-shortcuts";
import type { ReviewOrderSetting } from "../utils/reviewOrdering";
import { useBunproApiKeyAdded } from "../hooks/use-bunpro-api-key-added";
import { ReviewPromptColorSetting } from "../features/settings/components/review-prompt-color-setting";

const orders: [ReviewOrderSetting, string][] = [
  ["random", "Random"],
  ["ascendingSrsStage", "Lower SRS first"],
  ["descendingSrsStage", "Higher SRS first"],
  ["currentLevelFirst", "Current level first"],
  ["lowestLevelFirst", "Lowest level first"],
  ["newestAvailableFirst", "Newest available first"],
  ["oldestAvailableFirst", "Oldest available first"],
  ["longestRelativeWait", "Most overdue first"],
];

function Choice<T extends string | number>({
  accent,
  icon,
  label,
  value,
  options,
  onChange,
}: {
  accent: string;
  icon: SettingRowId | "theme";
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  const { theme } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={[styles.row, { borderBottomColor: theme.border }]}
      >
        {icon === "theme" ? (
          <SettingsIcon name="theme" color={theme.primary} size={20} style={{ marginRight: 12 }} />
        ) : (
          <SettingsRowIcon setting={icon} color={theme.primary} />
        )}
        <Text style={[styles.rowLabel, { color: theme.textColor }]}>{label}</Text>
        <Text
          style={{
            color: open ? accent : theme.textSecondary,
            maxWidth: "48%",
            textAlign: "right",
            fontSize: 15,
          }}
        >
          {options.find((option) => option[0] === value)?.[1] ?? String(value)}
        </Text>
        <SettingsIcon name={open ? "chevron-up" : "chevron-down"} color={theme.textSecondary} size={16} />
      </Pressable>
      {open ? (
        <View style={[styles.options, { backgroundColor: theme.backgroundColor }]}>
          {options.map(([key, title]) => (
            <Pressable
              key={key}
              accessibilityRole="radio"
              accessibilityLabel={`${label}: ${title}`}
              accessibilityState={{ checked: value === key }}
              onPress={() => {
                onChange(key);
                setOpen(false);
              }}
              style={[
                styles.option,
                { borderColor: theme.border },
                value === key && { backgroundColor: `${accent}20`, borderColor: accent },
              ]}
            >
              <Text
                style={{
                  color: value === key ? accent : theme.textColor,
                  fontWeight: value === key ? "600" : "400",
                }}
              >
                {title}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function ReviewSettingsSheet({
  visible,
  onClose,
  provider,
}: {
  visible: boolean;
  onClose: () => void;
  provider: "wanikani" | "bunpro" | "mixed";
}) {
  const includesWaniKani = provider !== "bunpro";
  const includesBunpro = provider !== "wanikani";
  const hasBunproApiKey = useBunproApiKeyAdded(visible && includesBunpro);
  const title = {
    wanikani: "Review settings",
    bunpro: "Bunpro review settings",
    mixed: "Mixed review settings",
  }[provider];
  const { theme, themeMode, setThemeMode } = useTheme();
  const insets = useOptionalSafeAreaInsets();
  const sheetWidth = useWindowDimensions().width - insets.left - insets.right;
  const settings = useSettingsStore((state) => state);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const sections = useRef<Record<string, number>>({});
  const links = ["Appearance", "Anki", "Ordering", "Answers", "Audio"];
  const accent = includesBunpro
    ? theme.isDark ? "#ff969e" : "#a73742"
    : theme.isDark ? "#91baff" : "#235fbd";
  if (!visible) return null;
  const toggle = (
    icon: SettingRowId,
    key: keyof typeof settings,
    setter: keyof typeof settings,
    label: string,
    disabled = false,
  ) => (
    <View key={key} style={[styles.row, { borderBottomColor: theme.border }]}>
      <SettingsRowIcon setting={icon} color={disabled ? theme.textSecondary : theme.primary} />
      <Text style={[styles.rowLabel, { color: theme.textColor, opacity: disabled ? 0.5 : 1 }]}>{label}</Text>
      <Switch
        accessibilityLabel={label}
        value={Boolean(settings[key])}
        disabled={disabled}
        onValueChange={(value) => (settings[setter] as (value: boolean) => void)(value)}
        trackColor={{ false: "#767577", true: theme.primary }}
        thumbColor="#f4f3f4"
      />
    </View>
  );
  const heading = (title: string) => (
    <Text
      onLayout={(e) => {
        sections.current[title] = e.nativeEvent.layout.y;
      }}
      accessibilityRole="header"
      style={[styles.heading, { color: theme.textSecondary }]}
    >
      {title}
    </Text>
  );
  const group = [styles.group, { backgroundColor: theme.cardBackground, borderColor: theme.border }];
  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      allowSwipeDismissal
      onRequestClose={onClose}
    >
      <View
        accessibilityViewIsModal
        style={[
          styles.sheet,
          {
            backgroundColor: theme.backgroundColor,
            paddingLeft: insets.left,
            paddingRight: insets.right,
            paddingTop: Platform.OS === "ios" ? 0 : insets.top,
          },
        ]}
      >
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={[styles.title, { color: theme.textColor }]}>
              {title}
            </Text>
            <Text style={[styles.subtitle, { color: theme.textSecondary }]}>Changes save automatically</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={provider === "wanikani" ? "Done with review settings" : `Done with ${title}`}
            onPress={onClose}
            style={[styles.done, provider === "wanikani" && { backgroundColor: "#235fbd" }]}
          >
            <Text style={{ color: "white", fontWeight: "600", fontSize: 16 }}>Done</Text>
          </Pressable>
        </View>
        <View style={{ borderColor: theme.border, borderBottomWidth: StyleSheet.hairlineWidth }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={sheetWidth < 400 ? styles.compactLinks : styles.links}
          >
            {links.map((title) => (
              <Pressable
                key={title}
                accessibilityRole="button"
                accessibilityLabel={`Jump to ${title}`}
                style={styles.link}
                onPress={() =>
                  scroll.current?.scrollTo({ y: Math.max(0, (sections.current[title] ?? 0) - 12) })
                }
              >
                <Text style={{ color: accent, fontSize: sheetWidth < 350 ? 14 : 15, fontWeight: "600" }}>
                  {title}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
        <ScrollView
          ref={scroll}
          automaticallyAdjustKeyboardInsets
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}
        >
          {heading("Appearance")}
          <View style={group}>
            <Choice
              accent={accent}
              icon="theme"
              label="Theme"
              value={themeMode ?? "system"}
              options={[
                ["system", "System"],
                ["light", "Light"],
                ["dark", "Dark"],
                ["midnight", "Midnight"],
                ["sepia", "Sepia"],
              ]}
              onChange={setThemeMode}
            />
            <Choice
              accent={accent}
              icon="character-size"
              label="Question text size"
              value={settings.reviewCharacterFontScale ?? 1}
              options={[0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4].map((value) => [
                value,
                `${Math.round(value * 100)}%`,
              ])}
              onChange={settings.setReviewCharacterFontScale}
            />
            {includesWaniKani && toggle(
              "character-size",
              "reviewAutoShrinkPrompt",
              "setReviewAutoShrinkPrompt",
              provider === "mixed" ? "Auto-shrink WaniKani prompts" : "Auto-shrink review prompt",
            )}
            <Choice
              accent={accent}
              icon="input-size"
              label="Answer text size"
              value={settings.reviewInputFontScale ?? 1}
              options={[0.7, 0.8, 0.9, 1, 1.1, 1.2].map((value) => [value, `${Math.round(value * 100)}%`])}
              onChange={settings.setReviewInputFontScale}
            />
            {includesBunpro && <ReviewPromptColorSetting provider="bunpro" />}
            {includesWaniKani && <ReviewPromptColorSetting provider="wanikani" />}
          </View>
          {heading("Review information")}
          <View style={group}>
            {toggle(
              "subject-meta",
              "showReviewItemLevelAndSrsStage",
              "setShowReviewItemLevelAndSrsStage",
              "Show level and SRS stage",
            )}
            {toggle(
              "vocab-frequency",
              "showVocabularyFrequency",
              "setShowVocabularyFrequency",
              "Show vocabulary frequency",
            )}
            {toggle(
              "review-context",
              "showVocabContextSentencesInReviews",
              "setShowVocabContextSentencesInReviews",
              "Show context sentences",
            )}
            {toggle("font-shuffle", "jitaiEnabled", "setJitaiEnabled", "Jitai font randomization")}
            {settings.jitaiEnabled
              ? toggle("font-shuffle", "jitaiCycleAllFonts", "setJitaiCycleAllFonts", "Cycle through all Jitai fonts")
              : null}
            <Choice
              accent={accent}
              icon="srs-progress"
              label="SRS progression display"
              value={settings.srsProgressionCardDisplayMode ?? "normal"}
              options={[
                ["normal", "Full"],
                ["compact", "Minimal"],
                ["hidden", "Off"],
              ]}
              onChange={settings.setSrsProgressionCardDisplayMode}
            />
            {hasBunproApiKey ? (
              <>
                {toggle("furigana", "bunproHideFurigana", "setBunproHideFurigana", "Hide Bunpro furigana")}
                {toggle("hide-translation", "bunproHideExampleTranslations", "setBunproHideExampleTranslations", "Hide example translations by default")}
                <Text style={[styles.help, { color: theme.textSecondary }]}>
                  Tap a word to keep its reading visible. Tap again to hide it. Readings reset on the next
                  question.
                </Text>
              </>
            ) : null}
          </View>
          {heading("Anki")}
          <View style={group}>
            {toggle("anki-tab", "ankiCardMode", "setAnkiCardMode", "Anki mode")}
            {settings.ankiCardMode ? (
              <>
                {provider === "wanikani" && toggle(
                  "shortcuts",
                  "ankiKeyboardShortcuts",
                  "setAnkiKeyboardShortcuts",
                  "Anki keyboard shortcuts",
                )}
                <Choice
                  accent={accent}
                  icon="anki-advanced"
                  label="Anki questions"
                  value={settings.ankiCardModeScope ?? "both"}
                  options={[
                    ["both", "Meanings and readings"],
                    ["meaning", "Meanings only"],
                    ["reading", "Readings only"],
                  ]}
                  onChange={(value) => {
                    settings.setAnkiCardModeScope(value);
                    if (value !== "both") settings.setAnkiGroupQuestions(false);
                  }}
                />
                {toggle(
                  "group-anki",
                  "ankiGroupQuestions",
                  "setAnkiGroupQuestions",
                  "Group meaning and reading",
                  settings.ankiCardModeScope !== "both",
                )}
                {toggle(
                  "hide-answer",
                  "ankiHideAnswerCompletely",
                  "setAnkiHideAnswerCompletely",
                  "Hide answer completely",
                )}
                {toggle(
                  "anki-gesture",
                  "ankiButtonlessMode",
                  "setAnkiButtonlessMode",
                  "Buttonless Anki mode",
                )}
                {settings.ankiButtonlessMode && (
                  <Text style={[styles.help, { color: theme.textSecondary }]}>
                    {settings.reviewLeftHandedMode
                      ? "Tap left for correct or right for wrong."
                      : "Tap left for wrong or right for correct."}{" "}
                    Swipe up for details{settings.allowSkippingReviews ? " or down to skip" : ""} when the
                    card fits.
                  </Text>
                )}
                {toggle(
                  "alternate-answers",
                  "ankiShowOtherAcceptedAnswersAndUserSynonyms",
                  "setAnkiShowOtherAcceptedAnswersAndUserSynonyms",
                  "Show other accepted answers",
                )}
                {toggle(
                  "parts-of-speech",
                  "ankiShowWaniKaniGrammarTags",
                  "setAnkiShowWaniKaniGrammarTags",
                  "Show parts of speech",
                )}
                {toggle(
                  "pitch-numbers",
                  "ankiShowPitchAccentNumbers",
                  "setAnkiShowPitchAccentNumbers",
                  "Show pitch accent numbers",
                )}
                {toggle(
                  "pitch-graph",
                  "ankiShowPitchAccentGraph",
                  "setAnkiShowPitchAccentGraph",
                  "Show pitch accent graph",
                )}
                {toggle(
                  "replay-audio",
                  "ankiShowReplayAudioButton",
                  "setAnkiShowReplayAudioButton",
                  "Show replay audio button",
                )}
              </>
            ) : null}
          </View>
          {heading("Ordering")}
          <View style={group}>
            <Choice
              accent={accent}
              icon="subject-order"
              label="Review subject order"
              value={settings.reviewOrder ?? "random"}
              options={orders}
              onChange={settings.setReviewOrder}
            />
            {toggle(
              "review-cap",
              "reviewBatchSizeEnabled",
              "setReviewBatchSizeEnabled",
              "Limit review batch",
            )}
            {settings.reviewBatchSizeEnabled ? (
              <Choice
                accent={accent}
                icon="review-count"
                label="Review batch size"
                value={settings.reviewBatchSize ?? 50}
                options={Array.from({ length: 20 }, (_, i) => [(i + 1) * 5, String((i + 1) * 5)])}
                onChange={settings.setReviewBatchSize}
              />
            ) : null}
            {toggle("wrap-up", "hideReviewWrapUpButton", "setHideReviewWrapUpButton", "Hide Wrap Up button")}
            <Choice
              accent={accent}
              icon="wrap-up"
              label="Wrap-up size"
              value={settings.reviewWrapUpTargetSubjects ?? 10}
              options={[5, 10, 15, 20].map((value) => [value, String(value)])}
              onChange={settings.setReviewWrapUpTargetSubjects}
            />
            {toggle(
              "back-to-back",
              "backToBackQuestions",
              "setBackToBackQuestions",
              "Back-to-back questions",
            )}
            {settings.backToBackQuestions
              ? toggle(
                  "retry",
                  "backToBackImmediateRetryIncorrect",
                  "setBackToBackImmediateRetryIncorrect",
                  "Immediate retry on wrong",
                )
              : null}
          </View>
          {includesWaniKani ? (
            <>
              {heading("WaniKani ordering")}
              <View style={group}>
                {toggle(
                  "group-types",
                  "reviewTypeOrderEnabled",
                  "setReviewTypeOrderEnabled",
                  "Group by item type",
                )}
                {settings.reviewTypeOrderEnabled
                  ? (settings.reviewTypeOrder ?? []).map((type, index) => (
                      <Choice
                        accent={accent}
                        icon="group-types"
                        key={index}
                        label={`${["First", "Second", "Third"][index]} item type`}
                        value={type}
                        options={[
                          ["radical", "Radical"],
                          ["kanji", "Kanji"],
                          ["vocabulary", "Vocabulary"],
                        ]}
                        onChange={(value) => {
                          const order = [...settings.reviewTypeOrder];
                          const other = order.indexOf(value);
                          [order[index], order[other]] = [order[other], order[index]];
                          settings.setReviewTypeOrder(order);
                        }}
                      />
                    ))
                  : null}
                {toggle(
                  "priority",
                  "prioritizeCriticalItems",
                  "setPrioritizeCriticalItems",
                  "Prioritize critical items",
                )}
                {toggle(
                  "question-order",
                  "reviewQuestionOrderEnabled",
                  "setReviewQuestionOrderEnabled",
                  "Force meaning/reading order",
                )}
                {settings.reviewQuestionOrderEnabled ? (
                  <Choice
                    accent={accent}
                    icon="question-order"
                    label="Question order"
                    value={settings.meaningFirst ? "meaning" : "reading"}
                    options={[
                      ["meaning", "Meaning first"],
                      ["reading", "Reading first"],
                    ]}
                    onChange={(value) => settings.setMeaningFirst(value === "meaning")}
                  />
                ) : null}
              </View>
            </>
          ) : null}
          {heading("Answers")}
          <View style={group}>
            {includesWaniKani ? (
              <>
                {toggle("pause-wrong", "disableAutoProgressOnWrong", "setDisableAutoProgressOnWrong", "Pause on wrong WaniKani answer")}
                {toggle(
                  "pause-close",
                  "disableAutoProgressOnCloseAnswer",
                  "setDisableAutoProgressOnCloseAnswer",
                  "Pause on close WaniKani answer",
                  settings.disableAutoProgressOnCorrect,
                )}
                {toggle("pause-correct", "disableAutoProgressOnCorrect", "setDisableAutoProgressOnCorrect", "Pause on correct WaniKani answer")}
              </>
            ) : null}
            {toggle(
              "details-auto",
              "showDetailsOnWrongAnswer",
              "setShowDetailsOnWrongAnswer",
              "Show details on wrong answer",
            )}
            {toggle(
              "details-default",
              "showAnswerStopSubjectDetails",
              "setShowAnswerStopSubjectDetails",
              "Show details on answer pause",
            )}
            {includesBunpro && toggle(
              "shortcuts",
              "reviewKeyboardShortcutsEnabled",
              "setReviewKeyboardShortcutsEnabled",
              "Keyboard shortcuts",
            )}
            {includesBunpro && settings.reviewKeyboardShortcutsEnabled
              ? (Object.keys(DEFAULT_STUDY_SHORTCUTS) as StudyShortcutAction[])
                  .filter((key) => key !== "addSynonym")
                  .map((key) => (
                    <Choice
                      accent={accent}
                      icon="shortcuts"
                      key={key}
                      label={STUDY_SHORTCUT_LABELS[key]}
                      value={(settings.bunproStudyShortcuts ?? DEFAULT_STUDY_SHORTCUTS)[key]}
                      options={["Enter", ..."abcdefghijklmnopqrstuvwxyz1234567890"]
                        .filter(
                          (value) =>
                            value === (settings.bunproStudyShortcuts ?? DEFAULT_STUDY_SHORTCUTS)[key] ||
                            !Object.values(settings.bunproStudyShortcuts ?? DEFAULT_STUDY_SHORTCUTS).includes(
                              value,
                            ),
                        )
                        .map((value) => [value, value.length === 1 ? value.toUpperCase() : value])}
                      onChange={(value) =>
                        settings.setBunproStudyShortcuts({
                          ...(settings.bunproStudyShortcuts ?? DEFAULT_STUDY_SHORTCUTS),
                          [key]: value,
                        })
                      }
                    />
                  ))
              : null}
            {toggle("left-handed", "reviewLeftHandedMode", "setReviewLeftHandedMode", "Left-handed controls")}
            {toggle("skip", "allowSkippingReviews", "setAllowSkippingReviews", "Allow skipping reviews")}
            {includesWaniKani
              ? toggle(
                  "synonyms",
                  "acceptUserSynonymsAsAnswers",
                  "setAcceptUserSynonymsAsAnswers",
                  "Accept user synonyms",
                )
              : null}
            {includesWaniKani
              ? toggle(
                  "onyomi",
                  "acceptAnyKanjiOnyomiReading",
                  "setAcceptAnyKanjiOnyomiReading",
                  "Accept any kanji on’yomi reading",
                )
              : null}
            {toggle(
              "review-search",
              "reviewSearchButtonEnabled",
              "setReviewSearchButtonEnabled",
              "Show search button",
            )}
            {toggle(
              "japanese-keyboard",
              "autoSwitchKeyboard",
              "setAutoSwitchKeyboard",
              "Switch keyboard by question",
            )}
          </View>
          {heading("Audio")}
          <View style={group}>
            {toggle(
              "feedback-sound",
              "answerFeedbackSoundEnabled",
              "setAnswerFeedbackSoundEnabled",
              "Answer feedback sounds",
            )}
            {toggle(
              "autoplay-vocabulary",
              "autoplayVocabularyAudio",
              "setAutoplayVocabularyAudio",
              "Autoplay vocabulary audio",
            )}
            {toggle(
              "voice-input",
              "voiceReviewAnswersEnabled",
              "setVoiceReviewAnswersEnabled",
              "Voice answers",
            )}
            <Choice
              accent={accent}
              icon="voice-actor"
              label="Voice actor"
              value={settings.vocabularyAudioVoice ?? "female"}
              options={[
                ["female", "Female · Kyoko"],
                ["male", "Male · Kenichi"],
                ["random", "Random"],
                ["both", "Both"],
              ]}
              onChange={settings.setVocabularyAudioVoice}
            />
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 6,
  },
  title: { fontSize: 21, fontWeight: "700", letterSpacing: -0.5 },
  subtitle: { fontSize: 13, marginTop: 3 },
  done: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ab3943",
  },
  content: { paddingHorizontal: 16, alignSelf: "center", maxWidth: 680, width: "100%" },
  links: { paddingHorizontal: 18, gap: 22 },
  compactLinks: { flexGrow: 1, justifyContent: "space-between", paddingHorizontal: 12, gap: 8 },
  link: { minHeight: 44, justifyContent: "center" },
  group: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    overflow: "hidden",
  },
  heading: { fontSize: 14, fontWeight: "600", marginTop: 22, marginBottom: 8, marginLeft: 8 },
  row: {
    minHeight: 54,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowLabel: { fontSize: 15, flex: 1, marginRight: 10, fontWeight: "500" },
  options: {
    padding: 8,
    margin: 8,
    flexWrap: "wrap",
    flexDirection: "row",
    gap: 6,
    borderRadius: 14,
  },
  option: {
    minHeight: 44,
    minWidth: 58,
    maxWidth: "100%",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 11,
  },
  help: { paddingHorizontal: 14, fontSize: 14, lineHeight: 20, paddingVertical: 12 },
});
