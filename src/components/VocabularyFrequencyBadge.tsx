import React from "react";
import { StyleSheet, Text } from "react-native";
import { useVocabularyFrequency } from "../hooks/useVocabularyFrequency";
import type { VocabularyFrequencySubject } from "../services/vocabularyFrequencyService";
import { useSettingsStore } from "../utils/store";
import { useTheme } from "../utils/theme";

interface VocabularyFrequencyBadgeProps {
  subject: VocabularyFrequencySubject;
  variant?: "review" | "details";
  compact?: boolean;
}

export default function VocabularyFrequencyBadge({
  subject,
  variant = "review",
  compact = false,
}: VocabularyFrequencyBadgeProps) {
  const settingEnabled = useSettingsStore(
    (state) => state.showVocabularyFrequency,
  );

  if (!settingEnabled) {
    return null;
  }

  return (
    <EnabledVocabularyFrequencyBadge
      subject={subject}
      variant={variant}
      compact={compact}
    />
  );
}

function EnabledVocabularyFrequencyBadge({
  subject,
  variant = "review",
  compact = false,
}: VocabularyFrequencyBadgeProps) {
  const { theme } = useTheme();
  const { result, isLoading } = useVocabularyFrequency(subject);
  const isDetails = variant === "details";
  const value = result
    ? `#${result.frequencyRank.toLocaleString()}`
    : "#---";
  const accessibilityLabel = result
    ? `Vocabulary frequency ${value}`
    : isLoading
      ? "Vocabulary frequency loading"
      : "Vocabulary frequency unavailable";

  return (
    <Text
      selectable
      style={[
        isDetails ? styles.detailsText : styles.reviewText,
        !isDetails && compact && styles.reviewTextCompact,
        isDetails && { color: theme.textColor },
      ]}
      accessibilityLabel={accessibilityLabel}
    >
      {value}
    </Text>
  );
}

const styles = StyleSheet.create({
  reviewText: {
    marginTop: 8,
    minWidth: 44,
    textAlign: "center",
    color: "white",
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  reviewTextCompact: {
    marginTop: 2,
  },
  detailsText: {
    fontSize: 16,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
});
