import { fireEventAsync, render } from "@testing-library/react-native";
import { File, type PickSingleFileResult } from "expo-file-system";
import * as FileSystem from "expo-file-system/legacy";
import React from "react";
import { Alert } from "react-native";
import { useSettingsStore } from "../../src/utils/store";
import JitaiFontSettingsScreen from "../(app)/jitai-font-settings";

jest.mock("expo-router", () => ({ router: { back: jest.fn() } }));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));
jest.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///documents/",
  getInfoAsync: jest.fn(async (uri: string) => ({
    exists: /\.(ttf|otf)$/.test(uri),
    size: 1234,
  })),
  makeDirectoryAsync: jest.fn(),
  copyAsync: jest.fn(),
}));

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  useSettingsStore.setState(useSettingsStore.getInitialState(), true);
});

async function chooseFont(selection: PickSingleFileResult) {
  const picker: { pickFileAsync(): Promise<PickSingleFileResult> } = File;
  jest.spyOn(picker, "pickFileAsync").mockResolvedValueOnce(selection);
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
  const view = render(<JitaiFontSettingsScreen />);
  await view.findByText("Source Han Sans JP");
  await fireEventAsync.press(view.getByText("Choose Font File"));
  return view;
}

it.each(["ttf", "otf"])("imports and selects a picked .%s font", async (extension) => {
  const file = new File(`file:///picked/Brush.${extension}`);
  const view = await chooseFont({ canceled: false, result: file });

  expect(Alert.alert).toHaveBeenCalledWith("Font added", expect.any(String));
  expect(FileSystem.copyAsync).toHaveBeenCalledWith({
    from: file.uri,
    to: expect.stringContaining("jitai-fonts/custom-"),
  });
  expect(view.getByText("Brush")).toBeTruthy();
  expect(useSettingsStore.getState().jitaiSelectedFontIds).toContainEqual(
    expect.stringMatching(/^custom-/),
  );
});

it("ignores a canceled font selection", async () => {
  await chooseFont({ canceled: true, result: null });

  expect(Alert.alert).not.toHaveBeenCalled();
  expect(FileSystem.copyAsync).not.toHaveBeenCalled();
});
