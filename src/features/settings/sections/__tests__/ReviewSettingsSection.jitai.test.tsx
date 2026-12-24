import React from "react";
import { act, cleanupAsync, fireEvent, render } from "@testing-library/react-native";

import { permanentStorage } from "../../../../utils/permanentStorage";
import { useSettingsStore } from "../../../../utils/store";
import { ReviewSettingsSection } from "../ReviewSettingsSection";

jest.mock("@expo/vector-icons", () => ({
  FontAwesome: () => null,
  Ionicons: () => null,
}));

jest.mock("react-native-reanimated", () => {
  const { View } = jest.requireActual("react-native");
  const animationBuilder = {
    duration: () => animationBuilder,
    easing: () => animationBuilder,
    easingHeight: () => animationBuilder,
    easingWidth: () => animationBuilder,
    easingX: () => animationBuilder,
    easingY: () => animationBuilder,
    reduceMotion: () => animationBuilder,
  };

  return {
    __esModule: true,
    default: { View },
    CurvedTransition: animationBuilder,
    Easing: {
      bezier: jest.fn(),
      cubic: jest.fn(),
      in: (easing: unknown) => easing,
      out: (easing: unknown) => easing,
    },
    FadeInDown: animationBuilder,
    FadeOutUp: animationBuilder,
    interpolate: (value: number, _inputRange: number[], outputRange: number[]) =>
      value === 0 ? outputRange[0] : outputRange[1],
    ReduceMotion: { System: "system" },
    useAnimatedStyle: (factory: () => unknown) => factory(),
    useSharedValue: (value: number) => ({ value }),
    withTiming: (value: number) => value,
  };
});

jest.mock("../../useSettingsController", () => ({
  STOP_DETAILS_PREVIEW_ASPECT_RATIO: 1,
}));

jest.mock("../../SettingsControllerContext", () => ({
  useSettingsControllerContext: () => {
    const { Platform } = jest.requireActual("react-native");
    const {
      useSettingsStore,
      REVIEW_CHARACTER_FONT_SCALE_MIN,
      REVIEW_CHARACTER_FONT_SCALE_MAX,
      REVIEW_CHARACTER_FONT_SCALE_STEP,
    } = jest.requireActual<typeof import("../../../../utils/store")>("../../../../utils/store");
    const settings = useSettingsStore();
    return {
      ...settings,
      REVIEW_CHARACTER_FONT_SCALE_STEP,
      canDecreaseReviewCharacterFontScale:
        settings.reviewCharacterFontScale > REVIEW_CHARACTER_FONT_SCALE_MIN,
      canIncreaseReviewCharacterFontScale:
        settings.reviewCharacterFontScale < REVIEW_CHARACTER_FONT_SCALE_MAX,
      Platform,
      theme: {
        cardBackground: "#ffffff",
        textColor: "#222222",
        textSecondary: "#666666",
        primary: "#326ac0",
        border: "#dddddd",
      },
      formatReviewFontScale: (scale: number) => `${Math.round(scale * 100)}%`,
      getReviewOrderLabel: (order: string) => order,
      getSrsProgressionCardModeLabel: (mode: string) => mode,
      updateSectionOffset: jest.fn(),
    };
  },
}));

const settingLabel = "Cycle through all Jitai fonts";
const selectedFonts = ["reggae-one", "yuji-syuku", "custom-handwriting"];

beforeEach(() => {
  useSettingsStore.setState(useSettingsStore.getInitialState(), true);
  useSettingsStore.setState({
    jitaiEnabled: true,
    jitaiSelectedFontIds: selectedFonts,
  });
});

afterEach(async () => {
  await cleanupAsync();
  useSettingsStore.setState(useSettingsStore.getInitialState(), true);
});

