import { Platform } from "react-native";

// Only the iOS 17+ AppIntentConfiguration offers a content choice per widget.
export const supportsIndividualWidgetContent =
  Platform.OS === "ios" && Number.parseInt(String(Platform.Version), 10) >= 17;
