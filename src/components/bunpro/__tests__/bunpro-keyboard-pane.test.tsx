import React from "react";
import { Platform, StyleSheet, TextInput } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";
import { BunproKeyboardPane } from "../bunpro-keyboard-pane";

jest.mock("../../ReviewKeyboardAvoidingView", () => jest.requireActual("react-native").View);

it("lifts Bunpro answers above the Android IME only as far as the window still overlaps it", () => {
  const originalOS = Platform.OS;
  Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
  try {
    const pane = (height: number, enabled = true) => (
      <BunproKeyboardPane
        testID="pane"
        windowHeight={914}
        bottomInset={24}
        enabled={enabled}
        androidKeyboardHeight={height}
      >
        <TextInput testID="draft" />
      </BunproKeyboardPane>
    );
    const view = render(pane(0));
    const input = view.getByTestId("draft");
    const layout = (height: number) => fireEvent(view.getByTestId("pane"), "layout", {
      nativeEvent: { layout: { y: 120, height } },
    });
    const lift = () => StyleSheet.flatten(view.getByTestId("pane").props.style).paddingBottom;
    layout(770);
    expect(lift()).toBe(0);
    view.rerender(pane(310));
    expect(lift()).toBe(310);
    layout(670);
    expect(lift()).toBe(210);
    layout(460);
    expect(lift()).toBe(0);
    layout(770);
    view.rerender(pane(310, false));
    expect(lift()).toBe(0);
    view.rerender(pane(365));
    expect(lift()).toBe(365);
    view.rerender(pane(0));
    expect(lift()).toBe(0);
    expect(view.getByTestId("draft")).toBe(input);
  } finally {
    Object.defineProperty(Platform, "OS", { value: originalOS, configurable: true });
  }
});
