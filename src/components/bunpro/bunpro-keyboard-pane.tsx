import React, { useState } from "react";
import { Platform, View } from "react-native";
import ReviewKeyboardAvoidingView from "../ReviewKeyboardAvoidingView";

type Props = Pick<
  React.ComponentProps<typeof ReviewKeyboardAvoidingView>,
  "behavior" | "bottomInset" | "children" | "enabled" | "style" | "testID" | "windowHeight" | "settledKeyboardHeight"
> & {
  androidKeyboardHeight: number;
};

export function BunproKeyboardPane({ androidKeyboardHeight, ...props }: Props) {
  const [paneBottom, setPaneBottom] = useState<number>();
  if (Platform.OS !== "android") return <ReviewKeyboardAvoidingView {...props} />;

  // Android edge-to-edge windows can leave the keyboard over the answer row.
  // This pane is a direct child of the full-screen SafeAreaView. Count only the
  // overlap left after adjustResize. RN reports IME height excluding system bars.
  const { windowHeight, bottomInset, enabled = true, children, style, testID } = props;
  const safeBottom = windowHeight - bottomInset;
  const resizedBy = Math.max(0, safeBottom - (paneBottom ?? safeBottom));
  const paddingBottom = enabled ? Math.max(0, androidKeyboardHeight - resizedBy) : 0;

  return (
    <View
      testID={testID}
      style={[style, { paddingBottom }]}
      onLayout={({ nativeEvent: { layout } }) => setPaneBottom(layout.y + layout.height)}
    >
      {children}
    </View>
  );
}
