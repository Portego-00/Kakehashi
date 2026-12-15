import { Dimensions, Platform } from "react-native";
import type { EdgeInsets } from "react-native-safe-area-context";
import { isIOSOnMac } from "./platformSupport";

/**
 * Shared cross-platform foldable / compact-viewport layout thresholds.
 */
export const FOLDABLE_LAYOUT_METRICS = {
  shortLandscapeMaxHeight: 500,
} as const;

/**
 * Model-calibrated geometry constants for iPhone Duo's 5 hardware postures
 * (Cover Portrait 466x678, Cover Landscape-Left/Right 678x466, Unfolded
 * Portrait 669x951, Unfolded Landscape 951x669) and standard iOS fallbacks.
 */
export const IPHONE_DUO_METRICS = {
  sideRailInsetThreshold: 70,
  sideTabRailInsetThreshold: 60,
  unfoldedPortraitMinTopInset: 76,
  unfoldedPortraitMinWidth: 600,
  coverLandscapeMaxWidth: 760,
  coverPortraitIdleOcclusionBottom: 174,
  unfoldedLandscapeIdleOcclusionBottom: 124,
  coverLandscapeIdleOcclusionBottom: 173,
  unfoldedPortraitIdleHeaderOcclusionWidth: 144,
  dockedKeyboardHeight: {
    homeButtonPortrait: 260,
    coverPortrait: 309,
    unfoldedLandscape: 271,
    unfoldedPortrait: 355,
    standardPortrait: 345,
    androidStandardPortrait: 301,
    shortLandscape: 216,
  },
} as const;

export type IosDuoPostureKind =
  | "none"
  | "cover-portrait"
  | "cover-landscape-left"
  | "cover-landscape-right"
  | "unfolded-portrait"
  | "unfolded-landscape";

export interface IosDuoPosture {
  kind: IosDuoPostureKind;
  isLandscape: boolean;
  isWideLandscape: boolean;
  isCoverLandscapeBounds: boolean;
  isSingleRightRail: boolean;
  isSingleLeftRail: boolean;
  isSingleSidedSideRail: boolean;
  isCoverPortraitSideRail: boolean;
  isUnfoldedPortraitInlineHeader: boolean;
  /**
   * True on Duo Cover Portrait and Unfolded Landscape where the vertical
   * 84pt status rail occupies only the top-right corner (`insets.top === 0`,
   * `insets.right >= 70`, `insets.left === 0`, and no bottom-right occlusion).
   */
  isTopRightRailPosture: boolean;
  /**
   * True on iOS right-inset postures where lower full-width review regions
   * below top-right occlusion can safely reclaim the right rail.
   */
  hasReclaimableRightRail: boolean;
  /** True when a single-sided native side tab rail is active (`left >= 60` XOR `right >= 60`). */
  hasSideTabRail: boolean;
}

/**
 * Classifies the current iPhone Duo hardware posture from live safe-area
 * insets, window dimensions, and optional iOS 27.1+ system occlusion state.
 */
export function getIosDuoPosture(
  insets: EdgeInsets,
  windowWidth: number,
  windowHeight: number,
  occlusion?: { hasBottomRightOcclusion?: boolean },
  platformOS: string = Platform.OS,
): IosDuoPosture {
  const isIos = platformOS === "ios";
  const isIpadOrMac = isIosIpadOrMacFormFactor(platformOS);
  const isLandscape = windowWidth > windowHeight;
  const isPortrait = windowHeight > windowWidth;
  const isCoverLandscapeBounds =
    isLandscape && windowWidth < IPHONE_DUO_METRICS.coverLandscapeMaxWidth;
  const isWideLandscape =
    isLandscape && windowWidth >= IPHONE_DUO_METRICS.coverLandscapeMaxWidth;

  const isSingleRightRail =
    isIos &&
    insets.top === 0 &&
    insets.right >= IPHONE_DUO_METRICS.sideRailInsetThreshold &&
    insets.left === 0;
  const isSingleLeftRail =
    isIos &&
    insets.top === 0 &&
    insets.left >= IPHONE_DUO_METRICS.sideRailInsetThreshold &&
    insets.right === 0;
  const isSingleSidedSideRail = isSingleRightRail || isSingleLeftRail;
  const isCoverPortraitSideRail = isPortrait && isSingleSidedSideRail;
  const isUnfoldedPortraitInlineHeader =
    isIos &&
    !isIpadOrMac &&
    isPortrait &&
    insets.top >= IPHONE_DUO_METRICS.unfoldedPortraitMinTopInset &&
    insets.left === 0 &&
    insets.right === 0 &&
    windowWidth >= IPHONE_DUO_METRICS.unfoldedPortraitMinWidth;

  const hasBottomRightOcclusion = occlusion?.hasBottomRightOcclusion === true;
  const isTopRightRailPosture =
    isSingleRightRail && !isCoverLandscapeBounds && !hasBottomRightOcclusion;
  const hasReclaimableRightRail =
    isIos &&
    insets.left === 0 &&
    insets.right > 0 &&
    !isCoverLandscapeBounds &&
    !hasBottomRightOcclusion;
  const hasSideTabRail =
    isIos &&
    (insets.left >= IPHONE_DUO_METRICS.sideTabRailInsetThreshold) !==
      (insets.right >= IPHONE_DUO_METRICS.sideTabRailInsetThreshold);

  let kind: IosDuoPostureKind = "none";
  if (isCoverPortraitSideRail) {
    kind = "cover-portrait";
  } else if (isSingleLeftRail && isCoverLandscapeBounds) {
    kind = "cover-landscape-left";
  } else if (isSingleRightRail && isCoverLandscapeBounds) {
    kind = "cover-landscape-right";
  } else if (isSingleRightRail && isWideLandscape) {
    kind = "unfolded-landscape";
  } else if (isUnfoldedPortraitInlineHeader) {
    kind = "unfolded-portrait";
  }

  return {
    kind,
    isLandscape,
    isWideLandscape,
    isCoverLandscapeBounds,
    isSingleRightRail,
    isSingleLeftRail,
    isSingleSidedSideRail,
    isCoverPortraitSideRail,
    isUnfoldedPortraitInlineHeader,
    isTopRightRailPosture,
    hasReclaimableRightRail,
    hasSideTabRail,
  };
}

