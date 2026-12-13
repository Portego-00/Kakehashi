import { fireEvent, render, waitFor } from "@testing-library/react-native";
import React from "react";
import { ScrollView, StyleSheet } from "react-native";

import {
  createDefaultSearchFilters,
  SearchFilterModal,
} from "../SearchFilterModal";

jest.mock("react-native-reanimated", () => ({
  __esModule: true,
  default: { View: jest.requireActual("react-native").View },
  Easing: { bezier: () => 0 },
  ReduceMotion: { System: "system" },
  useSharedValue: (value: number) => ({ value }),
  useAnimatedStyle: (updater: () => object) => updater(),
  withTiming: (value: number) => value,
}));

jest.mock("@expo/vector-icons", () => {
  const React = jest.requireActual("react");
  const { Text } = jest.requireActual("react-native");
  return {
    Ionicons: ({ name }: { name: string }) =>
      React.createElement(Text, null, name),
  };
});

describe("SearchFilterModal vocabulary types", () => {
  const subjects = [
    { object: "vocabulary", data: { parts_of_speech: ["verbal noun", "noun"] } },
    { object: "vocabulary", data: { parts_of_speech: ["proper noun"] } },
  ];

  it("applies study preferences only on confirmation", () => {
    const apply = jest.fn();
    const screen = render(<SearchFilterModal visible currentFilters={createDefaultSearchFilters()}
      studyOptions={{ hideMeanings: false, listOrder: "level" }} onApplyStudyOptions={apply}
      onApply={jest.fn()} onClose={jest.fn()} />);
    expect(screen.queryByText("Newest first")).toBeNull();
    expect(screen.queryByLabelText("Hide meanings while selecting")).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "List display" }));
    fireEvent.press(screen.getByRole("radio", { name: "Newest first" }));
    fireEvent(screen.getByLabelText("Hide meanings while selecting"), "valueChange", true);
    fireEvent.press(screen.getByRole("button", { name: "List display" }));
    expect(screen.getByText("Newest first · Meanings hidden")).toBeTruthy();
    expect(screen.getByLabelText("List display").props.accessibilityValue.text).toBe("Newest first · Meanings hidden");
    expect(screen.queryByLabelText("Hide meanings while selecting")).toBeNull();
    expect(apply).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText("Apply Filters"));
    expect(apply).toHaveBeenCalledWith({ hideMeanings: true, listOrder: "addedDesc" });
  });

  it("reopens list display collapsed and discards unconfirmed preferences", () => {
    const props = {
      currentFilters: createDefaultSearchFilters(),
      studyOptions: { hideMeanings: false, listOrder: "level" as const },
      onApplyStudyOptions: jest.fn(),
      onApply: jest.fn(),
      onClose: jest.fn(),
    };
    const screen = render(<SearchFilterModal {...props} visible />);
    fireEvent.press(screen.getByLabelText("List display"));
    fireEvent.press(screen.getByRole("radio", { name: "Oldest first" }));
    screen.rerender(<SearchFilterModal {...props} visible={false} />);
    screen.rerender(<SearchFilterModal {...props} visible />);

    expect(screen.getByLabelText("List display").props.accessibilityState.expanded).toBe(false);
    expect(screen.getByLabelText("List display").props.accessibilityValue.text).toBe("Level");
    expect(props.onApplyStudyOptions).not.toHaveBeenCalled();
  });

  it("keeps selections pending until Apply and clears them without changing subject types", () => {
    const currentFilters = createDefaultSearchFilters();
    const onApply = jest.fn();
    const screen = render(
      <SearchFilterModal
        visible
        currentFilters={currentFilters}
        subjects={subjects}
        onClose={jest.fn()}
        onApply={onApply}
      />,
    );

    expect(screen.queryByLabelText("Verbal noun vocabulary type")).toBeNull();
    fireEvent.press(screen.getByLabelText("Vocab type: All"));
    fireEvent.press(screen.getByLabelText("Verbal noun vocabulary type"));
    fireEvent.press(screen.getByLabelText("Proper noun vocabulary type"));

    expect(screen.getByLabelText("Vocab type: 2 selected")).toBeTruthy();
    expect(currentFilters.vocabularyTypes).toEqual([]);
    expect(onApply).not.toHaveBeenCalled();

    fireEvent.press(screen.getByRole("button", { name: "Apply Filters" }));
    expect(onApply.mock.calls[0][0].vocabularyTypes).toEqual([
      "verbal noun",
      "proper noun",
    ]);
    expect(onApply.mock.calls[0][0].types).toEqual(currentFilters.types);

    fireEvent.press(screen.getByLabelText("Clear vocabulary types"));
    fireEvent.press(screen.getByRole("button", { name: "Apply Filters" }));
    expect(onApply.mock.calls[1][0].vocabularyTypes).toEqual([]);
  });

  it("discards pending changes when closed and reopened", () => {
    const currentFilters = {
      ...createDefaultSearchFilters(),
      vocabularyTypes: ["proper noun"],
    };
    const props = {
      currentFilters,
      subjects,
      onClose: jest.fn(),
      onApply: jest.fn(),
    };
    const screen = render(<SearchFilterModal {...props} visible />);

    fireEvent.press(screen.getByLabelText("Vocab type: Proper noun"));
    fireEvent.press(screen.getByLabelText("Verbal noun vocabulary type"));
    screen.rerender(<SearchFilterModal {...props} visible={false} />);
    screen.rerender(<SearchFilterModal {...props} visible />);

    expect(screen.getByLabelText("Vocab type: Proper noun")).toBeTruthy();
    expect(currentFilters.vocabularyTypes).toEqual(["proper noun"]);
    expect(props.onApply).not.toHaveBeenCalled();
  });
});

