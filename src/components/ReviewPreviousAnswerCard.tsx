import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useLayoutEffect } from "react";
import { StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { resolveReviewOverlayTopAnchor, useOptionalSafeAreaInsets } from "../utils/safe-area";
import { normalizeAppTextSizeScale } from "../utils/appTextSize";
import type { MixedReviewAnswer } from "../types/mixedReviews";
import { useSettingsStore } from "../utils/store";
import { getBestContrastTextColor, useSubjectColors } from "../utils/subjectColors";
import { previousAnswerStyles } from "./previous-answer-styles";

/** Preview the last answer independently of the active provider. */
export function ReviewPreviousAnswerCard({ answer }: { answer: MixedReviewAnswer | null }) {
  const router = useRouter();
  const colors = useSubjectColors();
  const animate = useSettingsStore((state) => state.reviewAnimatePreviousQuestion);
  const appTextScale = useSettingsStore((state) => normalizeAppTextSizeScale(state.appTextSizeScale));
  const reducedMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const insets = useOptionalSafeAreaInsets();
  const progress = useSharedValue(animate && !reducedMotion ? 0 : 1);
  useLayoutEffect(() => {
    if (!answer) return;
    progress.value = animate && !reducedMotion ? 0 : 1;
    if (animate && !reducedMotion) progress.value = withTiming(1, { duration: 600 });
  }, [answer, animate, reducedMotion, progress]);
  const { previousAnswerTop: topOffset } = resolveReviewOverlayTopAnchor(
    insets, width, height, undefined, appTextScale,
  );
  // Scale from the leading edge so longer titles keep the same 16pt gutter.
  const leftOffset = insets.left + 16;
  const animation = useAnimatedStyle(() => ({
    transform: [
      { translateX: (width / 2 - 100 - leftOffset) * (1 - progress.value) },
      { translateY: (height / 2 - topOffset - 40) * (1 - progress.value) },
      { scale: 1 - 0.4 * progress.value },
    ],
  }));
  if (!answer) return null;
  const backgroundColor = answer.source === "bunpro" ? "#cc5b5d"
    : answer.subjectType ? colors.getColorForType(answer.subjectType) : "#555555";
  const color = answer.source === "bunpro" ? "#ffffff" : getBestContrastTextColor(backgroundColor, "#101217", "#ffffff");
  const canOpen = Boolean(answer.subjectId || answer.bunproSubject?.slug);
  return <Animated.View pointerEvents={answer.source === "bunpro" ? "box-none" : undefined} style={[styles.position, { top: topOffset, left: leftOffset }, animation]}>
    <TouchableOpacity
      accessibilityRole={canOpen ? "button" : "text"}
      accessibilityLabel={`Previous ${answer.source === "bunpro" ? "Bunpro" : "WaniKani"} answer: ${answer.title}, ${answer.correct ? "correct" : "incorrect"}`}
      testID="previous-answer-card"
      disabled={!canOpen}
      style={[previousAnswerStyles.card, { backgroundColor }, answer.source === "bunpro" && { paddingHorizontal: 8 }]}
      onPress={() => {
        if (answer.subjectId) router.push({ pathname: "/subject/[id]", params: { id: String(answer.subjectId) } });
        else if (answer.bunproSubject) router.push({ pathname: "/bunpro-reviewable/[kind]/[slug]", params: { kind: answer.bunproSubject.kind, slug: encodeURIComponent(answer.bunproSubject.slug) } });
      }}
    >
      <Text numberOfLines={1} ellipsizeMode="tail" adjustsFontSizeToFit minimumFontScale={answer.source === "bunpro" ? 0.8 : 0.5}
        style={[previousAnswerStyles.character, { color, fontSize: Math.min(width * 0.07, 30) }]}
      >
        {answer.title}
      </Text>
      <View style={[previousAnswerStyles.statusIndicator, { backgroundColor: answer.correct ? "#4caf50" : "#f44336" }]}>
        <Ionicons name={answer.correct ? "checkmark" : "close"} size={20} color="white" />
      </View>
    </TouchableOpacity>
  </Animated.View>;
}
const styles = StyleSheet.create({
  position: { position: "absolute", transformOrigin: "left center", alignItems: "flex-start", zIndex: 30 },
});
