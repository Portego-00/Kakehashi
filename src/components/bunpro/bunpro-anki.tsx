import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import React from "react";
import { type LayoutChangeEvent, Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSettingsStore } from "../../utils/store";
import { useTheme } from "../../utils/theme";
import PitchAccentVisualization from "../PitchAccentVisualization";

type AnswerProps = {
  onLayout: (event: LayoutChangeEvent) => void;
  answer: string;
  otherSide: string;
  alternatives: string[];
  parts: string[];
  kana: string;
  stress: string;
  playing: boolean;
  onReplay?: () => void;
};

export function BunproAnkiAnswer({
  onLayout,
  answer,
  otherSide,
  alternatives,
  parts,
  kana,
  stress,
  playing,
  onReplay,
}: AnswerProps) {
  const { theme } = useTheme();
  const group = useSettingsStore((s) => s.ankiGroupQuestions && s.ankiCardModeScope === "both");
  const showAlternatives = useSettingsStore((s) => s.ankiShowOtherAcceptedAnswersAndUserSynonyms);
  const showParts = useSettingsStore((s) => s.ankiShowWaniKaniGrammarTags);
  const showNumber = useSettingsStore((s) => s.ankiShowPitchAccentNumbers);
  const showGraph = useSettingsStore((s) => s.ankiShowPitchAccentGraph);
  const showReplay = useSettingsStore((s) => s.ankiShowReplayAudioButton);
  const scale = useSettingsStore((s) => s.reviewInputFontScale) ?? 1;
  // A high final mora alone cannot distinguish heiban from odaka.
  const drop = kana ? stress.toUpperCase().indexOf("HL") + 1 : 0;
  const tags = [...(showParts ? new Set(parts) : []), ...(showNumber && drop ? [`Pitch [${drop}]`] : [])];
  const secondary = { color: theme.textSecondary };
  return (
    <View
      onLayout={onLayout}
      testID="bunpro-anki-answer"
      style={[styles.answer, { borderColor: theme.border, backgroundColor: theme.cardBackground }]}
    >
      <Text selectable style={[styles.main, { color: theme.textColor, fontSize: 24 * scale }]}>
        {answer}
      </Text>
      {group && otherSide && otherSide !== answer ? (
        <Text style={[styles.other, secondary]}>{otherSide}</Text>
      ) : null}
      {showAlternatives && alternatives.length > 0 ? (
        <Text style={[styles.alternatives, secondary]}>{alternatives.join(" · ")}</Text>
      ) : null}
      {tags.length || (showReplay && onReplay) ? (
        <View style={styles.tags}>
          {tags.map((tag) => (
            <Text key={tag} style={[styles.tag, secondary, { backgroundColor: theme.backgroundColor }]}>
              {tag}
            </Text>
          ))}
          {showReplay && onReplay ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Replay Bunpro answer"
              onPress={onReplay}
              style={styles.replay}
            >
              <Ionicons name={playing ? "stop" : "volume-medium-outline"} size={22} color={theme.textColor} />
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
      {showGraph && drop > 0 ? (
        <PitchAccentVisualization reading={kana} accents={[drop]} compact showHeader={false} />
      ) : null}
    </View>
  );
}

type ControlsProps = {
  answer: string;
  revealed: boolean;
  graded: boolean;
  disabled: boolean;
  onReveal: () => void;
  onGrade: (correct: boolean) => void;
  onNext: () => void;
};

export function BunproAnkiControls({
  answer,
  revealed,
  graded,
  disabled,
  onReveal,
  onGrade,
  onNext,
}: ControlsProps) {
  const { isDark } = useTheme();
  const hidden = useSettingsStore((s) => s.ankiHideAnswerCompletely);
  const buttonless = useSettingsStore((s) => s.ankiButtonlessMode);
  if (!revealed || graded) {
    return (
      <View style={styles.reveal}>
        {!graded && !hidden && Platform.OS === "ios" ? (
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={styles.preview}
          >
            <Text numberOfLines={1} style={[styles.previewText, { color: isDark ? "white" : "#2a2028" }]}>
              {answer}
            </Text>
            <BlurView intensity={54} tint={isDark ? "dark" : "light"} style={StyleSheet.absoluteFill} />
          </View>
        ) : null}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={graded ? "Next question" : "Reveal Bunpro answer"}
          disabled={disabled}
          onPress={graded ? onNext : onReveal}
          style={[
            styles.primary,
            { backgroundColor: isDark ? "#a53e44" : "#b23f46", opacity: disabled ? 0.5 : 1 },
          ]}
        >
          <Text style={styles.label}>{graded ? "Next" : "Show answer"}</Text>
          <Ionicons name={graded ? "arrow-forward" : "eye-outline"} size={21} color="white" />
        </TouchableOpacity>
      </View>
    );
  }
  return (
    <View style={styles.grades}>
      {[false, true].map((correct) => (
        <TouchableOpacity
          key={String(correct)}
          accessibilityRole="button"
          accessibilityLabel={correct ? "Mark Bunpro correct" : "Mark Bunpro incorrect"}
          disabled={disabled}
          style={[
            styles.primary,
            styles.grade,
            buttonless && styles.touchZone,
            {
              backgroundColor: correct ? "#157348" : "#ac3844",
              opacity: disabled ? 0.5 : 1,
            },
          ]}
          onPress={() => onGrade(correct)}
        >
          <Ionicons name={correct ? "checkmark" : "close"} size={25} color="white" />
          {!buttonless ? <Text style={styles.label}>{correct ? "Correct" : "Incorrect"}</Text> : null}
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  answer: {
    marginTop: 18,
    width: "100%",
    maxWidth: 500,
    padding: 18,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    gap: 8,
  },
  main: { fontWeight: "700", textAlign: "center" },
  other: { fontSize: 18, fontWeight: "500", textAlign: "center" },
  alternatives: { fontSize: 15, lineHeight: 21, textAlign: "center" },
  tags: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 6 },
  tag: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    overflow: "hidden",
    fontSize: 13,
    fontWeight: "500",
    maxWidth: "100%",
  },
  replay: { width: 44, height: 44, justifyContent: "center", alignItems: "center" },
  primary: {
    borderRadius: 16,
    minHeight: 56,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    padding: 12,
  },
  label: { color: "white", fontSize: 17, fontWeight: "700", flexShrink: 1, textAlign: "center" },
  reveal: { gap: 10 },
  preview: { alignSelf: "center", maxWidth: "90%", borderRadius: 14, overflow: "hidden", padding: 8 },
  previewText: { color: "white", fontSize: 18, textAlign: "center" },
  grades: { flexDirection: "row", gap: 12 },
  grade: { flex: 1 },
  touchZone: { minHeight: 88 },
});
