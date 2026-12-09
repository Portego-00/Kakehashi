import { Platform } from "react-native";
import {
  FOLDABLE_LAYOUT_METRICS,
  IPHONE_DUO_METRICS,
  isCrossDisplayFrameWidth,
  isRotatedSameDisplayFrameWidth,
} from "./foldable-posture";

// Some iOS + hardware-keyboard combos report a bogus full-screen keyboard frame
// (>=90% of window height). Rejecting frames at or above this ratio prevents
// collapsing the review pane while still permitting tall Japanese 12-key Kana
// Flick + candidate bar keyboards (~380pt on a 678pt iPhone Duo cover, ~56%).
export const IOS_SUSPICIOUS_KEYBOARD_HEIGHT_RATIO = 0.9;

/**
 * Returns the calibrated steady-state docked software keyboard height for a
 * given window posture so review prompt framing can lock on Frame 0 before
 * the keyboard animates in without over-shrinking short/wide postures.
 */
export function getDefaultDockedKeyboardHeight(
  windowWidth: number,
  windowHeight: number,
  platformOS: string = Platform.OS,
): number {
  const isLandscape = windowWidth > windowHeight;
  if (
    isLandscape &&
    windowHeight <= FOLDABLE_LAYOUT_METRICS.shortLandscapeMaxHeight
  ) {
    return IPHONE_DUO_METRICS.dockedKeyboardHeight.shortLandscape;
  }
  if (platformOS !== "ios") {
    return IPHONE_DUO_METRICS.dockedKeyboardHeight.androidStandardPortrait;
  }
  // Calibrated against real iOS Simulator / hardware Japanese 10-key Kana Flick
  // + candidate/predictive bar steady-state measurements so EN <-> JP <-> Dictation
  // transitions never ratchet or resize prompts mid-question:
  // - Duo Unfolded Landscape (951x669): 271pt (227pt + 44pt candidate bar)
  // - Duo Cover Portrait (466x678) / SE (375x667): 309pt (265pt + 44pt candidate bar)
  // - Duo Unfolded Portrait (669x951): 355pt (311pt + 44pt candidate bar)
  // - Standard tall portrait iPhones (402x874, Pro Max): 345pt (301pt + 44pt candidate bar)
  if (isLandscape && windowWidth >= IPHONE_DUO_METRICS.coverLandscapeMaxWidth) {
    return IPHONE_DUO_METRICS.dockedKeyboardHeight.unfoldedLandscape;
  }
  if (windowHeight <= 720) {
    return IPHONE_DUO_METRICS.dockedKeyboardHeight.coverPortrait;
  }
  if (
    windowWidth >= IPHONE_DUO_METRICS.unfoldedPortraitMinWidth &&
    windowHeight > windowWidth
  ) {
    return IPHONE_DUO_METRICS.dockedKeyboardHeight.unfoldedPortrait;
  }
  return IPHONE_DUO_METRICS.dockedKeyboardHeight.standardPortrait;
}

/**
 * Returns the maximum realistic docked software keyboard height (including JP
 * 10-key candidate bars and emoji pickers) for a window posture. Prevents
 * transient mid-fold / Unfolded-to-Cover handoff heights (e.g., 380-460pt on a
 * 678pt Cover screen) from poisoning the posture's docked prompt budget.
 */
export function getMaxDockedKeyboardHeight(
  windowWidth: number,
  windowHeight: number,
  platformOS: string = Platform.OS,
): number {
  const defaultHeight = getDefaultDockedKeyboardHeight(
    windowWidth,
    windowHeight,
    platformOS,
  );
  const ratioCap = Math.round(
    Math.max(1, windowHeight) * (windowHeight <= 720 ? 0.58 : 0.56),
  );
  return Math.max(defaultHeight + 48, Math.min(ratioCap, defaultHeight + 80));
}

export interface KeyboardFrameCoordinates {
  height?: number;
  width?: number;
  screenX?: number;
  screenY?: number;
}

export type ResolvedIosKeyboardFrame =
  | { kind: "ignore" }
  | { kind: "hidden" }
  | { kind: "suspicious" }
  | { kind: "visible"; height: number };

/**
 * Resolves an iOS UIKeyboard frame notification into a trustworthy keyboard height.
 *
 * On foldable devices like iPhone Duo, `keyboardDidChangeFrame` can fire with the
 * target display's frame (e.g. Cover 466x678 -> height=265, screenY=413) BEFORE
 * React Native updates `useWindowDimensions()` from the old display (e.g. Unfolded
 * 669x951), and iOS also emits transient off-screen frames (screenX=693 or
 * screenY=-48) during display handoff. Never subtract a new-display `screenY` from
 * an old-display `windowHeight`, and ignore off-screen transition artifacts.
 */
