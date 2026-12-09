import {
  getDefaultDockedKeyboardHeight,
  getMaxDockedKeyboardHeight,
  resolveIosKeyboardFrame,
} from "../keyboard-frame";

describe("getDefaultDockedKeyboardHeight", () => {
  it("returns hardware-calibrated steady-state iOS Kana Flick / predictive keyboard heights across all 5 postures while keeping Android unchanged", () => {
    expect(getDefaultDockedKeyboardHeight(466, 678, "ios")).toBe(309); // Duo Cover Portrait (265 + 44 candidate bar)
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
});
