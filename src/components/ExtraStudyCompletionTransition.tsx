import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  StyleSheet,
  Text,
  useAnimatedValue,
  View,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useTheme } from "../utils/theme";

const RESULTS_REVEAL_DELAY_MS = 700;
// Allow 600 ms for the graded card to move and 400 ms to read it.
const FINAL_ANSWER_DELAY_MS = 1000;
const SUMMARY_FADE_MS = 167;

export function useExtraStudyResultsReveal(
  isComplete: boolean,
  transition: "completion" | "last-answer" = "completion",
): boolean {
  const [resultsReady, setResultsReady] = useState(false);

  useEffect(() => {
    if (!isComplete) {
      setResultsReady(false);
      return;
    }

    const timer = setTimeout(() => {
      setResultsReady(true);
    }, transition === "last-answer" ? FINAL_ANSWER_DELAY_MS : RESULTS_REVEAL_DELAY_MS);

    return () => clearTimeout(timer);
  }, [isComplete, transition]);

  return isComplete && resultsReady;
}

export function ExtraStudyQuiz({
  complete,
  question,
  results,
}: {
  complete: boolean;
  question: React.ReactNode;
  results: React.ReactNode;
}) {
  const reveal = useExtraStudyResultsReveal(complete, "last-answer");

  const reduceMotion = useReducedMotion();
  const opacity = useAnimatedValue(0);
  const [fadeFinished, setFadeFinished] = useState(false);

  useEffect(() => {
    if (!reveal || reduceMotion) return;
    const fade = Animated.timing(opacity, {
      toValue: 1,
      duration: SUMMARY_FADE_MS,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    fade.start(({ finished }) => {
      if (finished) setFadeFinished(true);
    });
    return () => {
      fade.stop();
      opacity.setValue(0);
      setFadeFinished(false);
    };
  }, [reveal, reduceMotion, opacity]);

  // Keep the graded card underneath until the summary is fully opaque.
  const showQuestion = !reveal || (!reduceMotion && !fadeFinished);
  return (
    <View style={styles.quiz}>
      {showQuestion && question}
      {reveal && (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: reduceMotion ? 1 : opacity }]}>
          {results}
        </Animated.View>
      )}
    </View>
  );
}

export default function ExtraStudyCompletionTransition() {
  const { theme } = useTheme();
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.82)).current;
  const translateY = useRef(new Animated.Value(12)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        damping: 12,
        stiffness: 170,
        mass: 0.7,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 300,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [opacity, scale, translateY]);

  return (
    <View
      accessible
      accessibilityLabel="Session complete. Preparing your results."
      style={[styles.container, { backgroundColor: theme.backgroundColor }]}
    >
      <Animated.View
        style={[
          styles.content,
          {
            opacity,
            transform: [{ scale }, { translateY }],
          },
        ]}
      >
        <View style={[styles.checkCircle, { backgroundColor: theme.primary }]}>
          <Ionicons name="checkmark" size={48} color="#ffffff" />
        </View>
        <Text style={[styles.title, { color: theme.textColor }]}>Complete!</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          Preparing your results…
        </Text>
        <ActivityIndicator
          accessibilityElementsHidden
          color={theme.primary}
          size="small"
          style={styles.spinner}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  quiz: { flex: 1 },
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  content: {
    alignItems: "center",
  },
  checkCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 6,
  },
  title: {
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 16,
    lineHeight: 23,
    marginTop: 8,
    textAlign: "center",
  },
  spinner: {
    marginTop: 22,
  },
});
