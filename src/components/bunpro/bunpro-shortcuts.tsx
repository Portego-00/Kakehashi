import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../utils/theme";

const links = [
  ["Dashboard", "grid-outline", "/(app)/(bunpro-tabs)"],
  ["Search", "search", "/(app)/(bunpro-tabs)/bunpro-search"],
  ["Analytics", "stats-chart", "/bunpro-analytics"],
  ["Settings", "settings-outline", { pathname: "/settings", params: { scrollTo: "bunproReviews" } }],
] as const;

export default function BunproShortcuts({ dashboard = false }: { dashboard?: boolean }) {
  const { theme } = useTheme();
  return (
    <View style={[styles.row, { borderColor: theme.border, backgroundColor: theme.cardBackground }]}>
      {links.map(([label, icon, href]) =>
        dashboard && label === "Dashboard" ? null : (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityLabel={label === "Settings" ? "Bunpro connection and settings" : `Bunpro ${label}`}
            onPress={() => router.push(href)}
            style={({ pressed }) => [styles.link, pressed && { opacity: 0.6 }]}
          >
            <Ionicons name={icon} size={19} color={theme.textColor} />
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.text, { color: theme.textColor }]}>
              {label}
            </Text>
          </Pressable>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    padding: 4,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  link: { flexGrow: 1, flexBasis: 74, minHeight: 56, alignItems: "center", justifyContent: "center", gap: 5 },
  text: { fontSize: 12, fontWeight: "600" },
});
