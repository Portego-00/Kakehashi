import { createContext, useCallback, useContext, useMemo, useState } from "react";
import {
  type LayoutChangeEvent,
  Platform,
  useWindowDimensions,
} from "react-native";
import * as SafeAreaContext from "react-native-safe-area-context";
import type { EdgeInsets } from "react-native-safe-area-context";
import {
  getIosDuoPosture,
  IPHONE_DUO_METRICS,
} from "./foldable-posture";
import {
  type SystemOcclusionMetrics,
  useSystemOcclusion,
} from "./system-occlusion";

const ZERO_INSETS: EdgeInsets = { top: 0, right: 0, bottom: 0, left: 0 };
const FALLBACK_INSETS_CONTEXT = createContext<EdgeInsets | null>(null);
const insetsContext =
  SafeAreaContext.SafeAreaInsetsContext ?? FALLBACK_INSETS_CONTEXT;
const hasNativeContext = Boolean(SafeAreaContext.SafeAreaInsetsContext);

function useStableInsets(
  insets: Partial<EdgeInsets> | null | undefined,
): EdgeInsets {
  const top =
    typeof insets?.top === "number" && Number.isFinite(insets.top)
      ? insets.top
      : 0;
  const right =
    typeof insets?.right === "number" && Number.isFinite(insets.right)
      ? insets.right
      : 0;
  const bottom =
    typeof insets?.bottom === "number" && Number.isFinite(insets.bottom)
      ? insets.bottom
      : 0;
  const left =
    typeof insets?.left === "number" && Number.isFinite(insets.left)
      ? insets.left
      : 0;

  return useMemo(
    () => ({ top, right, bottom, left }),
    [top, right, bottom, left],
  );
}

function useContextSafeAreaInsets(): EdgeInsets {
  return useStableInsets(useContext(insetsContext));
}

function useMockedSafeAreaInsets(): EdgeInsets {
  return useStableInsets(SafeAreaContext.useSafeAreaInsets());
}

function useZeroSafeAreaInsets(): EdgeInsets {
  return ZERO_INSETS;
}

/**
 * Mirrors live safe-area insets while remaining safe in isolated component
 * tests and previews rendered outside `<SafeAreaProvider>` or with partial
 * safe-area mocks.
 *
 * Resolution order:
 * 1. Read `SafeAreaInsetsContext` directly when available (returns `null`
 *    instead of throwing if no provider is mounted, unlike `useSafeAreaInsets`).
 * 2. Fall back to `useSafeAreaInsets()` for Jest mocks that stub only the hook.
 * 3. Fall back to `ZERO_INSETS` if neither export exists.
 */
export const useOptionalSafeAreaInsets: () => EdgeInsets = hasNativeContext
  ? useContextSafeAreaInsets
  : typeof SafeAreaContext.useSafeAreaInsets === "function"
    ? useMockedSafeAreaInsets
    : useZeroSafeAreaInsets;

/**
 * Preserves legacy fixed top header padding (e.g. 60pt on standard notched and
 * Dynamic Island iPhones) while reclaiming wasted top space when `topInset` is
 * 0 (foldable unfolded, landscape, or split-screen windows) and expanding only
 * when a display cutout exceeds the legacy offset.
 */
export function resolveFixedHeaderTopPadding(
  topInset: number,
  legacyPadding = 60,
  compactPadding = 16,
): number {
  if (topInset <= 0) {
    return compactPadding;
  }
  return topInset > legacyPadding + 4 ? topInset : legacyPadding;
}

/**
 * Tracks a container's measured width paired with the `safeViewportWidth` at
 * measurement time so orientation, fold/unfold, or safe-area changes adjust
 * grids synchronously on the same frame instead of waiting for a delayed `onLayout`.
 */