describe("Custom Review date controls", () => {
  it("picks both range endpoints in the calendar and keeps them ordered", () => {
    const onApply = jest.fn();
    const screen = render(<SearchFilterModal visible showDateFilters currentFilters={{ ...createDefaultSearchFilters(), studyDate: { field: "unlocked_at", period: "custom", from: "2020-10-01", to: "2020-10-03" } }} onClose={jest.fn()} onApply={onApply} />);
    const dayLabel = (day: number) => new Date(2020, 9, day).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
    expect(screen.queryByLabelText(dayLabel(2))).toBeNull();
    fireEvent.press(screen.getByLabelText("Start date"));
    fireEvent.press(screen.getByLabelText(dayLabel(2)));
    expect(screen.queryByLabelText(dayLabel(1))).toBeNull();
    fireEvent.press(screen.getByLabelText("End date"));
    fireEvent.press(screen.getByLabelText(dayLabel(1)));
    fireEvent.press(screen.getByRole("button", { name: "Apply Filters" }));
    expect(onApply.mock.calls[0][0].studyDate).toEqual({ field: "unlocked_at", period: "custom", from: "2020-10-01", to: "2020-10-01" });
  });
  it("keeps a calendar range pending until Apply and clears it with Any date", () => {
    const currentFilters = createDefaultSearchFilters();
    const onApply = jest.fn();
    const screen = render(<SearchFilterModal visible showDateFilters currentFilters={currentFilters} onClose={jest.fn()} onApply={onApply} />);
    fireEvent.press(screen.getByLabelText("Lesson completed"));
    expect(screen.getByLabelText("Start date")).toBeTruthy();
    expect(screen.getByLabelText("End date")).toBeTruthy();
    expect(screen.queryByLabelText("Choose month and year")).toBeNull();
    fireEvent.press(screen.getByLabelText("Start date"));
    expect(screen.getByLabelText("Choose month and year")).toBeTruthy();
    expect(currentFilters.studyDate).toBeUndefined();
    expect(onApply).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole("button", { name: "Apply Filters" }));
    expect(onApply.mock.calls[0][0].studyDate).toMatchObject({ field: "started_at", period: "custom" });
    fireEvent.press(screen.getByLabelText("Any date"));
    fireEvent.press(screen.getByRole("button", { name: "Apply Filters" }));
    expect(onApply.mock.calls[1][0].studyDate).toBeNull();
  });

  it("does not show date controls on other filter screens", () => {
    const screen = render(<SearchFilterModal visible currentFilters={createDefaultSearchFilters()} onClose={jest.fn()} onApply={jest.fn()} />);
    expect(screen.queryByText("Lesson completed")).toBeNull();
    expect(screen.queryByText("List display")).toBeNull();
  });
});

jest.mock("expo-blur", () => {
  const { View } = jest.requireActual("react-native");
  return { BlurView: View };
});

jest.mock("../../utils/subjectColors", () => ({
  useSubjectColors: () => ({
    radical: "#0088cc",
    kanji: "#cc0088",
    vocabulary: "#8800cc",
  }),
}));

jest.mock("../../utils/theme", () => ({
  useTheme: () => ({
    theme: {
      isDark: false,
      cardBackground: "#ffffff",
      backgroundColor: "#f5f5f5",
      border: "#dddddd",
      error: "#dc2626",
      primary: "#6d28d9",
      textColor: "#111111",
      textSecondary: "#666666",
      textLight: "#888888",
    },
  }),
}));

