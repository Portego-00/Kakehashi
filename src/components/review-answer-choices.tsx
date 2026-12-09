import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { fontStyles } from "../utils/fonts";
import type { ReviewAnswerChoice } from "../utils/review-multiple-choice";
import { useTheme } from "../utils/theme";
import MultipleChoiceKeyboard from "./multiple-choice-keyboard";

export default function ReviewAnswerChoices({
  choices,
  selectedAnswer,
  disabled,
  isReading,
  fontSize,
  maxHeight,
  compact = false,
  onSelect,
  onDontKnow,
  questionKey,
  keyboardEnabled,
}: {
  choices: readonly ReviewAnswerChoice[];
  selectedAnswer?: string;
  disabled: boolean;
  isReading: boolean;
  fontSize: number;
  maxHeight: number;
  compact?: boolean;
  onSelect: (choice: ReviewAnswerChoice) => void;
  onDontKnow: () => void;
  questionKey: string;
  keyboardEnabled: boolean;
}) {
  const { theme } = useTheme();
  const [contentHeight, setContentHeight] = useState(0);
  const resolvedFontSize = compact ? Math.min(fontSize, 17) : fontSize;
  const choiceMinHeight = compact ? 44 : 52;
  const choicePaddingVertical = compact ? 8 : 12;
  const choicePaddingHorizontal = compact ? 12 : 14;
  const containerPadding = compact ? 10 : 12;
  const choiceGap = compact ? 6 : 8;
  const dontKnowMinHeight = compact ? 38 : 44;
  const needsScroll = contentHeight > maxHeight + 1;

  return (
    <MultipleChoiceKeyboard
      questionKey={questionKey}
      enabled={keyboardEnabled && !disabled && selectedAnswer === undefined}
      onSelectIndex={(index) => { if (choices[index]) onSelect(choices[index]); }}
      style={{ flexShrink: 1 }}
      testID="multiple-choice-keyboard"
    >
      <ScrollView
        style={{ maxHeight, flexShrink: 1 }}
        contentContainerStyle={{ gap: choiceGap, padding: containerPadding }}
        scrollEnabled={needsScroll}
        bounces={false}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={(_width, nextHeight) => {
          const roundedHeight = Math.ceil(nextHeight);
          setContentHeight((current) =>
            current === roundedHeight ? current : roundedHeight,
          );
        }}
      >
        {choices.map((choice, index) => {
          const selected = selectedAnswer === choice.text;
          const revealed = selectedAnswer !== undefined;
          const correct = revealed && choice.isCorrect;
          const incorrect = selected && !choice.isCorrect;
          const accent = correct
            ? theme.isDark
              ? "#81c784"
              : "#26743a"
            : incorrect
              ? theme.isDark
                ? "#ff8a80"
                : "#b3261e"
              : theme.textSecondary;
          return (
            <Pressable
              key={choice.text}
              accessibilityRole="button"
              accessibilityLabel={`${index + 1}. ${choice.text}${correct ? ". Correct answer" : incorrect ? ". Incorrect answer" : ""}`}
              accessibilityState={{ disabled, selected }}
              disabled={disabled}
              onPress={() => onSelect(choice)}
              style={({ pressed }) => ({
                minHeight: choiceMinHeight,
                paddingVertical: choicePaddingVertical,
                paddingHorizontal: choicePaddingHorizontal,
                borderRadius: 10,
                borderCurve: "continuous",
                borderWidth: 1,
                borderColor: correct || incorrect ? accent : theme.border,
                backgroundColor: correct
                  ? theme.isDark
                    ? "#193423"
                    : "#edf7ef"
                  : incorrect
                    ? theme.isDark
                      ? "#442320"
                      : "#fff0ee"
                    : theme.cardBackground,
                flexDirection: "row",
                alignItems: "center",
                gap: compact ? 12 : 14,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Text
                style={{
                  color: accent,
                  fontSize: compact ? 13 : 14,
                  fontWeight: "600",
                  fontVariant: ["tabular-nums"],
                  minWidth: 16,
                }}
              >
                {index + 1}
              </Text>
              <Text
                style={[
                  isReading && fontStyles.japaneseText,
                  {
                    flex: 1,
                    color: theme.textColor,
                    fontSize: resolvedFontSize,
                    lineHeight: Math.round(resolvedFontSize * (compact ? 1.3 : 1.4)),
                  },
                ]}
              >
                {choice.text}
              </Text>
              {correct || incorrect ? (
                <Ionicons
                  name={correct ? "checkmark-circle" : "close-circle"}
                  size={21}
                  color={accent}
                />
              ) : (
                <View style={{ width: 21 }} />
              )}
            </Pressable>
          );
        })}
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel="I don't know" disabled={disabled} onPress={onDontKnow}
        style={({ pressed }) => ({ minHeight: dontKnowMinHeight, justifyContent: "center", alignItems: "center", opacity: disabled ? 0.5 : pressed ? 0.7 : 1 })}>
        <Text style={{ color: theme.textSecondary, fontSize: compact ? 15 : 16 }}>{"I don't know"}</Text>
      </Pressable>
    </MultipleChoiceKeyboard>
  );
}
