import Slider from "@react-native-community/slider";
import * as Speech from "expo-speech";
import React, { useEffect, useRef, useState } from "react";
import { AppState, Platform, Text, TouchableOpacity, View } from "react-native";
import { azureSpeechService } from "../../../utils/azureSpeech";
import { useSettingsStore } from "../../../utils/store";
import { useTheme } from "../../../utils/theme";

const sample = "今日はいい天気ですね。散歩に行きましょう。";

export function ListeningVoiceSettings() {
  const { theme } = useTheme();
  const voice = useSettingsStore((s) => s.jlptSystemVoice);
  const setVoice = useSettingsStore((s) => s.setJlptSystemVoice);
  const pause = useSettingsStore((s) => s.jlptSentencePauseMs);
  const setPause = useSettingsStore((s) => s.setJlptSentencePauseMs);
  const [voices, setVoices] = useState<Speech.Voice[] | null>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const preview = useRef(false);

  useEffect(() => {
    if (Platform.OS !== "ios") return;
    let active = true;
    const reload = async () => {
      const installed = await Speech.getAvailableVoicesAsync().catch(() => []);
      if (active) setVoices(installed.filter((v) => v.language.startsWith("ja")));
    };
    void reload();
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") void reload();
    });
    return () => {
      active = false;
      listener.remove();
    };
  }, []);
  useEffect(
    () => () => {
      if (preview.current) void azureSpeechService.stop();
    },
    [],
  );

  const selected = voices?.find((v) => v.identifier === voice);
  const finish = () => {
    preview.current = false;
    setPlaying(false);
  };
  const play = () => {
    if (preview.current) {
      finish();
      void azureSpeechService.stop();
      return;
    }
    preview.current = true;
    setPlaying(true);
    setFailed(false);
    void azureSpeechService.speak(
      sample,
      undefined,
      finish,
      () => {
        finish();
        setFailed(true);
      },
      { systemVoice: selected?.identifier, sentencePauseMs: pause },
    );
  };

  return (
    <View
      style={{
        padding: 16,
        gap: 12,
        backgroundColor: theme.cardBackground,
        borderColor: theme.border,
        borderWidth: 1,
        borderRadius: 12,
      }}
    >
      {Platform.OS === "ios" && (
        <>
          <Text style={{ color: theme.textColor, fontSize: 17, fontWeight: "600" }}>
            Japanese voice
          </Text>
          <Text style={{ color: theme.textSecondary, lineHeight: 21 }}>
            To download an enhanced voice, open Settings → Accessibility → Read &amp; Speak (or
            Spoken Content) → Voices → Japanese. Return here to choose it.
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {[undefined, ...(voices ?? [])].map((v) => {
              const checked = v === selected;
              return (
                <TouchableOpacity
                  key={v?.identifier ?? "automatic"}
                  accessibilityRole="radio"
                  accessibilityState={{ checked }}
                  onPress={() => setVoice(v?.identifier ?? null)}
                  style={{
                    borderColor: checked ? theme.primary : theme.border,
                    borderWidth: 1,
                    borderRadius: 15,
                    padding: 12,
                  }}
                >
                  <Text style={{ color: checked ? theme.primary : theme.textColor }}>
                    {v
                      ? v.name + (v.quality === "Enhanced" ? " · Enhanced" : "")
                      : "Automatic"}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {voices && voice && !selected && (
            <Text style={{ color: theme.textSecondary }}>
              Saved voice unavailable. Using Automatic.
            </Text>
          )}
        </>
      )}
      <Text style={{ color: theme.textColor, fontWeight: "600" }}>
        Extra pause between sentences · {pause ? `${pause / 1000}s` : "Off"}
      </Text>
      <Slider
        minimumValue={0}
        maximumValue={3000}
        step={500}
        value={pause}
        accessibilityLabel="Extra pause between sentences in milliseconds"
        minimumTrackTintColor={theme.primary}
        onValueChange={setPause}
      />
      <Text style={{ color: theme.textColor, fontSize: 16 }}>{sample}</Text>
      <TouchableOpacity
        accessibilityRole="button"
        onPress={play}
        style={{
          backgroundColor: theme.primary,
          borderRadius: 14,
          padding: 14,
          alignItems: "center",
        }}
      >
        <Text style={{ color: "white", fontWeight: "600" }}>
          {playing ? "Stop preview" : "Test voice"}
        </Text>
      </TouchableOpacity>
      {failed && (
        <Text style={{ color: theme.textSecondary }}>
          Could not play the sample. Try another voice.
        </Text>
      )}
    </View>
  );
}
