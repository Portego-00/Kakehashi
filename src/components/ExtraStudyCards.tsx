import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router, type Href } from "expo-router";
import React, { useMemo } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useExtraStudySessions } from "../hooks/useExtraStudySessions";
import {
  getAvailableExtraStudyModes,
  getOrderedExtraStudyModes,
  type ExtraStudyModeDefinition,
} from "../utils/extraStudyModes";
import * as Haptics from "../utils/haptics";
import {
  getRecentLessonsWindowSubtitle,
  type RecentLessonsWindow,
} from "../utils/recentLessonsWindow";
import { useAuthStore, useSettingsStore } from "../utils/store";
import { getReadableTextColor, withAlpha } from "../utils/subjectColors";
import { useTheme } from "../utils/theme";
import ExtraStudyList from "./ExtraStudyList";

type Props = {
  layout: "carousel" | "list";
  recentLessonsWindow: RecentLessonsWindow;
  recentLessonCountForWindow: number;
  previewMode?: boolean;
};

export default function ExtraStudyCards({
  layout,
  recentLessonsWindow,
  recentLessonCountForWindow,
  previewMode = false,
}: Props) {
  const { theme } = useTheme();
  const user = useAuthStore((state) => state.userData);
  const activeModes = useExtraStudySessions(
    user?.id,
    user?.username,
    previewMode,
  );
  const homeExtraStudyModeOrder = useSettingsStore(
    (state) => state.homeExtraStudyModeOrder,
  );
  const homeExtraStudyHiddenModeIds = useSettingsStore(
    (state) => state.homeExtraStudyHiddenModeIds,
  );
  const availableExtraStudyModes = useMemo(
    () => getAvailableExtraStudyModes(user?.username),
    [user?.username],
  );
  const orderedModes = useMemo(
    () =>
      getOrderedExtraStudyModes(
        homeExtraStudyModeOrder,
        availableExtraStudyModes,
        homeExtraStudyHiddenModeIds,
      ),
    [
      availableExtraStudyModes,
      homeExtraStudyHiddenModeIds,
      homeExtraStudyModeOrder,
    ],
  );
  const openMode = (mode: ExtraStudyModeDefinition) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (mode.id === "recent-lessons") {
      router.push({
        pathname: "/recent-lessons-review",
        params: { window: recentLessonsWindow },
      });
    } else {
      router.push(mode.route as Href);
    }
  };

  if (layout === "list") {
    return (
      <ExtraStudyList
        modes={orderedModes}
        activeModes={activeModes}
        recentLessonsWindow={recentLessonsWindow}
        recentLessonCount={recentLessonCountForWindow}
        onPress={openMode}
      />
    );
  }

  const getExtraStudyModeGradient = (modeId: string): [string, string] => {
    switch (modeId) {
      case "recent-lessons":
        return [withAlpha(theme.primary, 0.96), withAlpha(theme.primary, 0.74)];
      case "random-test":
        return [
          withAlpha(theme.secondary, 0.94),
          withAlpha(theme.secondary, 0.72),
        ];
      case "reading-test":
        return [
          withAlpha(theme.accent, 0.92),
          withAlpha(theme.secondary, 0.74),
        ];
      case "hiragana-vocab-meaning":
        return [
          withAlpha(theme.secondary, 0.9),
          withAlpha(theme.primary, 0.72),
        ];
      case "similar-kanji":
        return [
          withAlpha(theme.primary, 0.84),
          withAlpha(theme.secondary, 0.7),
        ];
      case "kana-kanji-test":
        return [withAlpha(theme.primary, 0.86), withAlpha(theme.accent, 0.76)];
      case "listening-practice":
        return [withAlpha(theme.accent, 0.86), withAlpha(theme.primary, 0.78)];
      case "context-sentence-practice":
        return [
          withAlpha(theme.primary, 0.82),
          withAlpha(theme.secondary, 0.7),
        ];
      case "jlpt-quiz":
        return [
          withAlpha(theme.primary, 0.9),
          withAlpha(theme.secondary, 0.76),
        ];
      case "writing-practice":
        return [withAlpha(theme.secondary, 0.8), withAlpha(theme.accent, 0.72)];
      case "crossword":
        return [withAlpha(theme.accent, 0.9), withAlpha(theme.primary, 0.7)];
      case "word-search":
        return [withAlpha(theme.primary, 0.9), withAlpha(theme.accent, 0.72)];
      case "wordle":
        return [
          withAlpha(theme.secondary, 0.9),
          withAlpha(theme.primary, 0.75),
        ];
      case "custom-review":
        return [withAlpha(theme.error, 0.88), withAlpha(theme.secondary, 0.78)];
      case "custom-lessons":
        return [withAlpha(theme.primary, 0.8), withAlpha(theme.error, 0.68)];
      case "subject-lists":
        return [
          withAlpha(theme.primary, 0.88),
          withAlpha(theme.secondary, 0.72),
        ];
      default:
        return [withAlpha(theme.primary, 0.92), withAlpha(theme.accent, 0.78)];
    }
  };

  const cards = orderedModes.map((mode) => {
    const { id } = mode;
    const gradient = getExtraStudyModeGradient(id);
    const hasActiveSession = activeModes.includes(id);
    const subtitle =
      id === "recent-lessons"
        ? getRecentLessonsWindowSubtitle(recentLessonsWindow)
        : hasActiveSession
          ? "Session in progress"
          : mode.subtitle;
    return (
      <TouchableOpacity
        key={mode.id}
        accessibilityRole="button"
        accessibilityLabel={mode.title}
        accessibilityHint={
          id === "recent-lessons" && recentLessonCountForWindow > 0
            ? `${recentLessonCountForWindow} items. ${subtitle}`
            : subtitle
        }
        disabled={previewMode}
        style={styles.extraStudyCardContainer}
        onPress={() => openMode(mode)}
        activeOpacity={previewMode ? 1 : 0.7}
      >
        <View
          style={[
            styles.extraStudyCard,
            {
              backgroundColor: theme.cardBackground,
              borderColor: theme.border,
              shadowColor: theme.isDark ? "#000" : "rgba(0,0,0,0.1)",
            },
          ]}
        >
          <LinearGradient
            colors={gradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.cardIconContainer}
          >
            {mode.iconText ? (
              <Text
                style={[
                  styles.cardIconText,
                  {
                    color: getReadableTextColor(gradient[1]),
                  },
                ]}
              >
                {mode.iconText}
              </Text>
            ) : (
              <Ionicons
                name={mode.icon}
                size={24}
                color={getReadableTextColor(gradient[1])}
              />
            )}
          </LinearGradient>

          <View style={styles.cardInfo}>
            <Text
              style={[styles.extraStudyCardTitle, { color: theme.textColor }]}
              numberOfLines={1}
            >
              {mode.title}
            </Text>
            <Text
              style={[
                styles.extraStudyCardSubtitle,
                { color: theme.textSecondary },
              ]}
              numberOfLines={2}
            >
              {subtitle}
            </Text>
          </View>

          {hasActiveSession ? (
            <View
              style={[
                styles.cardStatusBadge,
                { backgroundColor: theme.secondary },
              ]}
            >
              <Ionicons
                name="play-circle"
                size={11}
                color={getReadableTextColor(theme.secondary)}
              />
              <Text
                style={[
                  styles.cardStatusBadgeText,
                  { color: getReadableTextColor(theme.secondary) },
                ]}
                numberOfLines={1}
              >
                Resume
              </Text>
            </View>
          ) : id === "recent-lessons" && recentLessonCountForWindow > 0 ? (
            <View
              style={[styles.cardBadge, { backgroundColor: theme.primary }]}
            >
              <Text
                style={[
                  styles.cardBadgeText,
                  { color: getReadableTextColor(theme.primary) },
                ]}
              >
                {recentLessonCountForWindow}
              </Text>
            </View>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  });

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.extraStudyHorizontalScroll}
      decelerationRate="fast"
      snapToAlignment="start"
      snapToInterval={172}
    >
      <View style={styles.extraStudyCardsRow}>{cards}</View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  extraStudyHorizontalScroll: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  extraStudyCardsRow: {
    flexDirection: "row",
  },
  extraStudyCardContainer: {
    width: 160,
    height: 160,
    marginRight: 12,
  },
  extraStudyCard: {
    flex: 1,
    borderRadius: 12,
    padding: 16,
    justifyContent: "space-between",
    borderWidth: 1,
    overflow: "hidden",
    elevation: 3,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  cardIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "rgba(0,0,0,0.2)",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 4,
  },
  cardIconText: {
    fontSize: 24,
    fontWeight: "700",
    lineHeight: 26,
    includeFontPadding: false,
  },
  cardInfo: {
    marginTop: 8,
  },
  extraStudyCardTitle: {
    fontSize: 15,
    fontWeight: "bold",
    marginBottom: 2,
  },
  extraStudyCardSubtitle: {
    fontSize: 11,
    opacity: 0.8,
  },
  cardBadge: {
    position: "absolute",
    top: 12,
    right: 12,
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
    minWidth: 20,
    alignItems: "center",
  },
  cardBadgeText: {
    fontSize: 10,
    fontWeight: "bold",
  },
  cardStatusBadge: {
    position: "absolute",
    top: 12,
    right: 12,
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 3,
    minHeight: 20,
    maxWidth: 78,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  cardStatusBadgeText: {
    fontSize: 10,
    fontWeight: "bold",
    lineHeight: 12,
  },
});
