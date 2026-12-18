import { Dimensions, Platform } from "react-native";
import {
  getIosDuoPosture,
  isCrossDisplayFrameWidth,
  isIosIpadOrMacFormFactor,
  isIosMultiWindowOrTablet,
  isIosNonFullScreenWindow,
  isRotatedSameDisplayFrameWidth,
} from "../foldable-posture";

describe("foldable-posture", () => {
  it("classifies all 5 iPhone Duo hardware postures accurately", () => {
    const coverPortrait = getIosDuoPosture(
      { top: 0, right: 84, bottom: 34, left: 0 },
      466,
      678,
      undefined,
      "ios",
    );
    expect(coverPortrait.kind).toBe("cover-portrait");
    expect(coverPortrait.isCoverPortraitSideRail).toBe(true);
    expect(coverPortrait.isTopRightRailPosture).toBe(true);
    expect(coverPortrait.hasReclaimableRightRail).toBe(true);
    expect(coverPortrait.hasSideTabRail).toBe(true);

    const coverLandscapeLeft = getIosDuoPosture(
      { top: 0, right: 0, bottom: 21, left: 84 },
      678,
      466,
      undefined,
      "ios",
    );
    expect(coverLandscapeLeft.kind).toBe("cover-landscape-left");
    expect(coverLandscapeLeft.isSingleSidedSideRail).toBe(true);
    expect(coverLandscapeLeft.isTopRightRailPosture).toBe(false);
    expect(coverLandscapeLeft.hasReclaimableRightRail).toBe(false);

    const coverLandscapeRight = getIosDuoPosture(
      { top: 0, right: 84, bottom: 21, left: 0 },
      678,
      466,
      { hasBottomRightOcclusion: true },
      "ios",
    );
    expect(coverLandscapeRight.kind).toBe("cover-landscape-right");
    expect(coverLandscapeRight.isTopRightRailPosture).toBe(false);
    expect(coverLandscapeRight.hasReclaimableRightRail).toBe(false);

    const unfoldedPortrait = getIosDuoPosture(
      { top: 82, right: 0, bottom: 34, left: 0 },
      669,
      951,
      undefined,
      "ios",
    );
    expect(unfoldedPortrait.kind).toBe("unfolded-portrait");
    expect(unfoldedPortrait.isUnfoldedPortraitInlineHeader).toBe(true);
    expect(unfoldedPortrait.isSingleSidedSideRail).toBe(false);
    expect(unfoldedPortrait.hasSideTabRail).toBe(false);

    const unfoldedLandscape = getIosDuoPosture(
      { top: 0, right: 84, bottom: 21, left: 0 },
      951,
      669,
      undefined,
      "ios",
    );
    expect(unfoldedLandscape.kind).toBe("unfolded-landscape");
    expect(unfoldedLandscape.isTopRightRailPosture).toBe(true);
    expect(unfoldedLandscape.isWideLandscape).toBe(true);
  });

  it("returns kind='none' for standard iOS phones and non-iOS platforms", () => {
    const standardIos = getIosDuoPosture(
      { top: 62, right: 0, bottom: 34, left: 0 },
      402,
      874,
      undefined,
      "ios",
    );
    expect(standardIos.kind).toBe("none");
    expect(standardIos.isTopRightRailPosture).toBe(false);
    expect(standardIos.isUnfoldedPortraitInlineHeader).toBe(false);

    const nonIosAsymmetric = getIosDuoPosture(
      { top: 0, right: 0, bottom: 16, left: 64 },
      800,
      412,
      undefined,
      "android",
    );
    expect(nonIosAsymmetric.kind).toBe("none");
    expect(nonIosAsymmetric.hasSideTabRail).toBe(false);
  });

  it("treats Mac Catalyst / iOS-on-Mac as non-phone form factor via isIosIpadOrMacFormFactor", () => {
    const originalPlatform = Platform.OS;
    const originalConstants = Platform.constants;
    const originalIsPad = (Platform as { isPad?: boolean }).isPad;
    try {
      Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
      Object.defineProperty(Platform, "isPad", { configurable: true, value: false });
      Object.defineProperty(Platform, "constants", {
        configurable: true,
        value: { interfaceIdiom: "phone", isMacCatalyst: true },
      });
      expect(isIosIpadOrMacFormFactor("ios")).toBe(true);
    } finally {
      Object.defineProperty(Platform, "OS", { configurable: true, value: originalPlatform });
      Object.defineProperty(Platform, "isPad", { configurable: true, value: originalIsPad });
      Object.defineProperty(Platform, "constants", {
        configurable: true,
        value: originalConstants,
      });
    }
  });

  it("detects cross-display and 90-degree rotated keyboard frame widths accurately", () => {
    expect(isCrossDisplayFrameWidth(466, 669)).toBe(true);
    expect(isCrossDisplayFrameWidth(668, 669)).toBe(false);
    expect(isCrossDisplayFrameWidth(undefined, 669)).toBe(false);

    expect(isRotatedSameDisplayFrameWidth(678, 678)).toBe(true);
    expect(isRotatedSameDisplayFrameWidth(677, 678)).toBe(true);
    expect(isRotatedSameDisplayFrameWidth(951, 678)).toBe(false);
  });

  it("never classifies iPadOS 26/27 floating top tab bar or landscape viewports as Duo Unfolded Portrait inline header", () => {
    const originalIsPad = (Platform as { isPad?: boolean }).isPad;
    const originalConstants = Platform.constants;
    try {
      Object.defineProperty(Platform, "isPad", { configurable: true, value: true });
      Object.defineProperty(Platform, "constants", {
        configurable: true,
        value: { interfaceIdiom: "pad" },
      });

      const ipadMiniPortrait = getIosDuoPosture(
        { top: 82, right: 0, bottom: 20, left: 0 },
        744,
        1133,
        undefined,
        "ios",
      );
      expect(ipadMiniPortrait.isUnfoldedPortraitInlineHeader).toBe(false);
      expect(ipadMiniPortrait.kind).toBe("none");

      const ipadProLandscape = getIosDuoPosture(
        { top: 84, right: 0, bottom: 20, left: 0 },
        1194,
        834,
        undefined,
        "ios",
      );
      expect(ipadProLandscape.isUnfoldedPortraitInlineHeader).toBe(false);
      expect(ipadProLandscape.kind).toBe("none");

      // Even on a phone idiom, landscape must never match isUnfoldedPortraitInlineHeader
      Object.defineProperty(Platform, "isPad", { configurable: true, value: false });
      Object.defineProperty(Platform, "constants", {
        configurable: true,
        value: { interfaceIdiom: "phone" },
      });
      const phoneLandscape = getIosDuoPosture(
        { top: 82, right: 0, bottom: 21, left: 0 },
        951,
        669,
        undefined,
        "ios",
      );
      expect(phoneLandscape.isUnfoldedPortraitInlineHeader).toBe(false);
    } finally {
      Object.defineProperty(Platform, "isPad", { configurable: true, value: originalIsPad });
      Object.defineProperty(Platform, "constants", {
        configurable: true,
        value: originalConstants,
      });
    }
  });

  it("detects unfolded iPhone Duo Split View non-full-screen windows (phone idiom) without misclassifying full-screen Duo postures", () => {
    const originalWindow = Dimensions.get("window");
    const originalScreen = Dimensions.get("screen");
    const originalIsPad = Object.getOwnPropertyDescriptor(Platform, "isPad");
    const originalConstants = Object.getOwnPropertyDescriptor(Platform, "constants");
    try {
      Object.defineProperty(Platform, "isPad", { configurable: true, value: false });
      Object.defineProperty(Platform, "constants", {
        configurable: true,
        value: { interfaceIdiom: "phone" },
      });

      // Full-screen Duo Unfolded Landscape -> NOT multi-window
      Dimensions.set({
        window: { ...originalWindow, width: 951, height: 669 },
        screen: { ...originalScreen, width: 951, height: 669 },
      });
      expect(isIosNonFullScreenWindow("ios")).toBe(false);
      expect(isIosMultiWindowOrTablet("ios")).toBe(false);

      // Full-screen Duo mid-rotation (swapped width/height) -> NOT multi-window
      Dimensions.set({
        window: { ...originalWindow, width: 669, height: 951 },
        screen: { ...originalScreen, width: 951, height: 669 },
      });
      expect(isIosNonFullScreenWindow("ios")).toBe(false);
      expect(isIosMultiWindowOrTablet("ios")).toBe(false);

      // Unfolded iPhone Duo Split View right/left pane (470x669 on 951x669 screen, phone idiom)
      Dimensions.set({
        window: { ...originalWindow, width: 470, height: 669 },
        screen: { ...originalScreen, width: 951, height: 669 },
      });
      expect(isIosIpadOrMacFormFactor("ios")).toBe(false);
      expect(isIosNonFullScreenWindow("ios")).toBe(true);
      expect(isIosMultiWindowOrTablet("ios")).toBe(true);
      expect(isIosNonFullScreenWindow("android")).toBe(false);

      // Unfolded iPhone Duo Portrait Split View pane (330x951 on 669x951 screen)
      Dimensions.set({
        window: { ...originalWindow, width: 330, height: 951 },
        screen: { ...originalScreen, width: 669, height: 951 },
      });
      expect(isIosNonFullScreenWindow("ios")).toBe(true);
      expect(isIosMultiWindowOrTablet("ios")).toBe(true);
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
});
