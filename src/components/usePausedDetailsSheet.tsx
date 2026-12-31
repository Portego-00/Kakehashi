import React, { useLayoutEffect, useRef, useState } from "react";
import { type GestureResponderEvent, StyleSheet, View } from "react-native";
import {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

// Measure the space below the review header. Only the scrollable details grow,
// so the answer, action rows and optional Undo stay inside the pane.
export function usePausedDetailsSheet(
  questionKey: string | null,
  baseHeight: number,
  { rightInset, railBottom, windowHeight }: {
    rightInset: number;
    railBottom: number;
    windowHeight: number;
  },
) {
  const lastPaneHeight = useRef(0);
  const [paneHeight, setPaneHeight] = useState(0);
  const [sheetTop, setSheetTop] = useState(0);
  const [controlsBottom, setControlsBottom] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [dragging, setDragging] = useState(false);
  const progress = useSharedValue(0);
  const drag = useRef({ startY: 0, start: 0, moved: false });
  const travel = controlsBottom > 0
    ? Math.max(0, paneHeight - sheetTop - controlsBottom - baseHeight)
    : 0;

  // Inset each section before its top reaches the clock or Live Activity.
  // The lower section can still use the full width below the status indicators.
  const panelStyle = useAnimatedStyle(() => {
    const height = baseHeight + travel * progress.value;
    return {
      height,
      marginRight: railInset(windowHeight - height, railBottom, rightInset),
    };
  }, [baseHeight, travel, progress, windowHeight, railBottom, rightInset]);
  const controlsStyle = useAnimatedStyle(() => {
    const top = windowHeight - baseHeight - travel * progress.value - controlsBottom;
    return { paddingRight: 12 + railInset(top, railBottom, rightInset) };
  }, [windowHeight, baseHeight, travel, progress, controlsBottom, railBottom, rightInset]);

  useLayoutEffect(() => {
    if (questionKey !== null) setPaneHeight(lastPaneHeight.current);
    progress.set(0);
    setExpanded(false);
    setDragging(false);
  }, [questionKey, progress]);

  const settle = (open: boolean) => {
    setDragging(false);
    setExpanded(open);
    progress.set(withTiming(open ? 1 : 0, { duration: 180 }));
  };

  const track = (event: GestureResponderEvent) => {
    const dy = drag.current.startY - event.nativeEvent.pageY;
    if (Math.abs(dy) >= 5) drag.current.moved = true;
    if (drag.current.moved && travel > 0) {
      progress.set(Math.min(1, Math.max(0, drag.current.start + dy / travel)));
    }
    return dy;
  };

  const handle = travel > 0 && questionKey !== null ? (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel="Review details height"
      accessibilityState={{ expanded }}
      accessibilityHint="Double tap to expand or collapse the review details"
      onAccessibilityTap={() => settle(!expanded)}
      accessibilityActions={[{ name: "activate" }]}
      onAccessibilityAction={() => settle(!expanded)}
      style={styles.handle}
      onStartShouldSetResponder={() => true}
      onResponderGrant={(event) => {
        cancelAnimation(progress);
        setDragging(true);
        drag.current = { startY: event.nativeEvent.pageY, start: progress.value, moved: false };
      }}
      onResponderMove={track}
      onResponderRelease={(event) => {
        const dy = track(event);
        if (!drag.current.moved) settle(!expanded);
        else settle(Math.abs(dy) >= 48 ? dy > 0 : progress.value >= 0.5);
      }}
      onResponderTerminate={() => settle(expanded)}
    >
      <View style={styles.bar} />
    </View>
  ) : null;

  return {
    handle,
    panelStyle,
    controlsStyle,
    raised: questionKey !== null && (expanded || dragging),
    onPaneLayout(height: number) {
      // Keyboard motion before the pause should not re-render the question.
      lastPaneHeight.current = height;
      if (questionKey !== null) setPaneHeight(height);
    },
    setSheetTop,
    setControlsBottom,
  };
}

function railInset(top: number, railBottom: number, width: number) {
  "worklet";
  // Ease into the safe area over the last 32 points of clear space.
  return width * Math.min(1, Math.max(0, (railBottom + 36 - top) / 32));
}

const styles = StyleSheet.create({
  // Overlay the existing top padding and non-interactive question banner.
  handle: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 44,
    alignItems: "center",
    zIndex: 1,
  },
  bar: {
    marginTop: 4,
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#999",
  },
});
