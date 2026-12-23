import React from "react";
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
