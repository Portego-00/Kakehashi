import { SettingsChoiceCards } from "../../src/ui/settings/settings-choice-cards";
import { SettingsFoldout } from "../../src/ui/settings/settings-foldout";
import { SettingsIcon as Ionicons } from "../../src/ui/settings/settings-icon";

import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React from "react";
import {
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { AnkiDroidExportSettingsButton } from "../../src/components/AnkiDroidExportButton";
import { TypingBeforeBurnSetting } from "../../src/features/settings/components/typing-before-burn-setting";
import {
  resolveFixedHeaderTopPadding,
  useOptionalSafeAreaInsets,
} from "../../src/utils/safe-area";
import { useSettingsStore } from "../../src/utils/store";
import { useTheme } from "../../src/utils/theme";

type AnkiScope = "both" | "meaning" | "reading";

const ANKI_SCOPE_OPTIONS: { value: AnkiScope; label: string }[] = [
  { value: "both", label: "Both" },
  { value: "meaning", label: "Meaning" },
  { value: "reading", label: "Reading" },
];

export default function AnkiSettingsScreen() {
  const { theme } = useTheme();
  const insets = useOptionalSafeAreaInsets();
  const {
    ankiDroidExportEnabled,
    setAnkiDroidExportEnabled,
    ankiCardModeScope,
    setAnkiCardModeScope,
    ankiGroupQuestions,
    setAnkiGroupQuestions,
    ankiUndoEnabled,
    setAnkiUndoEnabled,
    ankiAskIncorrectPart,
    setAnkiAskIncorrectPart,
    ankiHideAnswerCompletely,
    setAnkiHideAnswerCompletely,
    ankiButtonlessMode,
    reviewLeftHandedMode,
    setAnkiButtonlessMode,
    ankiShowReplayAudioButton,
    setAnkiShowReplayAudioButton,
    ankiShowOtherAcceptedAnswersAndUserSynonyms,
    setAnkiShowOtherAcceptedAnswersAndUserSynonyms,
    ankiReadingAbovePrompt,
    setAnkiReadingAbovePrompt,
    ankiKeyboardShortcuts,
    setAnkiKeyboardShortcuts,
    ankiShowKanjiComposition,
    setAnkiShowKanjiComposition,
    ankiShowWaniKaniGrammarTags,
    setAnkiShowWaniKaniGrammarTags,
    ankiShowPitchAccentNumbers,
    setAnkiShowPitchAccentNumbers,
    ankiShowPitchAccentGraph,
    setAnkiShowPitchAccentGraph,
  } = useSettingsStore();

  const handleScopeChange = (scope: AnkiScope) => {
    setAnkiCardModeScope(scope);
    if (scope !== "both" && ankiGroupQuestions) {
      setAnkiGroupQuestions(false);
    }
  };

  return (
    <View
      style={[styles.container, { backgroundColor: theme.backgroundColor }]}
    >
      <StatusBar style={theme.statusBarStyle} />

      <View
        style={[
          styles.header,
          {
            backgroundColor: theme.backgroundColor,
            paddingTop: resolveFixedHeaderTopPadding(insets.top),
            paddingLeft: 16 + insets.left,
            paddingRight: 16 + insets.right,
          },
        ]}
      >
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={24} color={theme.textColor} />
        </TouchableOpacity>
        <View style={styles.headerTextContainer}>
          <Text style={[styles.title, { color: theme.textColor }]}>
            Anki Settings
          </Text>
          <Text style={[styles.subtitle, { color: theme.textColor }]}>
            Fine-tune reveal and answer behavior
          </Text>
        </View>
      </View>

      <ScrollView
        style={styles.content}
        contentContainerStyle={[
          styles.contentContainer,
          {
            paddingLeft: 16 + insets.left,
            paddingRight: 16 + insets.right,
            paddingBottom: Math.max(28, insets.bottom + 16),
          },
        ]}
      >
        <View
          style={[
            styles.section,
            {
              backgroundColor: theme.cardBackground,
              borderColor: theme.border,
            },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: theme.textColor }]}>
            Card Behavior
          </Text>
          <SettingsChoiceCards
            label="Anki applies to"
            compact
            value={ankiCardModeScope}
            theme={theme}
            options={[
              { value: "both", label: "Both", art: "both" },
              { value: "meaning", label: "Meanings", art: "meaning" },
              { value: "reading", label: "Readings", art: "reading" },
            ]}
            onChange={handleScopeChange}
          />
          <View
            style={[styles.settingRow, { borderBottomColor: theme.border }]}
          >
            <Ionicons
              name="git-merge-outline"
              size={20}
              color={theme.primary}
              style={styles.settingIcon}
            />
            <View style={styles.settingTextContainer}>
              <Text style={[styles.settingText, { color: theme.textColor }]}>
                Group Questions
              </Text>
              <Text
                style={[styles.settingSubtext, { color: theme.textSecondary }]}
              >
                Show meaning and reading together in one card.
              </Text>
              {ankiCardModeScope !== "both" && (
                <Text
                  style={[styles.inlineHint, { color: theme.textSecondary }]}
                >
                  Only available when &quot;Both&quot; is selected.
                </Text>
              )}
            </View>
            <Switch
              value={ankiGroupQuestions}
              onValueChange={setAnkiGroupQuestions}
              trackColor={{ false: "#767577", true: theme.primary }}
              thumbColor="#f4f3f4"
              disabled={ankiCardModeScope !== "both"}
            />
          </View>
          <View style={[styles.settingRow, { borderBottomColor: theme.border }]}>
            <Ionicons name="arrow-undo-outline" size={20} color={theme.primary} style={styles.settingIcon} />
            <View style={styles.settingTextContainer}>
              <Text style={[styles.settingText, { color: theme.textColor }]}>Undo last answer</Text>
              <Text style={[styles.settingSubtext, { color: theme.textSecondary }]}>
                Regrade the last Anki card in WaniKani reviews or Extra Study before answering the next one. Leaving the session saves completed reviews.
              </Text>
            </View>
            <Switch
              accessibilityLabel="Undo last answer"
              value={ankiUndoEnabled}
              onValueChange={setAnkiUndoEnabled}
              trackColor={{ false: "#767577", true: theme.primary }}
              thumbColor="#f4f3f4"
            />
          </View>
          <TypingBeforeBurnSetting />
          {ankiGroupQuestions && ankiCardModeScope === "both" ? (
            <View style={[styles.settingRow, { borderBottomColor: theme.border }]}>
              <Ionicons name="help-circle-outline" size={20} color={theme.primary} style={styles.settingIcon} />
              <View style={styles.settingTextContainer}>
                <Text style={[styles.settingText, { color: theme.textColor }]}>Ask which part was wrong</Text>
                <Text style={[styles.settingSubtext, { color: theme.textSecondary }]}>
                  Choose meaning, reading, or both in grouped reviews. Off marks both wrong.
                </Text>
              </View>
              <Switch
                accessibilityLabel="Ask which part was wrong"
                value={ankiAskIncorrectPart}
                onValueChange={setAnkiAskIncorrectPart}
                trackColor={{ false: "#767577", true: theme.primary }}
                thumbColor="#f4f3f4"
              />
            </View>
          ) : null}
          <View
            style={[styles.settingRow, { borderBottomColor: theme.border }]}
          >
            <Ionicons
              name="eye-off-outline"
              size={20}
              color={theme.primary}
              style={styles.settingIcon}
            />
            <View style={styles.settingTextContainer}>
              <Text style={[styles.settingText, { color: theme.textColor }]}>
                Hide Answer Completely
              </Text>
              <Text
                style={[styles.settingSubtext, { color: theme.textSecondary }]}
              >
                Off: show the answer blurred before reveal. On: hide the answer
                completely until reveal (no length hints).
              </Text>
            </View>
            <Switch
              value={ankiHideAnswerCompletely}
              onValueChange={setAnkiHideAnswerCompletely}
              trackColor={{ false: "#767577", true: theme.primary }}
              thumbColor="#f4f3f4"
            />
          </View>
          <View
            style={[styles.settingRow, { borderBottomColor: theme.border }]}
          >
            <Ionicons
              name="hand-left-outline"
              size={20}
              color={theme.primary}
              style={styles.settingIcon}
            />
            <View style={styles.settingTextContainer}>
              <Text style={[styles.settingText, { color: theme.textColor }]}>
                Buttonless Anki Mode
              </Text>
              <Text
                style={[styles.settingSubtext, { color: theme.textSecondary }]}
              >
                {reviewLeftHandedMode
                  ? "After reveal: tap left for correct, tap right for incorrect, swipe up for details, and swipe down to skip."
                  : "After reveal: tap left for incorrect, tap right for correct, swipe up for details, and swipe down to skip."}
              </Text>
            </View>
            <Switch
              value={ankiButtonlessMode}
              onValueChange={setAnkiButtonlessMode}
              trackColor={{ false: "#767577", true: theme.primary }}
              thumbColor="#f4f3f4"
            />
          </View>
          <SettingsFoldout
            theme={theme}
            title="After revealing the card"
            description="Audio, alternate answers, composition and pitch"
            icon="cards"
          >
            <View
              style={[styles.settingRow, { borderBottomColor: theme.border }]}
            >
              <Ionicons
                name="volume-high-outline"
                size={20}
                color={theme.primary}
                style={styles.settingIcon}
              />
              <View style={styles.settingTextContainer}>
                <Text style={[styles.settingText, { color: theme.textColor }]}>
                  Show Replay Button
                </Text>
                <Text
                  style={[
                    styles.settingSubtext,
                    { color: theme.textSecondary },
                  ]}
                >
                  After revealing an Anki card, show a Replay button to play
                  vocabulary audio again when available.
                </Text>
              </View>
              <Switch
                value={ankiShowReplayAudioButton}
                onValueChange={setAnkiShowReplayAudioButton}
                trackColor={{ false: "#767577", true: theme.primary }}
                thumbColor="#f4f3f4"
              />
            </View>
            <View
              style={[styles.settingRow, { borderBottomColor: theme.border }]}
            >
              <Ionicons
                name="list-outline"
                size={20}
                color={theme.primary}
                style={styles.settingIcon}
              />
              <View style={styles.settingTextContainer}>
                <Text style={[styles.settingText, { color: theme.textColor }]}>
                  Show Other Accepted Answers
                </Text>
                <Text
                  style={[
                    styles.settingSubtext,
                    { color: theme.textSecondary },
                  ]}
                >
                  In Anki cards, also show non-primary accepted answers and your
                  user synonyms after reveal.
                </Text>
              </View>
              <Switch
                value={ankiShowOtherAcceptedAnswersAndUserSynonyms}
                onValueChange={setAnkiShowOtherAcceptedAnswersAndUserSynonyms}
                trackColor={{ false: "#767577", true: theme.primary }}
                thumbColor="#f4f3f4"
              />
            </View>
            <View style={[styles.settingRow, { borderBottomColor: theme.border }]}>
              <Ionicons name="language-outline" size={20} color={theme.primary} style={styles.settingIcon} />
              <View style={styles.settingTextContainer}>
                <Text style={[styles.settingText, { color: theme.textColor }]}>Kana Above Kanji</Text>
                <Text style={[styles.settingSubtext, { color: theme.textSecondary }]}>On grouped cards, move the reading above the kanji after reveal. Keep the meaning below.</Text>
              </View>
              <Switch
                accessibilityLabel="Kana Above Kanji"
                value={ankiReadingAbovePrompt}
                onValueChange={setAnkiReadingAbovePrompt}
                trackColor={{ false: "#767577", true: theme.primary }}
                thumbColor="#f4f3f4"
              />
            </View>
            <View style={[styles.settingRow, { borderBottomColor: theme.border }]}>
              <Ionicons name="keypad-outline" size={20} color={theme.primary} style={styles.settingIcon} />
              <View style={styles.settingTextContainer}>
                <Text style={[styles.settingText, { color: theme.textColor }]}>Anki Keyboard Shortcuts</Text>
                <Text style={[styles.settingSubtext, { color: theme.textSecondary }]}>Listen for hardware keyboard shortcuts. Turn off to hide the extra keyboard bar on iPad.</Text>
              </View>
              <Switch
                accessibilityLabel="Anki Keyboard Shortcuts"
                value={ankiKeyboardShortcuts}
                onValueChange={setAnkiKeyboardShortcuts}
                trackColor={{ false: "#767577", true: theme.primary }}
                thumbColor="#f4f3f4"
              />
            </View>
            <View
              style={[styles.settingRow, { borderBottomColor: theme.border }]}
            >
              <Ionicons
                name="grid-outline"
                size={20}
                color={theme.primary}
                style={styles.settingIcon}
              />
              <View style={styles.settingTextContainer}>
                <Text style={[styles.settingText, { color: theme.textColor }]}>
                  Show Kanji Composition
                </Text>
                <Text
                  style={[
                    styles.settingSubtext,
                    { color: theme.textSecondary },
                  ]}
                >
                  After revealing a vocabulary card, show its kanji and their
                  meanings.
                </Text>
              </View>
              <Switch
                accessibilityLabel="Show Kanji Composition"
                value={ankiShowKanjiComposition}
                onValueChange={setAnkiShowKanjiComposition}
                trackColor={{ false: "#767577", true: theme.primary }}
                thumbColor="#f4f3f4"
              />
            </View>
            <View
              style={[styles.settingRow, { borderBottomColor: theme.border }]}
            >
              <Ionicons
                name="text-outline"
                size={20}
                color={theme.primary}
                style={styles.settingIcon}
              />
              <View style={styles.settingTextContainer}>
                <Text style={[styles.settingText, { color: theme.textColor }]}>
                  Show Pitch Accent Number
                </Text>
                <Text
                  style={[
                    styles.settingSubtext,
                    { color: theme.textSecondary },
                  ]}
                >
                  In Anki cards, show compact pitch accent notation after reveal
                  when WaniKani pitch data is available.
                </Text>
              </View>
              <Switch
                value={ankiShowPitchAccentNumbers}
                onValueChange={setAnkiShowPitchAccentNumbers}
                trackColor={{ false: "#767577", true: theme.primary }}
                thumbColor="#f4f3f4"
              />
            </View>
            <View
              style={[styles.settingRow, { borderBottomColor: theme.border }]}
            >
              <Ionicons
                name="pulse-outline"
                size={20}
                color={theme.primary}
                style={styles.settingIcon}
              />
              <View style={styles.settingTextContainer}>
                <Text style={[styles.settingText, { color: theme.textColor }]}>
                  Show Pitch Accent Graph
                </Text>
                <Text
                  style={[
                    styles.settingSubtext,
                    { color: theme.textSecondary },
                  ]}
                >
                  In Anki cards, also show a compact pitch accent graph after
                  reveal when WaniKani pitch data is available.
                </Text>
              </View>
              <Switch
                value={ankiShowPitchAccentGraph}
                onValueChange={setAnkiShowPitchAccentGraph}
                trackColor={{ false: "#767577", true: theme.primary }}
                thumbColor="#f4f3f4"
              />
            </View>
            <View style={[styles.settingRow, styles.settingRowLast]}>
              <Ionicons
                name="library-outline"
                size={20}
                color={theme.primary}
                style={styles.settingIcon}
              />
              <View style={styles.settingTextContainer}>
                <Text style={[styles.settingText, { color: theme.textColor }]}>
                  Show Part of Speech
                </Text>
                <Text
                  style={[
                    styles.settingSubtext,
                    { color: theme.textSecondary },
                  ]}
                >
                  In Anki cards, show WaniKani part-of-speech info (including
                  transitive/intransitive, godan/ichidan/irregular, and na/no
                  adjectives) when available.
                </Text>
              </View>
              <Switch
                value={ankiShowWaniKaniGrammarTags}
                onValueChange={setAnkiShowWaniKaniGrammarTags}
                trackColor={{ false: "#767577", true: theme.primary }}
                thumbColor="#f4f3f4"
              />
            </View>
          </SettingsFoldout>
        </View>

        {Platform.OS === "android" && (
          <View
            style={[
              styles.section,
              styles.exportSection,
              {
                backgroundColor: theme.cardBackground,
                borderColor: theme.border,
              },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: theme.textColor }]}>
              External Export
            </Text>
            <Text
              style={[styles.exportDescription, { color: theme.textSecondary }]}
            >
              Send vocabulary context sentences directly to your AnkiDroid
              collection.
            </Text>
            <View
              style={[styles.settingRow, { borderBottomColor: theme.border }]}
            >
              <View style={styles.settingTextContainer}>
                <Text style={[styles.settingText, { color: theme.textColor }]}>
                  Enable Anki export
                </Text>
                <Text
                  style={[
                    styles.settingSubtext,
                    { color: theme.textSecondary },
                  ]}
                >
                  Show Anki export buttons beside context sentences.
                </Text>
              </View>
              <Switch
                accessibilityLabel="Enable Anki export"
                value={ankiDroidExportEnabled}
                onValueChange={setAnkiDroidExportEnabled}
                trackColor={{ true: theme.primary }}
              />
            </View>
            {ankiDroidExportEnabled && <AnkiDroidExportSettingsButton />}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 60,
    paddingBottom: 16,
  },
  backButton: {
    padding: 8,
    marginRight: 6,
  },
  headerTextContainer: {
    flex: 1,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    paddingVertical: 16,
    paddingHorizontal: 16,
    paddingBottom: 28,
    gap: 14,
  },
  section: {
    borderRadius: 14,
    borderWidth: 1,
    paddingBottom: 12,
    overflow: "hidden",
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
  },
  exportSection: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  exportDescription: {
    fontSize: 13,
    lineHeight: 18,
    paddingBottom: 12,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  settingRowLast: {
    borderBottomWidth: 0,
  },
  settingIcon: {
    marginRight: 12,
  },
  settingTextContainer: {
    flex: 1,
    marginRight: 12,
  },
  settingText: {
    fontSize: 15,
    fontWeight: "600",
  },
  settingSubtext: {
    fontSize: 13,
    marginTop: 2,
    lineHeight: 18,
  },
  inlineHint: {
    fontSize: 12,
    marginTop: 4,
    fontWeight: "500",
  },
  scopeSelector: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
    marginTop: -2,
  },
  scopeButton: {
    flex: 1,
    borderRadius: 9,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  scopeButtonText: {
    fontSize: 13,
    fontWeight: "700",
  },
});
