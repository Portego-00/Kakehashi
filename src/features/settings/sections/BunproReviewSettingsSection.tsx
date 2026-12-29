import { SettingsSectionSurface } from "../../../ui/settings/settings-section-surface";
import { SettingsLabel } from "../../../ui/settings/settings-search";
import { SettingsRowIcon } from "../../../ui/settings/settings-row-icon";
import { SettingsIcon as Ionicons } from "../../../ui/settings/settings-icon";
import React, { useEffect, useRef, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  Linking,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import {
  clearBunproApiToken,
  getStoredBunproApiToken,
  saveBunproApiToken,
  validateBunproApiToken,
} from "../../../utils/bunproApi";
import { useOptionalScreenIsFocused } from "../../../utils/navigation-focus";
import { isPortegoUsername } from "../../../utils/portegoAccess";
import { useAuthStore, useSettingsStore } from "../../../utils/store";
import { useSettingsControllerContext } from "../SettingsControllerContext";
import { styles } from "../styles";
import { ReviewPromptColorSetting } from "../components/review-prompt-color-setting";

export function BunproReviewSettingsSection() {
  const username = useAuthStore((state) => state.userData?.username);
  const userId = useAuthStore((state) => state.userData?.id);
  return isPortegoUsername(username) ? <BunproReviewSettingsContent key={`${userId}:${username}`} /> : null;
}

function BunproReviewSettingsContent() {
  const { theme, updateSectionOffset } = useSettingsControllerContext();
  const settings = useSettingsStore((state) => state);
  const focused = useOptionalScreenIsFocused();
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [replacing, setReplacing] = useState(false);
  const [hasApiKey, setHasApiKey] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{
    message: string;
    error: boolean;
  } | null>(null);
  const mounted = useRef(true);
  const mutationInFlight = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!focused) return;
    let active = true;
    setLoading(true);
    void getStoredBunproApiToken().then(
      (token) => {
        if (!active) return;
        setHasApiKey(Boolean(token));
        setLoading(false);
      },
      () => {
        if (!active) return;
        setLoading(false);
        setStatus({
          message: "Couldn’t read your saved key. Unlock your device and try again.",
          error: true,
        });
      },
    );
    return () => {
      active = false;
    };
  }, [focused]);

  const saveApiKey = async () => {
    if (loading || mutationInFlight.current) return;
    const apiKey = apiKeyInput.trim();
    if (!apiKey) {
      setStatus({ message: "Enter your Bunpro API key first.", error: true });
      return;
    }
    mutationInFlight.current = true;
    setSaving(true);
    setStatus({ message: "Validating Bunpro API key…", error: false });
    let validated = false;
    try {
      const valid = await validateBunproApiToken(apiKey);
      if (!mounted.current) return;
      if (!valid) {
        setStatus({
          message: "Bunpro rejected this key. Copy a fresh API key and try again.",
          error: true,
        });
        return;
      }
      validated = true;
      await saveBunproApiToken(apiKey);
      if (!mounted.current) return;
      setHasApiKey(true);
      setReplacing(false);
      setApiKeyInput("");
      setStatus({ message: "Bunpro API key saved.", error: false });
    } catch {
      if (mounted.current)
        setStatus({
          message: validated
            ? "The API key could not be saved. Please try again."
            : "Couldn’t reach Bunpro. Check your connection and try again.",
          error: true,
        });
    } finally {
      mutationInFlight.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  const removeApiKey = async () => {
    if (loading || mutationInFlight.current) return;
    mutationInFlight.current = true;
    setSaving(true);
    setStatus(null);
    try {
      await clearBunproApiToken();
      const remainingToken = await getStoredBunproApiToken();
      if (!mounted.current) return;
      if (remainingToken) {
        setStatus({
          message: "The API key could not be removed. Please try again.",
          error: true,
        });
        return;
      }
      setHasApiKey(false);
      setReplacing(false);
      setApiKeyInput("");
      setStatus({ message: "Bunpro API key removed.", error: false });
    } catch {
      if (mounted.current)
        setStatus({ message: "Couldn’t remove your API key. Please try again.", error: true });
    } finally {
      mutationInFlight.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  const toggles = [
    [
      "Show details on wrong answer",
      "Open Bunpro item details after an incorrect answer.",
      "details-auto",
      settings.showDetailsOnWrongAnswer,
      settings.setShowDetailsOnWrongAnswer,
    ],
    [
      "Answer feedback sounds",
      "Play sounds for correct and incorrect answers.",
      "feedback-sound",
      settings.answerFeedbackSoundEnabled,
      settings.setAnswerFeedbackSoundEnabled,
    ],
    [
      "Bunpro keyboard shortcuts",
      "Use a physical keyboard to control Bunpro reviews.",
      "shortcuts",
      settings.reviewKeyboardShortcutsEnabled,
      settings.setReviewKeyboardShortcutsEnabled,
    ],
    [
      "Hide Bunpro furigana",
      "Tap a word in Bunpro reviews to keep its reading visible. Tap again to hide it.",
      "furigana",
      settings.bunproHideFurigana,
      settings.setBunproHideFurigana,
    ],
    [
      "Hide example translations by default",
      "Start Bunpro examples in Japanese only. You can reveal the translations on each item.",
      "hide-translation",
      settings.bunproHideExampleTranslations,
      settings.setBunproHideExampleTranslations,
    ],
  ] as const;
  const busy = loading || saving;
  const editing = !hasApiKey || replacing;
  const actionText = { color: theme.primary, fontSize: 15, fontWeight: "600" } as const;
  const action = { minHeight: 44, justifyContent: "center" } as const;
  const confirmRemoval = () =>
    Alert.alert(
      "Disconnect Bunpro?",
      "This removes the saved key from this device. Your Bunpro progress and review preferences stay intact.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Disconnect", style: "destructive", onPress: () => void removeApiKey() },
      ],
    );

  return (
    <SettingsSectionSurface
      style={[styles.section, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}
      onLayout={(event) => updateSectionOffset("bunproReviews", event.nativeEvent.layout.y)}
    >
      <Text style={[styles.sectionTitle, { color: theme.textColor, borderBottomColor: theme.border }]}>
        Bunpro reviews
      </Text>
      <View style={styles.settingItemColumn}>
        <View style={[styles.settingRow, { marginBottom: 8 }]}>
          <Ionicons name="key-outline" size={24} color={theme.primary} style={styles.settingIcon} />
          <View style={styles.settingTextContainer}>
            <SettingsLabel style={[styles.settingText, { color: theme.textColor }]}>
              Bunpro API key
            </SettingsLabel>
            <Text style={[styles.settingSubtext, { color: theme.textSecondary }]}>
              {loading
                ? "Checking saved API key…"
                : hasApiKey
                  ? "A key is saved for this account. Signing out removes it from this device."
                  : "Copy your key from Bunpro, then paste it below. It stays on this device until you sign out."}
            </Text>
          </View>
        </View>
        {hasApiKey && !loading ? (
          <View style={{ flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap" }}>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={busy}
              style={action}
              onPress={() => {
                setReplacing(!replacing);
                setApiKeyInput("");
                setStatus(null);
              }}
            >
              <Text style={actionText}>{replacing ? "Cancel" : "Replace API key"}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Remove Bunpro API key"
              disabled={busy}
              style={action}
              onPress={confirmRemoval}
            >
              <Text style={[actionText, { color: theme.error }]}>Disconnect</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        {editing && !loading ? (
          <>
            <TouchableOpacity
              accessibilityRole="link"
              style={action}
              onPress={() => {
                void Linking.openURL("https://bunpro.jp/settings/api").catch(() =>
                  setStatus({
                    message: "Open bunpro.jp/settings/api in your browser to copy your key.",
                    error: true,
                  }),
                );
              }}
            >
              <Text style={actionText}>Get your API key ↗</Text>
            </TouchableOpacity>
            <View style={styles.inputRow}>
              <TextInput
                accessibilityLabel="Bunpro API key"
                value={apiKeyInput}
                onChangeText={(value) => {
                  setApiKeyInput(value);
                  setStatus(null);
                }}
                placeholder="Paste Bunpro API key"
                placeholderTextColor={theme.textSecondary}
                autoCapitalize="none"
                autoCorrect={false}
                spellCheck={false}
                secureTextEntry
                editable={!busy}
                style={[
                  styles.textInput,
                  {
                    flex: 1,
                    marginTop: 0,
                    borderColor: theme.border,
                    color: theme.textColor,
                  },
                ]}
              />
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Save Bunpro API key"
                disabled={busy}
                onPress={() => void saveApiKey()}
                style={[
                  styles.inputIconButton,
                  { width: 68, minHeight: 44 },
                  { backgroundColor: theme.primary },
                  busy && styles.syncButtonDisabled,
                ]}
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={{ color: "#fff", fontWeight: "700" }}>Save</Text>
                )}
              </TouchableOpacity>
            </View>
          </>
        ) : null}
        {status ? (
          <Text
            accessibilityLiveRegion="polite"
            style={[styles.settingSubtext, { color: status.error ? theme.error : theme.textSecondary }]}
          >
            {status.message}
          </Text>
        ) : null}
      </View>
      {hasApiKey && !loading ? <ReviewPromptColorSetting provider="bunpro" /> : null}
      {hasApiKey && !loading
        ? toggles.map(([label, description, setting, value, onChange]) => (
            <View key={label} style={[styles.settingItem, { borderBottomColor: theme.border }]}>
              <SettingsRowIcon setting={setting} color={theme.primary} />
              <View style={styles.settingTextContainer}>
                <SettingsLabel style={[styles.settingText, { color: theme.textColor }]}>
                  {label}
                </SettingsLabel>
                <Text style={[styles.settingSubtext, { color: theme.textSecondary }]}>{description}</Text>
              </View>
              <Switch
                accessibilityLabel={label}
                value={value ?? false}
                onValueChange={onChange}
                trackColor={{ false: "#767577", true: theme.primary }}
                thumbColor="#f4f3f4"
              />
            </View>
          ))
        : null}
    </SettingsSectionSurface>
  );
}