it("keeps left-handed mode off by default and last in the review advanced settings", async () => {
  expect(useSettingsStore.getInitialState().reviewLeftHandedMode).toBe(false);
  const screen = render(<ReviewSettingsSection />);
  await act(async () => {});
  expect(screen.queryByLabelText("Left-Handed Mode")).toBeNull();
  fireEvent.press(screen.getByLabelText("Advanced settings"));
  const toggle = screen.getByLabelText("Left-Handed Mode");
  expect(toggle.props.value).toBe(false);
  expect(screen.getAllByRole("switch").at(-1)).toBe(toggle);

  for (const enabled of [true, false]) {
    fireEvent(screen.getByLabelText("Left-Handed Mode"), "valueChange", enabled);
    const saved = permanentStorage.getString("wanikani-settings")!;
    expect(JSON.parse(saved).state.reviewLeftHandedMode).toBe(enabled);
    act(() => useSettingsStore.setState({ reviewLeftHandedMode: !enabled }));
    permanentStorage.set("wanikani-settings", saved);
    await act(async () => useSettingsStore.persist.rehydrate());
    expect(screen.getByLabelText("Left-Handed Mode").props.value).toBe(enabled);
  }
});

it.each([20, useSettingsStore.persist.getOptions().version])(
  "preserves the default layout for existing settings at version %s",
  async (version) => {
    permanentStorage.set("wanikani-settings", JSON.stringify({ state: { ankiCardMode: true }, version }));
    await useSettingsStore.persist.rehydrate();
    expect(useSettingsStore.getState()).toMatchObject({ reviewLeftHandedMode: false, ankiCardMode: true });
  },
);

it("keeps full font cycling off and hidden until advanced settings are expanded", async () => {
  expect(useSettingsStore.getInitialState().jitaiCycleAllFonts).toBe(false);
  const screen = render(<ReviewSettingsSection />);
  await act(async () => {});

  expect(screen.queryByLabelText(settingLabel)).toBeNull();
  fireEvent.press(screen.getByLabelText("Font practice"));
  expect(screen.getByLabelText(settingLabel).props.value).toBe(false);

  fireEvent.press(screen.getByLabelText("Font practice"));
  expect(screen.queryByLabelText(settingLabel)).toBeNull();
});

it("only shows the advanced font cycle setting while Jitai is enabled", async () => {
  useSettingsStore.setState({ jitaiEnabled: false });
  const screen = render(<ReviewSettingsSection />);
  await act(async () => {});
  fireEvent.press(screen.getByLabelText("Font practice"));
  expect(screen.queryByLabelText(settingLabel)).toBeNull();

  act(() => useSettingsStore.getState().setJitaiEnabled(true));
  expect(screen.getByLabelText(settingLabel)).toBeTruthy();
  act(() => useSettingsStore.getState().setJitaiEnabled(false));
  expect(screen.queryByLabelText(settingLabel)).toBeNull();
});

it("persists both toggle choices without changing the selected fonts", async () => {
  const screen = render(<ReviewSettingsSection />);
  await act(async () => {});
  fireEvent.press(screen.getByLabelText("Font practice"));

  for (const enabled of [true, false]) {
    fireEvent(screen.getByLabelText(settingLabel), "valueChange", enabled);
    expect(screen.getByLabelText(settingLabel).props.value).toBe(enabled);
    expect(useSettingsStore.getState()).toMatchObject({
      jitaiEnabled: true,
      jitaiCycleAllFonts: enabled,
      jitaiSelectedFontIds: selectedFonts,
    });
    const persisted = permanentStorage.getString("wanikani-settings")!;
    expect(JSON.parse(persisted).state.jitaiCycleAllFonts).toBe(enabled);

    act(() => useSettingsStore.setState({ jitaiCycleAllFonts: !enabled }));
    permanentStorage.set("wanikani-settings", persisted);
    await act(async () => useSettingsStore.persist.rehydrate());
    expect(screen.getByLabelText(settingLabel).props.value).toBe(enabled);
    expect(useSettingsStore.getState().jitaiSelectedFontIds).toEqual(selectedFonts);
  }
});

it.each([20, useSettingsStore.persist.getOptions().version])(
  "keeps the original toggle for stored settings without the option at version %s",
  async (version) => {
    permanentStorage.set(
      "wanikani-settings",
      JSON.stringify({
        state: { jitaiEnabled: true, jitaiSelectedFontIds: selectedFonts },
        version,
      }),
    );

    await useSettingsStore.persist.rehydrate();

    expect(useSettingsStore.getState()).toMatchObject({
      jitaiEnabled: true,
      jitaiCycleAllFonts: false,
      jitaiSelectedFontIds: selectedFonts,
    });
  },
);

