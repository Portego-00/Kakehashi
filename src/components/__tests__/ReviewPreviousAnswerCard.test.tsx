import React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { Dimensions, Platform, StyleSheet } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { ReviewPreviousAnswerCard } from "../ReviewPreviousAnswerCard";
import { withTiming } from "react-native-reanimated";
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../../utils/store", () => ({ useSettingsStore: (select: (state: object) => unknown) => select({ reviewAnimatePreviousQuestion: true, vocabularyColor: "#882d9e", kanjiColor: "#dd0093", radicalColor: "#00aaff" }) }));
jest.mock("react-native-reanimated", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { View } = jest.requireActual<typeof import("react-native")>("react-native");
  return { __esModule: true, default: { View }, useReducedMotion: () => false, useSharedValue: (value: number) => React.useRef({ value }).current, useAnimatedStyle: (fn: () => object) => fn(), withTiming: jest.fn((value: number) => value) };
});
beforeEach(() => jest.clearAllMocks());
it.each([ ["vocabulary", "#882d9e"], ["kana_vocabulary", "#882d9e"], ["kanji", "#dd0093"], ["radical", "#00aaff"] ] as const)("uses the %s subject color", (subjectType, expected) => {
  const view = render(<ReviewPreviousAnswerCard answer={{ id: "1", source: "wanikani", title: "猫", correct: true, subjectType, subjectId: 1 }} />);
  expect(StyleSheet.flatten(view.getByTestId("previous-answer-card").props.style)).toMatchObject({ backgroundColor: expected, paddingHorizontal: 12 });
  expect(StyleSheet.flatten(view.getByTestId("previous-answer-card").props.style)).toMatchObject(
    Platform.OS === "android" ? { elevation: 4 } : { shadowOpacity: 0.3, shadowRadius: 2 },
  );
  fireEvent.press(view.getByTestId("previous-answer-card"));
  expect(mockPush).toHaveBeenCalledWith({ pathname: "/subject/[id]", params: { id: "1" } });
});
it("uses Bunpro's color, keeps the verdict, and animates once per answer rather than per provider render", () => {
  const answer = { id: "1", source: "bunpro" as const, title: "つもり", correct: false, bunproSubject: { kind: "grammar" as const, slug: "tsumori" } };
  const view = render(<ReviewPreviousAnswerCard answer={answer} />);
  const card = view.getByTestId("previous-answer-card");
  expect(StyleSheet.flatten(card.props.style)).toMatchObject({ backgroundColor: "#cc5b5d", paddingHorizontal: 8 });
  expect(StyleSheet.flatten(view.getByText("つもり").props.style).color).toBe("#ffffff");
  expect(view.getByLabelText("Previous Bunpro answer: つもり, incorrect")).toBeTruthy();
  view.rerender(<ReviewPreviousAnswerCard answer={answer} />);
  expect(view.getByTestId("previous-answer-card")).toBe(card);
  expect(withTiming).toHaveBeenCalledTimes(1);
  fireEvent.press(card);
  expect(mockPush).toHaveBeenCalledWith({ pathname: "/bunpro-reviewable/[kind]/[slug]", params: { kind: "grammar", slug: "tsumori" } });
});
it("keeps the card inside the left safe area when both sides have insets", () => {
  const duoInsets = { top: 0, right: 84, bottom: 34, left: 20 };
  const view = render(
    <SafeAreaInsetsContext.Provider value={duoInsets}>
      <ReviewPreviousAnswerCard answer={{ id: "1", source: "wanikani", title: "橋", correct: true, subjectType: "kanji", subjectId: 1 }} />
    </SafeAreaInsetsContext.Provider>,
  );
  const card = view.getByTestId("previous-answer-card");
  let container = card.parent;
  while (container && StyleSheet.flatten(container.props.style)?.position !== "absolute") {
    container = container.parent;
  }
  expect(container).toBeTruthy();
  expect(StyleSheet.flatten(container!.props.style)).toMatchObject({ top: Platform.OS === "ios" ? 71 : 121, left: 36 });
});
it.each(["wanikani", "bunpro"] as const)("keeps the %s preview aligned with WaniKani without replaying the animation on fold", source => {
  const originalWindow = Dimensions.get("window");
  const answer = { id: "1", source, title: source === "bunpro" ? "のなかで〜がいちばん" : "橋", correct: true };
  const view = render(
    <SafeAreaInsetsContext.Provider value={{ top: 62, right: 0, bottom: 34, left: 0 }}>
      <ReviewPreviousAnswerCard answer={answer} />
    </SafeAreaInsetsContext.Provider>,
  );
  expect(withTiming).toHaveBeenCalledTimes(1);
  try {
    const transitions = [
      [874, 402, { top: 0, right: 62, bottom: 21, left: 62 }, 71, 71],
      [466, 678, { top: 0, right: 84, bottom: 34, left: 0 }, 81, 121],
      [669, 951, { top: 82, right: 0, bottom: 34, left: 0 }, 130, 150],
      [951, 669, { top: 0, right: 84, bottom: 34, left: 0 }, 71, 121],
    ] as const;
    for (const [width, height, insets, iosTop, androidTop] of transitions) {
      act(() => Dimensions.set({ window: { ...originalWindow, width, height } }));
      view.rerender(
        <SafeAreaInsetsContext.Provider value={insets}>
          <ReviewPreviousAnswerCard answer={answer} />
        </SafeAreaInsetsContext.Provider>,
      );
      let container = view.getByTestId("previous-answer-card").parent;
      while (container && StyleSheet.flatten(container.props.style)?.position !== "absolute") {
        container = container.parent;
      }
      const style = StyleSheet.flatten(container!.props.style);
      expect(style).toMatchObject({ top: Platform.OS === "ios" ? iosTop : androidTop, left: insets.left + 16 });
      expect(style.transformOrigin).toBe("left center");
      expect(style.transform).toContainEqual({ scale: 0.6 });
    }
    expect(withTiming).toHaveBeenCalledTimes(1);
  } finally {
    view.unmount();
    act(() => Dimensions.set({ window: originalWindow }));
  }
});
