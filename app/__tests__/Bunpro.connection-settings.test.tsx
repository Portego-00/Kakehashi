import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import BunproHomeStudy from "../../src/components/bunpro/BunproHomeStudy";
import { BunproApiError, getActiveBunproApiToken, getBunproDue, getBunproQueue } from "../../src/utils/bunproApi";

let mockFocused = true;
const mockAuth = { userData: { id: 1, username: "Portego" }, apiToken: "wk-fixture" };
jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useFocusEffect: (callback: () => (() => void) | undefined) => jest.requireActual<typeof import("react")>("react").useEffect(() => mockFocused ? callback() : undefined, [callback, mockFocused]),
}));
jest.mock("../../src/utils/store", () => ({
  useAuthStore: (selector: (state: typeof mockAuth) => unknown) => selector(mockAuth),
}));
jest.mock("../../src/utils/bunproApi", () => ({
  ...jest.requireActual("../../src/utils/bunproApi"),
  getActiveBunproApiToken: jest.fn(),
  getBunproDue: jest.fn(),
  getBunproQueue: jest.fn(),
}));
jest.mock("../../src/utils/theme", () => ({ useTheme: () => ({ theme: { textColor: "#222", textSecondary: "#666", border: "#ddd" } }) }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-reanimated", () => ({
  __esModule: true,
  default: { View: jest.requireActual("react-native").View },
  Easing: { bezier: () => (value: number) => value },
  ReduceMotion: { System: "system" },
  useSharedValue: (value: number) => jest.requireActual("react").useRef({ value }).current,
  useAnimatedStyle: (callback: () => object) => callback(),
  withTiming: (value: unknown) => value,
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockFocused = true;
  mockAuth.userData.username = "Portego";
  jest.mocked(getActiveBunproApiToken).mockResolvedValue(null);
  jest.mocked(getBunproDue).mockResolvedValue({ total_due_grammar: 3, total_due_vocab: 2 });
  jest.mocked(getBunproQueue).mockResolvedValue({ data: [] });
});

it("routes connection setup to Settings without a duplicate key editor", async () => {
  const view = render(<BunproHomeStudy />);
  fireEvent.press(await view.findByText("Connect Bunpro"));
  expect(getBunproDue).not.toHaveBeenCalled();
  expect(view.queryByPlaceholderText("Paste Bunpro API token")).toBeNull();
  expect(router.push).toHaveBeenCalledWith({ pathname: "/settings", params: { scrollTo: "bunproReviews" } });
});

it("reads a changed key after returning from Settings and clears the connection after removal", async () => {
  jest.mocked(getActiveBunproApiToken).mockResolvedValue("first-key");
  const view = render(<BunproHomeStudy />);
  await waitFor(() => expect(getBunproDue).toHaveBeenCalledWith(expect.objectContaining({ apiToken: "first-key" })));
  expect(await view.findByLabelText("Bunpro reviews: grammar and vocabulary, 5 due")).toBeTruthy();
  const originalSignal = jest.mocked(getBunproDue).mock.calls[0][0]?.signal;
  mockFocused = false;
  view.rerender(<BunproHomeStudy />);
  expect(originalSignal?.aborted).toBe(true);
  jest.mocked(getActiveBunproApiToken).mockResolvedValue("replacement-key");
  mockFocused = true;
  view.rerender(<BunproHomeStudy />);
  await waitFor(() => expect(getBunproDue).toHaveBeenLastCalledWith(expect.objectContaining({ apiToken: "replacement-key" })));
  mockFocused = false;
  view.rerender(<BunproHomeStudy />);
  jest.mocked(getActiveBunproApiToken).mockResolvedValue(null);
  mockFocused = true;
  view.rerender(<BunproHomeStudy />);
  expect(await view.findByText("Connect Bunpro")).toBeTruthy();
  expect(getBunproDue).toHaveBeenCalledTimes(2);
  expect(view.queryByLabelText("Start Bunpro lessons")).toBeNull();
});

it("offers reconnection instead of starting study after a rejected key", async () => {
  jest.mocked(getActiveBunproApiToken).mockResolvedValue("old-key");
  jest.mocked(getBunproDue).mockRejectedValue(new BunproApiError("expired", 401));
  const view = render(<BunproHomeStudy />);
  expect(await view.findByText("Reconnect Bunpro")).toBeTruthy();
  expect(view.queryByLabelText("Start Bunpro lessons")).toBeNull();
});

it("does not read Bunpro credentials for accounts outside the rollout", async () => {
  mockAuth.userData.username = "SomeoneElse";
  const view = render(<BunproHomeStudy />);
  await act(async () => {});
  expect(view.queryByTestId("bunpro-home-study")).toBeNull();
  expect(getActiveBunproApiToken).not.toHaveBeenCalled();
  expect(getBunproDue).not.toHaveBeenCalled();
});