export function resolveIosKeyboardFrame(
  endCoordinates: KeyboardFrameCoordinates | null | undefined,
  windowWidth: number,
  windowHeight: number,
  suspiciousRatio = IOS_SUSPICIOUS_KEYBOARD_HEIGHT_RATIO,
): ResolvedIosKeyboardFrame {
  if (!endCoordinates) {
    return { kind: "hidden" };
  }

  const boundedWindowWidth = Math.max(1, Math.round(windowWidth));
  const boundedWindowHeight = Math.max(1, Math.round(windowHeight));
  const reportedHeight = Math.max(0, Math.round(endCoordinates.height ?? 0));
  const hasWidth =
    typeof endCoordinates.width === "number" &&
    Number.isFinite(endCoordinates.width) &&
    endCoordinates.width > 0;
  const reportedWidth = hasWidth
    ? Math.round(endCoordinates.width!)
    : boundedWindowWidth;
  const hasScreenX =
    typeof endCoordinates.screenX === "number" &&
    Number.isFinite(endCoordinates.screenX);
  const reportedScreenX = hasScreenX ? Math.round(endCoordinates.screenX!) : 0;
  const hasScreenY =
    typeof endCoordinates.screenY === "number" &&
    Number.isFinite(endCoordinates.screenY);
  const reportedScreenY = hasScreenY
    ? Math.round(endCoordinates.screenY!)
    : boundedWindowHeight - reportedHeight;

  // Reject off-screen / mid-fold display handoff transition artifacts
  // (e.g. Duo emitting screenX=693 or negative screenY=-48 during hinge sweep).
  if (hasScreenY && reportedScreenY < 0) {
    return { kind: "ignore" };
  }
  if (
    hasScreenX &&
    (reportedScreenX < -2 || reportedScreenX >= boundedWindowWidth)
  ) {
    return { kind: "ignore" };
  }

  if (reportedHeight <= 0) {
    return { kind: "hidden" };
  }

  const sameDisplayWidth = !isCrossDisplayFrameWidth(
    endCoordinates.width,
    boundedWindowWidth,
  );

  if (sameDisplayWidth) {
    if (reportedScreenY >= boundedWindowHeight) {
      return { kind: "hidden" };
    }

    // Use min (not max) with (windowHeight - screenY) so partial dismissal clamps
    // downward while a cross-display fold event without width can never inflate height.
    const visibleHeight = hasScreenY
      ? Math.min(reportedHeight, Math.max(0, boundedWindowHeight - reportedScreenY))
      : reportedHeight;
    if (visibleHeight <= 0) {
      return { kind: "hidden" };
    }

    const maxAllowed = Math.round(boundedWindowHeight * suspiciousRatio);
    if (reportedScreenY <= 1 || visibleHeight >= maxAllowed) {
      return { kind: "suspicious" };
    }

    return { kind: "visible", height: visibleHeight };
  }

  // 90-degree rotation on the same physical display: target height is known exactly
  // (boundedWindowWidth), so a dismissed frame sitting at screenY >= targetHeight is hidden.
  if (isRotatedSameDisplayFrameWidth(endCoordinates.width, boundedWindowHeight)) {
    if (hasScreenY && reportedScreenY >= boundedWindowWidth) {
      return { kind: "hidden" };
    }
    const visibleHeight = hasScreenY
      ? Math.min(reportedHeight, Math.max(0, boundedWindowWidth - reportedScreenY))
      : reportedHeight;
    if (visibleHeight <= 0) {
      return { kind: "hidden" };
    }
    const maxAllowed = Math.round(boundedWindowWidth * suspiciousRatio);
    if ((hasScreenY && reportedScreenY <= 1) || visibleHeight >= maxAllowed) {
      return { kind: "suspicious" };
    }
    return { kind: "visible", height: visibleHeight };
  }

  // Cross-display fold/unfold frame arrived before useWindowDimensions updated:
  // reject dismissed frames sitting at the target display's bottom edge
  // (screenY == targetHeight -> screenY + height == targetHeight + height),
  // then evaluate visible height in the frame's own coordinate space.
  if (hasScreenY && reportedWidth > 0) {
    const yRatio = reportedScreenY / reportedWidth;
    const bottomRatio = (reportedScreenY + reportedHeight) / reportedWidth;
    const isDismissedPortraitFoldable =
      reportedWidth >= 450 && yRatio >= 1.38 && bottomRatio >= 1.54;
    const isDismissedTallPhone =
      reportedWidth < 450 && yRatio >= 1.75 && bottomRatio >= 2.25;
    const isDismissedLandscapeFoldable =
      reportedWidth >= 650 &&
      yRatio >= 0.66 &&
      yRatio <= 0.78 &&
      bottomRatio >= 0.75 &&
      bottomRatio <= 1.35;
    if (
      isDismissedPortraitFoldable ||
      isDismissedTallPhone ||
      isDismissedLandscapeFoldable
    ) {
      return { kind: "hidden" };
    }
  }

  const frameDisplayHeight = Math.max(
    reportedHeight,
    hasScreenY ? reportedScreenY + reportedHeight : boundedWindowHeight,
  );
  const maxAllowedForFrameDisplay = Math.round(
    frameDisplayHeight * suspiciousRatio,
  );
  if (
    (hasScreenY && reportedScreenY <= 1) ||
    reportedHeight >= maxAllowedForFrameDisplay
  ) {
    return { kind: "suspicious" };
  }

  return { kind: "visible", height: reportedHeight };
}
