/* eslint-disable @typescript-eslint/no-require-imports -- Jest mock factories load their dependencies locally. */
import React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import MainTabs from "../(app)/(tabs)/_layout";

const mockSearchFocus = jest.fn();

jest.mock("expo-router", () => {
  const React = require("react");
  const { TextInput, View } = require("react-native");
  type MockHeaderOptions = {
    ref: React.Ref<{ focus: () => void }>;
    placeholder: string;
  };
  function SearchHeader({ options }: { options: MockHeaderOptions }) {
    React.useImperativeHandle(options.ref, () => ({ focus: mockSearchFocus }), []);
    return <TextInput accessibilityLabel={options.placeholder} />;
  }
  function SearchContent() {
    const [draft, setDraft] = React.useState("");
    return <TextInput testID="search-content-draft" value={draft} onChangeText={setDraft} />;
  }
  const Stack = Object.assign(
    ({ children }: { children: React.ReactNode }) => <View>{children}<SearchContent /></View>,
    { Screen: ({ options }: { options: { headerSearchBarOptions?: MockHeaderOptions } }) =>
      options.headerSearchBarOptions ? <SearchHeader options={options.headerSearchBarOptions} /> : null },
  );
  return {
    Stack,
    Tabs: Object.assign(({ children }: { children: React.ReactNode }) => <View>{children}</View>, { Screen: () => null }),
    useRouter: () => ({ setParams: jest.fn() }),
    useSegments: () => ["(app)", "(tabs)", "search"],
    router: { replace: jest.fn() },
  };
});
jest.mock("expo-router/native-tabs", () => {
  const React = require("react");
  const { View } = require("react-native");
  const MainSearch = require("../(app)/(tabs)/search/_layout").default;
  type MockTriggerProps = {
    name: string;
    children?: React.ReactNode;
    unstable_nativeProps?: {
      onWillAppear?: () => void;
      onDidAppear?: () => void;
      onDidDisappear?: () => void;
    };
  };
  const Trigger = Object.assign(
    ({ name, children, unstable_nativeProps }: MockTriggerProps) =>
      <View testID={`native-tab-${name}`} onWillAppear={() => {}} onDidDisappear={() => {}} {...unstable_nativeProps}>{children}</View>,
    { Icon: () => null, Label: () => null },
  );
  const NativeTabs = Object.assign(
    ({ children }: { children: React.ReactNode }) => <View>{children}<MainSearch /></View>,
    { Trigger },
  );
  return { NativeTabs };
});
jest.mock("expo-router/react-navigation", () => ({ useIsFocused: () => true }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../../src/utils/nativeTabs", () => ({ supportsNativeTabs: () => true }));
// The mocked native navigator uses iOS colors even under the Android Jest preset.
jest.mock("react-native/Libraries/StyleSheet/PlatformColorValueTypesIOS", () => ({
  DynamicColorIOS: ({ light }: { light: string }) => light,
}));
jest.mock("../../src/hooks/useTabNavigation", () => ({
  useTabNavigation: () => ({ direct: [{ id: "home", label: "Home" }], overflow: [] }),
}));
jest.mock("../../src/utils/theme", () => ({ useTheme: () => ({
  themeMode: "system", isDark: false,
  theme: { primary: "#f09", textSecondary: "#555", cardBackground: "#fff", border: "#ddd" },
}) }));

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());

it("attaches search only after the native tab finishes appearing", () => {
  const placeholder = "Kanji, vocab, meanings, or radicals";
  // This tests the real tab/search layouts and their native lifecycle boundary.
  // UIKit's actual preview assertion is covered by the external simulator loop.
  const screen = render(<MainTabs />);
  fireEvent.changeText(screen.getByTestId("search-content-draft"), "keep this query");
  expect(screen.queryByLabelText(placeholder)).toBeNull();
  fireEvent(screen.getByTestId("native-tab-search"), "willAppear");
  expect(screen.queryByLabelText(placeholder)).toBeNull();

  fireEvent(screen.getByTestId("native-tab-search"), "didAppear");
  expect(screen.getByLabelText(placeholder)).toBeTruthy();
  act(() => jest.runOnlyPendingTimers());
  expect(mockSearchFocus).toHaveBeenCalledTimes(1);
  expect(screen.getByTestId("search-content-draft").props.value).toBe("keep this query");

  fireEvent(screen.getByTestId("native-tab-search"), "didDisappear");
  fireEvent(screen.getByTestId("native-tab-search"), "didAppear");
  screen.rerender(<MainTabs />);
  act(() => jest.runOnlyPendingTimers());
  expect(mockSearchFocus).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText(placeholder)).toBeTruthy();
  expect(screen.getByTestId("search-content-draft").props.value).toBe("keep this query");
});

it("keeps appearance readiness local to each mounted tab navigator", () => {
  const screen = render(<><MainTabs /><MainTabs /></>);
  fireEvent(screen.getAllByTestId("native-tab-search")[0], "didAppear");
  expect(screen.getAllByLabelText("Kanji, vocab, meanings, or radicals")).toHaveLength(1);

  screen.unmount();
  const reloaded = render(<MainTabs />);
  expect(reloaded.queryByLabelText("Kanji, vocab, meanings, or radicals")).toBeNull();
});
