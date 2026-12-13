import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from "react-native";
import { useLearningDisplay } from "../features/translation-packages/display";
import { getAllSubjects } from "../utils/cache";
import { findMatchingGlyph, type GlyphKind } from "../utils/matchingGlyph";
import { useSettingsStore } from "../utils/store";
import { getReadableTextColor, useSubjectColors } from "../utils/subjectColors";
import { useTheme } from "../utils/theme";

type MatchProps = {
  kind: GlyphKind;
  characters?: string | null;
  linked?: readonly { id: number }[];
  onPress?: (id: number) => void;
  style: StyleProp<ViewStyle>;
};

export function MatchingGlyphLink(props: MatchProps) {
  const enabled = useSettingsStore((state) => state.showMatchingKanjiAndRadicals);
  const characters = props.characters?.trim();
  if (!enabled || !characters || !props.onPress) return null;

  return (
    <MatchCard
      key={props.kind + characters}
      {...props}
      characters={characters}
      onPress={props.onPress}
    />
  );
}

function MatchCard({
  kind,
  characters,
  linked,
  onPress,
  style,
}: MatchProps & { characters: string; onPress: (id: number) => void }) {
  const { theme } = useTheme();
  const colors = useSubjectColors();
  const display = useLearningDisplay();
  const [match, setMatch] = useState<ReturnType<typeof findMatchingGlyph>>();

  useEffect(() => {
    let active = true;
    void getAllSubjects().then((items) => {
      if (active) setMatch(findMatchingGlyph(items, kind, characters));
    });
    return () => {
      active = false;
    };
  }, [kind, characters]);

  if (!match || linked?.some((item) => item.id === match.id)) return null;

  const color = match.object === "kanji" ? colors.kanji : colors.radical;
  const title = match.object === "kanji" ? "Matching kanji" : "Matching radical";
  const meaning = display.meaning(match);

  return (
    <TouchableOpacity
      accessibilityRole="link"
      accessibilityLabel={`${title}, ${characters}, ${meaning}, level ${match.data.level}`}
      onPress={() => onPress(match.id)}
      style={[style, styles.row, { backgroundColor: theme.cardBackground }]}
    >
      <View style={[styles.tile, { backgroundColor: color }]}>
        <Text style={[styles.character, { color: getReadableTextColor(color) }]}>{characters}</Text>
      </View>
      <View style={styles.details}>
        <Text style={[styles.title, { color: theme.textColor }]}>{title}</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          {meaning} · Level {match.data.level}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  tile: {
    minWidth: 42,
    minHeight: 42,
    paddingHorizontal: 6,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  character: { fontSize: 24, fontWeight: "600" },
  details: { flex: 1, gap: 3 },
  title: { fontSize: 16, fontWeight: "600" },
  subtitle: { fontSize: 14 },
});
