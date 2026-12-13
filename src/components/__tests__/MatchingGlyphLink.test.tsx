import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { SubjectDetailsSection } from "../../features/settings/sections/SubjectDetailsSection";
import { getAllSubjects } from "../../utils/cache";
import { useSettingsStore } from "../../utils/store";
import { MatchingGlyphLink } from "../MatchingGlyphLink";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../../utils/cache", () => ({ getAllSubjects: jest.fn() }));
jest.mock("../../features/settings/useSettingsController", () => ({
  STOP_DETAILS_PREVIEW_ASPECT_RATIO: 1,
}));
jest.mock("../../features/settings/SettingsControllerContext", () => ({
  useSettingsControllerContext: () => ({ theme: {}, updateSectionOffset: jest.fn() }),
}));
jest.mock("../../ui/settings/settings-section-surface", () => ({
  SettingsSectionSurface: jest.requireActual("react-native").View,
}));

const catalog = [
  { id: 1, object: "radical", data: { characters: "足", level: 12, meanings: [{ meaning: "Foot" }] } },
  { id: 2, object: "kanji", data: { characters: "足", level: 4, meanings: [{ meaning: "Foot" }] } },
];

beforeEach(() => {
  jest.mocked(getAllSubjects).mockReset().mockResolvedValue(catalog);
});
afterEach(() => useSettingsStore.setState(useSettingsStore.getInitialState(), true));

it("waits for opt-in, navigates both ways and immediately hides both links when disabled", async () => {
  const navigate = jest.fn();
  const screen = render(
    <>
      <SubjectDetailsSection />
      <MatchingGlyphLink kind="kanji" characters="足" onPress={navigate} style={{}} />
      <MatchingGlyphLink kind="radical" characters="足" onPress={navigate} style={{}} />
    </>,
  );
  const toggle = () => screen.getByLabelText("Matching Kanji and Radicals");
  expect(toggle().props.value).toBe(false);
  expect(getAllSubjects).not.toHaveBeenCalled();
  expect(screen.queryAllByRole("link")).toHaveLength(0);

  fireEvent(toggle(), "valueChange", true);
  fireEvent.press(await screen.findByRole("link", { name: "Matching radical, 足, Foot, level 12" }));
  fireEvent.press(screen.getByRole("link", { name: "Matching kanji, 足, Foot, level 4" }));
  expect(navigate.mock.calls).toEqual([[1], [2]]);

  fireEvent(toggle(), "valueChange", false);
  expect(screen.queryAllByRole("link")).toHaveLength(0);
});

it("suppresses a matching subject if the screen already links to it", async () => {
  useSettingsStore.getState().setShowMatchingKanjiAndRadicals(true);
  const props = { kind: "kanji", characters: "足", onPress: jest.fn(), style: {} } as const;
  const screen = render(<MatchingGlyphLink {...props} />);
  expect(await screen.findByRole("link")).toBeTruthy();
  screen.rerender(<MatchingGlyphLink {...props} linked={[{ id: 1 }]} />);
  expect(screen.queryByRole("link")).toBeNull();
});
