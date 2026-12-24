import React from "react";
import * as SecureStore from "expo-secure-store";
import { act, fireEvent, render } from "@testing-library/react-native";
import { ReviewSettingsSheet } from "../ReviewSettingsSheet";
import { useSettingsStore } from "../../utils/store";

jest.mock("../../utils/theme", () => ({ useTheme: () => ({ theme: { primary: "#326ac0", textColor: "black", textSecondary: "gray", border: "gray", cardBackground: "white" }, themeMode: "system", setThemeMode: jest.fn() }) }));
beforeEach(() => jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null));
afterEach(() => useSettingsStore.setState(useSettingsStore.getInitialState(), true));

it("saves WaniKani settings immediately and leaves Bunpro preferences out", () => {
  const onClose = jest.fn();
  const view = render(<ReviewSettingsSheet provider="wanikani" visible onClose={onClose} />);
  expect(view.queryByLabelText("Custom Bunpro prompt text color")).toBeNull();
  expect(view.queryByLabelText("Bunpro hint")).toBeNull();
  expect(view.getByLabelText("Custom WaniKani prompt text color")).toBeTruthy();
  fireEvent(view.getByLabelText("Auto-shrink review prompt"), "valueChange", true);
  fireEvent.press(view.getByLabelText("Question text size"));
  fireEvent.press(view.getByLabelText("Question text size: 130%"));
  expect(useSettingsStore.getState()).toMatchObject({
    reviewAutoShrinkPrompt: true,
    reviewCharacterFontScale: 1.3,
  });
  fireEvent.press(view.getByLabelText("Done with review settings"));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("edits ordering, sound, and Anki preferences in the active session", async () => {
  const view = render(<ReviewSettingsSheet provider="bunpro" visible onClose={jest.fn()} />);
  await act(async () => {});
  expect(view.getByLabelText("Answer feedback sounds").props.onTintColor).toBe("#326ac0");
  expect(view.queryByLabelText(/Pause on/)).toBeNull();
  fireEvent(view.getByLabelText("Answer feedback sounds"), "valueChange", true);
  fireEvent.press(view.getByLabelText("Review subject order"));
  fireEvent.press(view.getByLabelText("Review subject order: Lower SRS first"));
  fireEvent(view.getByLabelText("Anki mode"), "valueChange", true);
  expect(view.getByLabelText("Show pitch accent graph")).toBeTruthy();
  fireEvent(view.getByLabelText("Show pitch accent graph"), "valueChange", true);
  expect(useSettingsStore.getState()).toMatchObject({ answerFeedbackSoundEnabled: true, reviewOrder: "ascendingSrsStage", ankiCardMode: true, ankiShowPitchAccentGraph: true });
});
it("lets reviewers manage the Jitai cycle and visibility of the Wrap Up button", async () => {
  const view = render(<ReviewSettingsSheet provider="bunpro" visible onClose={jest.fn()} />);
  await act(async () => {});
  expect(view.queryByLabelText("Cycle through all Jitai fonts")).toBeNull();
  fireEvent(view.getByLabelText("Jitai font randomization"), "valueChange", true);
  fireEvent(view.getByLabelText("Cycle through all Jitai fonts"), "valueChange", true);
  fireEvent(view.getByLabelText("Hide Wrap Up button"), "valueChange", true);
  expect(useSettingsStore.getState()).toMatchObject({ jitaiCycleAllFonts: true, hideReviewWrapUpButton: true });
});

it("edits shortcuts and excludes conflicting keys", async () => {
  const view = render(<ReviewSettingsSheet provider="bunpro" visible onClose={jest.fn()} />);
  await act(async () => {});
  fireEvent.press(view.getByLabelText("Bunpro hint"));
  expect(view.queryByLabelText("Bunpro hint: R")).toBeNull();
  fireEvent.press(view.getByLabelText("Bunpro hint: Z"));
  expect(useSettingsStore.getState().bunproStudyShortcuts.hint).toBe("z");
});

it("adds WaniKani-specific settings when switching from Bunpro to mixed reviews", async () => {
  const view = render(<ReviewSettingsSheet provider="bunpro" visible onClose={jest.fn()} />);
  await act(async () => {});
  expect(view.queryByLabelText("Group by item type")).toBeNull();
  expect(view.queryByLabelText("Auto-shrink WaniKani prompts")).toBeNull();
  expect(view.queryByLabelText("Accept any kanji on’yomi reading")).toBeNull();
  fireEvent(view.getByLabelText("Back-to-back questions"), "valueChange", true);
  fireEvent(view.getByLabelText("Immediate retry on wrong"), "valueChange", true);
  expect(useSettingsStore.getState().backToBackImmediateRetryIncorrect).toBe(true);
  fireEvent(view.getByLabelText("Switch keyboard by question"), "valueChange", true);
  expect(useSettingsStore.getState().autoSwitchKeyboard).toBe(true);
  view.rerender(<ReviewSettingsSheet provider="mixed" visible onClose={jest.fn()} />);
  fireEvent(view.getByLabelText("Auto-shrink WaniKani prompts"), "valueChange", true);
  expect(useSettingsStore.getState().reviewAutoShrinkPrompt).toBe(true);
  fireEvent(view.getByLabelText("Pause on correct WaniKani answer"), "valueChange", true);
  expect(useSettingsStore.getState().disableAutoProgressOnCorrect).toBe(true);
  expect(view.getByLabelText("Group by item type")).toBeTruthy();
  expect(view.getByLabelText("Accept any kanji on’yomi reading")).toBeTruthy();
});
