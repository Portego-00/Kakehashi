import * as Speech from "expo-speech";
import { nativeJapaneseSpeechLanguage, prepareNativeSpeech } from "./prepareNativeSpeech";

let mostRecentSpeechRequest = 0;

/**
 * Speaks a kanji reading with the device's Japanese text-to-speech voice.
 * A new tap replaces a pending request instead of queuing another reading.
 */
export async function speakKanjiReading(reading: string): Promise<void> {
  const requestId = ++mostRecentSpeechRequest;

  try {
    await Speech.stop();
    if (requestId !== mostRecentSpeechRequest) {
      return;
    }

    await prepareNativeSpeech();
    if (requestId !== mostRecentSpeechRequest) {
      return;
    }

    Speech.speak(reading, {
      language: nativeJapaneseSpeechLanguage(),
      pitch: 1,
      rate: 0.8,
    });
  } catch (error) {
    if (requestId === mostRecentSpeechRequest) {
      console.warn("Failed to play kanji pronunciation:", error);
    }
  }
}