export function useSafeViewportMeasuredWidth(
  safeViewportWidth: number,
  options?: { minWidth?: number; fallbackWidth?: number },
): {
  width: number;
  hasMeasured: boolean;
  onLayout: (event: LayoutChangeEvent) => void;
} {
  const minWidth = options?.minWidth ?? 0;
  const fallbackWidth = options?.fallbackWidth ?? 0;
  const [measured, setMeasured] = useState<{
    width: number;
    safeViewportWidth: number;
  } | null>(null);

  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const nextWidth = event.nativeEvent.layout.width;
      if (nextWidth > 0) {
        setMeasured((prev) =>
          prev &&
          Math.abs(prev.width - nextWidth) <= 0.5 &&
          prev.safeViewportWidth === safeViewportWidth
            ? prev
            : { width: nextWidth, safeViewportWidth },
        );
      }
    },
    [safeViewportWidth],
  );

  const hasMeasured = measured !== null && measured.width > 0;
  const width = hasMeasured
    ? Math.max(
        minWidth,
        measured.width + (safeViewportWidth - measured.safeViewportWidth),
      )
    : fallbackWidth;

  return { width, hasMeasured, onLayout };
}

/**
 * Detects centered iOS `formSheet` / `pageSheet` modals (narrower than the
 * full window by >40pt on iPads / unfolded displays) and top-offset iPhone
 * `pageSheet` modals (shorter than the full window by >24pt) so sheets skip
 * outer window safe-area gutters that already lie outside the sheet frame,
 * while full-screen modal routes (Android edge-to-edge, deep-linked iOS routes,
 * or full-screen Duo postures) retain top safe-area clearance.
 */
export function useCenteredSheetSafeArea(insets: EdgeInsets): {
  isCenteredSheet: boolean;
  isTopOffsetSheet: boolean;
  topInset: number;
  horizontalInsetLeft: number;
  horizontalInsetRight: number;
  onLayout: (event: LayoutChangeEvent) => void;
} {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const nextWidth = Math.round(event.nativeEvent.layout.width);
    const nextHeight = Math.round(event.nativeEvent.layout.height);
    if (nextWidth > 0 || nextHeight > 0) {
      setContainerSize((prev) =>
        prev.width === nextWidth && prev.height === nextHeight
          ? prev
          : { width: nextWidth, height: nextHeight },
      );
    }
  }, []);

  const isCenteredSheet =
    Platform.OS === "ios" &&
    containerSize.width > 0 &&
    windowWidth > 0 &&
    containerSize.width < windowWidth - 40;

  const isTopOffsetSheet =
    Platform.OS === "ios" &&
    containerSize.height > 0 &&
    windowHeight > 0 &&
    containerSize.height < windowHeight - 24;

  const topInset =
    Platform.OS === "android"
      ? insets.top
      : isCenteredSheet || isTopOffsetSheet
        ? 0
        : containerSize.height > 0
          ? insets.top
          : insets.top >= IPHONE_DUO_METRICS.unfoldedPortraitMinTopInset
            ? insets.top
            : 0;

  return {
    isCenteredSheet,
    isTopOffsetSheet,
    topInset,
    horizontalInsetLeft: isCenteredSheet ? 0 : insets.left,
    horizontalInsetRight: isCenteredSheet ? 0 : insets.right,
    onLayout,
  };
}

/**
 * Computes responsive square canvas dimensions for kanji writing/freehand
 * quizzes bounded by both safe viewport width and 44% of safe viewport height.
 */
export function getKanjiQuizCanvasSize(
  screenWidth: number,
  screenHeight: number,
  insets: EdgeInsets,
): number {
  const contentWidth = Math.max(200, screenWidth - insets.left - insets.right);
  const contentHeight = Math.max(300, screenHeight - insets.top - insets.bottom);
  const isTablet = contentWidth >= 768;
  const maxCanvasByHeight = Math.max(180, Math.floor(contentHeight * 0.44));
  return Math.round(
    Math.min(
      isTablet ? Math.min(400, contentWidth * 0.5) : contentWidth - 64,
      maxCanvasByHeight,
      400,
    ),
  );
}

/**
 * On wide iOS foldables in unfolded portrait (e.g. iPhone Duo 669x951 with
 * `insets.top ≈ 82pt` and `insets.right === 0`), the system clock, status ring,
 * and optional Live Activity occupy the top-right corner (`144pt` wide idle,
 * expanding to `202pt` with an active Live Activity). Placing single-row tab
 * headers inline with that band reclaims the empty top strip while keeping
 * right-aligned action buttons completely clear of both idle and Live Activity
 * Dynamic Island occlusion.
 */
