import { setNewsSaved, useSavedNews } from "../../../../src/hooks/useSavedNews";
import {
  newsReadKey,
  setNewsRead,
  useNewsReadHistory,
} from "../../../../src/hooks/useNewsReadHistory";
import { Ionicons } from "@expo/vector-icons";
import { useActivityTracking } from "../../../../src/hooks/useActivityTracking";
import { useRouter } from "expo-router";
import { isLiquidGlassAvailable } from "expo-glass-effect";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Alert,
  SectionList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSharedValue } from "react-native-reanimated";
import Carousel, {
  ICarouselInstance,
  Pagination,
} from "react-native-reanimated-carousel";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlassButton } from "../../../../src/components/GlassButton";
import { NewsCard } from "../../../../src/components/news/NewsCard";
import { useDashboardData } from "../../../../src/hooks/useDashboardData";
import {
  preserveCachedFullArticles,
  readCachedNews,
  saveNewsToCache,
} from "../../../../src/services/NhkNewsCacheService";
import {
  type NewsItem,
  NhkNewsService,
} from "../../../../src/services/NhkNewsService";
import { calculateKnownKanjiPercentage } from "../../../../src/utils/kanjiUtils";
import {
  type NewsSourcePreference,
  useSettingsStore,
} from "../../../../src/utils/store";
import { useTheme } from "../../../../src/utils/theme";
import { supportsNativeTabs } from "@/src/utils/nativeTabs";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const SwiftUI = Platform.OS === "ios" ? require("@expo/ui/swift-ui") : null;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const SwiftUIModifiers = Platform.OS === "ios" ? require("@expo/ui/swift-ui/modifiers") : null;

const CAROUSEL_TAP_COOLDOWN_MS = 120;
type OtherNewsSortMode = "date" | "knownKanji";

const SOURCE_OPTIONS: readonly {
  label: string;
  value: NewsSourcePreference;
}[] = [
  { label: "Easy", value: "easy" },
  { label: "Standard", value: "regular" },
  { label: "Both", value: "both" },
];