describe("SearchFilterModal frequency filters", () => {
  it("allows dragging the filter contents to dismiss the keyboard", () => {
    const screen = render(<SearchFilterModal visible currentFilters={createDefaultSearchFilters()}
      onClose={jest.fn()} onApply={jest.fn()} showFrequencyFilters />);
    expect(screen.getByTestId("search-filter-sections").props.keyboardDismissMode).toBe("interactive");
  });

  it("scrolls to the frequency field on focus without scrolling back while typing", () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
    try {
      const screen = render(<SearchFilterModal visible currentFilters={createDefaultSearchFilters()}
        onClose={jest.fn()} onApply={jest.fn()} showFrequencyFilters />);
      fireEvent(screen.getByTestId("frequency-filter-section"), "layout", {
        nativeEvent: { layout: { x: 0, y: 300, width: 300, height: 100 } },
      });
      const input = screen.getByLabelText("Maximum word frequency rank");
      fireEvent(input, "focus");
      expect(scrollTo).toHaveBeenCalledWith({ y: 300, animated: true });
      scrollTo.mockClear();
      fireEvent.changeText(input, "2");
      fireEvent.changeText(input, "20");
      expect(screen.getByLabelText("Maximum word frequency rank").props.value).toBe("20");
      expect(scrollTo).not.toHaveBeenCalled();
    } finally {
      scrollTo.mockRestore();
    }
  });

  it("applies any valid maximum rank when frequency filters are enabled", async () => {
    const onApply = jest.fn();
    const screen = render(
      <SearchFilterModal
        visible
        currentFilters={createDefaultSearchFilters()}
        onClose={jest.fn()}
        onApply={onApply}
        showFrequencyFilters
      />,
    );

    const maximumRankInput = await waitFor(() =>
      screen.getByLabelText("Maximum word frequency rank"),
    );

    expect(StyleSheet.flatten(maximumRankInput.props.style).minHeight).toBe(
      44,
    );

    fireEvent.changeText(maximumRankInput, "3471");
    expect(
      screen.getByLabelText("Radicals subject type filter").props
        .accessibilityState,
    ).toEqual({ checked: false, disabled: true });
    expect(
      screen.getByLabelText("Vocabulary subject type filter").props
        .accessibilityState,
    ).toEqual({ checked: true, disabled: true });
    fireEvent.press(screen.getByText("Apply Filters"));

    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply.mock.calls[0][0].maxFrequencyRank).toBe(3471);
  });

  it("exposes SRS choices as selected, full-size checkboxes", async () => {
    const screen = render(
      <SearchFilterModal
        visible
        currentFilters={createDefaultSearchFilters()}
        onClose={jest.fn()}
        onApply={jest.fn()}
      />,
    );

    const burnedFilter = await waitFor(() =>
      screen.getByLabelText("Burned SRS filter"),
    );

    expect(burnedFilter.props.accessibilityRole).toBe("checkbox");
    expect(burnedFilter.props.accessibilityState).toEqual({ checked: true });
    expect(StyleSheet.flatten(burnedFilter.props.style).minHeight).toBe(44);
  });

  it("keeps invalid ranks from being applied and treats blank as Any", async () => {
    const onApply = jest.fn();
    const screen = render(
      <SearchFilterModal
        visible
        currentFilters={createDefaultSearchFilters()}
        onClose={jest.fn()}
        onApply={onApply}
        showFrequencyFilters
      />,
    );

    const maximumRankInput = await waitFor(() =>
      screen.getByLabelText("Maximum word frequency rank"),
    );
    fireEvent.changeText(maximumRankInput, "0");

    expect(screen.getByText("Enter a whole number greater than 0.")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Apply Filters" }).props
        .accessibilityState,
    ).toEqual({ disabled: true });

    fireEvent.press(screen.getByLabelText("Clear maximum word frequency rank"));
    fireEvent.press(screen.getByText("Apply Filters"));

    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply.mock.calls[0][0].maxFrequencyRank).toBeNull();
  });

  it("offers an inline opt-in before frequency lookups are enabled", async () => {
    const onEnableFrequencyFilters = jest.fn();
    const screen = render(
      <SearchFilterModal
        visible
        currentFilters={createDefaultSearchFilters()}
        onClose={jest.fn()}
        onApply={jest.fn()}
        showFrequencyFilters
        frequencyFiltersEnabled={false}
        onEnableFrequencyFilters={onEnableFrequencyFilters}
      />,
    );

    expect(
      screen.queryByLabelText("Maximum word frequency rank"),
    ).toBeNull();
    fireEvent.press(await screen.findByText("Enable Frequency Filtering"));

    expect(onEnableFrequencyFilters).toHaveBeenCalledTimes(1);
  });

  it("keeps frequency controls out of screens that do not opt in", () => {
    const screen = render(
      <SearchFilterModal
        visible
        currentFilters={createDefaultSearchFilters()}
        onClose={jest.fn()}
        onApply={jest.fn()}
      />,
    );

    expect(screen.queryByText("Word Frequency")).toBeNull();
    expect(
      screen.queryByLabelText("Maximum word frequency rank"),
    ).toBeNull();
  });
});
