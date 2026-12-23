import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, useReducedMotion } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { bunproAudioUrls, useBunproAudio } from "../../hooks/useBunproAudio";
import type { MixedReviewAnswer } from "../../types/mixedReviews";
import { useOptionalScreenIsFocused } from "../../utils/navigation-focus";
import { useSettingsStore } from "../../utils/store";
import { useTheme } from "../../utils/theme";

type Result = MixedReviewAnswer & { level?: string; tenseHint?: string };
type Props = {
  title: string;
  items: Result[];
  startedAt: number;
  doneLabel: string;
  onDone: () => void;
  onBack: () => void;
  onOpen: (item: Result) => void;
  mixed?: boolean;
  pendingCount?: number;
};

const filters = ["All", "Correct", "Missed"] as const;
const entrance = FadeInDown?.duration(240).withInitialValues({ opacity: 0, transform: [{ translateY: 12 }] });

export function BunproResults({
  title,
  items,
  startedAt,
  doneLabel,
  onDone,
  onBack,
  onOpen,
  mixed,
  pendingCount = 0,
}: Props) {
  const { theme, isDark } = useTheme();
  const reduced = useReducedMotion();
  const audio = useBunproAudio();
  const voice = useSettingsStore((s) => s.vocabularyAudioVoice);
  const focused = useOptionalScreenIsFocused();
  const { stop } = audio;
  useEffect(() => {
    if (!focused) void stop();
  }, [focused, stop]);
  const [filter, setFilter] = useState<(typeof filters)[number]>("All");
  const correct = items.filter((item) => item.correct).length;
  const counts = { All: items.length, Correct: correct, Missed: items.length - correct };
  const percent = items.length ? Math.round((correct / items.length) * 100) : 0;
  const unconfirmed = items.filter((item) => item.saveStatus === "unconfirmed").length;
  const [elapsedAtFinish] = useState(() => Date.now() - startedAt);
  const seconds = Math.max(0, Math.floor(elapsedAtFinish / 1000));
  const duration = seconds >= 60 ? `${Math.floor(seconds / 60)}m ${seconds % 60}s` : `${seconds}s`;
  const ink = { color: theme.textColor };
  const muted = { color: theme.textSecondary };
  const success = isDark ? "#79dfa8" : "#126f49";
  const error = isDark ? "#ff969e" : "#b5343e";
  const surface = { backgroundColor: theme.cardBackground, borderColor: theme.border };
  const visible = items.filter((item) => filter === "All" || item.correct === (filter === "Correct"));
  const providers = mixed ? (["wanikani", "bunpro"] as const) : (["bunpro"] as const);

  function row(item: Result) {
    const color = item.correct ? success : error;
    const canOpen = Boolean(item.subjectId || item.bunproSubject?.slug);
    const playing = audio.playingKey === item.id || audio.loadingKey === item.id;
    const urls = bunproAudioUrls(item.audioSources ?? {}, voice);
    const kind =
      item.bunproSubject?.kind === "grammar"
        ? "Grammar"
        : item.source === "bunpro"
          ? "Vocabulary"
          : item.subjectType?.replaceAll("_", " ");
    const sentence = item.question && item.question !== item.title ? item.question : undefined;
    const prompt = sentence?.split(/(?:_{2,}|＿{2,})/g);
    const subtitle = sentence ? item.translation || item.meaning : item.meaning || item.translation;
    const showExpected =
      item.correctAnswer &&
      (!prompt || prompt.length === 1) &&
      (!item.correct || item.selfAssessed) &&
      item.correctAnswer.toLowerCase() !== subtitle?.toLowerCase();
    const meta = [sentence ? item.title : kind, item.level, item.tenseHint].filter(Boolean).join(" · ");
    return (
      <View key={item.id} style={[styles.item, surface]}>
        <Pressable
          disabled={!canOpen}
          accessibilityRole={canOpen ? "button" : "text"}
          onPress={() => {
            void stop();
            onOpen(item);
          }}
          style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}
        >
          <Ionicons
            accessibilityLabel={item.correct ? "Correct" : "Missed"}
            name={item.correct ? "checkmark" : "close"}
            size={24}
            color={color}
          />
          <View style={styles.subject}>
            {prompt ? (
              <Text style={[styles.sentence, ink]}>
                {prompt.map((part, i) => (
                  <React.Fragment key={i}>
                    {i > 0 && (
                      <Text style={{ color: success, fontWeight: "700" }}>
                        {item.correctAnswer || "____"}
                      </Text>
                    )}
                    {part}
                  </React.Fragment>
                ))}
              </Text>
            ) : (
              <Text style={[styles.title, ink]}>{item.title}</Text>
            )}
            {item.reading ? <Text style={muted}>{item.reading}</Text> : null}
            {subtitle ? (
              <Text style={[styles.body, muted]}>
                {subtitle === item.translation && item.translationRuns?.length
                  ? item.translationRuns.map((run, i) => (
                      <Text key={i} style={run.strong && { color: success, fontWeight: "700" }}>
                        {run.text}
                      </Text>
                    ))
                  : subtitle}
              </Text>
            ) : null}
            {!item.correct && !item.selfAssessed && item.enteredAnswer ? (
              <Text style={[styles.body, muted]}>
                Your answer · <Text style={{ color: error }}>{item.enteredAnswer}</Text>
              </Text>
            ) : null}
            {showExpected ? (
              <Text style={[styles.body, muted]}>
                Expected · <Text style={{ color: success }}>{item.correctAnswer}</Text>
              </Text>
            ) : null}
          </View>
          <View style={styles.arrow}>
            {canOpen && <Ionicons name="arrow-forward" size={21} color={isDark ? "#ff969e" : "#a73742"} />}
          </View>
        </Pressable>
        <View style={styles.meta}>
          {meta ? <Text style={[styles.caption, muted]}>{meta}</Text> : null}
          {item.selfAssessed && <Text style={[styles.caption, muted]}>Self-assessment</Text>}
          {item.saveStatus === "unconfirmed" ? (
            <Text style={[styles.caption, { color: error }]}>
              {item.saveError ? `Save unconfirmed. ${item.saveError}` : "Save unconfirmed"}
            </Text>
          ) : item.stage ? (
            <Text style={[styles.caption, muted]}>
              {item.previousStage && item.previousStage !== item.stage ? `${item.previousStage} → ` : ""}
              {item.stage}
            </Text>
          ) : null}
          {urls.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${playing ? "Stop" : "Replay"} audio for ${item.title}`}
              style={styles.icon}
              onPress={() => void audio.play(item.id, urls, voice === "both")}
            >
              {audio.loadingKey === item.id ? (
                <ActivityIndicator />
              ) : (
                <Ionicons name={playing ? "stop" : "volume-medium-outline"} size={20} color={ink.color} />
              )}
            </Pressable>
          )}
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.backgroundColor }}>
      <View style={[styles.header, { borderColor: theme.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" style={styles.icon} onPress={onBack}>
          <Ionicons name="arrow-back" size={22} color={ink.color} />
        </Pressable>
        <Text accessibilityRole="header" style={[styles.headerTitle, ink]}>
          {mixed ? "Mixed reviews" : "Bunpro Results"}
        </Text>
        <View style={styles.icon} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Animated.View entering={reduced ? undefined : entrance} style={[styles.summary, surface]}>
          <Text style={[styles.heading, ink]}>{title}</Text>
          <View style={styles.row}>
            <View style={styles.metric}>
              <Text style={[styles.count, { color: success }]}>{counts.Correct}</Text>
              <Text style={[styles.body, muted]}>Correct</Text>
            </View>
            <View style={[styles.metric, { flex: 1.4 }]}>
              <Text style={[styles.score, ink]}>{items.length ? `${percent}%` : "—"}</Text>
              <Text style={[styles.body, muted]}>Accuracy</Text>
            </View>
            <View style={styles.metric}>
              <Text style={[styles.count, { color: error }]}>{counts.Missed}</Text>
              <Text style={[styles.body, muted]}>Missed</Text>
            </View>
          </View>
          <View style={[styles.track, { backgroundColor: items.length ? error : theme.border }]}>
            <View style={{ backgroundColor: success, width: `${percent}%`, height: "100%" }} />
          </View>
          <Text style={[muted, styles.body]}>
            {items.length} {items.length === 1 ? "subject" : "subjects"} · {duration}
          </Text>
        </Animated.View>
        {pendingCount > 0 && (
          <Text style={muted}>
            {pendingCount} WaniKani review{pendingCount === 1 ? " is" : "s are"} saved on this device and
            waiting to sync.
          </Text>
        )}
        {unconfirmed > 0 && (
          <Text accessibilityRole="alert" style={{ color: error }}>
            {unconfirmed} Bunpro answer{unconfirmed === 1 ? " has" : "s have"} an unconfirmed save and may
            still be due in Bunpro.
          </Text>
        )}
        {audio.error && (
          <Text accessibilityRole="alert" style={{ color: error }}>
            {audio.error}
          </Text>
        )}
        <View style={[styles.filters, { borderColor: isDark ? "#ff969e" : "#a73742" }]}>
          {filters.map((value) => (
            <Pressable
              key={value}
              accessibilityRole="tab"
              accessibilityState={{ selected: filter === value }}
              style={[styles.filter, value === filter && styles.selected]}
              onPress={() => {
                void stop();
                setFilter(value);
              }}
            >
              <Text
                style={[
                  styles.filterText,
                  { color: value === filter ? "#fff" : isDark ? "#ff969e" : "#a73742" },
                ]}
              >
                {value} ({counts[value]})
              </Text>
            </Pressable>
          ))}
        </View>
        {providers.map((provider) => {
          const group = visible.filter((item) => item.source === provider);
          if (!group.length) return null;
          return (
            <View style={styles.group} key={provider}>
              {mixed && (
                <Text style={[styles.groupTitle, ink]}>
                  {provider === "wanikani" ? "WaniKani" : "Bunpro"} · {group.length}
                </Text>
              )}
              {group.map(row)}
            </View>
          );
        })}
        {!visible.length && (
          <Text style={[styles.empty, muted]}>
            {filter === "All" ? "No reviews in this session." : `No ${filter.toLowerCase()} items.`}
          </Text>
        )}
      </ScrollView>
      <View style={[styles.footer, { borderColor: theme.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={doneLabel}
          onPress={onDone}
          style={({ pressed }) => [styles.done, pressed && { opacity: 0.75 }]}
        >
          <Text style={styles.doneText}>{doneLabel}</Text>
          <Ionicons name="arrow-forward" size={20} color="white" />
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    minHeight: 50,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 17, fontWeight: "600", flexShrink: 1, textAlign: "center" },
  content: { alignSelf: "center", width: "100%", maxWidth: 860, padding: 16, gap: 14 },
  heading: { fontSize: 18, fontWeight: "600", textAlign: "center" },
  summary: { padding: 16, gap: 12, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  metric: { alignItems: "center", justifyContent: "flex-end", flex: 1 },
  count: { fontSize: 26, fontWeight: "600", fontVariant: ["tabular-nums"] },
  score: { fontSize: 37, fontWeight: "700", letterSpacing: -1.3, fontVariant: ["tabular-nums"] },
  track: { height: 10, borderRadius: 5, overflow: "hidden" },
  filters: {
    flexDirection: "row",
    alignSelf: "flex-end",
    width: "100%",
    maxWidth: 380,
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
  },
  filter: { flex: 1, minHeight: 42, alignItems: "center", justifyContent: "center", padding: 4 },
  filterText: { fontSize: 14, fontWeight: "600", textAlign: "center" },
  selected: { backgroundColor: "#ab3943" },
  group: { gap: 10 },
  groupTitle: { fontSize: 17, fontWeight: "600" },
  item: {
    paddingHorizontal: 12,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  subject: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", gap: 4 },
  arrow: { width: 24, minHeight: 44, justifyContent: "center", alignItems: "center" },
  title: { fontSize: 22, fontWeight: "600", textAlign: "center" },
  body: { fontSize: 15, lineHeight: 21, textAlign: "center" },
  sentence: { fontSize: 19, lineHeight: 28, textAlign: "center" },
  meta: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    columnGap: 14,
    rowGap: 4,
  },
  caption: { fontSize: 12, lineHeight: 17, fontWeight: "500", textAlign: "center" },
  empty: { fontSize: 16, textAlign: "center", padding: 24 },
  footer: { paddingVertical: 10, paddingHorizontal: 16, borderTopWidth: StyleSheet.hairlineWidth },
  done: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 520,
    backgroundColor: "#ab3943",
    minHeight: 52,
    borderRadius: 15,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  doneText: { fontSize: 17, fontWeight: "600", color: "white" },
});
