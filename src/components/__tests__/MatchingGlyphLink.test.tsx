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

it("shows both links by default and lets the learner switch them off and back on", async () => {
  const navigate = jest.fn();
  const screen = render(
    <>
      <SubjectDetailsSection />
      <MatchingGlyphLink kind="kanji" characters="足" onPress={navigate} style={{}} />
      <MatchingGlyphLink kind="radical" characters="足" onPress={navigate} style={{}} />
    </>,
  );
  const toggle = () => screen.getByLabelText("Matching Kanji and Radicals");
  expect(toggle().props.value).toBe(true);
  fireEvent.press(await screen.findByRole("link", { name: "Matching radical, 足, Foot, level 12" }));
  fireEvent.press(screen.getByRole("link", { name: "Matching kanji, 足, Foot, level 4" }));
  expect(navigate.mock.calls).toEqual([[1], [2]]);

  fireEvent(toggle(), "valueChange", false);
  expect(screen.queryAllByRole("link")).toHaveLength(0);
  fireEvent(toggle(), "valueChange", true);
  expect(await screen.findAllByRole("link")).toHaveLength(2);
});

it("enables links for older settings but preserves an explicit opt-out", () => {
  const initial = useSettingsStore.getInitialState();
  const merge = useSettingsStore.persist.getOptions().merge!;
  expect(merge({}, initial).showMatchingKanjiAndRadicals).toBe(true);
  const saved = merge({ showMatchingKanjiAndRadicals: false }, initial);
  useSettingsStore.setState(saved, true);
  const screen = render(
    <MatchingGlyphLink kind="kanji" characters="足" onPress={jest.fn()} style={{}} />,
  );
  expect(getAllSubjects).not.toHaveBeenCalled();
  expect(screen.queryByRole("link")).toBeNull();
});

it("suppresses a matching subject if the screen already links to it", async () => {
  const props = { kind: "kanji", characters: "足", onPress: jest.fn(), style: {} } as const;
  const screen = render(<MatchingGlyphLink {...props} />);
  expect(await screen.findByRole("link")).toBeTruthy();
  screen.rerender(<MatchingGlyphLink {...props} linked={[{ id: 1 }]} />);
  expect(screen.queryByRole("link")).toBeNull();
});
