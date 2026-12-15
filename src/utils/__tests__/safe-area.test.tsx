import { act, renderHook } from "@testing-library/react-native";
import React from "react";
import { Dimensions, Platform } from "react-native";
import {
  SafeAreaFrameContext,
  SafeAreaInsetsContext,
  useSafeAreaFrame,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import {
  clampTooltipPosition,
  clampTooltipVerticalPosition,
  deriveSafeAreaInsetsFromOcclusionSnapshot,
  DisplaySyncedSafeAreaProvider,
  getKanjiQuizCanvasSize,
  getSafeViewportDimensions,
  resolveBottomActionPadding,
  resolveDetailsBodyHorizontalInsets,
  resolveDetailsHeroLayout,
  resolveDisplaySyncedSafeAreaMetrics,
  resetObservedIosSafeAreaInsetsCacheForTesting,
  resolveFixedHeaderTopPadding,
  resolveInlineTopRightStatusHeaderPadding,
  resolveReviewOverlayTopAnchor,
  useCenteredSheetSafeArea,
  useOptionalSafeAreaInsets,
  useSafeViewportMeasuredWidth,
} from "../safe-area";
import { setSystemOcclusionOverrideForTesting } from "../system-occlusion";

describe("useOptionalSafeAreaInsets", () => {
  it("defaults to zero insets when rendered outside a SafeAreaProvider", () => {
    const { result } = renderHook(() => useOptionalSafeAreaInsets());
    expect(result.current).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
  });

  it("reads live safe-area insets from SafeAreaInsetsContext", () => {
    const duoCoverInsets = { top: 0, right: 84, bottom: 34, left: 0 };
    const wrapper = ({ children }: React.PropsWithChildren) => (
      <SafeAreaInsetsContext.Provider value={duoCoverInsets}>
        {children}
      </SafeAreaInsetsContext.Provider>
    );
    const { result } = renderHook(() => useOptionalSafeAreaInsets(), {
      wrapper,
    });
    expect(result.current).toEqual(duoCoverInsets);
  });
});

describe("resolveFixedHeaderTopPadding", () => {
  it("reclaims top space when topInset is 0 (Duo unfolded / split-screen)", () => {
    expect(resolveFixedHeaderTopPadding(0)).toBe(16);
    expect(resolveFixedHeaderTopPadding(0, 64, 14)).toBe(14);
  });

  it("preserves legacy padding on standard notched and Dynamic Island iPhones", () => {
    expect(resolveFixedHeaderTopPadding(59)).toBe(60);
    expect(resolveFixedHeaderTopPadding(62)).toBe(60);
    expect(resolveFixedHeaderTopPadding(62, 64, 14)).toBe(64);
  });

  it("expands when a cutout exceeds legacy padding + tolerance", () => {
    expect(resolveFixedHeaderTopPadding(72)).toBe(72);
  });
});

describe("resolveInlineTopRightStatusHeaderPadding", () => {
  const originalPlatformOs = Platform.OS;

  afterEach(() => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: originalPlatformOs,
    });
  });

  it("places header buttons inline to the left of Duo Unfolded Portrait top-right status cluster (idle and Live Activity)", () => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    // Idle status cluster on Unfolded Portrait is 144pt wide -> 144 + 16 = 160pt
    expect(
      resolveInlineTopRightStatusHeaderPadding(
        { top: 82, right: 0, bottom: 34, left: 0 },
        669,
      ),
    ).toEqual({ paddingTop: 22, paddingRight: 160 });
    // Active Live Activity expands top-right occlusion to 202pt -> 202 + 16 = 218pt
    expect(
      resolveInlineTopRightStatusHeaderPadding(
        { top: 82, right: 0, bottom: 34, left: 0 },
        669,
        60,
        16,
        16,
        202,
      ),
    ).toEqual({ paddingTop: 22, paddingRight: 218 });
  });

  it("preserves standard iPhone, Duo Cover, iPad, and Android header padding", () => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    expect(
      resolveInlineTopRightStatusHeaderPadding(
        { top: 62, right: 0, bottom: 34, left: 0 },
        402,
      ),
    ).toEqual({ paddingTop: 60, paddingRight: 16 });
    expect(
      resolveInlineTopRightStatusHeaderPadding(
        { top: 0, right: 84, bottom: 34, left: 0 },
        466,
      ),
    ).toEqual({ paddingTop: 16, paddingRight: 100 });
    expect(
      resolveInlineTopRightStatusHeaderPadding(
        { top: 24, right: 0, bottom: 20, left: 0 },
        768,
      ),
    ).toEqual({ paddingTop: 60, paddingRight: 16 });

    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: "android",
    });
    expect(
      resolveInlineTopRightStatusHeaderPadding(
        { top: 82, right: 0, bottom: 32, left: 0 },
        852,
      ),
    ).toEqual({ paddingTop: 82, paddingRight: 16 });
  });

  it("preserves full top tab-bar padding and zero bogus right indent on iPadOS 26/27", () => {
    const originalIsPad = (Platform as { isPad?: boolean }).isPad;
    const originalConstants = Platform.constants;
    try {
      Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
      Object.defineProperty(Platform, "isPad", { configurable: true, value: true });
      Object.defineProperty(Platform, "constants", {
        configurable: true,
        value: { interfaceIdiom: "pad" },
      });

      expect(
        resolveInlineTopRightStatusHeaderPadding(
          { top: 82, right: 0, bottom: 20, left: 0 },
          744,
          60,
          16,
          16,
          undefined,
          1133,
        ),
      ).toEqual({ paddingTop: 82, paddingRight: 16 });
      expect(
        resolveInlineTopRightStatusHeaderPadding(
          { top: 84, right: 0, bottom: 20, left: 0 },
          1194,
          60,
          16,
          16,
          undefined,
          834,
        ),
      ).toEqual({ paddingTop: 84, paddingRight: 16 });
    } finally {
      Object.defineProperty(Platform, "isPad", { configurable: true, value: originalIsPad });
      Object.defineProperty(Platform, "constants", {
        configurable: true,
        value: originalConstants,
      });
    }
  });
});