export function resolveInlineTopRightStatusHeaderPadding(
  insets: EdgeInsets,
  windowWidth: number,
  legacyTopPadding = 60,
  compactTopPadding = 16,
  baseHorizontalPadding = 16,
  topRightOcclusionWidth?: number,
): { paddingTop: number; paddingRight: number } {
  const duoPosture = getIosDuoPosture(insets, windowWidth, windowWidth + 1);
  if (duoPosture.isUnfoldedPortraitInlineHeader) {
    const idleWidth = IPHONE_DUO_METRICS.unfoldedPortraitIdleHeaderOcclusionWidth;
    const clearWidth = Math.max(
      idleWidth,
      Math.ceil(topRightOcclusionWidth ?? idleWidth),
    );
    return {
      paddingTop: Math.max(
        compactTopPadding,
        Math.round((insets.top - 48) / 2) + 5,
      ),
      paddingRight: clearWidth + baseHorizontalPadding,
    };
  }
  return {
    paddingTop: resolveFixedHeaderTopPadding(
      insets.top,
      legacyTopPadding,
      compactTopPadding,
    ),
    paddingRight: baseHorizontalPadding + insets.right,
  };
}

/**
 * Hook wrapper around `resolveInlineTopRightStatusHeaderPadding` that tracks
 * live iOS 27.1+ Dynamic Island / Live Activity expansion on Unfolded Portrait.
 */
export function useInlineTopRightStatusHeaderPadding(
  insets: EdgeInsets,
  windowWidth: number,
  windowHeight: number,
  legacyTopPadding = 60,
  compactTopPadding = 16,
  baseHorizontalPadding = 16,
): { paddingTop: number; paddingRight: number } {
  const occlusion = useSystemOcclusion(insets, windowWidth, windowHeight);
  return useMemo(
    () =>
      resolveInlineTopRightStatusHeaderPadding(
        insets,
        windowWidth,
        legacyTopPadding,
        compactTopPadding,
        baseHorizontalPadding,
        occlusion.topRightHeaderOcclusionWidth,
      ),
    [
      insets,
      windowWidth,
      legacyTopPadding,
      compactTopPadding,
      baseHorizontalPadding,
      occlusion.topRightHeaderOcclusionWidth,
    ],
  );
}

/**
 * On iPhone Duo top-right vertical-bar postures (Cover Portrait `466x678` and
 * Unfolded Landscape `951x669`), the system clock/status cluster occupies only
 * the top-right corner above the scrollable cards, so pushed subject detail
 * screens can reclaim the right rail below the hero for symmetric 16pt L/R
 * cards.
 *
 * Conversely, on Cover Landscape (`678x466`), Cover Landscape-Right places the
 * physical camera and Dynamic Island in the **bottom-right** corner
 * (`y=293.7..466`), and Cover Landscape-Left places them in the top-left
 * (`y=0..172.3`), so horizontal insets MUST be preserved on Cover Landscape,
 * standard landscape iPhones, and Android.
 */
export function resolveDetailsBodyHorizontalInsets(
  insets: EdgeInsets,
  windowWidth?: number,
  windowHeight?: number,
  occlusion?: Pick<SystemOcclusionMetrics, "hasBottomRightOcclusion">,
): { left: number; right: number } {
  const effectiveWidth = typeof windowWidth === "number" ? windowWidth : 0;
  const effectiveHeight =
    typeof windowHeight === "number" ? windowHeight : effectiveWidth + 1;
  const duoPosture = getIosDuoPosture(
    insets,
    effectiveWidth,
    effectiveHeight,
    occlusion,
  );

  if (duoPosture.isTopRightRailPosture) {
    return { left: 0, right: 0 };
  }
  return { left: insets.left, right: insets.right };
}

export interface DetailsHeroLayout {
  headerPaddingTop: number;
  headerPaddingLeft: number;
  headerPaddingRight: number;
  headerMinHeight?: number;
  actionBarTop: number;
  backButtonLeft: number;
  actionsRight: number;
  constellationRight: number;
  tabBarLeftInset: number;
  tabBarRightInset: number;
  topBodyRightInset: number;
}

