import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import React, { useRef } from "react";
import Animated, { FadeInDown, LinearTransition, useReducedMotion } from "react-native-reanimated";
import {
  type LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSettingsStore } from "../../utils/store";
import { useTheme } from "../../utils/theme";
import PitchAccentVisualization from "../PitchAccentVisualization";

// Keep the input and scroll view mounted while the question changes.
export const revealTransition = FadeInDown?.duration(210).withInitialValues({
  opacity: 0,
  transform: [{ translateY: 10 }],
});
export const cardLayout = LinearTransition?.duration(200);

type PaneProps = {
  children: React.ReactNode;
  reveal?: () => void;
  grade?: (correct: boolean) => void;
  onDetails?: () => void;
  onSkip?: () => void;
  scrollable: boolean;
};

export function BunproAnkiPane({ children, reveal, grade, onDetails, onSkip, scrollable }: PaneProps) {
  const mirrored = useSettingsStore((s) => s.reviewLeftHandedMode);
  const pane = useRef<React.ComponentRef<typeof View>>(null);
  const bounds = useRef({ left: 0, width: 0 });
  const start = useRef({ x: 0, y: 0 });
  const moved = useRef(false);
  return (
    <Pressable
      ref={pane}
      testID="bunpro-anki-pane"
      style={styles.pane}
      disabled={!reveal && !grade}
      accessible={false}
      onLayout={({ nativeEvent }) => {
        bounds.current.width = nativeEvent.layout.width;
        pane.current?.measureInWindow((left, _top, width) => {
          bounds.current = { left, width };
        });
      }}
      onPressIn={({ nativeEvent }) => {
        start.current = { x: nativeEvent.pageX, y: nativeEvent.pageY };
        moved.current = false;
      }}
      onTouchMove={({ nativeEvent }) => {
        if (Math.hypot(nativeEvent.pageX - start.current.x, nativeEvent.pageY - start.current.y) > 12)
          moved.current = true;
      }}
      onPress={({ nativeEvent }) => {
        const { pageX, pageY } = nativeEvent;
        const dx = pageX - start.current.x;
        const dy = pageY - start.current.y;
        if (grade && !scrollable && Math.abs(dy) > 55 && Math.abs(dy) > 1.5 * Math.abs(dx)) {
          if (dy < 0) onDetails?.();
          else onSkip?.();
          return;
        }
        if (moved.current || Math.hypot(dx, dy) > 12) return;
        if (reveal) reveal();
        else if (grade && bounds.current.width > 0) {
          const left = pageX < bounds.current.left + bounds.current.width / 2;
          grade(mirrored ? left : !left);
        }
      }}
    >
      {children}
    </Pressable>
  );
}

type AnswerProps = {
  onLayout: (event: LayoutChangeEvent) => void;
  answer: string;
  questionKind: "reading" | "meaning";
  kind: "grammar" | "vocab";
  revealed: boolean;
  onReveal: () => void;
  onAlternatives?: () => void;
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
  questionKind,
  kind,
  revealed,
  onReveal,
  onAlternatives,
  answer,
  otherSide,
  alternatives,
  parts,
  kana,
  stress,
  playing,
  onReplay,
}: AnswerProps) {
  const { theme, isDark } = useTheme();
  const hidden = useSettingsStore((s) => s.ankiHideAnswerCompletely);
  const reduced = useReducedMotion();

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
    <Animated.View
      layout={reduced ? undefined : cardLayout}
      onLayout={onLayout}
      testID="bunpro-anki-answer"
      style={[styles.answer, { borderColor: theme.border, backgroundColor: theme.cardBackground }]}
    >
      <View style={[styles.banner, { backgroundColor: isDark ? "#71333a" : "#a73742" }]}>
        <Text style={{ color: "#fff", fontSize: 16 }}>
          {kind === "grammar" ? "Grammar" : "Vocabulary"}{" "}
          <Text style={{ fontWeight: "700" }}>{questionKind === "reading" ? "Reading" : "Meaning"}</Text>
        </Text>
        {revealed && onAlternatives ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Show alternatives"
            style={styles.alts}
            onPress={onAlternatives}
          >
            <Ionicons name="swap-horizontal" size={21} color="white" />
          </TouchableOpacity>
        ) : null}
      </View>
      {!revealed ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reveal Bunpro answer"
          onPress={onReveal}
          style={styles.face}
        >
          {!hidden && Platform.OS === "ios" ? (
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={styles.preview}
            >
              <Text numberOfLines={1} style={[styles.previewText, { color: theme.textColor }]}>
                {answer}
              </Text>
              <BlurView intensity={70} tint={isDark ? "dark" : "light"} style={StyleSheet.absoluteFill} />
            </View>
          ) : null}
          <View style={styles.tapHint}>
            <Ionicons name="hand-left-outline" size={17} color={theme.textSecondary} />
            <Text style={[secondary, { fontSize: 15, fontWeight: "500" }]}>Tap anywhere to reveal</Text>
          </View>
        </Pressable>
      ) : (
        <Animated.View entering={reduced ? undefined : revealTransition} style={styles.face}>
          <Text style={[styles.main, { color: theme.textColor, fontSize: 24 * scale }]}>{answer}</Text>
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
                  <Ionicons
                    name={playing ? "stop" : "volume-medium-outline"}
                    size={22}
                    color={theme.textColor}
                  />
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
          {showGraph && drop > 0 ? (
            <PitchAccentVisualization reading={kana} accents={[drop]} compact showHeader={false} />
          ) : null}
        </Animated.View>
      )}
    </Animated.View>
  );
}