describe("resolveDetailsBodyHorizontalInsets", () => {
  const originalPlatformOs = Platform.OS;

  afterEach(() => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: originalPlatformOs,
    });
  });

  it("reclaims top-right rail on Duo Cover Portrait & Unfolded Landscape while protecting Cover Landscape left/bottom-right", () => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    expect(
      resolveDetailsBodyHorizontalInsets(
        { top: 0, right: 84, bottom: 34, left: 0 },
        466,
        678,
      ),
    ).toEqual({ left: 0, right: 0 });
    expect(
      resolveDetailsBodyHorizontalInsets(
        { top: 0, right: 84, bottom: 21, left: 0 },
        951,
        669,
      ),
    ).toEqual({ left: 0, right: 0 });
    // Cover Landscape-Left (678x466, insets.left=84) preserves left rail!
    expect(
      resolveDetailsBodyHorizontalInsets(
        { top: 0, right: 0, bottom: 34, left: 84 },
        678,
        466,
      ),
    ).toEqual({ left: 84, right: 0 });
    // Cover Landscape-Right (678x466, insets.right=84) has BOTTOM-RIGHT camera/island -> preserves right rail!
    expect(
      resolveDetailsBodyHorizontalInsets(
        { top: 0, right: 84, bottom: 34, left: 0 },
        678,
        466,
      ),
    ).toEqual({ left: 0, right: 84 });
  });

  it("preserves horizontal safe areas on standard landscape iPhones and Android", () => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    expect(
      resolveDetailsBodyHorizontalInsets({ top: 0, right: 62, bottom: 21, left: 62 }),
    ).toEqual({ left: 62, right: 62 });
    expect(
      resolveDetailsBodyHorizontalInsets({ top: 0, right: 0, bottom: 21, left: 64 }),
    ).toEqual({ left: 64, right: 0 });

    Object.defineProperty(Platform, "OS", { configurable: true, value: "android" });
    expect(
      resolveDetailsBodyHorizontalInsets({ top: 0, right: 84, bottom: 24, left: 0 }),
    ).toEqual({ left: 0, right: 84 });
  });
});

