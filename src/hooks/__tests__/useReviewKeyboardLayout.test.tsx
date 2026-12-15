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

  it("commits visible cross-display re-evaluation dims and cancels Android sync timers on unmount", () => {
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

    // Cross-display Cover frame arrives while currently hidden on Unfolded (deferred)
    emitKeyboard("keyboardDidChangeFrame", {
      endCoordinates: { width: 466, height: 265, screenX: 0, screenY: 413 },
    });
    expect(result.current.iosKeyboardVisible).toBe(false);

    // Dimensions settle to Cover -> visible frame commits with updated windowWidthAtEvent
    rerender({ w: 466, h: 678 });
    expect(result.current.iosKeyboardVisible).toBe(true);
    expect(result.current.iosKeyboardHeight).toBe(265);

    // Android sync timers must be cancelled cleanly on unmount
    Object.defineProperty(Platform, "OS", { configurable: true, value: "android" });
    jest.useFakeTimers();
    const cancelRaf = jest.spyOn(globalThis, "cancelAnimationFrame");
    const clearTimer = jest.spyOn(globalThis, "clearTimeout");
    try {
      const androidHook = renderHook(() =>
        useReviewKeyboardLayout({
          windowWidth: 412,
          windowHeight: 915,
          bottomInset: 24,
          useDockedBudget: true,
        }),
      );
      act(() => {
        androidHook.result.current.syncAndroidKeyboardMetrics();
      });
      androidHook.unmount();
      expect(cancelRaf).toHaveBeenCalled();
      expect(clearTimer).toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it("does not defer iPad Split View full-width keyboardDidChangeFrame events when initially hidden", () => {
    const originalIsPad = Object.getOwnPropertyDescriptor(Platform, "isPad");
    Object.defineProperty(Platform, "isPad", { value: true, configurable: true });
    try {
      const { result } = renderHook(() =>
        useReviewKeyboardLayout({
          windowWidth: 500,
          windowHeight: 768,
          bottomInset: 20,
          useDockedBudget: true,
        }),
      );
      expect(result.current.iosKeyboardVisible).toBe(false);

      // Full-screen-width 55pt hardware-keyboard shortcut bar arrives via frame change only
      emitKeyboard("keyboardDidChangeFrame", {
        endCoordinates: { width: 1024, height: 55, screenX: 0, screenY: 713 },
      });
      expect(result.current.iosKeyboardVisible).toBe(true);
      expect(result.current.iosKeyboardHeight).toBe(55);
    } finally {
      if (originalIsPad) {
        Object.defineProperty(Platform, "isPad", originalIsPad);
      } else {
        delete (Platform as { isPad?: boolean }).isPad;
      }
    }
  });

  it("accepts unfolded iPhone Duo Split View right-pane negative screenX keyboard events (phone idiom) without deferring", () => {
    const { Dimensions } = jest.requireActual("react-native") as typeof import("react-native");
    const originalWindow = Dimensions.get("window");
    const originalScreen = Dimensions.get("screen");
    const originalIsPad = Object.getOwnPropertyDescriptor(Platform, "isPad");
    const originalConstants = Object.getOwnPropertyDescriptor(Platform, "constants");
    try {
      Object.defineProperty(Platform, "isPad", { value: false, configurable: true });
      Object.defineProperty(Platform, "constants", {
        value: { interfaceIdiom: "phone" },
        configurable: true,
      });
      Dimensions.set({
        window: { ...originalWindow, width: 470, height: 669 },
        screen: { ...originalScreen, width: 951, height: 669 },
      });

      const { result } = renderHook(() =>
        useReviewKeyboardLayout({
          windowWidth: 470,
          windowHeight: 669,
          bottomInset: 20,
          useDockedBudget: true,
        }),
      );
      expect(result.current.iosKeyboardVisible).toBe(false);

      // Right pane of Duo Unfolded Landscape Split View (window.origin.x=481 on 951pt screen)
      emitKeyboard("keyboardDidChangeFrame", {
        endCoordinates: { width: 951, height: 227, screenX: -481, screenY: 442 },
      });
      expect(result.current.iosKeyboardVisible).toBe(true);
      expect(result.current.iosKeyboardHeight).toBe(227);

      // Undocking to a floating keyboard hovering above the bottom edge clears docked inset
      // without disabling keyboard avoidance (even when dragged near the top edge)
      emitKeyboard("keyboardDidChangeFrame", {
        endCoordinates: { width: 320, height: 220, screenX: 50, screenY: 0 },
      });
      expect(result.current.iosKeyboardVisible).toBe(false);
      expect(result.current.iosKeyboardHeight).toBe(0);
      expect(result.current.iosKeyboardAvoidingEnabled).toBe(true);

      // Re-open docked 227pt keyboard, then move to opposite Split View pane (screenX: -460)
      emitKeyboard("keyboardDidShow", {
        endCoordinates: { width: 951, height: 227, screenX: -481, screenY: 442 },
      });
      expect(result.current.iosKeyboardVisible).toBe(true);
      expect(result.current.iosKeyboardHeight).toBe(227);

      emitKeyboard("keyboardDidChangeFrame", {
        endCoordinates: { width: 320, height: 220, screenX: -460, screenY: 449 },
      });
      expect(result.current.iosKeyboardVisible).toBe(false);
      expect(result.current.iosKeyboardHeight).toBe(0);
      expect(result.current.iosKeyboardAvoidingEnabled).toBe(true);
    } finally {
      Dimensions.set({ window: originalWindow, screen: originalScreen });
      if (originalIsPad) {
        Object.defineProperty(Platform, "isPad", originalIsPad);
      } else {
        delete (Platform as { isPad?: boolean }).isPad;
      }
      if (originalConstants) {
        Object.defineProperty(Platform, "constants", originalConstants);
      }
    }
  });

  it("collapses stale docked iPad keyboard height to 0 when focus moves to an off-pane or above-window floating keyboard", () => {
    const originalIsPad = Object.getOwnPropertyDescriptor(Platform, "isPad");
    Object.defineProperty(Platform, "isPad", { value: true, configurable: true });
    try {
      const { result } = renderHook(() =>
        useReviewKeyboardLayout({
          windowWidth: 500,
          windowHeight: 834,
          bottomInset: 20,
          useDockedBudget: true,
        }),
      );

      // 1. Docked 320pt keyboard opens in our iPad Split View pane
      emitKeyboard("keyboardDidShow", {
        endCoordinates: { width: 1024, screenX: 0, height: 320, screenY: 514 },
      });
      expect(result.current.iosKeyboardVisible).toBe(true);
      expect(result.current.iosKeyboardHeight).toBe(320);

      // 2. Focus moves to an off-pane Slide Over / floating keyboard to the right (screenX: 524)
      emitKeyboard("keyboardDidChangeFrame", {
        endCoordinates: { width: 320, screenX: 524, height: 250, screenY: 584 },
      });
      expect(result.current.iosKeyboardVisible).toBe(false);
      expect(result.current.iosKeyboardHeight).toBe(0);
      expect(result.current.iosKeyboardAvoidingEnabled).toBe(true);

      // 3. Re-open docked 320pt keyboard, then move to an off-pane keyboard to the left (screenX: -484)
      emitKeyboard("keyboardDidShow", {
        endCoordinates: { width: 1024, screenX: -524, height: 320, screenY: 514 },
      });
      expect(result.current.iosKeyboardVisible).toBe(true);
      expect(result.current.iosKeyboardHeight).toBe(320);

      emitKeyboard("keyboardDidChangeFrame", {
        endCoordinates: { width: 320, screenX: -484, height: 250, screenY: 584 },
      });
      expect(result.current.iosKeyboardVisible).toBe(false);
      expect(result.current.iosKeyboardHeight).toBe(0);
      expect(result.current.iosKeyboardAvoidingEnabled).toBe(true);

      // 4. Re-open docked 320pt keyboard, then move to completely above a Stage Manager window
      emitKeyboard("keyboardDidShow", {
        endCoordinates: { width: 1024, screenX: 0, height: 320, screenY: 514 },
      });
      expect(result.current.iosKeyboardVisible).toBe(true);
      expect(result.current.iosKeyboardHeight).toBe(320);

      emitKeyboard("keyboardDidChangeFrame", {
        endCoordinates: { width: 320, screenX: 100, height: 250, screenY: -280 },
      });
      expect(result.current.iosKeyboardVisible).toBe(false);
      expect(result.current.iosKeyboardHeight).toBe(0);
      expect(result.current.iosKeyboardAvoidingEnabled).toBe(true);
    } finally {
      if (originalIsPad) {
        Object.defineProperty(Platform, "isPad", originalIsPad);
      } else {
        delete (Platform as { isPad?: boolean }).isPad;
      }
    }
  });
});