type ControlsProps = {
  graded: boolean;
  disabled: boolean;
  onGrade: (correct: boolean) => void;
  onNext: () => void;
  onDetails?: () => void;
  onSkip?: () => void;
};

export function BunproAnkiControls({ graded, disabled, onGrade, onNext, onDetails, onSkip }: ControlsProps) {
  const { theme, isDark } = useTheme();
  const mirrored = useSettingsStore((s) => s.reviewLeftHandedMode);
  const buttonless = useSettingsStore((s) => s.ankiButtonlessMode);
  const reduced = useReducedMotion();
  if (graded)
    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Next question"
        disabled={disabled}
        style={[styles.next, { opacity: disabled ? 0.5 : 1 }]}
        onPress={onNext}
      >
        <Text style={styles.label}>Next</Text>
        <Ionicons name="arrow-forward" size={21} color="white" />
      </TouchableOpacity>
    );
  if (buttonless)
    return (
      <View style={[styles.zones, mirrored && styles.mirrored]}>
        {[false, true].map((correct) => (
          <Pressable
            key={String(correct)}
            accessibilityRole="button"
            disabled={disabled}
            accessibilityLabel={correct ? "Mark Bunpro correct" : "Mark Bunpro incorrect"}
            onPress={() => onGrade(correct)}
            style={styles.zone}
          >
            <Ionicons name={correct ? "checkmark" : "close"} size={19} color={theme.textSecondary} />
            <Text style={{ color: theme.textSecondary, fontSize: 13 }}>{correct ? "Got it" : "Missed"}</Text>
          </Pressable>
        ))}
      </View>
    );
  function action(
    label: string,
    title: string,
    icon: React.ComponentProps<typeof Ionicons>["name"],
    press: () => void,
    color: string,
    backgroundColor: string,
  ) {
    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={disabled}
        onPress={press}
        style={[styles.action, { backgroundColor, borderColor: color + "24", opacity: disabled ? 0.5 : 1 }]}
      >
        <Ionicons name={icon} size={25} color={color} />
        <Text
          adjustsFontSizeToFit
          minimumFontScale={0.75}
          numberOfLines={1}
          style={[styles.actionText, { color }]}
        >
          {title}
        </Text>
      </TouchableOpacity>
    );
  }
  return (
    <Animated.View
      entering={reduced ? undefined : revealTransition}
      style={[styles.grades, mirrored && styles.mirrored]}
    >
      {action(
        "Mark Bunpro incorrect",
        "Wrong",
        "close",
        () => onGrade(false),
        isDark ? "#ff959d" : "#ba303d",
        isDark ? "#422328" : "#fff0f0",
      )}
      {onDetails &&
        action(
          "Show details",
          "Details",
          "information-circle-outline",
          onDetails,
          isDark ? "#98cdff" : "#246998",
          isDark ? "#1c3041" : "#ebf6ff",
        )}
      {onSkip &&
        action(
          "Skip Bunpro question",
          "Skip",
          "play-skip-forward-outline",
          onSkip,
          isDark ? "#bbc3d2" : "#535e70",
          isDark ? "#2a2d32" : "#f2f4f7",
        )}
      {action(
        "Mark Bunpro correct",
        "Correct",
        "checkmark",
        () => onGrade(true),
        isDark ? "#86e1b4" : "#137044",
        isDark ? "#18382a" : "#e6f8ef",
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pane: { flexGrow: 1, alignItems: "center", justifyContent: "center", width: "100%" },
  answer: {
    marginTop: 4,
    width: "100%",
    maxWidth: 540,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  banner: {
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 44,
    paddingVertical: 6,
  },
  alts: {
    position: "absolute",
    right: 2,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  tapHint: { flexDirection: "row", alignItems: "center", gap: 7, padding: 5 },
  face: {
    width: "100%",
    minHeight: 76,
    justifyContent: "center",
    padding: 16,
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
  next: {
    borderRadius: 16,
    minHeight: 52,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#ab3943",
  },
  label: { color: "white", fontSize: 17, fontWeight: "600" },
  preview: { alignSelf: "center", maxWidth: "90%", borderRadius: 14, overflow: "hidden", padding: 8 },
  previewText: { fontSize: 19, textAlign: "center" },
  grades: { flexDirection: "row", gap: 8 },
  action: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 15,
    minHeight: 66,
    alignItems: "center",
    justifyContent: "center",
    padding: 6,
    gap: 4,
  },
  actionText: { fontSize: 13, fontWeight: "600" },
  mirrored: { flexDirection: "row-reverse" },
  zones: { flexDirection: "row", justifyContent: "space-between" },
  zone: { minHeight: 44, flexDirection: "row", gap: 5, alignItems: "center", paddingHorizontal: 10 },
});