describe("resolveDetailsHeroLayout", () => {
  const originalPlatformOs = Platform.OS;

  afterEach(() => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: originalPlatformOs,
    });
  });

  it("centers subject hero across full width while keeping Orbit & tabs clear of idle and Live Activity occlusion", () => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    expect(
      resolveDetailsHeroLayout(
        { top: 0, right: 84, bottom: 34, left: 0 },
        466,
        678,
      ),
    ).toEqual({
      headerPaddingTop: 64,
      headerPaddingLeft: 84,
      headerPaddingRight: 84,
      headerMinHeight: 236,
      actionBarTop: 20,
      backButtonLeft: 20,
      actionsRight: 100,
      constellationRight: 26,
      tabBarLeftInset: 0,
      tabBarRightInset: 0,
      topBodyRightInset: 0,
    });

    // Live Activity active on Duo Cover Portrait (y=0..264.3): hero cleanly frames
    // the expanded status ring (269pt), Orbit shifts left of 84pt rail, and segmented
    // tabs / top cards below the hero stay 100% full-width symmetric!
    expect(
      resolveDetailsHeroLayout(
        { top: 0, right: 84, bottom: 34, left: 0 },
        466,
        678,
        64,
        {
          topRightRailOcclusionBottom: 264.3,
          hasBottomRightOcclusion: false,
          topRightHeaderOcclusionWidth: 0,
        },
      ),
    ).toEqual({
      headerPaddingTop: 64,
      headerPaddingLeft: 84,
      headerPaddingRight: 84,
      headerMinHeight: 269,
      actionBarTop: 20,
      backButtonLeft: 20,
      actionsRight: 100,
      constellationRight: 100,
      tabBarLeftInset: 0,
      tabBarRightInset: 0,
      topBodyRightInset: 0,
    });

    // Extreme future 280pt Live Activity falls back to insetting the tab bar & top body
    expect(
      resolveDetailsHeroLayout(
        { top: 0, right: 84, bottom: 34, left: 0 },
        466,
        678,
        64,
        {
          topRightRailOcclusionBottom: 280,
          hasBottomRightOcclusion: false,
          topRightHeaderOcclusionWidth: 0,
        },
      ),
    ).toMatchObject({
      headerMinHeight: 276,
      constellationRight: 100,
      tabBarRightInset: 84,
      topBodyRightInset: 84,
    });

    expect(
      resolveDetailsHeroLayout(
        { top: 0, right: 84, bottom: 21, left: 0 },
        951,
        669,
      ),
    ).toEqual({
      headerPaddingTop: 36,
      headerPaddingLeft: 84,
      headerPaddingRight: 84,
      headerMinHeight: 196,
      actionBarTop: 20,
      backButtonLeft: 20,
      actionsRight: 100,
      constellationRight: 26,
      tabBarLeftInset: 0,
      tabBarRightInset: 0,
      topBodyRightInset: 0,
    });

    // Live Activity active on Duo Unfolded Landscape (y=0..224): hero cleanly frames
    // the expanded status ring (228pt), Orbit shifts left of 84pt rail, and tabs stay full-width!
    expect(
      resolveDetailsHeroLayout(
        { top: 0, right: 84, bottom: 21, left: 0 },
        951,
        669,
        64,
        {
          topRightRailOcclusionBottom: 224,
          hasBottomRightOcclusion: false,
          topRightHeaderOcclusionWidth: 0,
        },
      ),
    ).toEqual({
      headerPaddingTop: 36,
      headerPaddingLeft: 84,
      headerPaddingRight: 84,
      headerMinHeight: 228,
      actionBarTop: 20,
      backButtonLeft: 20,
      actionsRight: 100,
      constellationRight: 100,
      tabBarLeftInset: 0,
      tabBarRightInset: 0,
      topBodyRightInset: 0,
    });
  });

  it("places header actions inline left of Duo Unfolded Portrait status cluster while preserving standard iPhones and Android", () => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    expect(
      resolveDetailsHeroLayout(
        { top: 82, right: 0, bottom: 34, left: 0 },
        669,
        951,
      ),
    ).toEqual({
      headerPaddingTop: 86,
      headerPaddingLeft: 16,
      headerPaddingRight: 16,
      actionBarTop: 26,
      backButtonLeft: 20,
      actionsRight: 160,
      constellationRight: 26,
      tabBarLeftInset: 0,
      tabBarRightInset: 0,
      topBodyRightInset: 0,
    });

    // Live Activity active on Unfolded Portrait (202pt wide -> 218pt right clearance!)
    expect(
      resolveDetailsHeroLayout(
        { top: 82, right: 0, bottom: 34, left: 0 },
        669,
        951,
        64,
        {
          topRightRailOcclusionBottom: 0,
          hasBottomRightOcclusion: false,
          topRightHeaderOcclusionWidth: 202,
        },
      ).actionsRight,
    ).toBe(218);

    expect(
      resolveDetailsHeroLayout(
        { top: 62, right: 0, bottom: 34, left: 0 },
        402,
        874,
      ),
    ).toEqual({
      headerPaddingTop: 78,
      headerPaddingLeft: 16,
      headerPaddingRight: 16,
      actionBarTop: 78,
      backButtonLeft: 20,
      actionsRight: 16,
      constellationRight: 20,
      tabBarLeftInset: 0,
      tabBarRightInset: 0,
      topBodyRightInset: 0,
    });

    Object.defineProperty(Platform, "OS", { configurable: true, value: "android" });
    expect(
      resolveDetailsHeroLayout(
        { top: 0, right: 84, bottom: 24, left: 0 },
        466,
        678,
      ),
    ).toEqual({
      headerPaddingTop: 64,
      headerPaddingLeft: 16,
      headerPaddingRight: 100,
      actionBarTop: 64,
      backButtonLeft: 20,
      actionsRight: 100,
      constellationRight: 104,
      tabBarLeftInset: 0,
      tabBarRightInset: 84,
      topBodyRightInset: 84,
    });
  });
});

