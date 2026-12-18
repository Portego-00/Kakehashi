import type { TextInputInstance } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Animated,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";
import {
  resolveBottomActionPadding,
  useOptionalSafeAreaInsets,
} from "../utils/safe-area";
import { useSystemOcclusion } from "../utils/system-occlusion";
import { getIosDuoPosture } from "../utils/foldable-posture";
import { resolveIosKeyboardFrame } from "../utils/keyboard-frame";
import { useSubjectColors } from "../utils/subjectColors";
import { useTheme } from "../utils/theme";
import { mergeMeaningSynonymEdits } from "../utils/meaningSynonyms";

interface SynonymsModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: (synonyms: string[], originalSynonyms: string[]) => Promise<void>;
  currentSynonyms: string[];
  subjectType?: "radical" | "kanji" | "vocabulary";
}

export const SynonymsModal: React.FC<SynonymsModalProps> = ({
  visible,
  onClose,
  onSave,
  currentSynonyms,
  subjectType = "kanji",
}) => {
  const { theme } = useTheme();
  const insets = useOptionalSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const systemOcclusion = useSystemOcclusion(insets, windowWidth, windowHeight);
  const duoPosture = getIosDuoPosture(insets, windowWidth, windowHeight, systemOcclusion);
  const isDuoTopRightRailPosture = duoPosture.isTopRightRailPosture;
  const duoTopRightRailTopClearance = isDuoTopRightRailPosture
    ? Math.max(156, Math.ceil(systemOcclusion.topRightRailOcclusionBottom) + 8)
    : 156;
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const subjectColors = useSubjectColors();
  const [synonyms, setSynonyms] = useState<string[]>(currentSynonyms);
  const [newSynonym, setNewSynonym] = useState("");
  const originalSynonymsRef = useRef([...currentSynonyms]);
  const wasVisibleRef = useRef(false);
  const [isSaving, setIsSaving] = useState(false);

  const panelAnimation = useRef(new Animated.Value(0)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const inputRef = useRef<TextInputInstance>(null);

  // Get accent color based on subject type
  const accentColor =
    subjectType === "radical"
      ? subjectColors.radical
      : subjectType === "kanji"
      ? subjectColors.kanji
      : subjectColors.vocabulary;

  useEffect(() => {
    const opening = visible && !wasVisibleRef.current;
    wasVisibleRef.current = visible;
    if (!visible) return;
    const original = originalSynonymsRef.current;
    if (opening) {
      originalSynonymsRef.current = [...currentSynonyms];
      setSynonyms([...currentSynonyms]);
      setNewSynonym("");
    } else if (JSON.stringify(original) !== JSON.stringify(currentSynonyms)) {
      // Progression can finish while this editor is open. Keep the user's draft
      // and explicit removals while revealing any newly loaded synonyms.
      originalSynonymsRef.current = [...currentSynonyms];
      setSynonyms((draft) => mergeMeaningSynonymEdits(currentSynonyms, original, draft));
    }
  }, [visible, currentSynonyms]);

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(panelAnimation, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(panelAnimation, {
          toValue: 0,
          duration: 250,
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 250,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, panelAnimation, backdropOpacity]);

  const animateClose = useCallback(() => {
    Animated.parallel([
      Animated.timing(panelAnimation, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }),
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onClose();
    });
  }, [onClose, panelAnimation, backdropOpacity]);

  const handleAddSynonym = useCallback(() => {
    const trimmed = newSynonym.trim().toLowerCase();
    if (trimmed && !synonyms.includes(trimmed)) {
      setSynonyms((prev) => [...prev, trimmed]);
      setNewSynonym("");
    }
  }, [newSynonym, synonyms]);

  const handleRemoveSynonym = useCallback((synonym: string) => {
    setSynonyms((prev) => prev.filter((s) => s !== synonym));
  }, []);

  const handleSave = useCallback(async () => {
    setIsSaving(true);
    try {
      await onSave(synonyms, originalSynonymsRef.current);
      animateClose();
    } catch (error) {
      console.error("Failed to save synonyms:", error);
    } finally {
      setIsSaving(false);
    }
  }, [synonyms, onSave, animateClose]);

  useEffect(() => {
    if (!visible) {
      setKeyboardHeight(0);
      return;
    }
    const updateKeyboardHeight = (event: {
      endCoordinates?: { height?: number; width?: number; screenX?: number; screenY?: number };
    }) => {
      if (Platform.OS === "ios") {
        const resolved = resolveIosKeyboardFrame(event.endCoordinates, windowWidth, windowHeight);
        if (resolved.kind === "visible") setKeyboardHeight(resolved.height);
        else if (resolved.kind === "hidden" || resolved.kind === "suspicious") setKeyboardHeight(0);
        return;
      }
      setKeyboardHeight(Math.max(0, Math.round(event.endCoordinates?.height ?? 0)));
    };
    const willShow = Platform.OS === "ios" ? Keyboard.addListener("keyboardWillShow", updateKeyboardHeight) : null;
    const didShow = Keyboard.addListener("keyboardDidShow", updateKeyboardHeight);
    const didChange = Keyboard.addListener("keyboardDidChangeFrame", updateKeyboardHeight);
    const willHide = Platform.OS === "ios" ? Keyboard.addListener("keyboardWillHide", () => setKeyboardHeight(0)) : null;
    const didHide = Keyboard.addListener("keyboardDidHide", () => setKeyboardHeight(0));
    return () => {
      willShow?.remove();
      didShow.remove();
      didChange.remove();
      willHide?.remove();
      didHide.remove();
    };
  }, [visible, windowWidth, windowHeight]);

  const panelMaxHeight = Math.max(
    240,
    Math.min(
      Math.round(windowHeight * 0.85),
      isDuoTopRightRailPosture
        ? windowHeight - keyboardHeight - duoTopRightRailTopClearance
        : windowHeight - Math.max(insets.top, 24) - 48,
    ),
  );
  const shouldProtectReclaimedRightRail =
    isDuoTopRightRailPosture &&
    (keyboardHeight > 0 || windowHeight - panelMaxHeight < duoTopRightRailTopClearance);

  const hasChanges =
    JSON.stringify([...synonyms].sort()) !==
    JSON.stringify([...originalSynonymsRef.current].sort());

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={animateClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.keyboardAvoidingView}
        keyboardVerticalOffset={0}
      >
        <TouchableWithoutFeedback onPress={animateClose}>
          <Animated.View
            style={[styles.backdrop, { opacity: backdropOpacity }]}
          />
        </TouchableWithoutFeedback>

        <Animated.View
          style={[
            styles.panel,
            {
              maxHeight: panelMaxHeight,
              transform: [
                {
                  translateY: panelAnimation.interpolate({
                    inputRange: [0, 1],
                    outputRange: [600, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <BlurView
            intensity={90}
            tint={theme.isDark ? "dark" : "light"}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              styles.content,
              {
                paddingLeft: 24 + (isDuoTopRightRailPosture ? 0 : insets.left),
                paddingRight:
                  24 +
                  (isDuoTopRightRailPosture && !shouldProtectReclaimedRightRail
                    ? 0
                    : insets.right),
                paddingBottom: resolveBottomActionPadding(
                  insets.bottom,
                  isDuoTopRightRailPosture ? 20 : 40,
                ),
                backgroundColor: theme.isDark
                  ? "rgba(30,30,30,0.8)"
                  : "rgba(255,255,255,0.8)",
              },
            ]}
          >
            <View style={styles.handle} />

            <View style={styles.header}>
              <Text style={[styles.title, { color: theme.textColor }]}>
                Synonyms
              </Text>
              <TouchableOpacity onPress={animateClose} style={styles.closeButton}>
                <Ionicons
                  name="close-circle"
                  size={30}
                  color={theme.textSecondary}
                />
              </TouchableOpacity>
            </View>

            {/* Input Section */}
            <View style={styles.inputSection}>
              <View
                style={[
                  styles.inputContainer,
                  {
                    backgroundColor: theme.isDark
                      ? "rgba(255,255,255,0.1)"
                      : "rgba(0,0,0,0.05)",
                    borderColor: theme.border,
                  },
                ]}
              >
                <TextInput
                  ref={inputRef}
                  style={[styles.input, { color: theme.textColor }]}
                  placeholder="Enter a synonym..."
                  placeholderTextColor={theme.textSecondary}
                  value={newSynonym}
                  onChangeText={setNewSynonym}
                  onSubmitEditing={handleAddSynonym}
                  returnKeyType="done"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <TouchableOpacity
                  style={[
                    styles.addButton,
                    {
                      backgroundColor: accentColor,
                      opacity: newSynonym.trim() ? 1 : 0.5,
                    },
                  ]}
                  onPress={handleAddSynonym}
                  disabled={!newSynonym.trim()}
                >
                  <Ionicons name="add" size={20} color="white" />
                  <Text style={styles.addButtonText}>Add</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Synonyms List */}
            <View style={styles.synonymsSection}>
              {synonyms.length === 0 ? (
                <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                  No synonyms added yet. Add synonyms to accept them as correct
                  answers during reviews.
                </Text>
              ) : (
                <View style={styles.synonymsContainer}>
                  {synonyms.map((synonym) => (
                    <View
                      key={synonym}
                      style={[
                        styles.synonymChip,
                        {
                          backgroundColor: theme.isDark
                            ? "rgba(255,255,255,0.1)"
                            : "rgba(0,0,0,0.05)",
                        },
                      ]}
                    >
                      <Text
                        style={[styles.synonymText, { color: theme.textColor }]}
                      >
                        {synonym}
                      </Text>
                      <TouchableOpacity
                        onPress={() => handleRemoveSynonym(synonym)}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      >
                        <Ionicons
                          name="close"
                          size={18}
                          color={theme.textSecondary}
                        />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
            </View>

            {/* Footer */}
            <View style={styles.footer}>
              <TouchableOpacity
                style={[
                  styles.button,
                  styles.cancelButton,
                  { borderColor: theme.border },
                ]}
                onPress={animateClose}
                activeOpacity={0.7}
                disabled={isSaving}
              >
                <Text style={[styles.buttonText, { color: theme.textSecondary }]}>
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.button,
                  styles.saveButton,
                  {
                    backgroundColor: accentColor,
                    opacity: hasChanges && !isSaving ? 1 : 0.5,
                  },
                ]}
                onPress={handleSave}
                activeOpacity={0.7}
                disabled={!hasChanges || isSaving}
              >
                {isSaving ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <Text style={[styles.buttonText, { color: "white" }]}>
                    Save
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  keyboardAvoidingView: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
  },
  panel: {
    borderTopLeftRadius: 36,
    borderTopRightRadius: 36,
    overflow: "hidden",
    maxHeight: "85%",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -10 },
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 20,
  },
  content: {
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 40,
  },
  handle: {
    width: 40,
    height: 5,
    backgroundColor: "rgba(150, 150, 150, 0.3)",
    borderRadius: 3,
    alignSelf: "center",
    marginBottom: 24,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 24,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
  },
  closeButton: {
    padding: 4,
  },
  inputSection: {
    marginBottom: 24,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
  },
  input: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 8,
  },
  addButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    gap: 4,
  },
  addButtonText: {
    color: "white",
    fontWeight: "600",
    fontSize: 15,
  },
  synonymsSection: {
    minHeight: 100,
    marginBottom: 24,
  },
  emptyText: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    paddingVertical: 20,
  },
  synonymsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    minWidth: 0,
    maxWidth: "100%",
    gap: 10,
  },
  synonymChip: {
    flexDirection: "row",
    alignItems: "center",
    minWidth: 0,
    maxWidth: "100%",
    flexShrink: 1,
    paddingVertical: 8,
    paddingLeft: 14,
    paddingRight: 10,
    borderRadius: 20,
    gap: 8,
  },
  synonymText: {
    minWidth: 0,
    flexShrink: 1,
    fontSize: 15,
    fontWeight: "500",
  },
  footer: {
    flexDirection: "row",
    gap: 16,
    marginTop: 8,
  },
  button: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelButton: {
    backgroundColor: "transparent",
    borderWidth: 1,
  },
  saveButton: {},
  buttonText: {
    fontSize: 16,
    fontWeight: "700",
  },
});
