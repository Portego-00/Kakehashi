import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React from "react";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ListeningVoiceSettings } from "../../src/features/settings/sections/ListeningVoiceSettings";
import { styles } from "../../src/features/settings/styles";
import { SettingsIcon } from "../../src/ui/settings/settings-icon";
import { useTheme } from "../../src/utils/theme";

export default function JlptListeningSettingsScreen() {
  const { theme } = useTheme();

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.backgroundColor }]}>
      <StatusBar style={theme.statusBarStyle} />
      <View style={styles.header}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <SettingsIcon name="back" size={22} color={theme.textColor} />
        </TouchableOpacity>
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: theme.textColor, flexShrink: 1 }]}
        >
          JLPT listening
        </Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 12 }}>
        <ListeningVoiceSettings />
      </ScrollView>
    </SafeAreaView>
  );
}
