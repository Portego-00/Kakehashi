import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, BackHandler, Keyboard, Platform, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import ReviewScreen from "./reviews";
import { ReviewPreviousAnswerCard } from "../../src/components/ReviewPreviousAnswerCard";
import BunproReviewScreen from "../../src/screens/BunproReviewScreen";
import type { MixedReviewAccuracy, MixedReviewAnswer, MixedReviewBridge, MixedReviewLane, MixedReviewProgress } from "../../src/types/mixedReviews";
import { createMixedReviewState, mixedWrapUpLimits, reportMixedReviewError, reportMixedReviewHead, recordMixedReviewAnswer } from "../../src/utils/mixedReviews";
import { isPortegoUsername } from "../../src/utils/portegoAccess";
import { useAuthStore, useSettingsStore } from "../../src/utils/store";
import { useTheme } from "../../src/utils/theme";
import { useActivityTracking } from "../../src/hooks/useActivityTracking";
import { BunproResults } from "../../src/components/bunpro/bunpro-results";
import type { BunproProgression } from "../../src/utils/bunpro-progression";
import { BunproReviewSettingsSheet } from "../../src/components/bunpro/bunpro-review-settings-sheet";
import { BunproStageIndicator } from "../../src/components/bunpro/bunpro-stage-indicator";
import { createBunproReviewSavePolicy } from "../../src/utils/bunproReviewSavePolicy";
import { resolveReviewOverlayTopAnchor } from "../../src/utils/safe-area";
import {
  getIosDuoPosture,
  isIosIpadOrMacFormFactor,
} from "../../src/utils/foldable-posture";
import { getDefaultDockedKeyboardHeight } from "../../src/utils/keyboard-frame";
import { useSystemOcclusion } from "../../src/utils/system-occlusion";
import {
  resolveMixedReviewSettingsButtonPosition,
  resolveReviewFloatingToolsLayout,
} from "../../src/utils/review-layout";
import { useFeatureFlag } from "../../src/hooks/useFeatureFlags";
import { normalizeAppTextSizeScale } from "../../src/utils/appTextSize";

const MixedWaniKaniScreen = React.memo(ReviewScreen, (before, after) =>
  before?.mixed?.active === false && after?.mixed?.active === false &&
  before.mixed?.wrapUpRequest?.id === after.mixed?.wrapUpRequest?.id);
const MixedBunproScreen = React.memo(BunproReviewScreen, (before, after) =>
  before?.mixed?.active === false && after?.mixed?.active === false &&
  before.mixed?.wrapUpRequest?.id === after.mixed?.wrapUpRequest?.id && before.savePolicy === after.savePolicy);

export default function MixedReviewsRoute() {
  const username = useAuthStore((state) => state.userData?.username);
  const params = useLocalSearchParams<{ mode?: string }>();
  const mode = params.mode === "grammar" || params.mode === "vocab" ? params.mode : "all";
  const { theme } = useTheme();
  if (!isPortegoUsername(username)) {
    return <SafeAreaView style={[styles.center, { backgroundColor: theme.backgroundColor }]}>
      <Text style={{ color: theme.textColor }}>Mixed reviews are not available for this account.</Text>
      <TouchableOpacity accessibilityRole="button" onPress={() => router.back()} style={styles.button}><Text style={{ color: theme.primary }}>Back</Text></TouchableOpacity>
    </SafeAreaView>;
  }
  return <MixedReviewSession key={mode} mode={mode} />;
}

