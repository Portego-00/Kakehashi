import { Alert } from "react-native";
import { requestReviewExit } from "../requestReviewExit";

afterEach(() => jest.restoreAllMocks());

it("requires confirmation after progress and preserves the session on Cancel", () => {
  const exit = jest.fn();
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  requestReviewExit(3, true, exit);
  expect(alert.mock.calls[0][1]).toMatch(/will be saved/);
  const buttons = alert.mock.calls[0][2]!;
  buttons[0].onPress?.();
  expect(exit).not.toHaveBeenCalled();
  buttons[1].onPress?.();
  expect(exit).toHaveBeenCalledTimes(1);
});

it("allows leaving an untouched session immediately", () => {
  const exit = jest.fn();
  requestReviewExit(0, false, exit);
  expect(exit).toHaveBeenCalledTimes(1);
});
