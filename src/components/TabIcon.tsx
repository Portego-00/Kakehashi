import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { SettingsIcon } from "../ui/settings/settings-icon";
import type { TAB_INFO } from "../utils/tabNavigation";

type Props = {
  name: (typeof TAB_INFO)[number]["icon"];
  size: number;
  color?: ComponentProps<typeof Ionicons>["color"];
};

export function TabIcon({ name, size, color }: Props) {
  if (name === "pencilAndRuler") {
    return <SettingsIcon name={name} size={size} color={typeof color === "string" ? color : undefined} />;
  }
  return <Ionicons name={name} size={size} color={color} />;
}
