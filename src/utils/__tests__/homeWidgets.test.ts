import {
  DEFAULT_HOME_WIDGET_ORDER,
  getVisibleHomeWidgetOrder,
  type HomeWidgetId,
} from "../homeWidgets";

it("keeps the carousel on Home by default and restores its saved position", () => {
  expect(getVisibleHomeWidgetOrder(DEFAULT_HOME_WIDGET_ORDER, false)).toContain(
    "extraStudy",
  );
  const order: HomeWidgetId[] = ["lessonsReviews", "extraStudy", "streak"];
  expect(getVisibleHomeWidgetOrder(order, true)).toEqual([
    "lessonsReviews",
    "streak",
  ]);
  expect(getVisibleHomeWidgetOrder(order, false)).toEqual([
    "lessonsReviews",
    "extraStudy",
    "streak",
  ]);
});

it("respects a previously removed carousel after turning the tab off", () => {
  const order: HomeWidgetId[] = ["lessonsReviews", "streak"];
  expect(getVisibleHomeWidgetOrder(order, true)).toEqual(order);
  expect(getVisibleHomeWidgetOrder(order, false)).toEqual(order);
});
