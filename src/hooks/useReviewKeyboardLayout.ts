import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  AppState,
  Dimensions,
  Keyboard,
  type KeyboardEvent,
  Platform,
} from "react-native";
import {
  IPHONE_DUO_METRICS,
  isCrossDisplayFrameWidth,
  isIosIpadOrMacFormFactor,
  isIosMultiWindowOrTablet,
} from "../utils/foldable-posture";
import {
  getDefaultDockedKeyboardHeight,
  getMaxDockedKeyboardHeight,
  IOS_SUSPICIOUS_KEYBOARD_HEIGHT_RATIO,
  type KeyboardFrameCoordinates,
  resolveIosKeyboardFrame,
} from "../utils/keyboard-frame";

const FOLD_SETTLE_WINDOW_MS = 650;

interface IosKeyboardState {
  visible: boolean;
  height: number;
  avoidingEnabled: boolean;
  frame: KeyboardFrameCoordinates | null;
  deferredWhileHidden: boolean;
  windowWidthAtEvent: number;
  windowHeightAtEvent: number;
}

export interface UseReviewKeyboardLayoutOptions {
  windowWidth: number;
  windowHeight: number;
  bottomInset: number;
  /** Whether to reserve a posture-calibrated docked keyboard budget (disabled for Anki/audio/iPad/Mac). */
  useDockedBudget: boolean;
  /** Called whenever an iOS keyboard frame or hide event updates state (e.g. clearing retry keyboard tracking). */
  onKeyboardStateChange?: () => void;
  /** Called when the app transitions to background (e.g. stopping voice recognition). */
  onAppBackground?: () => void;
  /** Optional ref checked before applying async Android metrics sync updates. */
  mountedRef?: React.MutableRefObject<boolean>;
}

export interface ReviewKeyboardLayoutState {
  activeKeyboardHeight: number;
  iosKeyboardHeight: number;
  iosKeyboardVisible: boolean;
  iosKeyboardAvoidingEnabled: boolean;
  iosKeyboardAvoidingEnabledRef: React.MutableRefObject<boolean>;
  androidKeyboardHeight: number;
  postureKey: string;
  isIpadOrMacFormFactor: boolean;
  isStackedPhoneWindow: boolean;
  defaultDockedKeyboardHeight: number;
  maxDockedKeyboardHeight: number;
  currentSessionKeyboardHeight: number;
  isTrustedLiveKeyboardHeight: boolean;
  shouldUseDockedKeyboardBudget: boolean;
  stableDockedKeyboardHeight: number;
  sizingKeyboardHeight: number;
  dockedKeyboardInset: number;
  syncAndroidKeyboardMetrics: () => void;
}

/**
 * Shared review-session keyboard tracker and posture-calibrated docked keyboard
 * budget used by both WaniKani (`ReviewQuestionScreen`) and Bunpro
 * (`BunproReviewScreen`).
 *
 * Handles:
 * - iOS foldable cross-display frame stashing and pure synchronous re-evaluation
 * - Clearing dismissed stashed frames once target display dims settle so a
 *   subsequent unfold can never resurrect a dismissed keyboard
 * - Suspicious full-screen iOS external-keyboard frames and AppState recovery
 * - Posture-keyed upward-only session high-water mark with a 650ms fold-settle
 *   window so EN<->JP IME height changes never bounce prompts or poison smaller postures
 */