describe("resolveBottomActionPadding", () => {
  const originalPlatformOs = Platform.OS;

  afterEach(() => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: originalPlatformOs,
    });
  });

  it("preserves Math.max(bottomInset, minPadding) on iOS", () => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    expect(resolveBottomActionPadding(34, 16)).toBe(34);
    expect(resolveBottomActionPadding(34, 40)).toBe(40);
    expect(resolveBottomActionPadding(0, 12)).toBe(12);
  });
});

describe("getSafeViewportDimensions", () => {
  it("subtracts horizontal and vertical safe-area insets without going negative", () => {
    expect(
      getSafeViewportDimensions(466, 678, {
        top: 0,
        right: 84,
        bottom: 34,
        left: 0,
      }),
    ).toEqual({ width: 382, height: 644 });

    expect(
      getSafeViewportDimensions(50, 50, {
        top: 40,
        right: 84,
        bottom: 40,
        left: 10,
      }),
    ).toEqual({ width: 0, height: 0 });
  });
});

describe("clampTooltipPosition", () => {
  const duoCoverInsets = { top: 0, right: 84, bottom: 34, left: 0 };

  it("keeps tooltips clear of Duo's 84pt right rail when anchored near the right edge", () => {
    const pos = clampTooltipPosition({
      anchorX: 450,
      anchorY: 200,
      tooltipWidth: 220,
      tooltipHeight: 120,
      windowWidth: 466,
      windowHeight: 678,
      insets: duoCoverInsets,
    });
    expect(pos.left + 220).toBeLessThanOrEqual(466 - 84 - 16);
    expect(pos.top).toBe(212);
  });

  it("flips above the anchor when there is not enough space above the bottom safe inset", () => {
    const pos = clampTooltipPosition({
      anchorX: 180,
      anchorY: 600,
      tooltipWidth: 200,
      tooltipHeight: 140,
      windowWidth: 466,
      windowHeight: 678,
      insets: duoCoverInsets,
    });
    expect(pos.top).toBe(600 - 140 - 12);
    expect(pos.top + 140).toBeLessThanOrEqual(678 - 34 - 16);
  });
});

