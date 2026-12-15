import { Platform } from "react-native";
import {
  getIosDuoPosture,
  isCrossDisplayFrameWidth,
  isIosIpadOrMacFormFactor,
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
});
