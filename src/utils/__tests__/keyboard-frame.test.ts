import { Dimensions, Platform } from "react-native";
import {
  getDefaultDockedKeyboardHeight,
  getMaxDockedKeyboardHeight,
  resolveIosKeyboardFrame,
} from "../keyboard-frame";

describe("getDefaultDockedKeyboardHeight", () => {
  it("returns hardware-calibrated steady-state iOS Kana Flick / predictive keyboard heights across all 5 postures while keeping Android unchanged", () => {
    expect(getDefaultDockedKeyboardHeight(375, 667, "ios", 0)).toBe(260); // Home-button iPhone SE (216 + 44 candidate bar)
    expect(getDefaultDockedKeyboardHeight(375, 667, "ios", 21)).toBe(309); // Face ID compact portrait fallback
    expect(getDefaultDockedKeyboardHeight(466, 678, "ios")).toBe(309); // Duo Cover Portrait (265 + 44 candidate bar)
    expect(getDefaultDockedKeyboardHeight(466, 678, "ios", 0)).toBe(309); // Duo Cover Portrait never matches narrow home-button SE calibration
    expect(getDefaultDockedKeyboardHeight(678, 466, "ios")).toBe(216); // Short Landscape / Cover Landscape
    expect(getDefaultDockedKeyboardHeight(951, 669, "ios")).toBe(271); // Duo Unfolded Landscape (227 + 44 candidate bar)
    expect(getDefaultDockedKeyboardHeight(669, 951, "ios")).toBe(355); // Duo Unfolded Portrait (311 + 44 candidate bar)
    expect(getDefaultDockedKeyboardHeight(402, 874, "ios")).toBe(345); // Standard iPhone 18 Pro (301 + 44 candidate bar)
    expect(getDefaultDockedKeyboardHeight(412, 915, "android")).toBe(301); // Android unchanged
  });
});

describe("getMaxDockedKeyboardHeight", () => {
  it("caps per-posture docked keyboard budgets above real JP 10-key + Dictation heights while rejecting inflated Unfolded fold artifacts", () => {
    expect(getMaxDockedKeyboardHeight(466, 678, "ios")).toBe(389); // Duo Cover Portrait: covers JP 309pt + Dictation 340-380pt
    expect(getMaxDockedKeyboardHeight(951, 669, "ios")).toBe(351); // Duo Unfolded Landscape
    expect(getMaxDockedKeyboardHeight(669, 951, "ios")).toBe(435); // Duo Unfolded Portrait
    expect(getMaxDockedKeyboardHeight(402, 874, "ios")).toBe(425); // Standard iPhone 18 Pro
    expect(getMaxDockedKeyboardHeight(678, 466, "ios")).toBe(270); // Cover Landscape
  });
});

