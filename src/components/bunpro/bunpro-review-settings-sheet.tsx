import { Ionicons } from "@expo/vector-icons";
import React, { useRef, useState } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useSettingsStore } from "../../utils/store";
import { useOptionalSafeAreaInsets } from "../../utils/safe-area";
import { useTheme } from "../../utils/theme";
import {
  DEFAULT_STUDY_SHORTCUTS,
  STUDY_SHORTCUT_LABELS,
  type StudyShortcutAction,
} from "../../utils/bunpro-study-shortcuts";
import type { ReviewOrderSetting } from "../../utils/reviewOrdering";
import { useBunproApiKeyAdded } from "../../hooks/use-bunpro-api-key-added";
import { ReviewPromptColorSetting } from "../../features/settings/components/review-prompt-color-setting";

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
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  const { theme, isDark } = useTheme();
  const accent = isDark ? "#ff969e" : "#a73742";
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
        <Ionicons name={open ? "chevron-up" : "chevron-down"} color={theme.textSecondary} size={16} />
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
                value === key && { backgroundColor: isDark ? "#502931" : "#fce4e6", borderColor: accent },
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

export function BunproReviewSettingsSheet({
  visible,
  onClose,
  mixed = false,
}: {
  visible: boolean;
  onClose: () => void;
  mixed?: boolean;
}) {
  const hasBunproApiKey = useBunproApiKeyAdded(visible);
  const { theme, themeMode, setThemeMode } = useTheme();
  const insets = useOptionalSafeAreaInsets();
  const settings = useSettingsStore((state) => state);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const sections = useRef<Record<string, number>>({});
  const links = ["Appearance", "Anki", "Ordering", "Answers", "Audio"];
  const accent = theme.isDark ? "#ff969e" : "#a73742";
  if (!visible) return null;
  const toggle = (
    key: keyof typeof settings,
    setter: keyof typeof settings,
    label: string,
    disabled = false,
  ) => (
    <View key={key} style={[styles.row, { borderBottomColor: theme.border }]}>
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
              {mixed ? "Mixed review settings" : "Bunpro review settings"}
            </Text>
            <Text style={[styles.subtitle, { color: theme.textSecondary }]}>Changes save automatically</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Done with Bunpro review settings"
            onPress={onClose}
            style={styles.done}
          >
            <Text style={{ color: "white", fontWeight: "600", fontSize: 16 }}>Done</Text>
          </Pressable>
        </View>
        <View style={{ borderColor: theme.border, borderBottomWidth: StyleSheet.hairlineWidth }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.links}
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
                <Text style={{ color: accent, fontSize: 15, fontWeight: "600" }}>{title}</Text>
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
              label="Question text size"
              value={settings.reviewCharacterFontScale ?? 1}
              options={[0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.4].map((value) => [
                value,
                `${Math.round(value * 100)}%`,
              ])}
              onChange={settings.setReviewCharacterFontScale}
            />
            <Choice
              label="Answer text size"
              value={settings.reviewInputFontScale ?? 1}
              options={[0.7, 0.8, 0.9, 1, 1.1, 1.2].map((value) => [value, `${Math.round(value * 100)}%`])}
              onChange={settings.setReviewInputFontScale}
            />
            <ReviewPromptColorSetting provider="bunpro" />
            {mixed && <ReviewPromptColorSetting provider="wanikani" />}
          </View>
          {heading("Review information")}
          <View style={group}>
            {toggle(
              "showReviewItemLevelAndSrsStage",
              "setShowReviewItemLevelAndSrsStage",
              "Show level and SRS stage",
            )}
            {toggle("showVocabularyFrequency", "setShowVocabularyFrequency", "Show vocabulary frequency")}
            {toggle(
              "showVocabContextSentencesInReviews",
              "setShowVocabContextSentencesInReviews",
              "Show context sentences",
            )}
            {toggle("jitaiEnabled", "setJitaiEnabled", "Jitai font randomization")}
            <Choice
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
                {toggle("bunproHideFurigana", "setBunproHideFurigana", "Hide Bunpro furigana")}
                <Text style={[styles.help, { color: theme.textSecondary }]}>
                  Tap a word to keep its reading visible. Tap again to hide it. Readings reset on the next
                  question.
                </Text>
              </>
            ) : null}
          </View>
          {heading("Anki")}
          <View style={group}>
            {toggle("ankiCardMode", "setAnkiCardMode", "Anki mode")}
            {settings.ankiCardMode ? (
              <>
                <Choice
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
                  "ankiGroupQuestions",
                  "setAnkiGroupQuestions",
                  "Group meaning and reading",
                  settings.ankiCardModeScope !== "both",
                )}
                {toggle("ankiHideAnswerCompletely", "setAnkiHideAnswerCompletely", "Hide answer completely")}
                {toggle("ankiButtonlessMode", "setAnkiButtonlessMode", "Buttonless Anki mode")}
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
                  "ankiShowOtherAcceptedAnswersAndUserSynonyms",
                  "setAnkiShowOtherAcceptedAnswersAndUserSynonyms",
                  "Show other accepted answers",
                )}
                {toggle(
                  "ankiShowWaniKaniGrammarTags",
                  "setAnkiShowWaniKaniGrammarTags",
                  "Show parts of speech",
                )}
                {toggle(
                  "ankiShowPitchAccentNumbers",
                  "setAnkiShowPitchAccentNumbers",
                  "Show pitch accent numbers",
                )}
                {toggle("ankiShowPitchAccentGraph", "setAnkiShowPitchAccentGraph", "Show pitch accent graph")}
                {toggle(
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
              label="Review subject order"
              value={settings.reviewOrder ?? "random"}
              options={orders}
              onChange={settings.setReviewOrder}
            />
            {toggle("reviewBatchSizeEnabled", "setReviewBatchSizeEnabled", "Limit review batch")}
            {settings.reviewBatchSizeEnabled ? (
              <Choice
                label="Review batch size"
                value={settings.reviewBatchSize ?? 50}
                options={Array.from({ length: 20 }, (_, i) => [(i + 1) * 5, String((i + 1) * 5)])}
                onChange={settings.setReviewBatchSize}
              />
            ) : null}
            <Choice
              label="Wrap-up size"
              value={settings.reviewWrapUpTargetSubjects ?? 10}
              options={[5, 10, 15, 20].map((value) => [value, String(value)])}
              onChange={settings.setReviewWrapUpTargetSubjects}
            />
            {toggle("backToBackQuestions", "setBackToBackQuestions", "Back-to-back questions")}
            {settings.backToBackQuestions
              ? toggle(
                  "backToBackImmediateRetryIncorrect",
                  "setBackToBackImmediateRetryIncorrect",
                  "Immediate retry on wrong",
                )
              : null}
          </View>
          {mixed ? (
            <>
              {heading("WaniKani ordering")}
              <View style={group}>
                {toggle("reviewTypeOrderEnabled", "setReviewTypeOrderEnabled", "Group by item type")}
                {settings.reviewTypeOrderEnabled
                  ? (settings.reviewTypeOrder ?? []).map((type, index) => (
                      <Choice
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
                {toggle("prioritizeCriticalItems", "setPrioritizeCriticalItems", "Prioritize critical items")}
                {toggle(
                  "reviewQuestionOrderEnabled",
                  "setReviewQuestionOrderEnabled",
                  "Force meaning/reading order",
                )}
                {settings.reviewQuestionOrderEnabled ? (
                  <Choice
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
            {toggle("disableAutoProgressOnWrong", "setDisableAutoProgressOnWrong", "Pause on wrong answer")}
            {mixed
              ? toggle(
                  "disableAutoProgressOnCloseAnswer",
                  "setDisableAutoProgressOnCloseAnswer",
                  "Pause on close answer",
                  settings.disableAutoProgressOnCorrect,
                )
              : null}
            {toggle(
              "disableAutoProgressOnCorrect",
              "setDisableAutoProgressOnCorrect",
              "Pause on correct answer",
            )}
            {toggle(
              "showDetailsOnWrongAnswer",
              "setShowDetailsOnWrongAnswer",
              "Show details on wrong answer",
            )}
            {toggle(
              "showAnswerStopSubjectDetails",
              "setShowAnswerStopSubjectDetails",
              "Show details on answer pause",
            )}
            {toggle(
              "reviewKeyboardShortcutsEnabled",
              "setReviewKeyboardShortcutsEnabled",
              "Keyboard shortcuts",
            )}
            {settings.reviewKeyboardShortcutsEnabled
              ? (Object.keys(DEFAULT_STUDY_SHORTCUTS) as StudyShortcutAction[])
                  .filter((key) => key !== "addSynonym")
                  .map((key) => (
                    <Choice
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
            {toggle("reviewLeftHandedMode", "setReviewLeftHandedMode", "Left-handed controls")}
            {toggle("allowSkippingReviews", "setAllowSkippingReviews", "Allow skipping reviews")}
            {mixed
              ? toggle(
                  "acceptUserSynonymsAsAnswers",
                  "setAcceptUserSynonymsAsAnswers",
                  "Accept user synonyms",
                )
              : null}
            {mixed
              ? toggle(
                  "acceptAnyKanjiOnyomiReading",
                  "setAcceptAnyKanjiOnyomiReading",
                  "Accept any kanji on’yomi reading",
                )
              : null}
            {toggle("reviewSearchButtonEnabled", "setReviewSearchButtonEnabled", "Show search button")}
            {toggle("autoSwitchKeyboard", "setAutoSwitchKeyboard", "Switch keyboard by question")}
          </View>
          {heading("Audio")}
          <View style={group}>
            {toggle("answerFeedbackSoundEnabled", "setAnswerFeedbackSoundEnabled", "Answer feedback sounds")}
            {toggle("autoplayVocabularyAudio", "setAutoplayVocabularyAudio", "Autoplay vocabulary audio")}
            {toggle("voiceReviewAnswersEnabled", "setVoiceReviewAnswersEnabled", "Voice answers")}
            <Choice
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
  link: { minHeight: 44, justifyContent: "center" },
  group: {
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    borderRadius: 18,
    overflow: "hidden",
  },
  heading: { fontSize: 14, fontWeight: "600", marginTop: 22, marginBottom: 8, marginLeft: 8 },
  row: {
    minHeight: 52,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowLabel: { fontSize: 16, flex: 1 },
  options: {
    padding: 8,
    marginVertical: 8,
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
  help: { fontSize: 14, lineHeight: 20, paddingVertical: 12 },
});