it("keeps automatic prompt shrinking opt-in and saves it separately from character size", async () => {
  expect(useSettingsStore.getInitialState().reviewAutoShrinkPrompt).toBe(false);
  permanentStorage.set("wanikani-settings", JSON.stringify({
    state: { reviewCharacterFontScale: 1.4 },
    version: useSettingsStore.persist.getOptions().version,
  }));
  await useSettingsStore.persist.rehydrate();
  const screen = render(<ReviewSettingsSection />);
  await act(async () => {});
  fireEvent.press(screen.getByLabelText("Prompt & display"));
  const toggle = () => screen.getByLabelText("Auto-Shrink Review Prompt");
  expect(toggle().props.value).toBe(false);

  for (const enabled of [true, false]) {
    fireEvent(toggle(), "valueChange", enabled);
    const saved = permanentStorage.getString("wanikani-settings")!;
    expect(JSON.parse(saved).state).toMatchObject({
      reviewAutoShrinkPrompt: enabled,
      reviewCharacterFontScale: 1.4,
    });
    act(() => useSettingsStore.setState({ reviewAutoShrinkPrompt: !enabled }));
    permanentStorage.set("wanikani-settings", saved);
    await act(async () => useSettingsStore.persist.rehydrate());
    expect(toggle().props.value).toBe(enabled);
  }
});

it("shrinks review characters to 30% from the basic settings without changing other text", async () => {
  useSettingsStore.setState({ appTextSizeScale: 1.15, reviewInputFontScale: 1.1 });
  const screen = render(<ReviewSettingsSection />);
  await act(async () => {});
  fireEvent.press(screen.getByLabelText("Prompt & display"));
  const decrease = () => screen.getByLabelText("Decrease review character size");
  // Answer reveal and correction button sizes also start at 100%.
  expect(screen.getAllByText("100%")).toHaveLength(3);
  for (const percentage of [90, 80, 70, 60, 50, 40, 30]) {
    fireEvent.press(decrease());
    expect(screen.getByText(`${percentage}%`)).toBeTruthy();
  }
  expect(decrease().props.accessibilityState.disabled).toBe(true);
  expect(useSettingsStore.getState()).toMatchObject({
    reviewCharacterFontScale: 0.3,
    appTextSizeScale: 1.15,
    reviewInputFontScale: 1.1,
  });
  fireEvent.press(screen.getByLabelText("Increase review character size"));
  expect(screen.getByText("40%")).toBeTruthy();
  expect(decrease().props.accessibilityState.disabled).toBe(false);
});


it("keeps Bunpro preferences out of the general Reviews section", () => {
  const screen = render(<ReviewSettingsSection />);
  for (const label of ["Hide Bunpro furigana", "Show details on wrong answer", "Answer feedback sounds", "Bunpro keyboard shortcuts"]) {
    expect(screen.queryByText(label)).toBeNull();
  }
});

it("keeps multiple choice as the fallback when Anki applies only to meanings", async()=>{
 useSettingsStore.setState({reviewMultipleChoiceEnabled:true,ankiCardMode:false,ankiCardModeScope:'both',ankiGroupQuestions:true});
 const screen=render(<ReviewSettingsSection/>);await act(async()=>{});
 fireEvent.press(screen.getByRole('radio',{name:'Anki cards'}));
 expect(useSettingsStore.getState()).toMatchObject({ankiCardMode:true,reviewMultipleChoiceEnabled:true});
 fireEvent.press(screen.getByRole('radio',{name:'Meanings'}));
 expect(useSettingsStore.getState()).toMatchObject({ankiCardModeScope:'meaning',ankiGroupQuestions:false,reviewMultipleChoiceEnabled:true});
 expect(screen.getByText('Other questions use')).toBeTruthy();
 fireEvent.press(screen.getAllByRole('radio',{name:'Type answers'})[0]);
 expect(useSettingsStore.getState()).toMatchObject({ankiCardMode:false,reviewMultipleChoiceEnabled:false});
});
