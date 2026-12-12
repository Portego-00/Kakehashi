import React, { useEffect, useState } from "react";
import { Text, TouchableOpacity } from "react-native";
import { getAllSubjects } from "../utils/cache";
import { findMatchingGlyph, type GlyphKind } from "../utils/matchingGlyph";
import { useTheme } from "../utils/theme";

export function MatchingGlyphLink({
  kind,
  characters,
  linked,
  onPress,
}: {
  kind: GlyphKind;
  characters?: string | null;
  linked?: readonly { id: number }[];
  onPress?: (id: number) => void;
}) {
  const { theme } = useTheme();
  const [match, setMatch] = useState<ReturnType<typeof findMatchingGlyph>>();
  const canNavigate = Boolean(onPress);
  useEffect(() => {
    let active = true;
    if (characters && canNavigate) {
      void getAllSubjects().then((items) => {
        if (active) setMatch(findMatchingGlyph(items, kind, characters));
      });
    }
    return () => {
      active = false;
    };
  }, [kind, characters, canNavigate]);

  if (
    !onPress ||
    !match ||
    !characters ||
    match.data.characters?.trim() !== characters.trim() ||
    linked?.some((item) => item.id === match.id)
  )
    return null;

  return (
    <TouchableOpacity
      accessibilityRole="link"
      onPress={() => onPress(match.id)}
      style={{
        backgroundColor: theme.cardBackground,
        borderRadius: 16,
        padding: 16,
        marginBottom: 16,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
      }}
    >
      <Text style={{ color: theme.textColor, fontSize: 28 }}>{characters}</Text>
      <Text style={{ color: theme.textColor, fontWeight: "600", flex: 1 }}>
        Matching {match.object} · Level {match.data.level}
      </Text>
      <Text style={{ color: theme.primary, fontSize: 22 }}>→</Text>
    </TouchableOpacity>
  );
}
