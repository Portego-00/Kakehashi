import React from "react";
import { Pressable, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useTheme } from "../../utils/theme";
import { findGrammar } from "./study";

export function ImmersionShortcut({
  panel,
  term,
}: {
  panel: "word" | "kanji" | "grammar";
  term?: string | null;
}) {
  const { theme } = useTheme();
  if (!term || (panel === "grammar" && !findGrammar(term))) return null;
  const titles = {
    word: "Dictionary and examples",
    kanji: "Sound families and recordings",
    grammar: "Find scenes on Nadeshiko",
  };
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() =>
        router.push({ pathname: "/immersion", params: { panel, q: term } })
      }
      style={({ pressed }) => ({
        marginVertical: 10,
        padding: 15,
        borderRadius: 15,
        backgroundColor: theme.cardBackground,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        opacity: pressed ? 0.6 : 1,
        borderWidth: 1,
        borderColor: theme.border,
      })}
    >
      <Ionicons
        name={
          panel === "kanji"
            ? "headset-outline"
            : panel === "grammar"
              ? "film-outline"
              : "book-outline"
        }
        size={21}
        color={theme.primary}
      />
      <Text
        style={{
          flex: 1,
          fontSize: 16,
          fontWeight: "600",
          color: theme.textColor,
        }}
      >
        {titles[panel]}
      </Text>
      <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
    </Pressable>
  );
}
