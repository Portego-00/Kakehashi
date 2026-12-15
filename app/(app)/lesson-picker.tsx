import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { getAllSubjects } from "../../src/utils/cache";
import type { SearchableSubjectLike } from "../../src/utils/subjectSearch";
import LessonPicker, {
  LessonPickerItem,
} from "../../src/components/LessonPicker";
import { useSession } from "../../src/contexts/AuthContext";
import {
  getAvailableLessons,
  getAssignmentsOptimized,
  getSubjects,
} from "../../src/utils/api";
import { getRemainingDailyLessonSlots } from "../../src/utils/dailyLessonLimit";
import { getLessonUnlocks, type LessonUnlocks } from "../../src/utils/lessonUnlocks";
import {
  createLearningPageSubjectMatcher,
  getLearningPage,
} from "../../src/utils/learningPages";
import { useOptionalSafeAreaInsets } from "../../src/utils/safe-area";
import { useAuthStore, useSettingsStore } from "../../src/utils/store";
import { useTheme } from "../../src/utils/theme";

const isLessonPickerSubjectObject = (
  object: string
): object is LessonPickerItem["subject"]["object"] =>
  object === "radical" ||
  object === "kanji" ||
  object === "vocabulary" ||
  object === "kana_vocabulary";

export default function LessonPickerScreen() {
  const { theme } = useTheme();
  const insets = useOptionalSafeAreaInsets();
  const { apiToken } = useAuthStore();
  const dailyLessonLimit = useSettingsStore((state) => state.dailyLessonLimit);
  const showUnlockCounts = useSettingsStore(
    (state) => state.showLessonVocabularyUnlockCounts,
  );
  const excludeKanaVocabularyFromLessons = useSettingsStore(
    (state) => state.excludeKanaVocabularyFromLessons
  );
  const { isLoading: isAuthLoading } = useSession();
  const { learningPageId } = useLocalSearchParams<{ learningPageId?: string }>();
  const learningPage = useSettingsStore((state) =>
    getLearningPage(state.learningPages, learningPageId)
  );
  const [isLoading, setIsLoading] = useState(true);
  const [radicals, setRadicals] = useState<SearchableSubjectLike[]>([]);
  const [allLessons, setAllLessons] = useState<LessonPickerItem[]>([]);
  const [lessonUnlocks, setLessonUnlocks] = useState<LessonUnlocks>();
  const [unlockStatus, setUnlockStatus] = useState<"loading" | "error">();
  const [unlockRetry, setUnlockRetry] = useState(0);

  useEffect(() => {
    if (!showUnlockCounts || !apiToken || allLessons.length === 0) return;
    const subjects = allLessons.map((lesson) => lesson.subject);
    const components = subjects.filter((subject) => subject.object === "radical" || subject.object === "kanji");
    const levels = [...new Set(components.map((subject) => subject.data.level))];
    if (!levels.length) return;
    const types: ("kanji" | "vocabulary")[] = [];
    if (components.some((subject) => subject.object === "radical")) types.push("kanji");
    if (components.some((subject) => subject.object === "kanji")) types.push("vocabulary");
    let cancelled = false;
    setLessonUnlocks(undefined);
    setUnlockStatus("loading");
    void getSubjects(apiToken, { types, levels, hidden: false }).then((response) => {
      if (cancelled) return;
      setLessonUnlocks(getLessonUnlocks(subjects, response.data));
      setUnlockStatus(undefined);
    }).catch((error) => {
      if (cancelled) return;
      console.warn("[LessonPicker] Failed to load lesson unlocks:", error);
      setUnlockStatus("error");
    });
    return () => { cancelled = true; };
  }, [allLessons, apiToken, showUnlockCounts, unlockRetry]);

  const loadLessons = useCallback(async () => {
    if (isAuthLoading) {
      return;
    }

    if (!apiToken) {
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);

      // Fetch available lessons
      const lessonsResponse = await getAvailableLessons(apiToken);

      if (lessonsResponse.data.length === 0) {
        Alert.alert(
          "No Lessons Available",
          "You don't have any lessons available right now.",
          [{ text: "OK", onPress: () => router.back() }]
        );
        return;
      }

      // Extract subject IDs from assignments
      const subjectIds = lessonsResponse.data.map(
        (assignment) => assignment.data.subject_id
      );

      // Fetch subject data for these assignments
      const subjectsResponse = await getSubjects(
        apiToken,
        {
          ids: subjectIds,
        },
        { skipCollectionCache: true }
      );

      // Create lesson picker items by combining assignment and subject data
      const items: LessonPickerItem[] = [];
      const matchesLearningPage =
        learningPage && createLearningPageSubjectMatcher(learningPage.filter);

      lessonsResponse.data.forEach((assignment) => {
        const subject = subjectsResponse.data.find(
          (s) => s.id === assignment.data.subject_id
        );

        if (!subject) {
          console.error(
            `Could not find subject for assignment ${assignment.id}`
          );
          return;
        }
        if (!isLessonPickerSubjectObject(subject.object)) {
          return;
        }
        if (
          excludeKanaVocabularyFromLessons &&
          subject.object === "kana_vocabulary"
        ) {
          return;
        }
        if (matchesLearningPage && !matchesLearningPage(subject)) {
          return;
        }

        items.push({
          id: assignment.id,
          assignmentId: assignment.id,
          subjectId: assignment.data.subject_id,
          subject: {
            id: subject.id,
            object: subject.object,
            data: {
              component_subject_ids: subject.data.component_subject_ids,
              parts_of_speech: subject.data.parts_of_speech,
              characters: subject.data.characters,
              meanings: subject.data.meanings,
              readings: subject.data.readings ?? undefined,
              level: subject.data.level,
              character_images: subject.data.character_images ?? undefined, // Include character images for radical SVG fallback
            },
          },
        });
      });

      if (items.length === 0) {
        Alert.alert(
          "No Lessons Available",
          learningPage
            ? `No lessons are available on “${learningPage.name}” right now.`
            : "No lessons are available with your current kana vocabulary filter.",
          [{ text: "OK", onPress: () => router.back() }]
        );
        return;
      }

      setAllLessons(items);
      // Available lessons rarely include the radicals already learned for these kanji.
      const componentIds = new Set(items.flatMap(({ subject }) =>
        subject.object === "kanji" ? subject.data.component_subject_ids ?? [] : [],
      ));
      if (componentIds.size) {
        void getAllSubjects().then(async (catalog) => {
          const cached = catalog.filter((item) => componentIds.delete(item.id));
          setRadicals(cached);
          if (componentIds.size) {
            const missing = await getSubjects(apiToken, { ids: [...componentIds] });
            setRadicals([...cached, ...missing.data]);
          }
        }).catch((error) => console.warn("Could not load lesson radicals", error));
      }
    } catch (error) {
      console.error("Error loading lessons:", error);
      Alert.alert("Error", "Failed to load lessons. Please try again.", [
        { text: "OK", onPress: () => router.back() },
      ]);
    } finally {
      setIsLoading(false);
    }
  }, [apiToken, excludeKanaVocabularyFromLessons, isAuthLoading, learningPage]);

  useEffect(() => {
    loadLessons();
  }, [loadLessons]);

  const navigateToLessons = useCallback((selectedLessons: LessonPickerItem[]) => {
    router.replace({
      pathname: "/lessons",
      params: {
        selectedLessonIds: JSON.stringify(
          selectedLessons.map((lesson) => lesson.assignmentId)
        ),
      },
    });
  }, []);

  const handleStartLessons = useCallback(async (selectedLessons: LessonPickerItem[]) => {
    if (selectedLessons.length === 0) {
      Alert.alert(
        "No Lessons Selected",
        "Please select at least one lesson to start."
      );
      return;
    }

    if (dailyLessonLimit > 0 && apiToken) {
      try {
        const assignmentsResponse = await getAssignmentsOptimized(
          apiToken,
          {},
          { forceFullRefresh: false }
        );
        const remainingDailyLessonSlots = getRemainingDailyLessonSlots(
          dailyLessonLimit,
          assignmentsResponse.data
        );

        if (selectedLessons.length > remainingDailyLessonSlots) {
          const overBy = selectedLessons.length - remainingDailyLessonSlots;
          const lessonPlural = overBy === 1 ? "lesson" : "lessons";
          const slotPlural =
            remainingDailyLessonSlots === 1 ? "slot" : "slots";

          Alert.alert(
            "Daily Lesson Limit Warning",
            `You've selected ${selectedLessons.length} lessons, which is ${overBy} ${lessonPlural} over your remaining daily limit (${remainingDailyLessonSlots} ${slotPlural} left today).`,
            [
              { text: "Cancel", style: "cancel" },
              {
                text: "Continue",
                onPress: () => navigateToLessons(selectedLessons),
              },
            ]
          );
          return;
        }
      } catch (error) {
        console.warn(
          "[LessonPicker] Failed to validate daily lesson limit before start:",
          error
        );
      }
    }

    navigateToLessons(selectedLessons);
  }, [apiToken, dailyLessonLimit, navigateToLessons]);

  const handleCancel = () => {
    router.back();
  };

  if (isLoading) {
    return (
      <View
        style={[
          styles.container,
          { backgroundColor: theme.backgroundColor },
          Platform.OS === "ios"
            ? {
                paddingTop: insets.top,
                paddingBottom: insets.bottom,
                paddingLeft: insets.left,
                paddingRight: insets.right,
              }
            : null,
        ]}
      >
        <StatusBar barStyle={theme.isDark ? "light-content" : "dark-content"} />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={[styles.loadingText, { color: theme.textColor }]}>
            Loading lessons...
          </Text>
        </View>
      </View>
    );
  }

  return (
    <LessonPicker
      lessons={allLessons}
      radicals={radicals}
      onStart={handleStartLessons}
      onCancel={handleCancel}
      lessonUnlocks={showUnlockCounts ? lessonUnlocks : undefined}
      unlockStatus={showUnlockCounts ? unlockStatus : undefined}
      onRetryUnlocks={() => setUnlockRetry((value) => value + 1)}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
  },
});
