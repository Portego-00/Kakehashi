import React, { useEffect, useRef } from "react";
import { Platform } from "react-native";
import {
  KeyboardExtendedBaseView,
  type KeyboardExtendedViewType,
  type OnKeyPress,
} from "react-native-external-keyboard";

function shortcutKey({ nativeEvent: key }: OnKeyPress) {
  if (!key.hasNoModifiers) return "";
  if (key.unicodeChar === "\r" || key.unicodeChar === "\n") return "Enter";
  if (key.unicodeChar && key.unicodeChar !== "\0") return key.unicodeChar;

  // Some hardware keyboards report only a HID usage (iOS) or key code (Android).
  const ios = Platform.OS === "ios";
  const code = key.keyCode;
  const letter = code - (ios ? 4 : 29);
  if (letter >= 0 && letter < 26) return String.fromCharCode(97 + letter);
  const digit = code - (ios ? 30 : 7);
  if (digit >= 0 && digit < 10) return String(ios ? (digit + 1) % 10 : digit);
  if (code === (ios ? 44 : 62)) return " ";
  if ((ios ? [40, 88] : [66, 160]).includes(code)) return "Enter";
  return "";
}

export function ReviewShortcuts({ enabled, questionKey, onKey }: {
  enabled: boolean;
  questionKey: string;
  onKey: (key: string) => void;
}) {
  const ref = useRef<KeyboardExtendedViewType>(null);
  useEffect(() => {
    if (!enabled) {
      ref.current?.blur?.();
      return;
    }
    // Reclaim focus after the answer keyboard dismisses or the card changes.
    const timer = setTimeout(() => ref.current?.focus(), Platform.OS === "android" ? 140 : 90);
    return () => clearTimeout(timer);
  }, [enabled, questionKey]);

  return (
    <KeyboardExtendedBaseView
      testID="review-shortcuts"
      ref={ref}
      canBeFocused={enabled}
      focusable={enabled}
      autoFocus={enabled}
      // React Native uses this prop to allow focus in Android touch mode.
      // Otherwise tapping an answer leaves requestFocus() unable to capture X/C.
      hasTVPreferredFocus={Platform.OS === "android" && enabled}
      haloEffect={false}
      accessible={false}
      style={{ width: 1, height: 1, position: "absolute" }}
      onKeyUpPress={(event) => {
        if (!enabled) return;
        const key = shortcutKey(event);
        if (key) onKey(key);
      }}
    />
  );
}
