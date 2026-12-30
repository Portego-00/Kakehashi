import fetchMock from "jest-fetch-mock";
import * as Speech from "expo-speech";
import { setAudioModeAsync, setIsAudioActiveAsync } from "expo-audio";
import { Platform } from "react-native";
import { waitFor } from "@testing-library/react-native";

import { Audio } from "../expoAvCompat";
import { AzureSpeechService } from "../azureSpeech";
import { speakKanjiReading } from "../kanjiPronunciationSpeech";
import { azureSpeechKeyService } from "../../services/azureSpeechKeyService";

jest.mock("expo-audio", () => ({
  createAudioPlayer: jest.fn(),
  setAudioModeAsync: jest.fn(),
  setIsAudioActiveAsync: jest.fn(),
}));

jest.mock("expo-speech", () => ({
  maxSpeechInputLength: 4000,
  getAvailableVoicesAsync: jest.fn(async () => []),
  speak: jest.fn(),
  stop: jest.fn(() => Promise.resolve()),
}));

jest.mock("../../modules/AudioSessionManager", () => ({
  __esModule: true,
  default: { overrideSpeaker: jest.fn(() => Promise.resolve()) },
}));

jest.mock("../../services/azureSpeechKeyService", () => ({
  azureSpeechKeyService: {
    refreshActiveKeyFromServer: jest.fn(),
    rotateAfterKeyFailure: jest.fn(),
    getActiveKey: jest.fn(() => Promise.resolve({
      subscriptionKey: "speech-key",
      region: "test-region",
      keyId: "primary",
      version: 1,
    })),
  },
}));