export function MixedReviewSession({ mode }: { mode: "all" | "grammar" | "vocab" }) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const reviewSearchEnabled = useSettingsStore(state => state.reviewSearchButtonEnabled);
  const jitaiEnabled = useSettingsStore(state => state.jitaiEnabled);
  const wrapUpSize = useSettingsStore((state) => state.reviewWrapUpTargetSubjects);
  const hideWrapUpButton = useSettingsStore((state) => state.hideReviewWrapUpButton) === true;
  const ankiCardMode = useSettingsStore((state) => state.ankiCardMode) === true;
  const appTextSizeScale = useSettingsStore((state) => state.appTextSizeScale);
  const normalizedAppTextScale = normalizeAppTextSizeScale(appTextSizeScale);
  const adaptiveDuoReviewLayout = useFeatureFlag("adaptive_duo_review_layout");
  const systemOcclusion = useSystemOcclusion(insets, windowWidth, windowHeight);
  const duoPosture = getIosDuoPosture(insets, windowWidth, windowHeight, systemOcclusion);
  const [startedAt] = useState(Date.now);
  const [state, setState] = useState(() => createMixedReviewState(mode));
  useEffect(() => { if (state.complete) Keyboard.dismiss(); }, [state.complete]);
  const latestAnswer = useRef<MixedReviewAnswer | null>(null);
  const [bunproProgression, setBunproProgression] = useState<BunproProgression | null>(null);
  const reportBunproProgression = useCallback((value: BunproProgression) => { if (latestAnswer.current?.id === `bunpro:${value.id}` && latestAnswer.current.correct) setBunproProgression(value); }, []);
  const promotion = state.promotion;
  const promotionAction = promotion ? state.heads[promotion.lane]?.activate : undefined;
  useEffect(() => { if (promotion) promotionAction?.(promotion.id); }, [promotion, promotionAction]);
  useEffect(() => { if (!bunproProgression) return; const timer = setTimeout(() => setBunproProgression(null), 3000); return () => clearTimeout(timer); }, [bunproProgression]);
  const [bunproSavePolicy] = useState(createBunproReviewSavePolicy);
  const [laneProgress, setLaneProgress] = useState<Partial<Record<MixedReviewLane, MixedReviewProgress>>>({});
  const [laneAccuracy, setLaneAccuracy] = useState<Partial<Record<MixedReviewLane, MixedReviewAccuracy>>>({});
  const [pending, setPending] = useState<Partial<Record<MixedReviewLane, number>>>({});
  const [saving, setSaving] = useState<Partial<Record<MixedReviewLane, boolean>>>({});
  const [previous, setPrevious] = useState<MixedReviewAnswer | null>(null);
  const [answers, setAnswers] = useState<Record<string, MixedReviewAnswer>>({});
  const [wrapUp, setWrapUp] = useState<{ id: number; limits: Record<MixedReviewLane, number> } | null>(null);
  const progress = state.lanes.reduce((sum, lane) => ({ completed: sum.completed + (laneProgress[lane]?.completed ?? 0), total: sum.total + (laneProgress[lane]?.total ?? 0) }), { completed: 0, total: 0 });
  const accuracy = state.lanes.reduce((sum, lane) => ({ correct: sum.correct + (laneAccuracy[lane]?.correct ?? 0), answered: sum.answered + (laneAccuracy[lane]?.answered ?? 0) }), { correct: 0, answered: 0 });
  const pendingCount = state.lanes.reduce((sum, lane) => sum + (pending[lane] ?? 0), 0);
  const isSaving = state.lanes.some((lane) => saving[lane]);
  const unconfirmedCount = Object.values(answers).filter((answer) => answer.saveStatus === "unconfirmed").length;
  useActivityTracking("bunpro_reviews", { enabled: state.started && !state.complete && state.active !== "wanikani" });

  const leave = useCallback(() => {
    router.dismissAll();
    router.replace({ pathname: "/", params: { refreshLessonsReviews: "true" } });
  }, []);
  const exit = useCallback(() => {
    if (isSaving) { Alert.alert("Saving answer", "Please wait until this answer has been saved before leaving."); return; }
    if (!accuracy.answered || state.complete) { leave(); return; }
    Alert.alert("End mixed reviews?", unconfirmedCount ? `${unconfirmedCount} Bunpro answers have unconfirmed saves and may still be due. Other completed reviews are saved.` : "Completed reviews are saved. Unfinished items will remain due.", [
      { text: "Continue reviewing", style: "cancel" }, { text: "End session", onPress: leave },
    ]);
  }, [accuracy.answered, leave, state.complete, isSaving, unconfirmedCount]);
  useFocusEffect(useCallback(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => { exit(); return true; });
    return () => subscription.remove();
  }, [exit]));

  const recordResult = useCallback((answer: MixedReviewAnswer) => {
    setAnswers(current => {
      const first = current[answer.id];
      // A retry can update the save status and stage, but keep the first miss.
      const result = first && !first.correct
        ? { ...first, stage: answer.stage ?? first.stage, saveStatus: answer.saveStatus, saveError: answer.saveError }
        : answer;
      return { ...current, [answer.id]: result };
    });
  }, []);

  const callbacks = useMemo(() => Object.fromEntries(state.lanes.map((lane) => [lane, {
    report: (head: Parameters<MixedReviewBridge["report"]>[0]) => setState((current) => reportMixedReviewHead(current, lane, head)),
    reportError: (message: string | null) => setState((current) => reportMixedReviewError(current, lane, message)),
    reportProgress: (value: MixedReviewProgress) => setLaneProgress((current) => current[lane]?.completed === value.completed && current[lane]?.total === value.total ? current : { ...current, [lane]: value }),
    reportAccuracy: (value: MixedReviewAccuracy) => setLaneAccuracy((current) => current[lane]?.correct === value.correct && current[lane]?.answered === value.answered ? current : { ...current, [lane]: value }),
    reportPending: (count: number) => setPending((current) => current[lane] === count ? current : { ...current, [lane]: count }),
    reportSaving: (value: boolean) => setSaving((current) => current[lane] === value ? current : { ...current, [lane]: value }),
    onSaveSettled: (answer: MixedReviewAnswer) => {
      recordResult(answer);
    },
    onAnswer: (answer: MixedReviewAnswer) => {
      latestAnswer.current = answer;
      setPrevious(answer);
      setState(current => recordMixedReviewAnswer(current, lane, answer.id, answer.correct));
      setBunproProgression(null);
      if (answer.practiceOnly) return;
      // Preserve an earlier miss when the same item is later mastered.
      recordResult(answer);
    },
  }])) as Record<MixedReviewLane, Pick<MixedReviewBridge, "report" | "reportError" | "reportProgress" | "reportAccuracy" | "reportPending" | "reportSaving" | "onAnswer" | "onSaveSettled">>, [state.lanes, recordResult]);
  const onWrapUp = () => {
    if (isSaving) { Alert.alert("Saving answer", "Please wait until this answer has been saved before wrapping up."); return; }
    if (wrapUp) return;
    const remaining = Object.fromEntries(state.lanes.map((lane) => [lane, Math.max(0, (laneProgress[lane]?.total ?? 0) - (laneProgress[lane]?.completed ?? 0))]));
    const open = Object.fromEntries(state.lanes.map(lane => [lane, new Set(state.heads[lane]?.pending?.filter(question => question.open || (lane === state.active && question.id === (state.heads[lane]?.retryKey ?? state.heads[lane]?.id))).map(question => question.subjectId)).size]));
    setWrapUp({ id: 1, limits: mixedWrapUpLimits(state.lanes, remaining, state.active, Math.min(20, Math.max(5, wrapUpSize)), open) });
  };
  const bridge = (lane: MixedReviewLane): MixedReviewBridge => ({
    ...callbacks[lane], active: !settingsOpen && !state.complete && state.active === lane && (state.started || Boolean(state.errors[lane])),
    bunproProgression, reportBunproProgression, previous, progress, accuracy, onExit: exit, onWrapUp,
    wrapUpRequest: wrapUp ? { id: wrapUp.id, limit: wrapUp.limits[lane] } : undefined,
  });
  const allAnswers = Object.values(answers);
  const openAnswer = (answer: MixedReviewAnswer) => {
    if (answer.subjectId) router.push({ pathname: "/subject/[id]", params: { id: String(answer.subjectId) } });
    else if (answer.bunproSubject?.slug) router.push({ pathname: "/bunpro-reviewable/[kind]/[slug]", params: answer.bunproSubject });
  };
  return <View style={[styles.container, { backgroundColor: theme.backgroundColor }]}>
    {!state.started && !state.lanes.some((lane) => state.errors[lane]) ? <SafeAreaView style={styles.center}>
      <ActivityIndicator size="large" color={theme.primary} />
      <Text style={[styles.loading, { color: theme.textColor }]}>Loading mixed reviews…</Text>
      <TouchableOpacity accessibilityRole="button" onPress={exit} style={styles.button}><Text style={{ color: theme.textSecondary }}>Back</Text></TouchableOpacity>
    </SafeAreaView> : null}
    {state.complete ? (
      <BunproResults
        mixed
        title="Mixed reviews complete"
        items={allAnswers}
        startedAt={startedAt}
        pendingCount={pendingCount}
        onOpen={openAnswer}
        onBack={leave}
        doneLabel="Back to home"
        onDone={leave}
      />
    ) : null}
    {state.lanes.map((lane) => {
      const laneBridge = bridge(lane);
      return <View key={lane}
        pointerEvents={laneBridge.active ? "auto" : "none"}
        accessibilityElementsHidden={!laneBridge.active}
        importantForAccessibility={laneBridge.active ? "auto" : "no-hide-descendants"}
        style={[StyleSheet.absoluteFill, { opacity: laneBridge.active ? 1 : 0, zIndex: laneBridge.active ? 1 : -1 }]}
      >
        {lane === "wanikani" ? <MixedWaniKaniScreen mixed={laneBridge} /> : <MixedBunproScreen initialMode={lane} mixed={laneBridge} savePolicy={bunproSavePolicy} />}
      </View>;
    })}
    {!state.complete && state.active === "wanikani" && state.started ? (() => {
      const topAnchor = resolveReviewOverlayTopAnchor(
        insets,
        windowWidth,
        windowHeight,
        systemOcclusion.topRightHeaderOcclusionWidth,
        normalizedAppTextScale,
      );
      const hasWrapUpPill =
        Boolean(wrapUp) ||
        (!hideWrapUpButton && progress.total - progress.completed > wrapUpSize);
      const useDockedBudget =
        (Platform.OS === "ios" || Platform.OS === "android") &&
        !isIosIpadOrMacFormFactor() &&
        !ankiCardMode;
      const defaultDockedKeyboardHeight = useDockedBudget
        ? getDefaultDockedKeyboardHeight(
            windowWidth,
            windowHeight,
            Platform.OS,
            insets.bottom,
          )
        : 0;
      const dockedKeyboardInset =
        useDockedBudget && defaultDockedKeyboardHeight > 0
          ? Platform.OS === "ios"
            ? Math.max(0, defaultDockedKeyboardHeight - insets.bottom + 10)
            : defaultDockedKeyboardHeight
          : 0;
      const floatingTools = resolveReviewFloatingToolsLayout({
        insets,
        windowHeight,
        duoPosture,
        systemOcclusion,
        adaptiveDuoReviewLayout,
        reviewHeaderBottom: topAnchor.headerBottom,
        normalizedAppTextScale,
        dockedKeyboardInset,
        pausedScaleExtraHeight: 0,
        effectiveAnkiCardMode: ankiCardMode,
        isContextHintVisible: false,
        isPausedWithDetailsSheet: false,
        sessionHasFloatingWrapUpPill: hasWrapUpPill,
        sessionHasFloatingToolButtonsRow: Boolean(reviewSearchEnabled || jitaiEnabled),
        sessionShowReviewSearchButton: Boolean(reviewSearchEnabled),
        sessionCanToggleJitaiFont: Boolean(jitaiEnabled),
        useCompactFloatingOffsets: windowHeight <= 720 || topAnchor.isDuoCoverPortraitSideRail,
        questionContainerBaseBottomPadding: Platform.OS === "ios" ? 0 : 16,
      });
      const settingsPosition = resolveMixedReviewSettingsButtonPosition({
        floatingTools,
        insets,
        reviewHeaderBottom: topAnchor.headerBottom,
        reviewSearchEnabled: Boolean(reviewSearchEnabled),
        jitaiEnabled: Boolean(jitaiEnabled),
      });
      return <>
        {/* Align settings button with ReviewQuestionScreen's floating tools across Duo Cover 0-LA/1-LA, compact SE, Unfolded Portrait, and standard phones. */}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Mixed review settings" disabled={isSaving} onPress={() => { Keyboard.dismiss(); setSettingsOpen(true); }} style={{ position: "absolute", top: settingsPosition.top, right: settingsPosition.right, minHeight: 44, minWidth: 36, padding: 8, zIndex: 40 }}><Text style={{ color: theme.textColor }}>⚙</Text></TouchableOpacity>
        {bunproProgression ? <View pointerEvents="none" style={{ position: "absolute", top: Math.max(settingsPosition.top + 48, topAnchor.headerBottom + 6), right: 16 + insets.right, maxWidth: "50%" }}><BunproStageIndicator overlay progression={bunproProgression} /></View> : null}
      </>;
    })() : null}
    <BunproReviewSettingsSheet mixed visible={settingsOpen} onClose={() => setSettingsOpen(false)} />
    {!state.complete && previous ? <ReviewPreviousAnswerCard answer={previous} /> : null}
  </View>;
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  loading: { fontSize: 16, marginTop: 16 },
  button: { padding: 18, minHeight: 48 },
});
