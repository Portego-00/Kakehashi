import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useMemo } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import ExtraStudyCards from "../../../src/components/ExtraStudyCards";
import {
  getHeaderGlassIconColor,
  GlassButton,
} from "../../../src/components/GlassButton";
import { useDashboardData } from "../../../src/hooks/useDashboardData";
import { supportsNativeTabs } from "../../../src/utils/nativeTabs";
import { getRecentLessonCountForWindow } from "../../../src/utils/recentLessonsWindow";
import {
  useInlineTopRightStatusHeaderPadding,
  useOptionalSafeAreaInsets,
} from "../../../src/utils/safe-area";
import { useSettingsStore } from "../../../src/utils/store";
import { useTheme } from "../../../src/utils/theme";

export default function ExtraStudyTab() {
  const { theme } = useTheme();
  const { width, height } = useWindowDimensions();
  const insets = useOptionalSafeAreaInsets();
  const headerPadding = useInlineTopRightStatusHeaderPadding(
    insets,
    width,
    height,
  );
  const { dashboardData } = useDashboardData();
  const recentLessonsWindow = useSettingsStore(
    (state) => state.homeRecentLessonsWindow,
  );
  const { assignments, recentLessonCount } = dashboardData;
  const count = useMemo(
    () =>
      getRecentLessonCountForWindow(
        { assignments, recentLessonCount },
        recentLessonsWindow,
      ),
    [assignments, recentLessonCount, recentLessonsWindow],
  );

  return (
    <View
      style={[styles.container, { backgroundColor: theme.backgroundColor }]}
    >
      <StatusBar style={theme.statusBarStyle} />
      <View
        style={[
          styles.header,
          headerPadding,
          {
            backgroundColor: theme.headerBackground,
            paddingLeft: 16 + insets.left,
          },
        ]}
      >
        <View style={styles.container}>
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: theme.headerText }]}
          >
            Extra Study
          </Text>
          <Text style={[styles.subtitle, { color: theme.headerText }]}>
            Practice without affecting SRS
          </Text>
        </View>
        <GlassButton
          iconName="options-outline"
          accessibilityLabel="Customize Extra Study"
          iconColor={getHeaderGlassIconColor(theme)}
          onPress={() =>
            router.push({
              pathname: "/home-customization-settings",
              params: { section: "extra-study" },
            })
          }
        />
      </View>
      <ScrollView
        contentContainerStyle={{
          paddingTop: 16,
          paddingLeft: 16 + insets.left,
          paddingRight: 16 + insets.right,
          paddingBottom: supportsNativeTabs() ? 120 : 24,
        }}
      >
        <ExtraStudyCards
          layout="grid"
          recentLessonsWindow={recentLessonsWindow}
          recentLessonCountForWindow={count}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingBottom: 16,
  },
  title: { fontSize: 24, fontWeight: "bold" },
  subtitle: { fontSize: 14, marginTop: 4 },
});
