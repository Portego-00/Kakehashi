import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, router } from "expo-router";
import {
  useAudioPlayer,
  useAudioPlayerStatus,
  setAudioModeAsync,
} from "expo-audio";
import React, {
  useEffect,
  useState,
  useCallback,
  useRef,
  useContext,
  type ReactNode,
} from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  ScrollView,
  Keyboard,
  AppState,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../../utils/theme";

export type Panel =
  | "home"
  | "episode"
  | "word"
  | "scenes"
  | "grammar"
  | "practice"
  | "kanji"
  | "library"
  | "shelf"
  | "credits"
  | "ranks";
export function go(panel: Panel, q = "", kind = "") {
  router.push({ pathname: "/immersion", params: { panel, q, kind } });
}
export function back() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}
export function visit(url: string) {
  Linking.openURL(url).catch(() =>
    Alert.alert("Couldn’t open this page", "Check your browser and try again."),
  );
}
export function useColors() {
  const { theme } = useTheme();
  return {
    ...theme,
    ink: theme.isDark ? "#A8B9FF" : "#3852B4",
    wash: theme.isDark ? "#252F4A" : "#EAF0FF",
    good: theme.isDark ? "#81E1BD" : "#117457",
    goodBg: theme.isDark ? "#133C34" : "#DFF6EA",
    muted: theme.isDark ? "#AAAAB4" : "#616672",
  };
}
export type Icon = keyof typeof Ionicons.glyphMap;
export const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  wrap: {
    flexDirection: "row",
    gap: 9,
    flexWrap: "wrap",
    alignItems: "center",
  },
  heading: { fontSize: 23, fontWeight: "700", letterSpacing: -0.6 },
  body: { fontSize: 16, lineHeight: 24 },
  sub: { fontSize: 14, lineHeight: 20 },
  strong: { fontWeight: "600", fontSize: 17 },
  big: { fontSize: 31, fontWeight: "600", letterSpacing: -0.5 },
  card: {
    borderRadius: 20,
    padding: 17,
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  group: {
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
  },
  touch: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    minWidth: 44,
  },
  center: { textAlign: "center" },
  stack: { gap: 14 },
  pressed: { opacity: 0.62 },
});
const s = styles;
type AudioControl = {
  uri: string;
  toggle: (url: string) => void;
  playing: boolean;
  loading: boolean;
};
const Audio = React.createContext<AudioControl | null>(null);
function AudioScope({ children }: { children: ReactNode }) {
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const [uri, setUri] = useState("");
  const token = useRef(0);
  const stop = useCallback(() => {
    token.current++;
    player.pause();
    setUri("");
  }, [player]);
  useFocusEffect(
    useCallback(() => {
      const sub = AppState.addEventListener("change", (state) => {
        if (state !== "active") stop();
      });
      return () => {
        sub.remove();
        stop();
      };
    }, [stop]),
  );
  useEffect(() => {
    const subscription = player.addListener("playbackStatusUpdate", (event) => {
      if (event.didJustFinish) setUri("");
    });
    return () => subscription.remove();
  }, [player]);
  useEffect(() => {
    if (!uri || status.playing) return;
    const t = setTimeout(() => {
      stop();
      Alert.alert(
        "Recording unavailable",
        "Try another recording or check your connection.",
      );
    }, 12000);
    return () => clearTimeout(t);
  }, [uri, status.playing, stop]);
  async function toggle(url: string) {
    stop();
    if (uri === url) return;
    const req = token.current;
    setUri(url);
    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: false,
      });
      if (req !== token.current) return;
      player.replace(url);
      player.play();
    } catch {
      if (req === token.current) {
        stop();
        Alert.alert("Audio unavailable");
      }
    }
  }
  return (
    <Audio.Provider
      value={{
        uri,
        toggle,
        playing: status.playing,
        loading: !!uri && !status.playing,
      }}
    >
      {children}
    </Audio.Provider>
  );
}
export function Play({ url, label }: { url: string; label: string }) {
  const audio = useContext(Audio);
  const c = useColors();
  const active = audio?.uri === url;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={(active ? "Stop " : "Play ") + label}
      onPress={() => audio?.toggle(url)}
      style={[s.touch, { backgroundColor: c.wash, borderRadius: 24 }]}
    >
      {active && audio?.loading ? (
        <ActivityIndicator color={c.ink} />
      ) : (
        <Ionicons
          name={active ? "stop" : "volume-high"}
          color={c.ink}
          size={21}
        />
      )}
    </Pressable>
  );
}
export function Screen({
  title,
  children,
  scrollKey,
}: {
  title: string;
  children: ReactNode;
  scrollKey?: string;
}) {
  const c = useColors(),
    inset = useSafeAreaInsets();
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    ref.current?.scrollTo({ y: 0, animated: false });
  }, [scrollKey]);
  return (
    <View
      style={[
        s.flex,
        {
          paddingTop: inset.top,
          backgroundColor: c.backgroundColor,
          paddingLeft: inset.left,
          paddingRight: inset.right,
        },
      ]}
    >
      <View
        style={[
          s.row,
          {
            height: 56,
            paddingHorizontal: 8,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderColor: c.border,
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={back}
          style={s.touch}
        >
          <Ionicons name="chevron-back" size={27} color={c.textColor} />
        </Pressable>
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[s.flex, s.strong, s.center, { color: c.textColor }]}
        >
          {title}
        </Text>
        {title === "Sources" ? (
          <View style={s.touch} />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sources and licenses"
            style={s.touch}
            onPress={() => go("credits")}
          >
            <Ionicons
              name="information-circle-outline"
              color={c.textColor}
              size={24}
            />
          </Pressable>
        )}
      </View>
      <ScrollView
        ref={ref}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{
          width: "100%",
          maxWidth: 690,
          alignSelf: "center",
          paddingHorizontal: 18,
          paddingTop: 18,
          paddingBottom: Math.max(inset.bottom, 22) + 24,
          gap: 14,
        }}
      >
        {children}
      </ScrollView>
    </View>
  );
}
export function WithAudio({ children }: { children: ReactNode }) {
  return <AudioScope>{children}</AudioScope>;
}
export function Caption({ children }: { children: ReactNode }) {
  const c = useColors();
  return <Text style={[s.sub, { color: c.muted }]}>{children}</Text>;
}
export function Heading({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <Text
      accessibilityRole="header"
      style={[s.strong, { color: c.textColor, marginTop: 7, marginLeft: 3 }]}
    >
      {children}
    </Text>
  );
}
export function Card({
  children,
  tint = false,
}: {
  children: ReactNode;
  tint?: boolean;
}) {
  const c = useColors();
  return (
    <View
      style={[
        s.card,
        {
          backgroundColor: tint ? c.wash : c.cardBackground,
          borderColor: tint ? c.wash : c.border,
        },
      ]}
    >
      {children}
    </View>
  );
}
export function Group({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <View
      style={[
        s.group,
        { backgroundColor: c.cardBackground, borderColor: c.border },
      ]}
    >
      {children}
    </View>
  );
}
export function Row({
  title,
  detail,
  icon,
  onPress,
  external = false,
  accent,
  mark,
}: {
  title: string;
  detail?: string;
  icon?: Icon;
  mark?: string;
  onPress: () => void;
  external?: boolean;
  accent?: string;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole={external ? "link" : "button"}
      onPress={onPress}
      style={({ pressed }) => [
        s.row,
        {
          paddingVertical: 14,
          paddingHorizontal: 15,
          gap: 13,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderColor: c.border,
        },
        pressed && s.pressed,
      ]}
    >
      {(icon || mark) && (
        <View
          style={{
            width: 40,
            height: 40,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 13,
            backgroundColor: accent
              ? accent + (c.isDark ? "32" : "16")
              : c.wash,
          }}
        >
          {icon ? (
            <Ionicons
              name={icon}
              size={22}
              color={c.isDark ? c.ink : accent || c.ink}
            />
          ) : (
            <Text
              style={[s.heading, { color: c.isDark ? c.ink : accent || c.ink }]}
            >
              {mark}
            </Text>
          )}
        </View>
      )}
      <View style={[s.flex, { gap: 3 }]}>
        <Text style={[s.strong, { color: c.textColor, fontSize: 16 }]}>
          {title}
        </Text>
        {detail ? <Caption>{detail}</Caption> : null}
      </View>
      <Ionicons
        name={external ? "arrow-up-outline" : "chevron-forward"}
        color={c.muted}
        size={17}
        style={external ? { transform: [{ rotate: "45deg" }] } : undefined}
      />
    </Pressable>
  );
}
export function Action({
  children,
  onPress,
  outline = false,
  icon,
  disabled = false,
}: {
  children: string;
  onPress: () => void;
  outline?: boolean;
  icon?: Icon;
  disabled?: boolean;
}) {
  const c = useColors();
  const color = outline ? c.ink : "#fff";
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        s.touch,
        s.row,
        {
          backgroundColor: outline ? c.wash : "#3955BD",
          borderRadius: 15,
          paddingHorizontal: 16,
          paddingVertical: 13,
          opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
        },
      ]}
      onPress={onPress}
    >
      {icon && <Ionicons name={icon} size={20} color={color} />}
      <Text
        style={[s.strong, s.center, { fontSize: 16, flexShrink: 1, color }]}
      >
        {children}
      </Text>
    </Pressable>
  );
}
export function Chip({
  children,
  onPress,
  active = false,
}: {
  children: ReactNode;
  onPress: () => void;
  active?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [
        s.touch,
        {
          paddingVertical: 8,
          paddingHorizontal: 15,
          borderRadius: 22,
          backgroundColor: active ? "#3955BD" : c.cardBackground,
          borderWidth: 1,
          borderColor: active ? "#3955BD" : c.border,
        },
        pressed && s.pressed,
      ]}
      onPress={onPress}
    >
      <Text
        style={{
          fontWeight: "600",
          fontSize: 15,
          color: active ? "white" : c.textColor,
        }}
      >
        {children}
      </Text>
    </Pressable>
  );
}
export function Search(props: React.ComponentProps<typeof SearchField>) {
  return <SearchField key={props.value} {...props} />;
}
function SearchField({
  value,
  placeholder,
  submit,
}: {
  value: string;
  placeholder: string;
  submit: (q: string) => void;
}) {
  const c = useColors();
  const [draft, setDraft] = useState(value);
  function search() {
    if (draft.trim()) {
      Keyboard.dismiss();
      submit(draft.trim());
    }
  }
  return (
    <View
      style={[
        s.row,
        {
          backgroundColor: c.cardBackground,
          borderRadius: 15,
          paddingLeft: 14,
          paddingRight: 4,
          borderColor: c.border,
          borderWidth: 1,
        },
      ]}
    >
      <Ionicons name="search" color={c.muted} size={21} />
      <TextInput
        style={[s.flex, { fontSize: 17, color: c.textColor, minHeight: 50 }]}
        maxLength={70}
        autoCorrect={false}
        autoCapitalize="none"
        accessibilityLabel={placeholder}
        placeholder={placeholder}
        placeholderTextColor={c.muted}
        returnKeyType="search"
        clearButtonMode="while-editing"
        value={draft}
        onChangeText={setDraft}
        onSubmitEditing={search}
      />
      <Pressable
        accessibilityLabel="Search"
        disabled={!draft.trim()}
        accessibilityRole="button"
        onPress={search}
        style={s.touch}
      >
        <Ionicons
          name="arrow-forward-circle"
          size={33}
          color={draft.trim() ? c.ink : c.muted}
        />
      </Pressable>
    </View>
  );
}
export function useLoad<T>(
  load: (signal: AbortSignal) => Promise<T>,
  key: string,
  enabled = true,
) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{
    key: string;
    value?: T;
    error?: string;
  }>();
  const requestKey = key + "#" + attempt;
  const latest = useRef(load);
  useEffect(() => {
    latest.current = load;
  }, [load]);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
      setState({
        key: requestKey,
        error: "This took too long. Check your connection and try again.",
      });
    }, 18000);
    latest
      .current(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setState({ key: requestKey, value });
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setState({
            key: requestKey,
            error:
              e instanceof Error &&
              /^(The provider|This series|No word list|No readable|Choose|This file)/.test(
                e.message,
              )
                ? e.message
                : "Couldn’t load this right now. Please try again.",
          });
      })
      .finally(() => clearTimeout(timer));
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [requestKey, enabled]);
  const current = enabled && state?.key === requestKey ? state : undefined;
  const status =
    !enabled || current?.value !== undefined ? null : current?.error ? (
      <Card>
        <Caption>{current.error}</Caption>
        <Action outline onPress={() => setAttempt((a) => a + 1)}>
          Try again
        </Action>
      </Card>
    ) : (
      <ActivityIndicator accessibilityLabel="Loading" style={{ margin: 22 }} />
    );
  return { data: current?.value, status };
}