export function useReviewKeyboardLayout({
  windowWidth,
  windowHeight,
  bottomInset,
  useDockedBudget,
  onKeyboardStateChange,
  onAppBackground,
  mountedRef,
}: UseReviewKeyboardLayoutOptions): ReviewKeyboardLayoutState {
  const internalMountedRef = useRef(true);
  useEffect(() => {
    internalMountedRef.current = true;
    return () => {
      internalMountedRef.current = false;
    };
  }, []);
  const effectiveMountedRef = mountedRef ?? internalMountedRef;

  const [androidKeyboardHeight, setAndroidKeyboardHeight] = useState(0);
  const [iosKeyboardState, setIosKeyboardState] = useState<IosKeyboardState>(() => ({
    visible: false,
    height: 0,
    avoidingEnabled: true,
    frame: null,
    deferredWhileHidden: false,
    windowWidthAtEvent: windowWidth,
    windowHeightAtEvent: windowHeight,
  }));

  const dimsChanged =
    Platform.OS === "ios" &&
    (iosKeyboardState.windowWidthAtEvent !== windowWidth ||
      iosKeyboardState.windowHeightAtEvent !== windowHeight);
  const reevaluatedIosFrame =
    dimsChanged && iosKeyboardState.frame
      ? resolveIosKeyboardFrame(
          iosKeyboardState.frame,
          windowWidth,
          windowHeight,
          IOS_SUSPICIOUS_KEYBOARD_HEIGHT_RATIO,
        )
      : null;

  // Commit settled re-evaluation results during render (React's adjusting-state-on-prop-change
  // pattern) so windowWidthAtEvent/windowHeightAtEvent never remain stale and unfolding back
  // to a previous display can never resurrect a dismissed or pre-fold frame.
  if (dimsChanged && reevaluatedIosFrame) {
    if (reevaluatedIosFrame.kind === "hidden") {
      setIosKeyboardState({
        visible: false,
        height: 0,
        avoidingEnabled: true,
        frame: null,
        deferredWhileHidden: false,
        windowWidthAtEvent: windowWidth,
        windowHeightAtEvent: windowHeight,
      });
    } else if (reevaluatedIosFrame.kind === "suspicious") {
      setIosKeyboardState({
        visible: false,
        height: 0,
        avoidingEnabled: false,
        frame: iosKeyboardState.frame,
        deferredWhileHidden: false,
        windowWidthAtEvent: windowWidth,
        windowHeightAtEvent: windowHeight,
      });
    } else if (reevaluatedIosFrame.kind === "visible") {
      setIosKeyboardState({
        visible: true,
        height: reevaluatedIosFrame.height,
        avoidingEnabled: true,
        frame: iosKeyboardState.frame,
        deferredWhileHidden: false,
        windowWidthAtEvent: windowWidth,
        windowHeightAtEvent: windowHeight,
      });
    }
  }

  const effectiveIosKeyboard = useMemo(() => {
    if (Platform.OS !== "ios") {
      return { visible: false, height: 0, avoidingEnabled: true };
    }
    if (reevaluatedIosFrame) {
      if (reevaluatedIosFrame.kind === "hidden") {
        return { visible: false, height: 0, avoidingEnabled: true };
      }
      if (reevaluatedIosFrame.kind === "suspicious") {
        return { visible: false, height: 0, avoidingEnabled: false };
      }
      if (reevaluatedIosFrame.kind === "visible") {
        return {
          visible: true,
          height: reevaluatedIosFrame.height,
          avoidingEnabled: true,
        };
      }
    }
    if (iosKeyboardState.deferredWhileHidden) {
      return { visible: false, height: 0, avoidingEnabled: true };
    }
    const maxAllowed = Math.round(
      Math.max(1, windowHeight) * IOS_SUSPICIOUS_KEYBOARD_HEIGHT_RATIO,
    );
    if (iosKeyboardState.height >= maxAllowed) {
      return {
        visible: false,
        height: 0,
        avoidingEnabled: iosKeyboardState.avoidingEnabled,
      };
    }
    return {
      visible: iosKeyboardState.visible,
      height: iosKeyboardState.height,
      avoidingEnabled: iosKeyboardState.avoidingEnabled,
    };
  }, [iosKeyboardState, reevaluatedIosFrame, windowHeight]);

  const iosKeyboardHeight = effectiveIosKeyboard.height;
  const iosKeyboardVisible = effectiveIosKeyboard.visible;
  const iosKeyboardAvoidingEnabled = effectiveIosKeyboard.avoidingEnabled;
  const activeKeyboardHeight =
    Platform.OS === "ios" ? iosKeyboardHeight : androidKeyboardHeight;

  const isIpadOrMacFormFactor = isIosIpadOrMacFormFactor();
  const postureKey = `${Math.round(windowWidth)}x${Math.round(windowHeight)}`;
  const postureChangedAtRef = useRef<{ key: string; at: number }>({
    key: postureKey,
    at: 0,
  });
  // A portrait Duo can have a wide, short window below another app. Its
  // keyboard still belongs to the portrait display, not a rotated phone.
  const screen = Dimensions.get("screen");
  const isStackedPhoneWindow =
    Platform.OS === "ios" && !isIpadOrMacFormFactor &&
    windowWidth >= IPHONE_DUO_METRICS.unfoldedPortraitMinWidth &&
    screen.height > screen.width && Math.abs(screen.width - windowWidth) <= 2 &&
    windowHeight < screen.height - 2;
  const keyboardDisplayHeight = isStackedPhoneWindow ? screen.height : windowHeight;
  const defaultDockedKeyboardHeight = getDefaultDockedKeyboardHeight(
    windowWidth,
    keyboardDisplayHeight,
    Platform.OS,
    bottomInset,
  );
  const maxDockedKeyboardHeight = getMaxDockedKeyboardHeight(
    windowWidth,
    keyboardDisplayHeight,
    Platform.OS,
    bottomInset,
  );
  const [sessionKeyboardHeightState, setSessionKeyboardHeightState] = useState<{
    key: string;
    height: number;
  }>(() => ({
    key: postureKey,
    height: defaultDockedKeyboardHeight,
  }));

  const shouldUseDockedKeyboardBudget =
    (Platform.OS === "ios" || Platform.OS === "android") &&
    !isIpadOrMacFormFactor &&
    useDockedBudget &&
    (Platform.OS !== "ios" || iosKeyboardAvoidingEnabled);

  const currentSessionKeyboardHeight =
    Platform.OS === "ios"
      ? defaultDockedKeyboardHeight
      : sessionKeyboardHeightState.key === postureKey
        ? Math.min(
            maxDockedKeyboardHeight,
            Math.max(defaultDockedKeyboardHeight, sessionKeyboardHeightState.height),
          )
        : defaultDockedKeyboardHeight;

  const isSameDisplayLiveKeyboardFrame =
    Platform.OS !== "ios" ||
    isIosMultiWindowOrTablet() ||
    (typeof iosKeyboardState.frame?.width === "number" &&
    Number.isFinite(iosKeyboardState.frame.width) &&
    iosKeyboardState.frame.width > 0
      ? !isCrossDisplayFrameWidth(iosKeyboardState.frame.width, windowWidth)
      : Math.abs(Math.round(iosKeyboardState.windowWidthAtEvent) - Math.round(windowWidth)) <= 2);

  const isTrustedLiveKeyboardHeight =
    activeKeyboardHeight > 0 &&
    activeKeyboardHeight <= maxDockedKeyboardHeight &&
    isSameDisplayLiveKeyboardFrame;

  // On iOS, lock the posture's docked keyboard budget from Frame 0 using the
  // Japanese 10-key Kana Flick + candidate-bar steady-state calibration so
  // switching EN <-> Kana Flick, opening candidate bars, or activating Dictation
  // microphone never mutates prompt size or vertical position mid-posture.
  // In a split pane the difference between English and Kana can be the
  // entire height of the prompt. Size to the validated window-local overlap.
  const iosDockedHeight = isStackedPhoneWindow && isTrustedLiveKeyboardHeight
    ? activeKeyboardHeight
    : defaultDockedKeyboardHeight;
  const stableDockedKeyboardHeight = shouldUseDockedKeyboardBudget
    ? Platform.OS === "ios"
      ? iosDockedHeight
      : isTrustedLiveKeyboardHeight &&
          activeKeyboardHeight > currentSessionKeyboardHeight + 12
        ? activeKeyboardHeight
        : currentSessionKeyboardHeight
    : 0;

  const sizingKeyboardHeight = shouldUseDockedKeyboardBudget
    ? stableDockedKeyboardHeight
    : activeKeyboardHeight;

  const dockedKeyboardInset =
    shouldUseDockedKeyboardBudget && stableDockedKeyboardHeight > 0
      ? Platform.OS === "ios"
        ? Math.max(0, stableDockedKeyboardHeight - bottomInset + 10)
        : stableDockedKeyboardHeight
      : 0;

  const windowDimsRef = useRef({ width: windowWidth, height: windowHeight });
  const iosKeyboardVisibleRef = useRef(false);
  const iosKeyboardAvoidingEnabledRef = useRef(true);
  const onKeyboardStateChangeRef = useRef(onKeyboardStateChange);
  const onAppBackgroundRef = useRef(onAppBackground);
  useLayoutEffect(() => {
    onKeyboardStateChangeRef.current = onKeyboardStateChange;
    onAppBackgroundRef.current = onAppBackground;
  }, [onKeyboardStateChange, onAppBackground]);

  const recordSessionKeyboardHeight = useCallback(
    (
      nextKeyboardHeight: number,
      currentW: number,
      currentH: number,
    ) => {
      if (Platform.OS === "ios" || nextKeyboardHeight <= 0) return;
      const maxDocked = getMaxDockedKeyboardHeight(currentW, currentH);
      // Reject unrealistic / mid-fold Unfolded-height transition spikes so they
      // never poison a smaller posture's (e.g., Duo Cover 466x678) prompt band.
      if (nextKeyboardHeight > maxDocked) return;
      const nextKey = `${Math.round(currentW)}x${Math.round(currentH)}`;
      const defaultForPosture = getDefaultDockedKeyboardHeight(currentW, currentH);
      const isInFoldSettleWindow =
        postureChangedAtRef.current.key === nextKey &&
        postureChangedAtRef.current.at > 0 &&
        Date.now() - postureChangedAtRef.current.at < FOLD_SETTLE_WINDOW_MS;
      setSessionKeyboardHeightState((prev) => {
        if (isInFoldSettleWindow) {
          // Within the initial post-fold settle window, let the final settled
          // same-display keyboard height replace any earlier transient spike.
          const settled = Math.max(defaultForPosture, nextKeyboardHeight);
          if (prev.key === nextKey && prev.height === settled) {
            return prev;
          }
          return { key: nextKey, height: settled };
        }
        const baseline =
          prev.key === nextKey
            ? Math.min(maxDocked, Math.max(defaultForPosture, prev.height))
            : defaultForPosture;
        const resolved =
          nextKeyboardHeight > baseline + 12 ? nextKeyboardHeight : baseline;
        if (prev.key === nextKey && prev.height === resolved) {
          return prev;
        }
        return { key: nextKey, height: resolved };
      });
    },
    [],
  );

  useLayoutEffect(() => {
    const nextPostureKey = `${Math.round(windowWidth)}x${Math.round(windowHeight)}`;
    if (postureChangedAtRef.current.key !== nextPostureKey) {
      postureChangedAtRef.current = { key: nextPostureKey, at: Date.now() };
    }
    windowDimsRef.current = { width: windowWidth, height: windowHeight };
    iosKeyboardVisibleRef.current = iosKeyboardVisible;
    iosKeyboardAvoidingEnabledRef.current = iosKeyboardAvoidingEnabled;
  }, [
    windowWidth,
    windowHeight,
    iosKeyboardVisible,
    iosKeyboardAvoidingEnabled,
  ]);

  // iOS keyboard listeners with cross-display stashing & suspicious-frame protection.
  useEffect(() => {
    if (Platform.OS !== "ios") return;

    const handleKeyboardEvent = (
      event: KeyboardEvent,
      isFrameChangeOnly: boolean,
    ) => {
      const { width: currentWidth, height: currentHeight } = windowDimsRef.current;
      const endCoordinates = event.endCoordinates;
      const resolved = resolveIosKeyboardFrame(
        endCoordinates,
        currentWidth,
        currentHeight,
        IOS_SUSPICIOUS_KEYBOARD_HEIGHT_RATIO,
      );

      if (resolved.kind === "ignore") {
        return;
      }

      if (resolved.kind === "hidden") {
        iosKeyboardVisibleRef.current = false;
        iosKeyboardAvoidingEnabledRef.current = true;
        onKeyboardStateChangeRef.current?.();
        setIosKeyboardState({
          visible: false,
          height: 0,
          avoidingEnabled: true,
          frame: null,
          deferredWhileHidden: false,
          windowWidthAtEvent: currentWidth,
          windowHeightAtEvent: currentHeight,
        });
        return;
      }

      // If keyboard is currently dismissed and iOS emits a cross-display frame change
      // during a fold (e.g. dismissed Cover keyboard sitting offscreen at screenY=678
      // while windowHeight is still 951), stash it for pure re-evaluation once window
      // dims settle instead of falsely flipping keyboard visibility on.
      const isCrossDisplay = isCrossDisplayFrameWidth(
        endCoordinates?.width,
        currentWidth,
      );
      if (
        isFrameChangeOnly &&
        isCrossDisplay &&
        !isIosMultiWindowOrTablet() &&
        !iosKeyboardVisibleRef.current
      ) {
        iosKeyboardAvoidingEnabledRef.current = true;
        onKeyboardStateChangeRef.current?.();
        setIosKeyboardState({
          visible: false,
          height: 0,
          avoidingEnabled: true,
          frame: endCoordinates ?? null,
          deferredWhileHidden: true,
          windowWidthAtEvent: currentWidth,
          windowHeightAtEvent: currentHeight,
        });
        return;
      }

      if (resolved.kind === "suspicious") {
        // Some iOS + external keyboard combinations report a full-screen frame.
        // Disable keyboard avoidance so content doesn't collapse to the top.
        iosKeyboardVisibleRef.current = false;
        iosKeyboardAvoidingEnabledRef.current = false;
        onKeyboardStateChangeRef.current?.();
        setIosKeyboardState({
          visible: false,
          height: 0,
          avoidingEnabled: false,
          frame: endCoordinates ?? null,
          deferredWhileHidden: false,
          windowWidthAtEvent: currentWidth,
          windowHeightAtEvent: currentHeight,
        });
        return;
      }

      iosKeyboardVisibleRef.current = true;
      iosKeyboardAvoidingEnabledRef.current = true;
      onKeyboardStateChangeRef.current?.();
      setIosKeyboardState({
        visible: true,
        height: resolved.height,
        avoidingEnabled: true,
        frame: endCoordinates ?? null,
        deferredWhileHidden: false,
        windowWidthAtEvent: currentWidth,
        windowHeightAtEvent: currentHeight,
      });
    };

    const handleKeyboardDidShow = (event: KeyboardEvent) =>
      handleKeyboardEvent(event, false);
    const handleKeyboardDidChangeFrame = (event: KeyboardEvent) =>
      handleKeyboardEvent(event, true);

    const handleKeyboardDidHide = () => {
      const { width: currentWidth, height: currentHeight } = windowDimsRef.current;
      iosKeyboardVisibleRef.current = false;
      iosKeyboardAvoidingEnabledRef.current = true;
      onKeyboardStateChangeRef.current?.();
      setIosKeyboardState({
        visible: false,
        height: 0,
        avoidingEnabled: true,
        frame: null,
        deferredWhileHidden: false,
        windowWidthAtEvent: currentWidth,
        windowHeightAtEvent: currentHeight,
      });
    };

    const showSubscription = Keyboard.addListener(
      "keyboardDidShow",
      handleKeyboardDidShow,
    );
    const frameSubscription = Keyboard.addListener(
      "keyboardDidChangeFrame",
      handleKeyboardDidChangeFrame,
    );
    const willHideSubscription = Keyboard.addListener(
      "keyboardWillHide",
      handleKeyboardDidHide,
    );
    const hideSubscription = Keyboard.addListener(
      "keyboardDidHide",
      handleKeyboardDidHide,
    );

    return () => {
      showSubscription.remove();
      frameSubscription.remove();
      willHideSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  // Android keyboard listeners.
  useEffect(() => {
    if (Platform.OS !== "android") return;

    const handleKeyboardDidShow = (event: KeyboardEvent) => {
      const nextHeight = Math.max(
        0,
        Math.round(event.endCoordinates?.height ?? 0),
      );
      if (nextHeight > 0) {
        const { width: currentWidth, height: currentHeight } = windowDimsRef.current;
        recordSessionKeyboardHeight(nextHeight, currentWidth, currentHeight);
      }
      setAndroidKeyboardHeight(nextHeight);
    };

    const handleKeyboardDidHide = () => {
      setAndroidKeyboardHeight(0);
    };

    const showSubscription = Keyboard.addListener(
      "keyboardDidShow",
      handleKeyboardDidShow,
    );
    const hideSubscription = Keyboard.addListener(
      "keyboardDidHide",
      handleKeyboardDidHide,
    );

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, [recordSessionKeyboardHeight]);

  // Recover from any transient suspicious iOS keyboard frame fired during app
  // switching and always clear the stashed frame so a later rotation cannot
  // re-evaluate a stale suspicious rect.
  useEffect(() => {
    const subscription = AppState?.addEventListener?.("change", (state) => {
      if (state === "background") {
        onAppBackgroundRef.current?.();
        if (Platform.OS === "ios") {
          iosKeyboardVisibleRef.current = false;
          iosKeyboardAvoidingEnabledRef.current = true;
          const { width: currentWidth, height: currentHeight } = windowDimsRef.current;
          setIosKeyboardState((prev) =>
            prev.avoidingEnabled &&
            prev.frame === null &&
            !prev.visible &&
            prev.height === 0
              ? prev
              : {
                  visible: false,
                  height: 0,
                  avoidingEnabled: true,
                  frame: null,
                  deferredWhileHidden: false,
                  windowWidthAtEvent: currentWidth,
                  windowHeightAtEvent: currentHeight,
                },
          );
        }
      } else if (state === "active" && Platform.OS === "ios") {
        iosKeyboardAvoidingEnabledRef.current = true;
        setIosKeyboardState((prev) =>
          prev.avoidingEnabled && !prev.deferredWhileHidden
            ? prev
            : {
                ...prev,
                avoidingEnabled: true,
                frame: null,
                deferredWhileHidden: false,
              },
        );
      }
    });
    return () => subscription?.remove?.();
  }, []);

  const androidSyncRafRef = useRef<number | null>(null);
  const androidSyncTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (androidSyncRafRef.current !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(androidSyncRafRef.current);
        androidSyncRafRef.current = null;
      }
      if (androidSyncTimeoutRef.current !== null) {
        clearTimeout(androidSyncTimeoutRef.current);
        androidSyncTimeoutRef.current = null;
      }
    };
  }, []);

  const syncAndroidKeyboardMetrics = useCallback(() => {
    if (Platform.OS !== "android") return;

    const syncMetrics = () => {
      if (!effectiveMountedRef.current) return;
      const keyboardMetrics = Keyboard.metrics?.();
      const measuredHeight = Math.max(
        0,
        Math.round(keyboardMetrics?.height ?? 0),
      );
      if (measuredHeight > 0) {
        const { width: currentWidth, height: currentHeight } = windowDimsRef.current;
        recordSessionKeyboardHeight(measuredHeight, currentWidth, currentHeight);
        setAndroidKeyboardHeight(measuredHeight);
      }
    };

    if (androidSyncRafRef.current !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(androidSyncRafRef.current);
    }
    if (androidSyncTimeoutRef.current !== null) {
      clearTimeout(androidSyncTimeoutRef.current);
    }
    androidSyncRafRef.current = requestAnimationFrame(() => {
      androidSyncRafRef.current = null;
      syncMetrics();
    });
    androidSyncTimeoutRef.current = setTimeout(() => {
      androidSyncTimeoutRef.current = null;
      syncMetrics();
    }, 120);
  }, [effectiveMountedRef, recordSessionKeyboardHeight]);

  return {
    activeKeyboardHeight,
    iosKeyboardHeight,
    iosKeyboardVisible,
    iosKeyboardAvoidingEnabled,
    iosKeyboardAvoidingEnabledRef,
    androidKeyboardHeight,
    postureKey,
    isIpadOrMacFormFactor,
    isStackedPhoneWindow,
    defaultDockedKeyboardHeight,
    maxDockedKeyboardHeight,
    currentSessionKeyboardHeight,
    isTrustedLiveKeyboardHeight,
    shouldUseDockedKeyboardBudget,
    stableDockedKeyboardHeight,
    sizingKeyboardHeight,
    dockedKeyboardInset,
    syncAndroidKeyboardMetrics,
  };
}
