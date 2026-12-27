import React from "react";
import { KeyboardAvoidingView, Platform } from "react-native";
import Animated, { FadeOut } from "react-native-reanimated";

// Keep the score and previous-answer card outside this boundary. Removing the
// input immediately releases focus while Reanimated fades its native view.
export function ExtraStudyQuestionBody({
  complete,
  children,
}: {
  complete?: boolean;
  children: React.ReactNode;
}) {
  if (complete === undefined) return <>{children}</>;
  if (complete) return null;
  return (
    <Animated.View style={{ flex: 1 }} exiting={FadeOut.duration(180)}>
      {children}
    </Animated.View>
  );
}

// KeyboardAvoidingView compares its parent-relative bottom with the keyboard's
// screen position. Nest the fade inside it so the header counts toward that bottom.
export function ExtraStudyKeyboardBody(props: React.ComponentProps<typeof ExtraStudyQuestionBody>) {
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ExtraStudyQuestionBody {...props} />
    </KeyboardAvoidingView>
  );
}