/**
 * Resolves subject-detail hero geometry across all 5 iPhone Duo postures (with
 * and without active Live Activities in Dynamic Island), standard iPhones,
 * iPads, and Android devices.
 */
export function resolveDetailsHeroLayout(
  insets: EdgeInsets,
  windowWidth: number,
  windowHeight: number,
  headerTopOffset = 64,
  occlusion?: Pick<
    SystemOcclusionMetrics,
    | "topRightRailOcclusionBottom"
    | "hasBottomRightOcclusion"
    | "topRightHeaderOcclusionWidth"
  >,
): DetailsHeroLayout {
  const duoPosture = getIosDuoPosture(
    insets,
    windowWidth,
    windowHeight,
    occlusion,
  );

  if (duoPosture.isSingleSidedSideRail) {
    if (duoPosture.isTopRightRailPosture) {
      // Cover Portrait (466x678) uses 236pt minHeight so idle Orbit (bottom: 16,
      // 44pt tall -> y=176..220) sits cleanly below the 174pt idle status ring.
      // Unfolded Landscape (951x669) uses 196pt (y=136..180, cleanly below 124pt).
      // When a Live Activity expands downward past the idle hero floor, gently
      // extend headerMinHeight so the hero frames the status ring and below-hero
      // segmented tabs/cards stay full-width symmetric.
      const baseMinHeight = duoPosture.isWideLandscape ? 196 : 236;
      const defaultIdleBottom = duoPosture.isWideLandscape
        ? IPHONE_DUO_METRICS.unfoldedLandscapeIdleOcclusionBottom
        : IPHONE_DUO_METRICS.coverPortraitIdleOcclusionBottom;
      const topRightBottom = Math.max(
        defaultIdleBottom,
        occlusion?.topRightRailOcclusionBottom ?? defaultIdleBottom,
      );
      const headerMinHeight =
        topRightBottom > baseMinHeight - 4
          ? Math.min(baseMinHeight + 40, Math.ceil(topRightBottom) + 4)
          : baseMinHeight;
      const orbitTopEstimate = headerMinHeight - 16 - 44;
      const orbitWouldBeOccluded = topRightBottom > orbitTopEstimate - 2;
      const constellationRight = orbitWouldBeOccluded
        ? 16 + insets.right
        : Math.max(20, Math.round(insets.right * (48 / 84)) - 22);
      const occlusionExtendsBelowHero = topRightBottom > headerMinHeight - 4;
      const topRightRailInset = occlusionExtendsBelowHero ? insets.right : 0;
      const symmetricHeroSidePadding = Math.max(16, insets.right);

      return {
        headerPaddingTop: duoPosture.isWideLandscape ? 36 : headerTopOffset,
        headerPaddingLeft: symmetricHeroSidePadding,
        headerPaddingRight: symmetricHeroSidePadding,
        headerMinHeight,
        actionBarTop: 20,
        backButtonLeft: 20,
        actionsRight: 16 + insets.right,
        constellationRight,
        tabBarLeftInset: 0,
        tabBarRightInset: topRightRailInset,
        topBodyRightInset: topRightRailInset,
      };
    }

    // Cover Landscape-Left (`insets.left=84`) and Cover Landscape-Right (`insets.right=84`):
    // keep all interactive chrome and cards safely inside the horizontal safe area.
    return {
      headerPaddingTop: 48,
      headerPaddingLeft: 16 + insets.left,
      headerPaddingRight: 16 + insets.right,
      headerMinHeight: 196,
      actionBarTop: 20,
      backButtonLeft: 20 + insets.left,
      actionsRight: 16 + insets.right,
      constellationRight: 20 + insets.right,
      tabBarLeftInset: insets.left,
      tabBarRightInset: insets.right,
      topBodyRightInset: insets.right,
    };
  }

  if (duoPosture.isUnfoldedPortraitInlineHeader) {
    const actionBarTop = Math.max(18, Math.round((insets.top - 40) / 2) + 5);
    const idleWidth = IPHONE_DUO_METRICS.unfoldedPortraitIdleHeaderOcclusionWidth;
    const clearWidth = Math.max(
      idleWidth,
      Math.ceil(occlusion?.topRightHeaderOcclusionWidth ?? idleWidth),
    );
    return {
      headerPaddingTop: Math.max(
        headerTopOffset,
        insets.top + 4,
        actionBarTop + 42,
      ),
      headerPaddingLeft: 16,
      headerPaddingRight: 16,
      actionBarTop,
      backButtonLeft: 20,
      actionsRight: clearWidth + 16,
      constellationRight: 26,
      tabBarLeftInset: 0,
      tabBarRightInset: 0,
      topBodyRightInset: 0,
    };
  }

  const headerTop = Math.max(headerTopOffset, insets.top + 16);
  return {
    headerPaddingTop: headerTop,
    headerPaddingLeft: 16 + insets.left,
    headerPaddingRight: 16 + insets.right,
    actionBarTop: headerTop,
    backButtonLeft: 20 + insets.left,
    actionsRight: 16 + insets.right,
    constellationRight: 20 + insets.right,
    tabBarLeftInset: insets.left,
    tabBarRightInset: insets.right,
    topBodyRightInset: insets.right,
  };
}