describe("resolveIosKeyboardFrame", () => {
  it("uses reported Cover height when folding from Unfolded Portrait (669x951) before windowHeight updates", () => {
    // Exact frame observed live on iPhone Duo during hinge close:
    // Cover keyboard is 265pt tall (screenY=413 on 678pt Cover), while React still sees 669x951.
    // Previously windowHeight - screenY = 951 - 413 = 538 corrupted iosKeyboardHeight!
    expect(
      resolveIosKeyboardFrame(
        { width: 466, screenX: 0, height: 265, screenY: 413 },
        669,
        951,
      ),
    ).toEqual({ kind: "visible", height: 265 });
  });

  it("never inflates height via windowHeight - screenY even if width is omitted during fold", () => {
    expect(
      resolveIosKeyboardFrame({ height: 265, screenY: 413 }, 669, 951),
    ).toEqual({ kind: "visible", height: 265 });
  });

  it("uses reported Unfolded height when unfolding from Cover (466x678) before windowHeight updates", () => {
    // Unfolded Portrait keyboard (height=311, screenY=640 on 951pt display) arriving while window is still 466x678
    expect(
      resolveIosKeyboardFrame(
        { width: 669, screenX: 0, height: 311, screenY: 640 },
        466,
        678,
      ),
    ).toEqual({ kind: "visible", height: 311 });

    // Even when new-display screenY exceeds old Cover height (e.g. screenY=700, height=251 on 951pt display)
    expect(
      resolveIosKeyboardFrame(
        { width: 669, screenX: 0, height: 251, screenY: 700 },
        466,
        678,
      ),
    ).toEqual({ kind: "visible", height: 251 });
  });

  it("ignores transient off-screen and negative-origin hinge handoff frames", () => {
    // Exact transient frames observed live on iPhone Duo during fold/unfold
    expect(
      resolveIosKeyboardFrame(
        { width: 653.63, screenX: 693, height: 371.7, screenY: 579.3 },
        669,
        951,
      ),
    ).toEqual({ kind: "ignore" });

    expect(
      resolveIosKeyboardFrame(
        { width: 324.6, screenX: 273, height: 24.38, screenY: -48.38 },
        951,
        669,
      ),
    ).toEqual({ kind: "ignore" });
  });

  it("supports tall Japanese Kana Flick + candidate bar keyboards on Duo Cover", () => {
    expect(
      resolveIosKeyboardFrame(
        { width: 466, screenX: 0, height: 380, screenY: 298 },
        466,
        678,
      ),
    ).toEqual({ kind: "visible", height: 380 });
  });

  it("still flags bogus full-screen external keyboard frames as suspicious", () => {
    expect(
      resolveIosKeyboardFrame(
        { width: 669, screenX: 0, height: 951, screenY: 0 },
        669,
        951,
      ),
    ).toEqual({ kind: "suspicious" });

    expect(
      resolveIosKeyboardFrame(
        { width: 402, screenX: 0, height: 820, screenY: 54 },
        402,
        874,
      ),
    ).toEqual({ kind: "suspicious" });
  });

  it("returns hidden when keyboard slides off bottom edge on same display or has zero height", () => {
    expect(
      resolveIosKeyboardFrame(
        { width: 466, screenX: 0, height: 265, screenY: 678 },
        466,
        678,
      ),
    ).toEqual({ kind: "hidden" });

    expect(
      resolveIosKeyboardFrame(
        { width: 466, screenX: 0, height: 0, screenY: 678 },
        466,
        678,
      ),
    ).toEqual({ kind: "hidden" });
  });

  it("classifies cross-display dismissed frames (screenY == targetHeight) as hidden and ignores wider-display off-screen screenX", () => {
    // 90-degree rotation dismissed frames before Dimensions updates
    expect(
      resolveIosKeyboardFrame(
        { width: 678, screenX: 0, height: 216, screenY: 466 },
        466,
        678,
      ),
    ).toEqual({ kind: "hidden" });

    expect(
      resolveIosKeyboardFrame(
        { width: 874, screenX: 0, height: 216, screenY: 402 },
        402,
        874,
      ),
    ).toEqual({ kind: "hidden" });

    // Fold / unfold dismissed frames before Dimensions updates
    expect(
      resolveIosKeyboardFrame(
        { width: 466, screenX: 0, height: 265, screenY: 678 },
        669,
        951,
      ),
    ).toEqual({ kind: "hidden" });

    expect(
      resolveIosKeyboardFrame(
        { width: 669, screenX: 0, height: 311, screenY: 951 },
        466,
        678,
      ),
    ).toEqual({ kind: "hidden" });

    // Wider-display off-screen screenX (screenX === windowWidth < reportedWidth) must be ignored
    expect(
      resolveIosKeyboardFrame(
        { width: 669, screenX: 466, height: 311, screenY: 640 },
        466,
        678,
      ),
    ).toEqual({ kind: "ignore" });
  });

  it("distinguishes dismissed compact/tall/accessory-bar cross-display keyboards from open keyboards across all Duo postures", () => {
    // Dismissed cross-display compact/accessory-bar/tall-landscape keyboards -> hidden
    expect(
      resolveIosKeyboardFrame(
        { width: 669, screenX: 0, height: 216, screenY: 951 },
        466,
        678,
      ),
    ).toEqual({ kind: "hidden" });
    expect(
      resolveIosKeyboardFrame(
        { width: 466, screenX: 0, height: 55, screenY: 678 },
        669,
        951,
      ),
    ).toEqual({ kind: "hidden" });
    expect(
      resolveIosKeyboardFrame(
        { width: 678, screenX: 0, height: 350, screenY: 466 },
        669,
        951,
      ),
    ).toEqual({ kind: "hidden" });
    expect(
      resolveIosKeyboardFrame(
        { width: 951, screenX: 0, height: 55, screenY: 669 },
        466,
        678,
      ),
    ).toEqual({ kind: "hidden" });

    // Open cross-display keyboards across the same postures -> still visible
    expect(
      resolveIosKeyboardFrame(
        { width: 669, screenX: 0, height: 420, screenY: 531 },
        466,
        678,
      ),
    ).toEqual({ kind: "visible", height: 420 });
    expect(
      resolveIosKeyboardFrame(
        { width: 466, screenX: 0, height: 55, screenY: 623 },
        669,
        951,
      ),
    ).toEqual({ kind: "visible", height: 55 });
    expect(
      resolveIosKeyboardFrame(
        { width: 678, screenX: 0, height: 216, screenY: 250 },
        669,
        951,
      ),
    ).toEqual({ kind: "visible", height: 216 });
    expect(
      resolveIosKeyboardFrame(
        { width: 951, screenX: 0, height: 227, screenY: 442 },
        466,
        678,
      ),
    ).toEqual({ kind: "visible", height: 227 });
  });

  it("handles window-local RCTKeyboardObserver iPad Split View, Slide Over, Stage Manager, shortcut bars, and off-pane floating keyboards", () => {
    // RCTKeyboardObserver.mm converts endFrame via
    // [window convertRect:endFrame fromCoordinateSpace:window.screen.coordinateSpace].
    // Right pane of iPad Split View (500x834 at window.origin.x=524 on a 1024pt screen):
    // full-screen docked keyboard arrives at screenX=-524, width=1024.
    expect(
      resolveIosKeyboardFrame(
        { width: 1024, screenX: -524, height: 320, screenY: 514 },
        500,
        834,
        undefined,
        true,
      ),
    ).toEqual({ kind: "visible", height: 320 });

    // Slide Over pane (320x834 at window.origin.x=858 on a 1194pt screen):
    expect(
      resolveIosKeyboardFrame(
        { width: 1194, screenX: -858, height: 320, screenY: 514 },
        320,
        834,
        undefined,
        true,
      ),
    ).toEqual({ kind: "visible", height: 320 });

    // Centered iPad Portrait Stage Manager window (600x834 at window.origin.x=117 on
    // an 834x1210 screen): full-screen keyboard arrives at screenX=-117, width=834
    // (which coincidentally equals windowHeight and must NOT look like phone rotation).
    expect(
      resolveIosKeyboardFrame(
        { width: 834, screenX: -117, height: 320, screenY: 514 },
        600,
        834,
        undefined,
        true,
      ),
    ).toEqual({ kind: "visible", height: 320 });

    // Elevated Stage Manager window (600x834 at y=120 on 1210pt screen):
    // docked keyboard at y=890..1210 arrives at window-local screenY=770, height=320 -> 64pt overlap.
    expect(
      resolveIosKeyboardFrame(
        { width: 834, screenX: -117, height: 320, screenY: 770 },
        600,
        834,
        undefined,
        true,
      ),
    ).toEqual({ kind: "visible", height: 64 });

    // Bottom-positioned short Stage Manager window (600x320) where docked keyboard rises
    // above window top (screenY=-30, height=350): clamps effective top to 0 -> suspicious (not ignored).
    expect(
      resolveIosKeyboardFrame(
        { width: 834, screenX: -117, height: 350, screenY: -30 },
        600,
        320,
        undefined,
        true,
      ),
    ).toEqual({ kind: "suspicious" });

    // Keyboard completely above a Stage Manager window (screenY + height <= 0) -> hidden (zero overlap)
    expect(
      resolveIosKeyboardFrame(
        { width: 320, screenX: 100, height: 250, screenY: -280 },
        600,
        500,
        undefined,
        true,
      ),
    ).toEqual({ kind: "hidden" });

    // Undocked floating keyboard hovering mid-screen or near top edge -> hidden (matches UIView.keyboardLayoutGuide)
    expect(
      resolveIosKeyboardFrame(
        { width: 320, screenX: 100, height: 254, screenY: 300 },
        1024,
        768,
        undefined,
        true,
      ),
    ).toEqual({ kind: "hidden" });
    expect(
      resolveIosKeyboardFrame(
        { width: 320, screenX: 100, height: 254, screenY: -40 },
        600,
        500,
        undefined,
        true,
      ),
    ).toEqual({ kind: "hidden" });

    // Off-pane floating keyboards on iPad (completely left or right of window bounds,
    // including exact edge-touching adjacent panes) -> hidden (zero overlap)
    expect(
      resolveIosKeyboardFrame(
        { width: 320, screenX: -484, height: 250, screenY: 584 },
        500,
        834,
        undefined,
        true,
      ),
    ).toEqual({ kind: "hidden" });
    expect(
      resolveIosKeyboardFrame(
        { width: 320, screenX: -320, height: 250, screenY: 584 },
        500,
        834,
        undefined,
        true,
      ),
    ).toEqual({ kind: "hidden" });
    expect(
      resolveIosKeyboardFrame(
        { width: 320, screenX: 524, height: 250, screenY: 584 },
        500,
        834,
        undefined,
        true,
      ),
    ).toEqual({ kind: "hidden" });
    expect(
      resolveIosKeyboardFrame(
        { width: 320, screenX: 500, height: 250, screenY: 584 },
        500,
        834,
        undefined,
        true,
      ),
    ).toEqual({ kind: "hidden" });
    // Non-finite keyboard height never leaks NaN into visible state
    expect(
      resolveIosKeyboardFrame(
        { width: 1024, screenX: 0, height: Number.NaN, screenY: 514 },
        500,
        834,
        undefined,
        true,
      ),
    ).toEqual({ kind: "hidden" });

    // Full-screen-width iPad ~55pt hardware-keyboard shortcut bar on left & right Split View panes
    expect(
      resolveIosKeyboardFrame(
        { width: 1024, screenX: 0, height: 55, screenY: 713 },
        500,
        768,
        undefined,
        true,
      ),
    ).toEqual({ kind: "visible", height: 55 });
    expect(
      resolveIosKeyboardFrame(
        { width: 1024, screenX: -524, height: 55, screenY: 713 },
        500,
        768,
        undefined,
        true,
      ),
    ).toEqual({ kind: "visible", height: 55 });

    // Same shortcut bar dismissed off the bottom edge -> hidden
    expect(
      resolveIosKeyboardFrame(
        { width: 1024, screenX: -524, height: 55, screenY: 768 },
        500,
        768,
        undefined,
        true,
      ),
    ).toEqual({ kind: "hidden" });

    // Phone (!isIpadOrMac) still strictly rejects negative screenX and negative screenY
    expect(
      resolveIosKeyboardFrame(
        { width: 1024, screenX: -524, height: 320, screenY: 514 },
        500,
        834,
        undefined,
        false,
      ),
    ).toEqual({ kind: "ignore" });
    expect(
      resolveIosKeyboardFrame(
        { width: 466, screenX: 0, height: 350, screenY: -30 },
        466,
        678,
        undefined,
        false,
      ),
    ).toEqual({ kind: "ignore" });
  });

  it("handles unfolded iPhone Duo Split View right/left pane docked keyboards with phone idiom (isPad=false)", () => {
    const originalWindow = Dimensions.get("window");
    const originalScreen = Dimensions.get("screen");
    const originalOS = Object.getOwnPropertyDescriptor(Platform, "OS");
    const originalIsPad = Object.getOwnPropertyDescriptor(Platform, "isPad");
    const originalConstants = Object.getOwnPropertyDescriptor(Platform, "constants");
    try {
      Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
      Object.defineProperty(Platform, "isPad", { configurable: true, value: false });
      Object.defineProperty(Platform, "constants", {
        configurable: true,
        value: { interfaceIdiom: "phone" },
      });

      // Unfolded Duo Landscape Split View right pane: 470x669 at window.origin.x=481 on 951x669 screen
      Dimensions.set({
        window: { ...originalWindow, width: 470, height: 669 },
        screen: { ...originalScreen, width: 951, height: 669 },
      });
      // Default 5th parameter auto-detects Duo Split View via Dimensions window < screen
      expect(
        resolveIosKeyboardFrame(
          { width: 951, screenX: -481, height: 227, screenY: 442 },
          470,
          669,
        ),
      ).toEqual({ kind: "visible", height: 227 });
      // Dismissed docked keyboard on Duo Split View right pane -> hidden
      expect(
        resolveIosKeyboardFrame(
          { width: 951, screenX: -481, height: 227, screenY: 669 },
          470,
          669,
        ),
      ).toEqual({ kind: "hidden" });
      // Duo Split View left pane (470x669 at x=0) with 55pt hardware shortcut bar -> visible
      expect(
        resolveIosKeyboardFrame(
          { width: 951, screenX: 0, height: 55, screenY: 614 },
          470,
          669,
        ),
      ).toEqual({ kind: "visible", height: 55 });
      // Undocked floating keyboard hovering mid-screen inside Duo Split View pane -> hidden (zero bottom inset)
      expect(
        resolveIosKeyboardFrame(
          { width: 320, screenX: 50, height: 220, screenY: 200 },
          470,
          669,
        ),
      ).toEqual({ kind: "hidden" });
      // Partially dismissing docked keyboard sliding off bottom of Duo Split View right pane -> clamped height
      expect(
        resolveIosKeyboardFrame(
          { width: 951, screenX: -481, height: 227, screenY: 550 },
          470,
          669,
        ),
      ).toEqual({ kind: "visible", height: 119 });
      // Off-pane floating keyboard in the opposite Duo Split View pane -> hidden (zero overlap)
      expect(
        resolveIosKeyboardFrame(
          { width: 320, screenX: -460, height: 220, screenY: 449 },
          470,
          669,
        ),
      ).toEqual({ kind: "hidden" });

      // Full-screen Duo (951x669 on 951x669 screen) keeps strict phone handoff filtering
      Dimensions.set({
        window: { ...originalWindow, width: 951, height: 669 },
        screen: { ...originalScreen, width: 951, height: 669 },
      });
      expect(
        resolveIosKeyboardFrame(
          { width: 951, screenX: -481, height: 227, screenY: 442 },
          951,
          669,
        ),
      ).toEqual({ kind: "ignore" });
    } finally {
      Dimensions.set({ window: originalWindow, screen: originalScreen });
      if (originalOS) Object.defineProperty(Platform, "OS", originalOS);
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