describe("clampTooltipVerticalPosition", () => {
  it("keeps post-layout tooltip vertical bounds clear of top status clusters and bottom tab/nav bars", () => {
    const unfoldedInsets = { top: 82, right: 0, bottom: 83, left: 0 };

    // Anchor near top: clamped below insets.top + margin
    const topPos = clampTooltipVerticalPosition({
      anchorTop: 40,
      anchorHeight: 20,
      tooltipHeight: 140,
      windowHeight: 951,
      insets: unfoldedInsets,
      margin: 12,
      gap: 8,
    });
    expect(topPos).toBeGreaterThanOrEqual(82 + 12);

    // Anchor near bottom: flips above anchor and stays above windowHeight - insets.bottom - margin
    const bottomPos = clampTooltipVerticalPosition({
      anchorTop: 810,
      anchorHeight: 24,
      tooltipHeight: 160,
      windowHeight: 951,
      insets: unfoldedInsets,
      margin: 12,
      gap: 8,
    });
    expect(bottomPos).toBe(810 - 160 - 8);
    expect(bottomPos + 160).toBeLessThanOrEqual(951 - 83 - 12);

    // Tight below-anchor fit where tooltipHeight + gap <= spaceBelow < tooltipHeight + gap + margin:
    // must flip ABOVE the anchor rather than clamping back upward onto the tapped word.
    const tightBelowPos = clampTooltipVerticalPosition({
      anchorTop: 534,
      anchorHeight: 24,
      tooltipHeight: 200,
      windowHeight: 800,
      insets: { top: 44, right: 0, bottom: 34, left: 0 },
      margin: 12,
      gap: 8,
    });
    expect(tightBelowPos).toBe(534 - 200 - 8);
  });
});

