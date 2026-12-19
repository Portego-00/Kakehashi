import React from "react";
import { I18nManager, Platform } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";

type Props = {
  children: React.ReactElement;
  onSwipe: (step: -1 | 1) => void;
  enabled?: boolean;
  edge?: "first" | "last" | "interior";
};

// Android's nested pagers can hand a diagonal tab drag to the card pager.
// Only recognize outward swipes at an edge. Inward swipes stay with TabView.
function AndroidSwipeArea({ children, onSwipe, enabled = true, edge }: Props) {
  const rtl = I18nManager.isRTL;
  const rightOnly = edge === (rtl ? "last" : "first");
  const leftOnly = edge === (rtl ? "first" : "last");
  const pan = usePanGesture({
    enabled: enabled && edge !== "interior",
    runOnJS: true,
    activeOffsetX: rightOnly ? 18 : leftOnly ? -18 : [-18, 18],
    failOffsetX: rightOnly ? -8 : leftOnly ? 8 : undefined,
    failOffsetY: [-20, 20],
    onDeactivate: ({ canceled, translationX, translationY, velocityX }) => {
      if (canceled || Math.abs(translationX) <= Math.abs(translationY)) return;
      if (Math.abs(translationX) < 48 && Math.abs(velocityX) < 500) return;
      if ((rightOnly && translationX < 0) || (leftOnly && translationX > 0)) return;
      onSwipe((translationX < 0) !== rtl ? 1 : -1);
    },
  });
  return <GestureDetector gesture={pan}>{children}</GestureDetector>;
}

export function LessonSwipeArea(props: Props) {
  return Platform.OS === "android" ? <AndroidSwipeArea {...props} /> : props.children;
}
