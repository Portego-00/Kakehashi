import React, { useState } from "react";
import { Pressable, ScrollView, type GestureResponderEvent, type ScrollViewProps } from "react-native";

type Props = Pick<ScrollViewProps, "children" | "style" | "contentContainerStyle"> & {
  revealed: boolean;
  buttonless: boolean;
  onGradeTap: (event: GestureResponderEvent) => void;
};

export default function AnkiAnswerScrollView({
  revealed, buttonless, onGradeTap, children, ...styles
}: Props) {
  const [viewportHeight, setViewportHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  // Ignore fractional layout rounding so short answers keep their swipe gestures.
  const overflow = viewportHeight > 0 && contentHeight > viewportHeight + 1;
  const scrollEnabled = revealed && (!buttonless || overflow);

  return (
    <ScrollView
      {...styles}
      onLayout={buttonless ? (event) => setViewportHeight(event.nativeEvent.layout.height) : undefined}
      onContentSizeChange={buttonless ? (_, height) => setContentHeight(height) : undefined}
      scrollEnabled={scrollEnabled}
      showsVerticalScrollIndicator={scrollEnabled}
      keyboardShouldPersistTaps="always"
      nestedScrollEnabled
      bounces={false}
    >
      {/* Keep the pane's grading responder outside scrolling gestures. A press
          inside the scroll view still grades the tapped side and cancels on drag. */}
      {buttonless && scrollEnabled ? (
        <Pressable accessible={false} onPress={onGradeTap}>
          {children}
        </Pressable>
      ) : children}
    </ScrollView>
  );
}