describe("native speech audio-session integration", () => {
  const originalPlatform = Platform.OS;
  let session: { playsInSilentMode: boolean; active: boolean };
  let sessionsAtSpeechStart: typeof session[];

  beforeEach(() => {
    jest.clearAllMocks();
    fetchMock.resetMocks();
    Platform.OS = "ios";
    session = { playsInSilentMode: false, active: false };
    sessionsAtSpeechStart = [];
    jest.spyOn(console, "log").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});

    // Match expo-audio's iOS contract: configuring a category does not activate
    // AVAudioSession. expo-speech uses that session without preparing it.
    jest.mocked(setAudioModeAsync).mockImplementation(async (mode) => {
      session.playsInSilentMode = mode.playsInSilentMode ?? false;
    });
    jest.mocked(setIsAudioActiveAsync).mockImplementation(async (active) => {
      session.active = active;
    });
    jest.mocked(Speech.speak).mockImplementation((_text, options) => {
      sessionsAtSpeechStart.push({ ...session });
      options?.onDone?.();
    });
  });

  afterEach(() => {
    Platform.OS = originalPlatform;
    jest.restoreAllMocks();
  });

  it("uses an installed enhanced Japanese voice after Azure fails on iOS", async () => {
    fetchMock.mockResponseOnce("Unavailable", { status: 503 });
    jest.mocked(Speech.getAvailableVoicesAsync).mockResolvedValueOnce([
      { identifier: "english", name: "English", language: "en-US", quality: "Enhanced" },
      { identifier: "standard", name: "Kyoko", language: "ja-JP", quality: "Default" },
      { identifier: "enhanced", name: "Kyoko", language: "ja-JP", quality: "Enhanced" },
    ] as Speech.Voice[]);
    await new AzureSpeechService().speak("猫がいます。");
    expect(Speech.speak).toHaveBeenCalledWith("猫がいます。", expect.objectContaining({
      voice: "enhanced", language: "ja-JP",
    }));
  });

  it("uses the system default if iOS voice enumeration fails", async () => {
    fetchMock.mockResponseOnce("Unavailable", { status: 503 });
    jest.mocked(Speech.getAvailableVoicesAsync).mockRejectedValueOnce(new Error("Unavailable"));
    await new AzureSpeechService().speak("猫がいます。");
    expect(Speech.speak).toHaveBeenCalledWith("猫がいます。", expect.objectContaining({
      voice: undefined, language: "ja-JP",
    }));
  });

  it("honors a chosen Japanese JLPT voice even when an enhanced voice is available", async () => {
    jest.mocked(Speech.getAvailableVoicesAsync).mockResolvedValueOnce([
      { identifier: "enhanced", name: "Kyoko", language: "ja-JP", quality: "Enhanced" },
      { identifier: "chosen", name: "Otoya", language: "ja-JP", quality: "Default" },
    ] as Speech.Voice[]);
    await new AzureSpeechService().speak("学校です。", undefined, undefined, undefined, { systemVoice: "chosen" });
    expect(Speech.speak).toHaveBeenCalledWith("学校です。", expect.objectContaining({ voice: "chosen" }));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  const replacement = { subscriptionKey: "replacement", region: "new-region", keyId: "standby", version: 2 };
  function withMockPlayer() {
    const service = new AzureSpeechService();
    jest.spyOn(service as any, "playAudio").mockResolvedValue(undefined);
    return service;
  }

  it("plays a cached JLPT clip at the requested rate without a speech request", async () => {
    const service = withMockPlayer();
    const onEnd = jest.fn();
    await service.speak("学校です。", undefined, onEnd, undefined, {
      resolveRecording: async () => "file:///recording.mp3", speedMultiplier: 0.82,
    });
    expect((service as any).playAudio).toHaveBeenCalledWith("file:///recording.mp3", expect.any(Number), expect.anything(), 0.82, undefined);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(azureSpeechKeyService.getActiveKey).not.toHaveBeenCalled();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it.each(["missing", "offline", "corrupt", "pause"])("continues to Azure for %s recordings within the same play", async reason => {
    const service = withMockPlayer();
    const resolveRecording = jest.fn(async () => {
      if (reason === "offline") throw new Error("offline");
      return reason === "missing" ? null : "file:///clip.mp3";
    });
    if (reason === "corrupt") (service as any).playAudio.mockRejectedValueOnce(new Error("corrupt file"));
    fetchMock.mockResponses("token", "mp3");
    const start = jest.fn(), end = jest.fn(), error = jest.fn();
    await service.speak("学校です。", start, end, error, {
      resolveRecording, sentencePauseMs: reason === "pause" ? 1500 : 0,
    });
    expect(resolveRecording).toHaveBeenCalledTimes(reason === "pause" ? 0 : 1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(start).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
  });

  it("uses the system default when both network sources and the enhanced voice fail", async () => {
    fetchMock.mockResponseOnce("unavailable", { status: 503 });
    jest.mocked(Speech.getAvailableVoicesAsync).mockResolvedValueOnce([
      { language: "ja-JP", identifier: "enhanced", quality: "Enhanced" },
    ] as Speech.Voice[]);
    jest.mocked(Speech.speak).mockImplementationOnce((_text, options) => options?.onError?.(new Error("voice")));
    const end = jest.fn(), error = jest.fn();
    await new AzureSpeechService().speak("学校です。", undefined, end, error, {
      resolveRecording: async () => { throw new Error("offline"); },
    });
    expect(Speech.speak).toHaveBeenCalledTimes(2);
    expect(Speech.speak).toHaveBeenLastCalledWith("学校です。", expect.objectContaining({ voice: undefined }));
    expect(end).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
  });

  it("does not speak a late recording after leaving the question", async () => {
    const service = withMockPlayer();
    let finish!: (uri: string) => void;
    const resolveRecording = jest.fn(() => new Promise<string>(resolve => { finish = resolve; }));
    const play = service.speak("学校です。", undefined, undefined, undefined, { resolveRecording });
    await waitFor(() => expect(resolveRecording).toHaveBeenCalled());
    await service.stop();
    finish("file:///old.mp3");
    await play;
    expect((service as any).playAudio).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(Speech.speak).not.toHaveBeenCalled();
  });

  it.each(["ios", "android"] as const)("recovers a stale key on %s without rotating the new active key", async os => {
    Platform.OS = os;
    const service = withMockPlayer();
    jest.mocked(azureSpeechKeyService.refreshActiveKeyFromServer).mockResolvedValueOnce(replacement);
    fetchMock.mockResponses(["Rejected", { status: 401 }], "fresh-token", "audio");
    const onStart = jest.fn();
    const onEnd = jest.fn();
    await service.speak("学校です。", onStart, onEnd);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1][0]).toContain("new-region.api.cognitive.microsoft.com");
    expect(fetchMock.mock.calls[1][1]?.headers).toMatchObject({ "Ocp-Apim-Subscription-Key": "replacement" });
    expect(fetchMock.mock.calls[2][0]).toContain("new-region.tts.speech.microsoft.com");
    expect(azureSpeechKeyService.rotateAfterKeyFailure).not.toHaveBeenCalled();
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(Speech.speak).not.toHaveBeenCalled();
  });

  it("tracks background key updates between prompts", async () => {
    const service = withMockPlayer();
    await service.initialize();
    jest.mocked(azureSpeechKeyService.getActiveKey).mockResolvedValueOnce(replacement);
    fetchMock.mockResponses("fresh-token", "audio");
    await service.speak("学校です。");
    expect(fetchMock.mock.calls[0][0]).toContain("new-region.api.cognitive.microsoft.com");
  });

  it("reissues an expired bearer token without switching subscription keys", async () => {
    const service = withMockPlayer();
    const active = await azureSpeechKeyService.getActiveKey();
    jest.mocked(azureSpeechKeyService.refreshActiveKeyFromServer).mockResolvedValueOnce(active);
    fetchMock.mockResponses("expired", ["Denied", { status: 401 }], "fresh", "audio");
    await service.speak("学校です。");
    expect(fetchMock.mock.calls[3][1]?.headers).toMatchObject({ Authorization: "Bearer fresh" });
    expect(azureSpeechKeyService.rotateAfterKeyFailure).not.toHaveBeenCalled();
    expect(Speech.speak).not.toHaveBeenCalled();
  });

  it("uses native speech without retrying a rejected key when no standby is enabled", async () => {
    const service = withMockPlayer();
    const active = await azureSpeechKeyService.getActiveKey();
    jest.mocked(azureSpeechKeyService.refreshActiveKeyFromServer).mockResolvedValueOnce(active);
    jest.mocked(azureSpeechKeyService.rotateAfterKeyFailure).mockResolvedValueOnce({ rotated: false, key: active });
    fetchMock.mockResponses(["Denied", { status: 401 }]);
    await service.speak("学校です。");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(Speech.speak).toHaveBeenCalledTimes(1);
  });

  it("does not rotate keys or start speech after stopping during a key refresh", async () => {
    const service = withMockPlayer();
    const active = await azureSpeechKeyService.getActiveKey();
    let finishRefresh!: () => void;
    jest.mocked(azureSpeechKeyService.refreshActiveKeyFromServer).mockImplementationOnce(
      () => new Promise(resolve => { finishRefresh = () => resolve(active); })
    );
    fetchMock.mockResponses(["Denied", { status: 401 }]);
    const onEnd = jest.fn();
    const pending = service.speak("学校です。", undefined, onEnd);
    await waitFor(() => expect(finishRefresh).toBeDefined());
    await service.stop();
    finishRefresh();
    await pending;
    expect(azureSpeechKeyService.rotateAfterKeyFailure).not.toHaveBeenCalled();
    expect(Speech.speak).not.toHaveBeenCalled();
    expect(onEnd).not.toHaveBeenCalled();
  });

  it.each([401, 429])("fails over once on %i and falls back to Japanese on Android if the retry fails", async status => {
    Platform.OS = "android";
    const service = withMockPlayer();
    const active = await azureSpeechKeyService.getActiveKey();
    if (status === 401) jest.mocked(azureSpeechKeyService.refreshActiveKeyFromServer).mockResolvedValueOnce(active);
    jest.mocked(azureSpeechKeyService.rotateAfterKeyFailure).mockResolvedValueOnce({ rotated: true, key: replacement });
    fetchMock.mockResponses(["Rejected", { status }], ["Rejected", { status }]);
    await service.speak("学校です。");
    expect(azureSpeechKeyService.rotateAfterKeyFailure).toHaveBeenCalledWith(1, "primary");
    expect(azureSpeechKeyService.rotateAfterKeyFailure).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(Speech.speak).toHaveBeenCalledWith("学校です。", expect.objectContaining({ language: "ja" }));
  });

  it("prepares the first context sentence's native fallback before speaking", async () => {
    fetchMock.mockResponseOnce("Unavailable", { status: 503 });
    const onEnd = jest.fn();
    const onError = jest.fn();

    await new AzureSpeechService().speak("猫がいます。", undefined, onEnd, onError);

    expect(sessionsAtSpeechStart).toEqual([{ playsInSilentMode: true, active: true }]);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it("activates the session even when the vocabulary screen configured audio already", async () => {
    await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });
    fetchMock.mockResponseOnce("Unavailable", { status: 503 });

    await new AzureSpeechService().speak("猫がいます。");

    expect(sessionsAtSpeechStart).toEqual([{ playsInSilentMode: true, active: true }]);
  });

  it("prepares a kanji reading without needing earlier audio playback", async () => {
    await speakKanjiReading("きゅう");

    expect(Speech.speak).toHaveBeenCalledWith("きゅう", expect.objectContaining({ language: "ja-JP" }));
    expect(sessionsAtSpeechStart).toEqual([{ playsInSilentMode: true, active: true }]);
  });

  it("can speak after another audio source has prepared and activated the session", async () => {
    await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });
    await setIsAudioActiveAsync(true);
    fetchMock.mockResponseOnce("Unavailable", { status: 503 });

    await new AzureSpeechService().speak("猫がいます。");

    expect(sessionsAtSpeechStart).toEqual([{ playsInSilentMode: true, active: true }]);
  });

  it("prepares fallback speech when fetching the Azure key fails at startup", async () => {
    jest.mocked(azureSpeechKeyService.getActiveKey).mockRejectedValueOnce(new Error("Offline"));

    await new AzureSpeechService().speak("猫がいます。");

    expect(fetchMock).not.toHaveBeenCalled();
    expect(sessionsAtSpeechStart).toEqual([{ playsInSilentMode: true, active: true }]);
  });

  it("waits for configuration and activation before starting fallback speech", async () => {
    let configure!: () => void;
    let activate!: () => void;
    jest.mocked(setAudioModeAsync).mockImplementationOnce(() => new Promise((resolve) => {
      configure = () => {
        session.playsInSilentMode = true;
        resolve();
      };
    }));
    jest.mocked(setIsAudioActiveAsync).mockImplementationOnce(() => new Promise((resolve) => {
      activate = () => {
        session.active = true;
        resolve();
      };
    }));
    fetchMock.mockResponseOnce("Unavailable", { status: 503 });

    const speech = new AzureSpeechService().speak("猫がいます。");
    await waitFor(() => expect(setAudioModeAsync).toHaveBeenCalledTimes(1));
    expect(setIsAudioActiveAsync).not.toHaveBeenCalled();
    expect(Speech.speak).not.toHaveBeenCalled();
    configure();
    await waitFor(() => expect(setIsAudioActiveAsync).toHaveBeenCalledTimes(1));
    expect(Speech.speak).not.toHaveBeenCalled();
    activate();
    await speech;

    expect(sessionsAtSpeechStart).toEqual([{ playsInSilentMode: true, active: true }]);
  });

  it("does not start fallback speech after being stopped during activation", async () => {
    let activate!: () => void;
    jest.mocked(setIsAudioActiveAsync).mockImplementationOnce(() => new Promise((resolve) => {
      activate = resolve;
    }));
    fetchMock.mockResponseOnce("Unavailable", { status: 503 });
    const service = new AzureSpeechService();
    const onEnd = jest.fn();
    const onError = jest.fn();

    const speech = service.speak("猫がいます。", undefined, onEnd, onError);
    await waitFor(() => expect(setIsAudioActiveAsync).toHaveBeenCalledTimes(1));
    await service.stop();
    activate();
    await speech;

    expect(Speech.speak).not.toHaveBeenCalled();
    expect(onEnd).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(service.isCurrentlySpeaking()).toBe(false);
  });

  it("speaks only the newest kanji reading when an earlier activation finishes late", async () => {
    let activate!: () => void;
    jest.mocked(setIsAudioActiveAsync).mockImplementationOnce(() => new Promise((resolve) => {
      activate = resolve;
    }));

    const firstReading = speakKanjiReading("きゅう");
    await waitFor(() => expect(setIsAudioActiveAsync).toHaveBeenCalledTimes(1));
    await speakKanjiReading("やすむ");
    activate();
    await firstReading;

    expect(Speech.speak).toHaveBeenCalledTimes(1);
    expect(Speech.speak).toHaveBeenCalledWith("やすむ", expect.any(Object));
  });

  it("reports an activation failure without starting speech or reporting completion", async () => {
    const error = new Error("Audio session unavailable");
    jest.mocked(setIsAudioActiveAsync).mockRejectedValueOnce(error);
    fetchMock.mockResponseOnce("Unavailable", { status: 503 });
    const service = new AzureSpeechService();
    const onEnd = jest.fn();
    const onError = jest.fn();

    await service.speak("猫がいます。", undefined, onEnd, onError);

    expect(Speech.speak).not.toHaveBeenCalled();
    expect(onEnd).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(error);
    expect(service.isCurrentlySpeaking()).toBe(false);
  });

  it("handles kanji activation failure and allows the next tap to retry", async () => {
    const error = new Error("Audio session unavailable");
    jest.mocked(setIsAudioActiveAsync).mockRejectedValueOnce(error);
    const warning = jest.spyOn(console, "warn").mockImplementation(() => {});

    await expect(speakKanjiReading("きゅう")).resolves.toBeUndefined();

    expect(Speech.speak).not.toHaveBeenCalled();
    expect(warning).toHaveBeenCalledWith("Failed to play kanji pronunciation:", error);

    await speakKanjiReading("きゅう");

    expect(sessionsAtSpeechStart).toEqual([{ playsInSilentMode: true, active: true }]);
  });

  it("leaves Android native speech independent of iOS audio-session setup", async () => {
    Platform.OS = "android";
    fetchMock.mockResponseOnce("Unavailable", { status: 503 });

    await new AzureSpeechService().speak("猫がいます。");
    await speakKanjiReading("きゅう");

    expect(Speech.speak).toHaveBeenCalledTimes(2);
    // expo-speech on Android passes this option to Locale.Builder.setLanguage.
    expect(Speech.speak).toHaveBeenCalledWith("猫がいます。", expect.objectContaining({ language: "ja" }));
    expect(Speech.speak).toHaveBeenCalledWith("きゅう", expect.objectContaining({ language: "ja" }));
    expect(setAudioModeAsync).not.toHaveBeenCalled();
    expect(setIsAudioActiveAsync).not.toHaveBeenCalled();
  });
});
