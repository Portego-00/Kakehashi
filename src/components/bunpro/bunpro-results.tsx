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
    const metadata = [kind, item.level, item.tenseHint].filter(Boolean).join(" · ");
    const prompt = item.question?.split(/(?:_{2,}|＿{2,})/g);
    const showSentence = item.question && item.question !== item.title;
    return (
      <View key={item.id} style={[styles.item, surface]}>
        <View style={styles.row}>
          <Ionicons
            accessibilityLabel={item.correct ? "Correct" : "Missed"}
            name={item.correct ? "checkmark-circle" : "close-circle"}
            size={24}
            color={color}
          />
          <Pressable
            disabled={!canOpen}
            accessibilityRole={canOpen ? "button" : "text"}
            onPress={() => {
              void stop();
              onOpen(item);
            }}
            style={[styles.row, styles.subject]}
          >
            <View style={styles.grow}>
              {metadata ? <Text style={[muted, styles.metadata]}>{metadata}</Text> : null}
              <Text style={[styles.title, ink]}>{item.title}</Text>
              {item.reading ? <Text style={muted}>{item.reading}</Text> : null}
              {item.meaning ? <Text style={[styles.body, muted]}>{item.meaning}</Text> : null}
            </View>
            {canOpen && <Ionicons name="chevron-forward" size={17} color={muted.color} />}
          </Pressable>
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
                <Ionicons name={playing ? "stop" : "volume-medium-outline"} size={22} color={ink.color} />
              )}
            </Pressable>
          )}
        </View>
        {showSentence ? (
          <View style={[styles.context, { borderLeftColor: theme.border }]}>
            <Text selectable style={[styles.sentence, ink]}>
              {prompt?.map((part, i) => (
                <React.Fragment key={i}>
                  {i > 0 && (
                    <Text style={{ color: success, fontWeight: "700" }}>{item.correctAnswer || "____"}</Text>
                  )}
                  {part}
                </React.Fragment>
              ))}
            </Text>
            {item.translation ? <Text style={[styles.body, muted]}>{item.translation}</Text> : null}
          </View>
        ) : null}
        {item.selfAssessed || item.enteredAnswer ? (
          <View style={styles.answers}>
            <View style={styles.column}>
              <Text style={[styles.caption, muted]}>
                {item.selfAssessed ? "Self-assessment" : "Your answer"}
              </Text>
              <Text style={[styles.value, { color }]}>
                {item.selfAssessed ? (item.correct ? "Correct" : "Incorrect") : item.enteredAnswer}
              </Text>
            </View>
            {(!item.correct || item.selfAssessed) && item.correctAnswer ? (
              <View style={styles.column}>
                <Text style={[styles.caption, muted]}>Expected</Text>
                <Text style={[styles.value, { color: success }]}>{item.correctAnswer}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
        {item.saveStatus === "unconfirmed" ? (
          <Text style={{ color: error }}>
            {item.saveError ? `Save unconfirmed. ${item.saveError}` : "Save unconfirmed"}
          </Text>
        ) : item.stage ? (
          <Text style={[styles.caption, muted]}>
            {item.previousStage && item.previousStage !== item.stage ? `${item.previousStage} → ` : ""}
            {item.stage}
          </Text>
        ) : null}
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
        <Animated.View entering={reduced ? undefined : entrance} style={styles.summary}>
          <Text style={[styles.heading, ink]}>{title}</Text>
          <View style={styles.row}>
            <Text style={[styles.score, ink]}>{items.length ? `${percent}%` : "—"}</Text>
            <View style={styles.grow}>
              <Text style={[styles.value, ink]}>Subject accuracy</Text>
              <Text style={[muted, styles.body]}>
                {items.length} {items.length === 1 ? "subject" : "subjects"} · {duration}
              </Text>
            </View>
          </View>
          <View style={[styles.track, { backgroundColor: items.length ? error : theme.border }]}>
            <View style={{ backgroundColor: success, width: `${percent}%`, height: "100%" }} />
          </View>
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
        <View style={[styles.filters, { backgroundColor: isDark ? "#303033" : "#e9e9eb" }]}>
          {filters.map((value) => (
            <Pressable
              key={value}
              accessibilityRole="tab"
              accessibilityState={{ selected: filter === value }}
              style={[styles.filter, value === filter && styles.selected, value === filter && surface]}
              onPress={() => {
                void stop();
                setFilter(value);
              }}
            >
              <Text style={[styles.caption, value === filter ? ink : muted]}>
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
  content: { alignSelf: "center", width: "100%", maxWidth: 720, padding: 18, gap: 16 },
  heading: { fontSize: 26, fontWeight: "700", letterSpacing: -0.6 },
  summary: { gap: 10, paddingHorizontal: 4 },
  score: { fontSize: 44, fontWeight: "700", letterSpacing: -1.5 },
  track: { height: 7, borderRadius: 4, overflow: "hidden" },
  filters: { flexDirection: "row", padding: 3, borderRadius: 13 },
  filter: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    padding: 3,
    borderRadius: 10,
  },
  selected: { borderWidth: StyleSheet.hairlineWidth },
  group: { gap: 12 },
  groupTitle: { fontSize: 18, fontWeight: "600" },
  item: { padding: 16, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, gap: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  subject: { flex: 1, minHeight: 44 },
  grow: { flex: 1, gap: 3 },
  metadata: { fontSize: 13, fontWeight: "500", textTransform: "capitalize" },
  title: { fontSize: 22, fontWeight: "600" },
  body: { fontSize: 15, lineHeight: 21 },
  sentence: { fontSize: 18, lineHeight: 28 },
  context: { paddingLeft: 12, borderLeftWidth: 3, gap: 6 },
  answers: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  column: { flexGrow: 1, flexBasis: 120, gap: 4 },
  caption: { fontSize: 14, fontWeight: "600", textAlign: "auto" },
  value: { fontSize: 16, fontWeight: "600" },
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
