import { Alert } from "react-native";

export function requestReviewExit(
  answeredCount: number,
  undoEnabled: boolean,
  exit: () => void,
) {
  if (!answeredCount) return exit();
  Alert.alert(
    "Exit Reviews",
    undoEnabled
      ? "Completed reviews will be saved. Unfinished items will be available next time."
      : "Are you sure you want to exit? Your progress will not be saved.",
    [
      { text: "Cancel", style: "cancel" },
      { text: "Exit", onPress: exit },
    ],
  );
}