/**
 * Shared hook resolving live subject-detail hero layout, body horizontal insets,
 * and system occlusion for Kanji/Vocabulary/Radical/Lesson detail screens.
 */
export function useDetailsHeroLayout(
  insets: EdgeInsets,
  windowWidth: number,
  windowHeight: number,
  headerTopOffset = 64,
): {
  systemOcclusion: SystemOcclusionMetrics;
  bodyHorizontalInsets: { left: number; right: number };
  heroLayout: DetailsHeroLayout;
} {
  const systemOcclusion = useSystemOcclusion(insets, windowWidth, windowHeight);
  const bodyHorizontalInsets = useMemo(
    () =>
      resolveDetailsBodyHorizontalInsets(
        insets,
        windowWidth,
        windowHeight,
        systemOcclusion,
      ),
    [insets, windowWidth, windowHeight, systemOcclusion],
  );
  const heroLayout = useMemo(
    () =>
      resolveDetailsHeroLayout(
        insets,
        windowWidth,
        windowHeight,
        headerTopOffset,
        systemOcclusion,
      ),
    [insets, windowWidth, windowHeight, headerTopOffset, systemOcclusion],
  );
  return { systemOcclusion, bodyHorizontalInsets, heroLayout };
}

/**
 * Computes bottom safe padding for fixed action bars and sheets.
 */
export function resolveBottomActionPadding(
  bottomInset: number,
  minPadding = 16,
): number {
  return Math.max(Math.max(0, bottomInset), minPadding);
}

/**
 * Returns viewport dimensions minus horizontal/vertical safe-area insets.
 */
export function getSafeViewportDimensions(
  windowWidth: number,
  windowHeight: number,
  insets: EdgeInsets,
): { width: number; height: number } {
  return {
    width: Math.max(0, windowWidth - insets.left - insets.right),
    height: Math.max(0, windowHeight - insets.top - insets.bottom),
  };
}

/**
 * Clamps a floating tooltip / popover anchor inside the safe viewport so it
 * never overlaps Duo's 84pt side rail or 82pt/83pt top & bottom system chrome.
 */
export function clampTooltipPosition({
  anchorX,
  anchorY,
  tooltipWidth,
  tooltipHeight,
  windowWidth,
  windowHeight,
  insets,
  margin = 16,
  anchorOffset = 12,
  preferBelow = true,
}: {
  anchorX: number;
  anchorY: number;
  tooltipWidth: number;
  tooltipHeight: number;
  windowWidth: number;
  windowHeight: number;
  insets: EdgeInsets;
  margin?: number;
  anchorOffset?: number;
  preferBelow?: boolean;
}): { top: number; left: number } {
  const minLeft = insets.left + margin;
  const maxLeft = Math.max(
    minLeft,
    windowWidth - insets.right - tooltipWidth - margin,
  );
  const left = Math.max(
    minLeft,
    Math.min(anchorX - tooltipWidth / 2, maxLeft),
  );

  const minTop = insets.top + margin;
  const maxTop = Math.max(
    minTop,
    windowHeight - insets.bottom - tooltipHeight - margin,
  );
  const belowTop = anchorY + anchorOffset;
  const aboveTop = anchorY - tooltipHeight - anchorOffset;
  const rawTop = preferBelow
    ? belowTop <= maxTop
      ? belowTop
      : aboveTop >= minTop
        ? aboveTop
        : maxTop
    : aboveTop >= minTop
      ? aboveTop
      : belowTop <= maxTop
        ? belowTop
        : minTop;

  return {
    top: Math.max(minTop, Math.min(rawTop, maxTop)),
    left,
  };
}