describe("shared safe-area hooks and canvas sizing", () => {
  it("adjusts measured container width synchronously when safeViewportWidth changes", () => {
    const { result, rerender } = renderHook(
      ({ safeW }: { safeW: number }) =>
        useSafeViewportMeasuredWidth(safeW, { fallbackWidth: safeW }),
      { initialProps: { safeW: 669 } },
    );

    expect(result.current.hasMeasured).toBe(false);
    expect(result.current.width).toBe(669);

    act(() => {
      result.current.onLayout({
        nativeEvent: { layout: { x: 0, y: 0, width: 637, height: 100 } },
      } as never);
    });
    expect(result.current.hasMeasured).toBe(true);
    expect(result.current.width).toBe(637);

    // Folding to Duo Cover (safeW 382) shrinks width synchronously before next onLayout
    rerender({ safeW: 382 });
    expect(result.current.width).toBe(350);
  });

  it("detects centered iOS pageSheet modals and zeroes horizontal window insets", () => {
    const originalPlatform = Platform.OS;
    const originalWindow = Dimensions.get("window");
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    act(() => Dimensions.set({ window: { ...originalWindow, width: 951, height: 669 } }));

    try {
      const insets = { top: 0, right: 84, bottom: 21, left: 0 };
      const { result } = renderHook(() => useCenteredSheetSafeArea(insets));
      expect(result.current.isCenteredSheet).toBe(false);
      expect(result.current.horizontalInsetRight).toBe(84);

      act(() => {
        result.current.onLayout({
          nativeEvent: { layout: { x: 0, y: 0, width: 540, height: 600 } },
        } as never);
      });
      expect(result.current.isCenteredSheet).toBe(true);
      expect(result.current.isTopOffsetSheet).toBe(true);
      expect(result.current.topInset).toBe(0);
      expect(result.current.horizontalInsetLeft).toBe(0);
      expect(result.current.horizontalInsetRight).toBe(0);
    } finally {
      Object.defineProperty(Platform, "OS", { configurable: true, value: originalPlatform });
      act(() => Dimensions.set({ window: originalWindow }));
    }
  });

  it("retains topInset for full-screen iPhone and Android modal containers while skipping it for top-offset iOS pageSheets", () => {
    const originalPlatform = Platform.OS;
    const originalWindow = Dimensions.get("window");
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    act(() => Dimensions.set({ window: { ...originalWindow, width: 402, height: 874 } }));

    try {
      const insets = { top: 62, right: 0, bottom: 34, left: 0 };
      const { result } = renderHook(() => useCenteredSheetSafeArea(insets));
      expect(result.current.isTopOffsetSheet).toBe(false);
      expect(result.current.topInset).toBe(0);

      // Full-screen presentation (e.g. deep link / replace) starts under Dynamic Island
      act(() => {
        result.current.onLayout({
          nativeEvent: { layout: { x: 0, y: 0, width: 402, height: 874 } },
        } as never);
      });
      expect(result.current.isTopOffsetSheet).toBe(false);
      expect(result.current.topInset).toBe(62);

      // Top-offset iPhone pageSheet starts below Dynamic Island
      act(() => {
        result.current.onLayout({
          nativeEvent: { layout: { x: 0, y: 0, width: 402, height: 810 } },
        } as never);
      });
      expect(result.current.isTopOffsetSheet).toBe(true);
      expect(result.current.topInset).toBe(0);

      // Android edge-to-edge modals always cover the full window under the status bar
      Object.defineProperty(Platform, "OS", { configurable: true, value: "android" });
      const androidHook = renderHook(() =>
        useCenteredSheetSafeArea({ top: 44, right: 0, bottom: 24, left: 0 }),
      );
      expect(androidHook.result.current.topInset).toBe(44);
    } finally {
      Object.defineProperty(Platform, "OS", { configurable: true, value: originalPlatform });
      act(() => Dimensions.set({ window: originalWindow }));
    }
  });

  it("avoids a 1-frame 82->0 topInset jump on Duo Unfolded Portrait and iPadOS 26/27 sheets", () => {
    const originalPlatform = Platform.OS;
    const originalWindow = Dimensions.get("window");
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    act(() => Dimensions.set({ window: { ...originalWindow, width: 669, height: 951 } }));

    try {
      const insets = { top: 82, right: 0, bottom: 34, left: 0 };
      const { result } = renderHook(() => useCenteredSheetSafeArea(insets));
      // Before first onLayout, topInset starts at 0 rather than jumping 82 -> 0
      expect(result.current.topInset).toBe(0);

      act(() => {
        result.current.onLayout({
          nativeEvent: { layout: { x: 0, y: 0, width: 540, height: 700 } },
        } as never);
      });
      expect(result.current.isCenteredSheet).toBe(true);
      expect(result.current.topInset).toBe(0);
    } finally {
      Object.defineProperty(Platform, "OS", { configurable: true, value: originalPlatform });
      act(() => Dimensions.set({ window: originalWindow }));
    }
  });

  it("caps kanji quiz canvas size cleanly on compact landscape and wide tablet screens", () => {
    expect(
      getKanjiQuizCanvasSize(678, 466, { top: 0, right: 84, bottom: 21, left: 0 }),
    ).toBe(195);
    expect(
      getKanjiQuizCanvasSize(1024, 1366, { top: 24, right: 0, bottom: 20, left: 0 }),
    ).toBe(400);
  });

  it("expands review overlay headerBottom when appTextSizeScale > 1 so progress bar clears floating tools", () => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    const base = resolveReviewOverlayTopAnchor(
      { top: 0, right: 84, bottom: 18, left: 0 },
      466,
      678,
      0,
      1,
    );
    const scaled = resolveReviewOverlayTopAnchor(
      { top: 0, right: 84, bottom: 18, left: 0 },
      466,
      678,
      0,
      1.25,
    );
    expect(scaled.headerBottom).toBeGreaterThanOrEqual(base.headerBottom + 8);
  });
});