export default function NewsScreen() {
  useActivityTracking("news", { mode: "focus" });
  const readIds = useNewsReadHistory();
  const savedArticles = useSavedNews();
  const savedIds = useMemo(() => new Set(savedArticles.map(newsReadKey)), [savedArticles]);
  const [savedOnly, setSavedOnly] = useState(false);
  const toggleSaved = (item: NewsItem) => {
    void setNewsSaved(item, !savedIds.has(newsReadKey(item))).catch(() =>
      Alert.alert("Could not save article", "Storage may be full or unavailable. Please try again."),
    );
  };
  const [unreadOnly, setUnreadOnly] = useState(false);
  const toggleRead = (item: NewsItem) => {
    void setNewsRead(item, !readIds.has(newsReadKey(item))).catch(() =>
      Alert.alert("Could not save read status", "Please try again."),
    );
  };
  const [news, setNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isCarouselInteracting, setIsCarouselInteracting] = useState(false);
  const [otherNewsSortMode, setOtherNewsSortMode] =
    useState<OtherNewsSortMode>("date");
  const newsSourcePreference = useSettingsStore(
    (state) => state.newsSourcePreference,
  );
  const setNewsSourcePreference = useSettingsStore(
    (state) => state.setNewsSourcePreference,
  );
  const { theme } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const newsRequestIdRef = useRef(0);
  const carouselInteractionTimeoutRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);

  // Get dashboard data for kanji stats
  const { dashboardData } = useDashboardData();

  // Memoize the set of passed kanji characters
  const passedKanjiSet = useMemo(() => {
    if (!dashboardData.assignments || !dashboardData.subjects)
      return new Set<string>();

    // Create a map of subject ID to character for quick lookup
    const kanjiSubjects = new Map<number, string>();
    dashboardData.subjects.forEach((subject) => {
      if (subject.object === "kanji" && subject.data.characters) {
        kanjiSubjects.set(subject.id, subject.data.characters);
      }
    });

    const passed = new Set<string>();
    dashboardData.assignments.forEach((assignment) => {
      // Check if assignment is for a kanji and is at Guru or above (srs_stage >= 5)
      // Also consider if it's passed (passed_at is not null)
      if (
        assignment.data.subject_type === "kanji" &&
        (assignment.data.srs_stage >= 5 || assignment.data.passed_at)
      ) {
        const character = kanjiSubjects.get(assignment.data.subject_id);
        if (character) {
          passed.add(character);
        }
      }
    });

    return passed;
  }, [dashboardData.assignments, dashboardData.subjects]);

  const fetchFreshNews = useCallback(
    async (requestId: number, fallbackItems: NewsItem[]) => {
      setLoading(true);
      setLoadError(null);

      try {
        const items = await NhkNewsService.getNews(newsSourcePreference);
        if (requestId !== newsRequestIdRef.current) return;

        if (items.length === 0) {
          NhkNewsService.setCachedItems(fallbackItems);
          setNews(fallbackItems);
          setLoadError(
            fallbackItems.length > 0
              ? "Couldn't refresh the news. Showing saved articles."
              : "Couldn't load news right now. Check your connection and try again.",
          );
          return;
        }

        const refreshedItems = preserveCachedFullArticles(items, fallbackItems);
        const refreshedSources = new Set(
          refreshedItems.map((item) => item.source),
        );
        const retainedFallbackItems = fallbackItems.filter(
          (item) => !refreshedSources.has(item.source),
        );
        const displayedItems = [
          ...refreshedItems,
          ...retainedFallbackItems,
        ].sort(
          (a, b) => (Date.parse(b.pubDate) || 0) - (Date.parse(a.pubDate) || 0),
        );

        NhkNewsService.setCachedItems(displayedItems);
        setNews(displayedItems);
        if (
          newsSourcePreference === "both" &&
          (["easy", "regular"] as const).some(
            (source) => !refreshedSources.has(source),
          )
        ) {
          setLoadError(
            retainedFallbackItems.length > 0
              ? "One source couldn't refresh. Showing its saved articles."
              : "One news source is temporarily unavailable.",
          );
        }
        try {
          await saveNewsToCache(displayedItems);
        } catch (error) {
          console.warn("Error saving NHK news cache:", error);
        }
      } catch (error) {
        if (requestId !== newsRequestIdRef.current) return;

        console.error("Error fetching NHK news:", error);
        NhkNewsService.setCachedItems(fallbackItems);
        setNews(fallbackItems);
        setLoadError(
          fallbackItems.length > 0
            ? "Couldn't refresh the news. Showing saved articles."
            : "Couldn't load news right now. Check your connection and try again.",
        );
      } finally {
        if (requestId === newsRequestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [newsSourcePreference],
  );

  useEffect(() => {
    const requestId = ++newsRequestIdRef.current;
    setLoadError(null);
    setLoading(true);

    void (async () => {
      let cachedNews: NewsItem[] = [];

      try {
        cachedNews = await readCachedNews(newsSourcePreference);
        if (requestId !== newsRequestIdRef.current) return;

        if (cachedNews.length > 0) {
          NhkNewsService.setCachedItems(cachedNews);
          setNews(cachedNews);
        }
      } catch (error) {
        console.error("Error loading cached news:", error);
      }

      await fetchFreshNews(requestId, cachedNews);
    })();

    return () => {
      if (newsRequestIdRef.current === requestId) {
        newsRequestIdRef.current += 1;
      }
    };
  }, [fetchFreshNews, newsSourcePreference]);

  useEffect(() => {
    return () => {
      if (carouselInteractionTimeoutRef.current) {
        clearTimeout(carouselInteractionTimeoutRef.current);
      }
    };
  }, []);

  const handleRefresh = useCallback(() => {
    const requestId = ++newsRequestIdRef.current;
    void fetchFreshNews(requestId, news);
  }, [fetchFreshNews, news]);

  const handlePress = (item: NewsItem) => {
    router.push({
      pathname: "/(app)/news/[id]",
      params: { id: item.id, source: item.source },
    });
  };

  const ref = useRef<ICarouselInstance>(null);
  const collection = news;
  const visibleNews = useMemo(
    () =>
      unreadOnly
        ? collection.filter((item) => !readIds.has(newsReadKey(item)))
        : collection,
    [collection, unreadOnly, readIds],
  );
  const breakingNews = savedOnly ? [] : visibleNews.slice(0, 5);
  const knownKanjiPercentageById = useMemo(() => {
    const percentageMap = new Map<string, number>();

    [...news, ...savedArticles].forEach((item) => {
      const cleanContent = item.contentHtml.replace(/<[^>]*>/g, "");
      const text = item.title + cleanContent;

      percentageMap.set(
        item.id,
        calculateKnownKanjiPercentage(text, passedKanjiSet),
      );
    });

    return percentageMap;
  }, [news, savedArticles, passedKanjiSet]);

  const getPercentage = (item: NewsItem) =>
    knownKanjiPercentageById.get(item.id) ?? 0;

  const sortedRecommendationNews = useMemo(() => {
    const otherNews = savedOnly ? [] : visibleNews.slice(5);

    if (otherNewsSortMode === "knownKanji") {
      return otherNews.sort((a, b) => {
        const bPercentage = knownKanjiPercentageById.get(b.id) ?? 0;
        const aPercentage = knownKanjiPercentageById.get(a.id) ?? 0;
        const percentageDiff = bPercentage - aPercentage;
        if (percentageDiff !== 0) {
          return percentageDiff;
        }

        const bDate = Date.parse(b.pubDate || "");
        const aDate = Date.parse(a.pubDate || "");
        return (
          (Number.isNaN(bDate) ? 0 : bDate) - (Number.isNaN(aDate) ? 0 : aDate)
        );
      });
    }

    return otherNews.sort((a, b) => {
      const bDate = Date.parse(b.pubDate || "");
      const aDate = Date.parse(a.pubDate || "");
      return (
        (Number.isNaN(bDate) ? 0 : bDate) - (Number.isNaN(aDate) ? 0 : aDate)
      );
    });
  }, [visibleNews, otherNewsSortMode, knownKanjiPercentageById, savedOnly]);

  const visibleSavedNews = useMemo(
    () => savedArticles
      .filter((item) => !unreadOnly || !readIds.has(newsReadKey(item)))
      .sort((a, b) => (Date.parse(b.pubDate) || 0) - (Date.parse(a.pubDate) || 0)),
    [savedArticles, unreadOnly, readIds],
  );
  const sections = [
    { key: "other", title: "Other News", data: sortedRecommendationNews },
    { key: "saved", title: "Saved articles", data: visibleSavedNews },
  ].filter((section) => section.data.length > 0);

  const sortButtonText =
    otherNewsSortMode === "date" ? "Date" : "Known Kanji %";

  const openSortFallbackMenu = () => {
    Alert.alert("Sort Other News", "Choose how to sort articles.", [
      {
        text: "Date (Newest first)",
        onPress: () => setOtherNewsSortMode("date"),
      },
      {
        text: "Known Kanji % (Highest first)",
        onPress: () => setOtherNewsSortMode("knownKanji"),
      },
      {
        text: "Cancel",
        style: "cancel",
      },
    ]);
  };

  const openSourceFallbackMenu = () => {
    Alert.alert("News Filters", "Choose which news to show.", [
      {
        text: unreadOnly ? "Show all stories" : "Unread only",
        onPress: () => setUnreadOnly((value) => !value),
      },
      {
        text: savedOnly ? "Show all news" : "Saved only",
        onPress: () => setSavedOnly((value) => !value),
      },
      ...(savedOnly ? [] : SOURCE_OPTIONS).map((option) => ({
        text: `${newsSourcePreference === option.value ? "✓ " : ""}${option.label}`,
        onPress: () => setNewsSourcePreference(option.value),
      })),
      {
        text: "Cancel",
        style: "cancel" as const,
      },
    ]);
  };

  const progress = useSharedValue<number>(0);
  const onPressPagination = (index: number) => {
    ref.current?.scrollTo({
      count: index - progress.value,
      animated: true,
    });
  };

  const handleCarouselScrollStart = () => {
    if (carouselInteractionTimeoutRef.current) {
      clearTimeout(carouselInteractionTimeoutRef.current);
      carouselInteractionTimeoutRef.current = null;
    }

    setIsCarouselInteracting(true);
  };

  const handleCarouselScrollEnd = () => {
    if (carouselInteractionTimeoutRef.current) {
      clearTimeout(carouselInteractionTimeoutRef.current);
    }

    carouselInteractionTimeoutRef.current = setTimeout(() => {
      setIsCarouselInteracting(false);
      carouselInteractionTimeoutRef.current = null;
    }, CAROUSEL_TAP_COOLDOWN_MS);
  };

  const safeWidth = Math.max(240, width - insets.left - insets.right);
  const isTablet = safeWidth > 768;
  const carouselWidth = isTablet ? Math.min(500, safeWidth) : safeWidth;

  const renderMenuLabel = (
    systemImage: string,
    iconName: keyof typeof Ionicons.glyphMap,
    iconColor: string,
  ) => isLiquidGlassAvailable() ? (
    <SwiftUI.Image
      systemName={systemImage}
      size={22}
      color={iconColor}
      modifiers={[
        SwiftUIModifiers.frame({ width: 44, height: 44 }),
        SwiftUIModifiers.glassEffect({
          glass: { variant: "regular", interactive: true },
          shape: "circle",
        }),
      ]}
    />
  ) : (
    <SwiftUI.RNHostView matchContents>
      <GlassButton iconName={iconName} iconSize={22} iconColor={iconColor}
        variant={theme.isDark ? "colored" : "light"} />
    </SwiftUI.RNHostView>
  );

  const renderSortControl = () => Platform.OS === "ios" && SwiftUI ? (
    <SwiftUI.Host alignment="center" ignoreSafeArea="container"
      colorScheme={theme.isDark ? "dark" : "light"} style={styles.sortMenuHost}>
      <SwiftUI.Menu modifiers={[
        SwiftUIModifiers.buttonStyle("plain"),
        SwiftUIModifiers.accessibilityLabel(`Sort news, ${sortButtonText}`),
      ]} label={renderMenuLabel("arrow.up.arrow.down", "swap-vertical", theme.textColor)}>
        <SwiftUI.Button label="Date (Newest first)"
          systemImage={otherNewsSortMode === "date" ? "checkmark.circle.fill" : "circle"}
          onPress={() => setOtherNewsSortMode("date")} />
        <SwiftUI.Button label="Known Kanji % (Highest first)"
          systemImage={otherNewsSortMode === "knownKanji" ? "checkmark.circle.fill" : "circle"}
          onPress={() => setOtherNewsSortMode("knownKanji")} />
      </SwiftUI.Menu>
    </SwiftUI.Host>
  ) : (
    <GlassButton iconName="swap-vertical" iconSize={22} iconColor={theme.textColor}
      accessibilityLabel={`Sort news, ${sortButtonText}`} style={styles.sortMenuHost}
      variant={theme.isDark ? "colored" : "light"} onPress={openSortFallbackMenu} />
  );

  const renderSectionHeader = ({ section }: { section: { key: string; title: string } }) => {
    if (savedOnly) return null;
    return (
      <View style={[styles.sectionHeader, { marginTop: 24, marginBottom: 12 }]}>
        <Text style={[styles.sectionTitle, { color: theme.textColor }]}>{section.title}</Text>
        {section.key === "other" ? renderSortControl() : null}
      </View>
    );
  };

  const renderHeader = () => (
    <View>
      <View style={styles.sectionHeader}>
        <Text
          style={[
            styles.sectionTitle,
            { color: theme.textColor, fontSize: 30 },
          ]}
        >
          {savedOnly ? "Saved articles" : unreadOnly ? "Unread News" : "Recent News"}
        </Text>
        {Platform.OS === "ios" && SwiftUI ? (
          <SwiftUI.Host alignment="center" ignoreSafeArea="container"
            colorScheme={theme.isDark ? "dark" : "light"} style={styles.sortMenuHost}>
            <SwiftUI.Menu
              modifiers={[
                SwiftUIModifiers.buttonStyle("plain"),
                SwiftUIModifiers.accessibilityLabel("Filter news"),
              ]}
              label={renderMenuLabel("line.3.horizontal.decrease", "filter-outline",
                unreadOnly || savedOnly ? theme.primary : theme.textColor)}
            >
              <SwiftUI.Button
                label="Unread only"
                systemImage={unreadOnly ? "checkmark.circle.fill" : "circle"}
                onPress={() => setUnreadOnly((value) => !value)}
              />
              <SwiftUI.Button
                label="Saved only"
                systemImage={savedOnly ? "checkmark.circle.fill" : "bookmark"}
                onPress={() => setSavedOnly((value) => !value)}
              />
              {(savedOnly ? [] : SOURCE_OPTIONS).map((option) => (
                <SwiftUI.Button
                  key={option.value}
                  label={option.label}
                  systemImage={
                    newsSourcePreference === option.value
                      ? "checkmark.circle.fill"
                      : "circle"
                  }
                  onPress={() => setNewsSourcePreference(option.value)}
                />
              ))}
            </SwiftUI.Menu>
          </SwiftUI.Host>
        ) : (
          <GlassButton
            accessibilityLabel="Filter news"
            accessibilityState={{ selected: unreadOnly || savedOnly }}
            onPress={openSourceFallbackMenu}
            iconName="filter-outline"
            iconSize={22}
            iconColor={unreadOnly || savedOnly ? theme.primary : theme.textColor}
            style={styles.sortMenuHost}
            variant={theme.isDark ? "colored" : "light"}
          />
        )}
      </View>

      {!savedOnly && loadError ? (
        <View style={styles.loadErrorRow}>
          <Ionicons
            name="cloud-offline-outline"
            size={18}
            color={theme.textSecondary}
          />
          <Text
            selectable
            style={[styles.loadErrorText, { color: theme.textSecondary }]}
          >
            {loadError}
          </Text>
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.retryButton,
              { borderColor: theme.border, opacity: pressed ? 0.65 : 1 },
            ]}
            onPress={handleRefresh}
          >
            <Text style={[styles.retryButtonText, { color: theme.textColor }]}>
              Retry
            </Text>
          </Pressable>
        </View>
      ) : null}

      {breakingNews.length > 0 ? (
        <>
          <View style={{ alignItems: "center", width: "100%", overflow: "hidden" }}>
            <Carousel
              ref={ref}
              autoPlayInterval={4000}
              loop={breakingNews.length > 1}
              width={carouselWidth}
              height={230}
              autoPlay={breakingNews.length > 1}
              data={breakingNews}
              scrollAnimationDuration={1000}
              pagingEnabled
              onProgressChange={progress}
              onScrollStart={handleCarouselScrollStart}
              onScrollEnd={handleCarouselScrollEnd}
              onConfigurePanGesture={(panGesture) => {
                panGesture.activeOffsetX([-10, 10]);
              }}
              style={{
                width: carouselWidth,
                overflow: "visible",
              }}
              renderItem={({ item }: { item: NewsItem }) => (
                <View
                  style={{
                    flex: 1,
                    justifyContent: "center",
                    alignItems: "center",
                    paddingHorizontal: 16,
                  }}
                >
                  <NewsCard
                    isSaved={savedIds.has(newsReadKey(item))}
                    onToggleSaved={toggleSaved}
                    isRead={readIds.has(newsReadKey(item))}
                    onToggleRead={toggleRead}
                    item={item}
                    onPress={handlePress}
                    variant="breaking"
                    knownKanjiPercentage={getPercentage(item)}
                    disablePress={isCarouselInteracting}
                    showSourceBadge={newsSourcePreference === "both"}
                  />
                </View>
              )}
              mode="parallax"
              modeConfig={{ parallaxScrollingScale: 0.9 }}
            />
          </View>

          {breakingNews.length > 1 ? (
            <Pagination.Basic
              progress={progress}
              data={breakingNews}
              dotStyle={{ backgroundColor: theme.border, borderRadius: 50 }}
              activeDotStyle={{
                backgroundColor: theme.primary,
                borderRadius: 50,
              }}
              containerStyle={{ gap: 5, marginTop: 10 }}
              onPress={onPressPagination}
            />
          ) : null}
        </>
      ) : savedOnly && visibleSavedNews.length > 0 ? null : loading && !savedOnly ? (
        <View style={styles.headerLoadingContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      ) : (
        <View style={styles.emptyContainer}>
          <Ionicons
            name="newspaper-outline"
            size={42}
            color={theme.textLight}
          />
          <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
            {savedOnly
              ? unreadOnly && savedArticles.length > 0 ? "No unread saved articles. Turn off Unread only to see all saved stories." : "Tap the bookmark on a story to keep it here for later. Saved articles stay on this device."
              : unreadOnly && news.length > 0
              ? "You’re all caught up. Turn off Unread only in the filter menu to see all stories."
              : "No articles are available for this source right now."}
          </Text>
        </View>
      )}
    </View>
  );

  return (
    <View
      style={[styles.container, { backgroundColor: theme.backgroundColor }]}
    >
      <SectionList
        sections={sections}
        renderSectionHeader={renderSectionHeader}
        stickySectionHeadersEnabled={false}
        renderItem={({ item, section }) => (
          <View style={{ paddingHorizontal: 16 }}>
            <NewsCard
              isSaved={savedIds.has(newsReadKey(item))}
              onToggleSaved={toggleSaved}
              isRead={readIds.has(newsReadKey(item))}
              onToggleRead={toggleRead}
              item={item}
              onPress={handlePress}
              variant="standard"
              knownKanjiPercentage={getPercentage(item)}
              showSourceBadge={section.key === "saved" || newsSourcePreference === "both"}
            />
          </View>
        )}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={renderHeader()}
        contentContainerStyle={[
          styles.listContent,
          {
            paddingBottom: Math.max(100, insets.bottom + 24),
            paddingTop:
              insets.top + (supportsNativeTabs() && isTablet ? 30 : 10),
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={!savedOnly && loading && news.length > 0}
            onRefresh={handleRefresh}
            tintColor={theme.primary}
          />
        }
        showsVerticalScrollIndicator={false}
      />
      {!savedOnly && loading && news.length > 0 ? (
        <View
          pointerEvents="none"
          style={[
            styles.loadingOverlay,
            { top: insets.top + 12, left: insets.left, right: insets.right },
          ]}
        >
          <View
            style={[
              styles.loadingPill,
              {
                backgroundColor: theme.cardBackground,
                borderColor: theme.border,
              },
            ]}
          >
            <ActivityIndicator size="small" color={theme.primary} />
            <Text style={[styles.loadingText, { color: theme.textColor }]}>
              Loading news…
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContent: {
    paddingTop: 16,
  },
  loadErrorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    marginBottom: 18,
  },
  loadErrorText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  retryButton: {
    minHeight: 32,
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 10,
  },
  retryButtonText: {
    fontSize: 12,
    fontWeight: "700",
  },
  headerLoadingContainer: {
    minHeight: 280,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 10,
    alignItems: "center",
  },
  loadingPill: {
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 6,
    elevation: 4,
  },
  loadingText: {
    fontSize: 13,
    fontWeight: "700",
  },
  emptyContainer: {
    minHeight: 280,
    paddingHorizontal: 32,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  emptyText: {
    textAlign: "center",
    fontSize: 14,
    lineHeight: 20,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.5,
    paddingHorizontal: 16,
  },
  sortMenuHost: {
    width: 44,
    height: 44,
    flexShrink: 0,
    marginRight: 16,
  },
});
