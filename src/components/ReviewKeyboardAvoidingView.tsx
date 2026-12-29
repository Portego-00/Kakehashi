import React, { useEffect, useRef } from "react";
import {
  KeyboardAvoidingView,
  type LayoutChangeEvent,
  Platform,
  type StyleProp,
  StyleSheet,
  type ViewInstance,
  type ViewStyle,
} from "react-native";
import Animated, {
  KeyboardState,
  measure,
  useAnimatedRef,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { useReviewKeyboard } from "../contexts/ReviewKeyboardContext";
import { IOS_SUSPICIOUS_KEYBOARD_HEIGHT_RATIO } from "../utils/keyboard-frame";

export { IOS_SUSPICIOUS_KEYBOARD_HEIGHT_RATIO };

function getBasePaddingBottom(style: StyleProp<ViewStyle>): number {
  const flattened = StyleSheet.flatten(style);
  if (typeof flattened?.paddingBottom === "number") {
    return flattened.paddingBottom;
  }
  if (typeof flattened?.paddingVertical === "number") {
    return flattened.paddingVertical;
  }
  if (typeof flattened?.padding === "number") {
    return flattened.padding;
  }
  return 0;
}

function bumpSharedValue(shared: {
  value: number;
  set?: (next: number | ((current: number) => number)) => void;
}) {
  if (typeof shared.set === "function") {
    shared.set((current) => current + 1);
  } else {
    shared.value += 1;
  }
}

type ReviewKeyboardAvoidingViewProps = React.ComponentProps<typeof KeyboardAvoidingView> & {
  bottomInset: number;
  windowHeight: number;
  settledKeyboardHeight?: number;
};

function IosReviewKeyboardAvoidingView({
  children,
  enabled = true,
  keyboardVerticalOffset = 0,
  onLayout,
  style,
  testID,
  bottomInset,
  windowHeight,
  settledKeyboardHeight = 0,
}: ReviewKeyboardAvoidingViewProps) {
  // The root observer is already running before the first quiz opens. Consume
  // its movement frames instead of starting a private keyboard observer here.
  const keyboard = useReviewKeyboard();
  const viewRef = useAnimatedRef<ViewInstance>();
  const layoutVersion = useSharedValue(0);
  const lastLayoutRef = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const basePaddingBottom = getBasePaddingBottom(style);

  // Re-measure when the window rotates or safe-area insets change while the
  // keyboard is already visible.
  useEffect(() => {
    bumpSharedValue(layoutVersion);
  }, [windowHeight, bottomInset, layoutVersion]);

  const keyboardStyle = useAnimatedStyle(() => {
    // A first layout must remeasure even when the keyboard was already visible
    // and its native observer has no new height/state event to publish.
    layoutVersion.get();
    // A keyboard switch can add a candidate bar without a matching final
    // movement frame. Only apply the validated iOS frame once fully open,
    // so interactive movement and dismissal keep following the controller.
    const height = settledKeyboardHeight > 0 && keyboard.state.value === KeyboardState.OPEN
      ? Math.max(keyboard.height.value, settledKeyboardHeight)
      : keyboard.height.value;
    if (!enabled || height <= 0 || height >= windowHeight * IOS_SUSPICIOUS_KEYBOARD_HEIGHT_RATIO) {
      return { paddingBottom: basePaddingBottom };
    }

    // The safe-area fallback is available before the first native layout. Once
    // mounted, measure the actual screen bottom to support embedded review panes.
    const frame = measure(viewRef);
    // A lower split pane can report a display-relative pageY. Its parent
    // already consumes the bottom safe area, even when that frame extends
    // beyond the local window. Never charge the inset twice.
    const safeBottom = windowHeight - bottomInset;
    const viewBottom = frame && frame.height > 0
      ? Math.min(safeBottom, frame.pageY + frame.height)
      : safeBottom;
    return {
      paddingBottom:
        basePaddingBottom +
        Math.max(0, height - (windowHeight - viewBottom) + keyboardVerticalOffset),
    };
  });
  const handleLayout = (event: LayoutChangeEvent) => {
    const layout = event.nativeEvent.layout;
    const previous = lastLayoutRef.current;
    if (!previous || previous.x !== layout.x || previous.y !== layout.y ||
      previous.width !== layout.width || previous.height !== layout.height) {
      lastLayoutRef.current = layout;
      // Avoid redundant UI-thread measure() worklet runs on every intermediate
      // fold/unfold/rotation animation frame when no keyboard is open.
      if (!previous || (enabled && keyboard.height.value > 0)) {
        bumpSharedValue(layoutVersion);
      }
    }
    onLayout?.(event);
  };

  return (
    <Animated.View ref={viewRef} testID={testID} style={[style, keyboardStyle]} onLayout={handleLayout}>
      {children}
    </Animated.View>
  );
}

/**
 * Keeps review answer inputs pinned above the software keyboard across native
 * movement frames on iOS while preserving standard KeyboardAvoidingView elsewhere.
 */
export default function ReviewKeyboardAvoidingView({
  bottomInset,
  windowHeight,
  settledKeyboardHeight,
  ...props
}: ReviewKeyboardAvoidingViewProps) {
  if (Platform.OS === "ios") {
    return (
      <IosReviewKeyboardAvoidingView
        {...props}
        bottomInset={bottomInset}
        windowHeight={windowHeight}
        settledKeyboardHeight={settledKeyboardHeight}
      />
    );
  }
  return <KeyboardAvoidingView {...props} />;
}
