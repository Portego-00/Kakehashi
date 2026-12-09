import { act, renderHook } from "@testing-library/react-native";
import { AppState, Keyboard, Platform } from "react-native";
import { useReviewKeyboardLayout } from "../useReviewKeyboardLayout";

type Listener = (payload?: unknown) => void;

describe("useReviewKeyboardLayout", () => {
  const originalPlatform = Platform.OS;
  let keyboardListeners: Record<string, Set<Listener>>;
  let appStateListeners: Set<(state: string) => void>;

  const emitKeyboard = (name: string, payload?: unknown) => {
    act(() => {
      for (const listener of keyboardListeners[name] ?? []) {
        listener(payload);
      }
    });
  };

  const emitAppState = (state: string) => {
    act(() => {
      for (const listener of appStateListeners) {
        listener(state);
      }
    });
  };

  beforeEach(() => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    keyboardListeners = {};
    appStateListeners = new Set();

    jest
      .spyOn(Keyboard, "addListener")
      .mockImplementation(((name: string, cb: Listener) => {
        if (!keyboardListeners[name]) {
          keyboardListeners[name] = new Set();
        }
        keyboardListeners[name].add(cb);
        return {
          remove: () => {
            keyboardListeners[name]?.delete(cb);
          },
        };
      }) as typeof Keyboard.addListener);

    jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation(((_event: string, cb: (state: string) => void) => {
        appStateListeners.add(cb);
        return {
          remove: () => {
            appStateListeners.delete(cb);
          },
        };
      }) as typeof AppState.addEventListener);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: originalPlatform,
    });
  });

  it("clears the stashed suspicious iOS frame on AppState recovery so a later fold/rotation cannot re-disable avoidance", () => {
    const { result, rerender } = renderHook(
      ({ w, h }: { w: number; h: number }) =>
        useReviewKeyboardLayout({
          windowWidth: w,
          windowHeight: h,
          bottomInset: 34,
          useDockedBudget: true,
        }),
      { initialProps: { w: 669, h: 951 } },
    );

    // 1. Suspicious full-screen external-keyboard frame disables avoidance.
    emitKeyboard("keyboardDidChangeFrame", {
      endCoordinates: { width: 669, height: 951, screenX: 0, screenY: 0 },
    });
    expect(result.current.iosKeyboardAvoidingEnabled).toBe(false);

    // 2. Returning to active recovers avoidance AND clears the stashed suspicious frame.
    emitAppState("active");
    expect(result.current.iosKeyboardAvoidingEnabled).toBe(true);

    // 3. Rotating/folding later must NOT re-evaluate the cleared suspicious frame and disable avoidance again.
    rerender({ w: 466, h: 678 });
    expect(result.current.iosKeyboardAvoidingEnabled).toBe(true);
    expect(result.current.iosKeyboardHeight).toBe(0);
  });

  it("permanently clears a stashed dismissed frame once target dims settle so unfolding back never resurrects it", () => {
    const { result, rerender } = renderHook(
      ({ w, h }: { w: number; h: number }) =>
        useReviewKeyboardLayout({
          windowWidth: w,
          windowHeight: h,
          bottomInset: 34,
          useDockedBudget: true,
        }),
      { initialProps: { w: 669, h: 951 } },
    );

    // Widthless Cover bottom-edge dismissed frame arrives while still on Unfolded (669x951)
    emitKeyboard("keyboardDidChangeFrame", {
      endCoordinates: { height: 265, screenY: 678 },
    });
    expect(result.current.iosKeyboardVisible).toBe(true);

    // Window folds to Cover (466x678) -> frame resolves as hidden and clears stashed frame
    rerender({ w: 466, h: 678 });
    expect(result.current.iosKeyboardVisible).toBe(false);
    expect(result.current.iosKeyboardHeight).toBe(0);

    // Unfolding back to 669x951 must NOT resurrect the dismissed keyboard
    rerender({ w: 669, h: 951 });
    expect(result.current.iosKeyboardVisible).toBe(false);
    expect(result.current.iosKeyboardHeight).toBe(0);
  });

  it("keeps stableDockedKeyboardHeight and dockedKeyboardInset 100% invariant on Duo Cover across English, 10-key Kana Flick, Dictation mic expansion, and dismissal", () => {
    const { result } = renderHook(() =>
      useReviewKeyboardLayout({
        windowWidth: 466,
        windowHeight: 678,
        bottomInset: 34,
        useDockedBudget: true,
      }),
    );

    const initialDockedHeight = result.current.stableDockedKeyboardHeight;
    const initialDockedInset = result.current.dockedKeyboardInset;
    expect(initialDockedHeight).toBe(309);
    expect(initialDockedInset).toBe(285);

    for (const h of [265, 309, 340, 380, 55, 0]) {
      emitKeyboard("keyboardDidChangeFrame", {
        endCoordinates: {
          width: 466,
          height: h,
          screenX: 0,
          screenY: h > 0 ? 678 - h : 678,
        },
      });
      expect(result.current.stableDockedKeyboardHeight).toBe(initialDockedHeight);
      expect(result.current.sizingKeyboardHeight).toBe(initialDockedHeight);
      expect(result.current.dockedKeyboardInset).toBe(initialDockedInset);
    }
  });
});
