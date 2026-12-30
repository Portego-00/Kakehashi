import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { MenuView } from "@expo/ui/community/menu";
import React, { useMemo, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useMMKVObject } from "react-native-mmkv";
import {
  getCategoryColor,
  getCategoryDisplayName,
  type ImmersionKitSentence,
} from "../services/immersionKitService";
import { permanentStorage } from "../utils/permanentStorage";
import { selectionAsync } from "../utils/haptics";
import { useSubjectColors, withAlpha } from "../utils/subjectColors";
import { useTheme } from "../utils/theme";

export function usePinnedMediaSentence(
  userId: string | undefined,
  subjectId: number,
  results: ImmersionKitSentence[],
  playingId: string | null,
  stopPlayback: () => void,
) {
  // Save the example, including its media URLs, since the next search may
  // return different scenes. Prefer fresh URLs when the same scene returns.
  const [pin, setPin] = useMMKVObject<ImmersionKitSentence>(
    `anime-example:${userId}:${subjectId}`,
    permanentStorage,
  );
  const sentences = useMemo(() => {
    if (!pin) return results;
    const match = results.find(item => item.id === pin.id);
    return [match ?? pin, ...results.filter(item => item.id !== pin.id)];
  }, [pin, results]);
  function changePin(next: ImmersionKitSentence | undefined) {
    // A saved scene can be the only copy of an active player's stop button.
    if (pin && playingId === pin.id && !results.some(item => item.id === pin.id)) {
      stopPlayback();
    }
    setPin(next);
    void selectionAsync().catch(() => {});
    AccessibilityInfo.announceForAccessibility(next ? "Example pinned to the top" : "Example unpinned");
  }
  return { sentences, pinnedId: pin?.id, setPin: userId ? changePin : undefined };
}

interface MediaSentenceCardProps {
  variant: "details" | "lesson";
  sentence: ImmersionKitSentence;
  pinned: boolean;
  onPinChange?: (sentence: ImmersionKitSentence | undefined) => void;
  playing: boolean;
  loading: boolean;
  onPlay: () => void;
  style: StyleProp<ViewStyle>;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

export function MediaSentenceCard({
  variant, sentence, pinned, onPinChange, playing, loading, onPlay, style, headerAction, children,
}: MediaSentenceCardProps) {
  const { theme } = useTheme();
  const { vocabulary: accent } = useSubjectColors();
  const title = sentence.title?.replace(/_/g, " ") || "ImmersionKit";
  const details = variant === "details";

  const [width, setWidth] = useState<number>();
  const backgroundColor = StyleSheet.flatten(style)?.backgroundColor ?? theme.cardBackground;
  const action = pinned ? "unpin" : "pin";
  const label = pinned ? "Unpin example" : "Pin example";
  const togglePin = () => onPinChange?.(pinned ? undefined : sentence);

  const content = (
    <View style={[styles.preview, { width, backgroundColor }]}>
      <View style={[styles.row, details && styles.detailsRow]}>
        <View style={[styles.source, details ? styles.detailsSource : styles.lessonSource]}>
          {pinned && (
            <MaterialCommunityIcons
              name="pin"
              size={17}
              color={accent}
              style={details && styles.detailsSpacing}
            />
          )}
          <View
            style={[
              styles.badge,
              details && styles.detailsSpacing,
              { backgroundColor: getCategoryColor(sentence.category || "anime") },
            ]}
          >
            <Text style={[styles.badgeText, details && styles.detailsBadgeText]}>
              {getCategoryDisplayName(sentence.category || "")}
            </Text>
          </View>
          {sentence.title && (
            <Text
              style={[styles.title, details && styles.detailsTitle, { color: theme.textSecondary }]}
              numberOfLines={1}
              accessibilityLabel={pinned ? `Pinned example from ${title}` : title}
              accessibilityActions={onPinChange ? [{ name: action, label }] : undefined}
              onAccessibilityAction={({ nativeEvent }) => {
                if (nativeEvent.actionName === action) togglePin();
              }}
            >
              {title}
            </Text>
          )}
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`${playing ? "Stop" : "Play"} example from ${title}`}
          accessibilityState={{ busy: loading, disabled: loading || !sentence.audio }}
          style={[
            styles.play,
            { backgroundColor: playing || loading ? accent : withAlpha(accent, 0.1) },
            !sentence.audio && { backgroundColor: withAlpha(accent, 0.35) },
          ]}
          hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
          onPress={onPlay}
          disabled={loading || !sentence.audio}
        >
          {loading ? <ActivityIndicator size={16} color="#fff" /> : (
            <Ionicons
              name={playing ? "stop" : sentence.audio ? "play" : "volume-mute"}
              color={playing || !sentence.audio ? "#fff" : accent}
              size={16}
            />
          )}
        </TouchableOpacity>
        {headerAction}
      </View>
      {children}
    </View>
  );

  // MenuView measures its trigger by content on both platforms. Give the
  // trigger the available width so the Japanese text wraps inside the card.
  return (
    <View style={style}>
      <View style={styles.trigger} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
        {onPinChange ? (
          <MenuView
            testID={`media-menu-${sentence.id}`}
            shouldOpenOnLongPress
            colorScheme={theme.isDark ? "dark" : "light"}
            actions={[{ id: action, title: label, image: pinned ? "pin.slash" : "pin" }]}
            onPressAction={({ nativeEvent }) => {
              if (nativeEvent.event === action) togglePin();
            }}
          >
            {content}
          </MenuView>
        ) : content}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Give the native preview breathing room without making the list rows taller.
  trigger: { marginHorizontal: -10, marginVertical: -8 },
  preview: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  detailsRow: { alignItems: "flex-start" },
  source: { flexDirection: "row", alignItems: "center", flex: 1 },
  detailsSource: { flexWrap: "wrap", marginRight: 8 },
  lessonSource: { gap: 8 },
  detailsSpacing: { marginRight: 8, marginBottom: 4 },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4 },
  badgeText: { color: "white", fontSize: 10, fontWeight: "bold", textTransform: "uppercase" },
  detailsBadgeText: { fontSize: 11 },
  title: { flex: 1, fontSize: 12 },
  detailsTitle: { fontSize: 13, fontWeight: "500", textTransform: "capitalize", marginBottom: 4 },
  play: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
});