/**
 * Clamps a tooltip's measured vertical position (e.g. inside `onLayout`) within
 * the live top and bottom safe-area bounds so post-layout re-anchoring never
 * snaps the tooltip back under Dynamic Island, status clusters, or tab/nav bars.
 */
export function clampTooltipVerticalPosition({
  anchorTop,
  anchorHeight,
  tooltipHeight,
  windowHeight,
  insets,
  margin = 12,
  gap = 8,
}: {
  anchorTop: number;
  anchorHeight: number;
  tooltipHeight: number;
  windowHeight: number;
  insets: EdgeInsets;
  margin?: number;
  gap?: number;
}): number {
  const minTop = insets.top + margin;
  const maxTop = Math.max(
    minTop,
    windowHeight - insets.bottom - tooltipHeight - margin,
  );
  const spaceBelow = windowHeight - insets.bottom - (anchorTop + anchorHeight);
  const spaceAbove = anchorTop - insets.top;
  const rawTop =
    spaceBelow >= tooltipHeight + gap + margin || spaceBelow > spaceAbove
      ? anchorTop + anchorHeight + gap
      : anchorTop - tooltipHeight - gap;
  return Math.max(minTop, Math.min(rawTop, maxTop));
}

/**
 * Computes ReviewQuestionScreen's header padding, header bottom, and top-floating
 * overlay anchor consistently across Duo Cover Portrait (8pt progress-bar offset),
 * Duo Unfolded Portrait inline top-right status headers, compact/landscape
 * viewports, and standard tall notched phones.
 */
export function resolveReviewOverlayTopAnchor(
  insets: EdgeInsets,
  windowWidth: number,
  windowHeight: number,
  topRightHeaderOcclusionWidth?: number,
): {
  headerTopPadding: number;
  headerBottom: number;
  floatingTop: number;
  isDuoCoverPortraitSideRail: boolean;
  isDuoUnfoldedPortraitInlineHeader: boolean;
  inlineHeaderPadding: { paddingTop: number; paddingRight: number } | null;
} {
  const duoPosture = getIosDuoPosture(insets, windowWidth, windowHeight);
  const isDuoUnfoldedPortraitInlineHeader =
    duoPosture.isUnfoldedPortraitInlineHeader;
  const inlineHeaderPadding = isDuoUnfoldedPortraitInlineHeader
    ? resolveInlineTopRightStatusHeaderPadding(
        insets,
        windowWidth,
        60,
        16,
        16,
        topRightHeaderOcclusionWidth,
      )
    : null;
  const headerTopPadding =
    inlineHeaderPadding !== null
      ? inlineHeaderPadding.paddingTop
      : Platform.OS === "ios"
        ? insets.top + 10
        : insets.top > 0
          ? insets.top + 10
          : windowHeight <= 520
            ? 10
            : 60;
  const isDuoCoverPortraitSideRail = duoPosture.isCoverPortraitSideRail;
  const headerBottom = isDuoUnfoldedPortraitInlineHeader
    ? Math.max(insets.top + 4, headerTopPadding + 54)
    : headerTopPadding + 54 + (isDuoCoverPortraitSideRail ? 8 : 0);
  const floatingTop = isDuoUnfoldedPortraitInlineHeader
    ? headerBottom + 10
    : insets.top <= 0 || windowHeight <= 520
      ? headerBottom + (isDuoCoverPortraitSideRail ? 10 : 17)
      : Math.max(140, headerBottom + 10);
  return {
    headerTopPadding,
    headerBottom,
    floatingTop,
    isDuoCoverPortraitSideRail,
    isDuoUnfoldedPortraitInlineHeader,
    inlineHeaderPadding,
  };
}
