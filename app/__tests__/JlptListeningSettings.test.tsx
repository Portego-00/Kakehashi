import { fireEvent, render } from "@testing-library/react-native";
import { router } from "expo-router";
import * as Speech from "expo-speech";
import React from "react";
import { Platform } from "react-native";
import { VoiceSettingsSection } from "../../src/features/settings/sections/VoiceSettingsSection";
import { azureSpeechService } from "../../src/utils/azureSpeech";
import { useSettingsStore } from "../../src/utils/store";
import JlptListeningSettingsScreen from "../(app)/jlpt-listening-settings";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock("expo-speech", () => ({
  getAvailableVoicesAsync: jest.fn(async () => [
    { identifier: "ja-1", language: "ja-JP", name: "Kyoko" },
    { identifier: "en-1", language: "en-US", name: "Alex" },
  ]),
}));
jest.mock("../../src/utils/azureSpeech", () => ({
  azureSpeechService: { speak: jest.fn(), stop: jest.fn() },
}));
jest.mock("../../src/features/settings/useSettingsController", () => ({
  STOP_DETAILS_PREVIEW_ASPECT_RATIO: 1,
}));
jest.mock("../../src/features/settings/SettingsControllerContext", () => ({
  useSettingsControllerContext: () => ({
    router: jest.requireMock("expo-router").router,
    theme: jest.requireActual("../../src/utils/theme").lightTheme,
    updateSectionOffset: jest.fn(),
    offlineAudioProgress: { inProgress: false },
    formatCount: String,
    formatByteSize: String,
  }),
}));

afterEach(() => {
  jest.clearAllMocks();
  jest.restoreAllMocks();
  useSettingsStore.setState(useSettingsStore.getInitialState(), true);
});

it("opens JLPT listening from one row without loading voices in Settings", () => {
  const screen = render(<VoiceSettingsSection />);
  expect(screen.getByText("Autoplay Vocabulary Audio")).toBeTruthy();
  expect(screen.queryByText("Test voice")).toBeNull();
  expect(screen.queryByText(/Extra pause between sentences/)).toBeNull();
  expect(Speech.getAvailableVoicesAsync).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole("button", { name: "JLPT listening" }));
  expect(router.push).toHaveBeenCalledWith("/jlpt-listening-settings");
});

it("uses the saved voice and pause on iOS, then stops the preview on exit", async () => {
  useSettingsStore.setState({ jlptSystemVoice: "ja-1", jlptSentencePauseMs: 1000 });
  const screen = render(<JlptListeningSettingsScreen />);
  expect(await screen.findByRole("radio", { name: "Kyoko", checked: true })).toBeTruthy();
  expect(screen.queryByText("Alex")).toBeNull();
  expect(screen.getByText("Extra pause between sentences · 1s")).toBeTruthy();
  fireEvent.press(screen.getByText("Automatic"));
  expect(useSettingsStore.getState().jlptSystemVoice).toBeNull();
  fireEvent.press(screen.getByText("Kyoko"));
  expect(useSettingsStore.getState().jlptSystemVoice).toBe("ja-1");
  fireEvent.press(screen.getByText("Test voice"));
  expect(azureSpeechService.speak).toHaveBeenCalledWith(
    expect.any(String), undefined, expect.any(Function), expect.any(Function),
    { systemVoice: "ja-1", sentencePauseMs: 1000 },
  );
  fireEvent.press(screen.getByLabelText("Back"));
  expect(router.back).toHaveBeenCalled();
  screen.unmount();
  expect(azureSpeechService.stop).toHaveBeenCalledTimes(1);
});

it("keeps sentence pauses and preview on Android without the iOS picker", () => {
  jest.replaceProperty(Platform, "OS", "android");
  const screen = render(<JlptListeningSettingsScreen />);
  expect(Speech.getAvailableVoicesAsync).not.toHaveBeenCalled();
  expect(screen.queryByText("Automatic")).toBeNull();
  fireEvent(screen.getByLabelText("Extra pause between sentences in milliseconds"), "valueChange", 1500);
  expect(useSettingsStore.getState().jlptSentencePauseMs).toBe(1500);
  expect(screen.getByText("Test voice")).toBeTruthy();
});
