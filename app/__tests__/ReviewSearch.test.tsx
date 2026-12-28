import React from "react";
import { render } from "@testing-library/react-native";
import ReviewSearchScreen from "../(app)/review-search";
import { supportsNativeTabs } from "../../src/utils/nativeTabs";

const mockHeader = jest.fn();
const mockSetParams = jest.fn();
const mockParams: { provider?: string } = {};

jest.mock("expo-router", () => ({
  Stack: { Screen: (props: unknown) => { mockHeader(props); return null; } },
  useRouter: () => ({ setParams: mockSetParams }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../../src/screens/SubjectSearchScreen", () => () => null);
jest.mock("../../src/utils/nativeTabs", () => ({ supportsNativeTabs: jest.fn() }));
jest.mock("../../src/utils/theme", () => ({ useTheme: () => ({ theme: { backgroundColor: "#fff" } }) }));
jest.mock("../../src/utils/store", () => ({ useAuthStore: () => ({ userData: { username: "Portego" } }) }));
jest.mock("../../src/utils/bunproApi", () => ({ searchBunproReviewables: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
  mockParams.provider = "bunpro";
  jest.mocked(supportsNativeTabs).mockReturnValue(true);
});

it("uses the stack header for Bunpro search and keeps the review as the only Back destination", () => {
  const view = render(<ReviewSearchScreen />);
  expect(view.getByText("Search Bunpro")).toBeTruthy();
  expect(view.queryByText("Bunpro Search")).toBeNull();
  const { options } = mockHeader.mock.calls[0][0];
  expect(options).toMatchObject({
    headerShown: true,
    headerBackButtonMenuEnabled: false,
    headerSearchBarOptions: { placeholder: "Search Bunpro grammar or vocabulary...", hideNavigationBar: false },
  });
  options.headerSearchBarOptions.onChangeText({ nativeEvent: { text: "です" } });
  expect(mockSetParams).toHaveBeenCalledWith({ query: "です" });
});

it("offers an inline Bunpro field when native search is unavailable", () => {
  jest.mocked(supportsNativeTabs).mockReturnValue(false);
  const view = render(<ReviewSearchScreen />);
  expect(view.getByPlaceholderText(/Search Bunpro grammar/)).toBeTruthy();
  expect(mockHeader.mock.calls[0][0].options.headerShown).toBe(true);
});

it("keeps WaniKani search as the default", () => {
  delete mockParams.provider;
  const view = render(<ReviewSearchScreen />);
  expect(view.queryByText("Search Bunpro")).toBeNull();
  expect(mockHeader.mock.calls[0][0].options.headerSearchBarOptions.placeholder)
    .toBe("Kanji, vocab, meanings, or radicals");
});