describe("DisplaySyncedSafeAreaProvider", () => {
  afterEach(() => {
    setSystemOcclusionOverrideForTesting(null);
    resetObservedIosSafeAreaInsetsCacheForTesting();
  });

  it("resolves Frame-0 Cover Portrait and Unfolded Landscape insets immediately when RNCSafeAreaProvider lags behind useWindowDimensions", () => {
    const cache = new Map([
      ["466x678", { top: 0, right: 84, bottom: 34, left: 0 }],
      ["951x669", { top: 0, right: 84, bottom: 34, left: 0 }],
    ]);

    // Real out-of-order iOS Duo sequence: Unfolded Portrait (669x951, top:82)
    // folds to Cover Portrait (466x678), while SafeAreaProvider still reports 669x951.
    const foldResult = resolveDisplaySyncedSafeAreaMetrics({
      rawInsets: { top: 82, right: 0, bottom: 34, left: 0 },
      rawFrame: { x: 0, y: 0, width: 669, height: 951 },
      windowWidth: 466,
      windowHeight: 678,
      cachedInsetsBySize: cache,
      platformOS: "ios",
    });
    expect(foldResult.isMatched).toBe(false);
    expect(foldResult.insets).toEqual({ top: 0, right: 84, bottom: 34, left: 0 });
    expect(foldResult.frame).toEqual({ x: 0, y: 0, width: 466, height: 678 });

    // Unfolded Portrait (669x951) rotates to Unfolded Landscape (951x669)
    // while SafeAreaProvider still reports 669x951.
    const rotateResult = resolveDisplaySyncedSafeAreaMetrics({
      rawInsets: { top: 82, right: 0, bottom: 34, left: 0 },
      rawFrame: { x: 0, y: 0, width: 669, height: 951 },
      windowWidth: 951,
      windowHeight: 669,
      cachedInsetsBySize: cache,
      platformOS: "ios",
    });
    expect(rotateResult.insets).toEqual({ top: 0, right: 84, bottom: 34, left: 0 });
    expect(rotateResult.frame).toEqual({ x: 0, y: 0, width: 951, height: 669 });
  });

  it("derives first-visit Unfolded Portrait and Cover Landscape-Left/Right insets from matching occlusion without confusing 180-degree flips", () => {
    const unfoldedPortrait = deriveSafeAreaInsetsFromOcclusionSnapshot(
      {
        boundsWidth: 669,
        boundsHeight: 951,
        verticalBarEdge: "unspecified",
        regions: [{ x: 525, y: 0, width: 144, height: 82 }],
        supported: true,
      },
      669,
      951,
      34,
    );
    expect(unfoldedPortrait).toEqual({ top: 82, right: 0, bottom: 34, left: 0 });

    // Cover Landscape-Left was cached, then user rotates to Cover Landscape-Right
    // with matching occlusion: must use occlusion's trailing rail, never stale left:84.
    const cache = new Map([
      ["678x466", { top: 0, right: 0, bottom: 21, left: 84 }],
    ]);
    const withoutOcclusion = resolveDisplaySyncedSafeAreaMetrics({
      rawInsets: { top: 0, right: 84, bottom: 34, left: 0 },
      rawFrame: { x: 0, y: 0, width: 466, height: 678 },
      windowWidth: 678,
      windowHeight: 466,
      cachedInsetsBySize: cache,
      platformOS: "ios",
    });
    expect(withoutOcclusion.insets).toEqual({ top: 0, right: 84, bottom: 34, left: 0 });

    const withRightOcclusion = resolveDisplaySyncedSafeAreaMetrics({
      rawInsets: { top: 0, right: 84, bottom: 34, left: 0 },
      rawFrame: { x: 0, y: 0, width: 466, height: 678 },
      windowWidth: 678,
      windowHeight: 466,
      occlusionSnapshot: {
        boundsWidth: 678,
        boundsHeight: 466,
        verticalBarEdge: "trailing",
        regions: [{ x: 594, y: 294, width: 84, height: 172 }],
        supported: true,
      },
      cachedInsetsBySize: cache,
      platformOS: "ios",
    });
    expect(withRightOcclusion.insets).toEqual({ top: 0, right: 84, bottom: 21, left: 0 });
  });

  it("preserves exact object identity when native SafeAreaProvider catches up and stays pass-through on Android", () => {
    const originalPlatform = Platform.OS;
    const originalWindow = Dimensions.get("window");
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    act(() => Dimensions.set({ window: { ...originalWindow, width: 466, height: 678 } }));

    try {
      let providerInsets = { top: 0, right: 84, bottom: 34, left: 0 };
      let providerFrame = { x: 0, y: 0, width: 466, height: 678 };

      const wrapper = ({ children }: React.PropsWithChildren) => (
        <SafeAreaFrameContext.Provider value={providerFrame}>
          <SafeAreaInsetsContext.Provider value={providerInsets}>
            <DisplaySyncedSafeAreaProvider>{children}</DisplaySyncedSafeAreaProvider>
          </SafeAreaInsetsContext.Provider>
        </SafeAreaFrameContext.Provider>
      );

      const { result, rerender } = renderHook(
        () => ({ insets: useSafeAreaInsets(), frame: useSafeAreaFrame() }),
        { wrapper },
      );
      expect(result.current.insets).toEqual({ top: 0, right: 84, bottom: 34, left: 0 });

      // Transition to Unfolded Portrait (settled)
      providerInsets = { top: 82, right: 0, bottom: 34, left: 0 };
      providerFrame = { x: 0, y: 0, width: 669, height: 951 };
      act(() => Dimensions.set({ window: { ...originalWindow, width: 669, height: 951 } }));
      rerender({});
      expect(result.current.insets).toEqual({ top: 82, right: 0, bottom: 34, left: 0 });

      // Fold back to Cover Portrait: Dimensions flips FIRST, provider still stale at 669x951
      act(() => Dimensions.set({ window: { ...originalWindow, width: 466, height: 678 } }));
      const frameZeroInsets = result.current.insets;
      const frameZeroFrame = result.current.frame;
      expect(frameZeroInsets).toEqual({ top: 0, right: 84, bottom: 34, left: 0 });
      expect(frameZeroFrame).toEqual({ x: 0, y: 0, width: 466, height: 678 });

      // 520ms later SafeAreaProvider catches up with identical values -> same references
      providerInsets = { top: 0, right: 84, bottom: 34, left: 0 };
      providerFrame = { x: 0, y: 0, width: 466, height: 678 };
      rerender({});
      expect(result.current.insets).toBe(frameZeroInsets);
      expect(result.current.frame).toBe(frameZeroFrame);

      // Android remains a pure pass-through even when window vs frame height differs
      const androidPassThrough = resolveDisplaySyncedSafeAreaMetrics({
        rawInsets: { top: 44, right: 0, bottom: 24, left: 0 },
        rawFrame: { x: 0, y: 0, width: 412, height: 860 },
        windowWidth: 412,
        windowHeight: 915,
        cachedInsetsBySize: new Map([["412x915", { top: 0, right: 0, bottom: 0, left: 0 }]]),
        platformOS: "android",
      });
      expect(androidPassThrough.insets).toEqual({ top: 44, right: 0, bottom: 24, left: 0 });
    } finally {
      Object.defineProperty(Platform, "OS", { configurable: true, value: originalPlatform });
      act(() => Dimensions.set({ window: originalWindow }));
    }
  });

  it("does not replay size-only cached right-rail insets onto a same-sized Duo Split View left pane", () => {
    const cache = new Map([["470x669", { top: 0, right: 84, bottom: 20, left: 0 }]]);
    const splitViewLeftPane = resolveDisplaySyncedSafeAreaMetrics({
      rawInsets: { top: 0, right: 0, bottom: 20, left: 0 },
      rawFrame: { x: 0, y: 0, width: 951, height: 669 },
      windowWidth: 470,
      windowHeight: 669,
      cachedInsetsBySize: cache,
      platformOS: "ios",
      isNonFullScreenWindow: true,
    });
    expect(splitViewLeftPane.insets).toEqual({ top: 0, right: 0, bottom: 20, left: 0 });
  });
});
