import { router } from "expo-router";
import React, { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { useBunproDashboard } from "../../hooks/useBunproDashboard";
import { useBunproApiKeyAdded } from "../../hooks/use-bunpro-api-key-added";
import { studyForecast, type ForecastRow, type ForecastTrack } from "../../utils/bunpro-forecast";
import { useTheme } from "../../utils/theme";
import ReviewForecast, { type ReviewForecastProps } from "../ReviewForecast";

const sources = ["WaniKani", "Bunpro", "Combined"] as const;
const tracks = ["all", "grammar", "vocab"] as const;
const labels = { wanikani: "WaniKani", grammar: "Grammar", vocab: "Vocabulary" };
const colors = { wanikani: "#3488cd", grammar: "#cc5055", vocab: "#9971c3" };
const total = (row: ForecastRow) => row.wanikani + row.grammar + row.vocab;

type Props = ReviewForecastProps & { refreshKey?: number };

export default function BunproForecast({ refreshKey, ...props }: Props) {
  const { theme } = useTheme();
  const connected = useBunproApiKeyAdded();
  const [source, setSource] = useState<(typeof sources)[number]>("WaniKani");
  const [track, setTrack] = useState<ForecastTrack>("all");
  const combined = source === "Combined";
  const active = connected && source !== "WaniKani";
  const { forecast, error, refreshing, refresh, status, needsReconnect } = useBunproDashboard({
    scope: "forecast",
    enabled: active,
    refreshKey,
  });
  const series =
    forecast && active
      ? studyForecast(
          forecast,
          combined ? props.forecast : [],
          combined ? (props.currentReviewCount ?? 0) : 0,
          track,
        )
      : null;
  const counts = (["wanikani", "grammar", "vocab"] as const).filter((key) =>
    key === "wanikani" ? combined : track === "all" || track === key,
  );

  const controls = connected ? (
    <View style={styles.controls}>
      <View accessibilityRole="tablist" style={[styles.sources, { backgroundColor: theme.backgroundColor }]}>
        {sources.map((value) => (
          <Pressable
            key={value}
            accessibilityRole="tab"
            accessibilityState={{ selected: source === value }}
            onPress={() => setSource(value)}
            style={[
              styles.source,
              source === value && { backgroundColor: theme.cardBackground, borderColor: theme.border },
            ]}
          >
            <Text
              adjustsFontSizeToFit
              numberOfLines={1}
              style={[styles.label, { color: source === value ? theme.textColor : theme.textSecondary }]}
            >
              {value}
            </Text>
          </Pressable>
        ))}
      </View>
      {active ? (
        <View style={styles.line}>
          {tracks.map((value) => (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityState={{ selected: track === value }}
              onPress={() => setTrack(value)}
              style={[styles.track, track === value && { borderColor: colors.grammar }]}
            >
              <Text
                style={[styles.label, { color: track === value ? theme.textColor : theme.textSecondary }]}
              >
                {value === "all" ? "All Bunpro" : labels[value]}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  ) : undefined;

  return (
    <ReviewForecast
      {...props}
      sourceSelector={controls}
      renderStudyForecast={
        !active
          ? undefined
          : (period, view) => {
              const reconnect = needsReconnect || status === "unconfigured";
              const rows = series?.[period] ?? [];
              const peak = Math.max(1, ...rows.map(total));
              return (
                <>
                  {error || reconnect ? (
                    <View accessibilityRole="alert" style={styles.notice}>
                      <Text style={{ color: theme.textSecondary }}>
                        {error ?? "Connect Bunpro to view its forecast."}
                        {series ? " Showing the last loaded counts." : ""}
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        style={styles.retry}
                        onPress={() =>
                          reconnect
                            ? router.push({ pathname: "/settings", params: { scrollTo: "bunproReviews" } })
                            : void refresh()
                        }
                      >
                        <Text style={[styles.label, { color: theme.primary }]}>
                          {reconnect ? "Reconnect Bunpro" : "Retry"}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                  {refreshing ? <ActivityIndicator color={theme.primary} /> : null}
                  {series ? (
                    <>
                      <View style={[styles.line, styles.metrics]}>
                        {[
                          [total(series.due), "Due now"],
                          [
                            rows.reduce((sum, row) => sum + total(row), 0),
                            period === "hourly" ? "Next 24 hours" : "Next 7 days",
                          ],
                        ].map(([value, name]) => (
                          <View key={name}>
                            <Text style={[styles.total, { color: theme.textColor }]}>
                              {value.toLocaleString()}
                            </Text>
                            <Text style={{ color: theme.textSecondary }}>{name}</Text>
                          </View>
                        ))}
                      </View>
                      <View style={styles.legend}>
                        {counts.map((key) => (
                          <View key={key} style={styles.line}>
                            <View style={[styles.dot, { backgroundColor: colors[key] }]} />
                            <Text style={[styles.caption, { color: theme.textSecondary }]}>
                              {labels[key]}
                            </Text>
                          </View>
                        ))}
                      </View>
                      {view === "chart" ? (
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={styles.chart}
                        >
                          {rows.map((row, i) => (
                            <View
                              accessible
                              key={i}
                              style={styles.column}
                              accessibilityLabel={`${row.label}, ${total(row)} reviews. ${counts.map((key) => labels[key] + " " + row[key]).join(", ")}`}
                            >
                              <Text style={[styles.label, { color: theme.textColor }]}>{total(row)}</Text>
                              <View
                                style={[
                                  styles.stack,
                                  {
                                    height: Math.max(2, (108 * total(row)) / peak),
                                    backgroundColor: theme.border,
                                  },
                                ]}
                              >
                                {counts.map((key) =>
                                  row[key] ? (
                                    <View
                                      key={key}
                                      style={{ flex: row[key], backgroundColor: colors[key] }}
                                    />
                                  ) : null,
                                )}
                              </View>
                              <Text style={[styles.caption, { color: theme.textSecondary }]}>
                                {row.label}
                              </Text>
                            </View>
                          ))}
                        </ScrollView>
                      ) : (
                        <View>
                          {[series.due, ...rows].map((row, i) => (
                            <View key={i} style={[styles.line, styles.item, { borderColor: theme.border }]}>
                              <View style={styles.grow}>
                                <Text style={[styles.label, { color: theme.textColor }]}>{row.label}</Text>
                                <Text style={[styles.caption, { color: theme.textSecondary }]}>
                                  {counts.map((key) => labels[key] + " " + row[key]).join(" · ")}
                                </Text>
                              </View>
                              <Text style={[styles.label, { color: theme.textColor }]}>{total(row)}</Text>
                            </View>
                          ))}
                        </View>
                      )}
                    </>
                  ) : null}
                </>
              );
            }
      }
    />
  );
}

const styles = StyleSheet.create({
  controls: { marginBottom: 14 },
  sources: { flexDirection: "row", padding: 3, borderRadius: 12 },
  source: {
    flex: 1,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "transparent",
    borderRadius: 10,
  },
  track: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderBottomWidth: 2,
    borderColor: "transparent",
  },
  label: { fontSize: 14, fontWeight: "600", fontVariant: ["tabular-nums"] },
  total: { fontSize: 26, fontWeight: "700", fontVariant: ["tabular-nums"] },
  line: { flexDirection: "row", alignItems: "center", gap: 5 },
  grow: { flex: 1, gap: 3 },
  metrics: { justifyContent: "space-between", marginBottom: 14 },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginBottom: 12 },
  caption: { fontSize: 12 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  item: { minHeight: 52, borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 6 },
  chart: { flexGrow: 1, paddingTop: 6, alignItems: "flex-end" },
  column: { flexGrow: 1, minWidth: 58, alignItems: "center", gap: 6 },
  stack: { width: 26, borderRadius: 5, overflow: "hidden", flexDirection: "column-reverse" },
  notice: { gap: 4 },
  retry: { minHeight: 44, justifyContent: "center" },
});