/**
 * Returns true on iPad and macOS Catalyst/iOS-on-Mac where hardware or floating
 * keyboards should not reserve a docked phone keyboard budget.
 */
export function isIosIpadOrMacFormFactor(platformOS: string = Platform.OS): boolean {
  if (platformOS !== "ios") {
    return false;
  }
  const interfaceIdiom = (
    Platform.constants as { interfaceIdiom?: string } | undefined
  )?.interfaceIdiom;
  return (
    (Platform as { isPad?: boolean }).isPad === true ||
    interfaceIdiom === "pad" ||
    interfaceIdiom === "mac" ||
    (platformOS === Platform.OS && isIOSOnMac())
  );
}

/**
 * Returns true when running inside a non-full-screen iOS multi-window container
 * (iPhone Duo Split View / Slide Over / Stage Manager where `Platform.isPad` is
 * false, as well as iPad Split View / Slide Over / Stage Manager) where
 * `Dimensions.get("window")` is strictly smaller than `Dimensions.get("screen")`.
 *
 * Compares both same and 90-degree-swapped orientations so a full-screen phone
 * or Duo display rotation never misclassifies as multi-window.
 */
export function isIosNonFullScreenWindow(
  platformOS: string = Platform.OS,
): boolean {
  if (platformOS !== "ios") {
    return false;
  }
  const win = Dimensions.get("window");
  const scr = Dimensions.get("screen");
  if (
    !win ||
    !scr ||
    !Number.isFinite(win.width) ||
    !Number.isFinite(win.height) ||
    !Number.isFinite(scr.width) ||
    !Number.isFinite(scr.height) ||
    win.width <= 0 ||
    win.height <= 0 ||
    scr.width <= 0 ||
    scr.height <= 0
  ) {
    return false;
  }
  const matchesSameOrientation =
    Math.abs(win.width - scr.width) <= 2 &&
    Math.abs(win.height - scr.height) <= 2;
  const matchesSwappedOrientation =
    Math.abs(win.width - scr.height) <= 2 &&
    Math.abs(win.height - scr.width) <= 2;
  if (matchesSameOrientation || matchesSwappedOrientation) {
    return false;
  }
  const winMin = Math.min(win.width, win.height);
  const winMax = Math.max(win.width, win.height);
  const scrMin = Math.min(scr.width, scr.height);
  const scrMax = Math.max(scr.width, scr.height);
  return winMin < scrMin - 2 || winMax < scrMax - 2;
}

/**
 * Returns true on iPad/Mac OR inside any non-full-screen iOS multi-window
 * container (including unfolded iPhone Duo Split View / Stage Manager).
 */
export function isIosMultiWindowOrTablet(
  platformOS: string = Platform.OS,
): boolean {
  return (
    isIosIpadOrMacFormFactor(platformOS) || isIosNonFullScreenWindow(platformOS)
  );
}

/**
 * Returns true when a native keyboard frame width differs from the current
 * React window width by >2pt (cross-display foldable handoff or pre-resize rotation).
 */
export function isCrossDisplayFrameWidth(
  frameWidth: number | undefined,
  windowWidth: number,
): boolean {
  return (
    typeof frameWidth === "number" &&
    Number.isFinite(frameWidth) &&
    frameWidth > 0 &&
    windowWidth > 0 &&
    Math.abs(Math.round(frameWidth) - Math.round(windowWidth)) > 2
  );
}

/**
 * Returns true when a cross-display keyboard frame matches the current window's
 * height (90-degree rotation on the same physical display before window dims update).
 */
export function isRotatedSameDisplayFrameWidth(
  frameWidth: number | undefined,
  windowHeight: number,
): boolean {
  return (
    typeof frameWidth === "number" &&
    Number.isFinite(frameWidth) &&
    frameWidth > 0 &&
    windowHeight > 0 &&
    Math.abs(Math.round(frameWidth) - Math.round(windowHeight)) <= 2
  );
}
