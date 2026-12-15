import { useMemo, useSyncExternalStore } from "react";
import { NativeEventEmitter, NativeModules, Platform } from "react-native";
import type { EdgeInsets } from "react-native-safe-area-context";
import { getIosDuoPosture, IPHONE_DUO_METRICS } from "./foldable-posture";

export interface OcclusionRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type VerticalBarEdge = "unspecified" | "leading" | "trailing";

export interface SystemOcclusionSnapshot {
  boundsWidth: number;
  boundsHeight: number;
  verticalBarEdge: VerticalBarEdge;
  regions: OcclusionRect[];
  supported: boolean;
}

export interface SystemOcclusionMetrics {
  /** Active occlusion rectangles in window point coordinates. */
  regions: OcclusionRect[];
  /** Bottom edge (`y + height`) of any active top-right rail occlusion (Dynamic Island + clock/status/LA). */
  topRightRailOcclusionBottom: number;
  /** Top edge (`y`) of any active bottom-right rail occlusion (e.g. Duo Cover Landscape-Right), or `Infinity` if none. */
  bottomRightRailOcclusionTop: number;
  /** True when active occlusion occupies the bottom-right corner (e.g. Duo Cover Landscape-Right). */
  hasBottomRightOcclusion: boolean;
  /** Bottom edge (`y + height`) of any active top-left rail occlusion (e.g. Duo Cover Landscape-Left). */
  topLeftRailOcclusionBottom: number;
  /** Width (`windowWidth - x`) of top-right inline status/Live Activity occlusion (e.g. Duo Unfolded Portrait). */
  topRightHeaderOcclusionWidth: number;
  /** True when live data came directly from iOS 27.1+ `UIView.reservedRegions(kind: .occlusion)`. */
  isNativeMeasured: boolean;
  verticalBarEdge: VerticalBarEdge;
}

const EMPTY_SNAPSHOT: SystemOcclusionSnapshot = {
  boundsWidth: 0,
  boundsHeight: 0,
  verticalBarEdge: "unspecified",
  regions: [],
  supported: false,
};

interface NativeSystemOcclusionModule {
  getCurrentSnapshot?: () => Promise<SystemOcclusionSnapshot>;
  addListener?: (eventName: string) => void;
  removeListeners?: (count: number) => void;
}

let cachedSnapshot: SystemOcclusionSnapshot = EMPTY_SNAPSHOT;
let testOverrideSnapshot: SystemOcclusionSnapshot | null = null;
const subscribers = new Set<(snapshot: SystemOcclusionSnapshot) => void>();
let nativeSubscription: { remove: () => void } | null = null;
let initialFetchInFlight = false;

function normalizeSnapshot(raw: unknown): SystemOcclusionSnapshot {
  if (!raw || typeof raw !== "object") {
    return EMPTY_SNAPSHOT;
  }
  const record = raw as Record<string, unknown>;
  const boundsWidth =
    typeof record.boundsWidth === "number" && Number.isFinite(record.boundsWidth)
      ? record.boundsWidth
      : 0;
  const boundsHeight =
    typeof record.boundsHeight === "number" && Number.isFinite(record.boundsHeight)
      ? record.boundsHeight
      : 0;
  const verticalBarEdge: VerticalBarEdge =
    record.verticalBarEdge === "leading" || record.verticalBarEdge === "trailing"
      ? record.verticalBarEdge
      : "unspecified";
  const rawRegions = Array.isArray(record.regions) ? record.regions : [];
  const regions: OcclusionRect[] = [];
  for (const item of rawRegions) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const r = item as Record<string, unknown>;
    const x = typeof r.x === "number" && Number.isFinite(r.x) ? r.x : NaN;
    const y = typeof r.y === "number" && Number.isFinite(r.y) ? r.y : NaN;
    const width =
      typeof r.width === "number" && Number.isFinite(r.width) ? r.width : NaN;
    const height =
      typeof r.height === "number" && Number.isFinite(r.height) ? r.height : NaN;
    if (
      Number.isFinite(x) &&
      Number.isFinite(y) &&
      Number.isFinite(width) &&
      Number.isFinite(height) &&
      width > 0 &&
      height > 0
    ) {
      regions.push({ x, y, width, height });
    }
  }
  return {
    boundsWidth,
    boundsHeight,
    verticalBarEdge,
    regions,
    supported: record.supported === true,
  };
}

function snapshotsEqual(
  a: SystemOcclusionSnapshot,
  b: SystemOcclusionSnapshot,
): boolean {
  if (
    a.boundsWidth !== b.boundsWidth ||
    a.boundsHeight !== b.boundsHeight ||
    a.verticalBarEdge !== b.verticalBarEdge ||
    a.supported !== b.supported ||
    a.regions.length !== b.regions.length
  ) {
    return false;
  }
  for (let i = 0; i < a.regions.length; i += 1) {
    const ra = a.regions[i];
    const rb = b.regions[i];
    if (
      ra.x !== rb.x ||
      ra.y !== rb.y ||
      ra.width !== rb.width ||
      ra.height !== rb.height
    ) {
      return false;
    }
  }
  return true;
}

function notifySubscribers(next: SystemOcclusionSnapshot) {
  if (snapshotsEqual(cachedSnapshot, next)) {
    return;
  }
  cachedSnapshot = next;
  subscribers.forEach((listener) => listener(next));
}

function ensureNativeSubscription() {
  if (Platform.OS !== "ios" || nativeSubscription || testOverrideSnapshot !== null) {
    return;
  }
  const nativeModule = NativeModules?.SystemOcclusionObserver as
    | NativeSystemOcclusionModule
    | undefined;
  if (!nativeModule || typeof nativeModule.getCurrentSnapshot !== "function") {
    return;
  }
  try {
    const emitter = new NativeEventEmitter(nativeModule as any);
    nativeSubscription = emitter.addListener(
      "SystemOcclusionDidChange",
      (payload: unknown) => {
        notifySubscribers(normalizeSnapshot(payload));
      },
    );
  } catch {
    nativeSubscription = null;
  }
  if (!initialFetchInFlight) {
    initialFetchInFlight = true;
    void nativeModule
      .getCurrentSnapshot()
      .then((payload) => {
        notifySubscribers(normalizeSnapshot(payload));
      })
      .catch(() => {})
      .finally(() => {
        initialFetchInFlight = false;
      });
  }
}

function maybeReleaseNativeSubscription() {
  if (subscribers.size === 0 && nativeSubscription) {
    nativeSubscription.remove();
    nativeSubscription = null;
  }
}

/**
 * Test-only hook allowing unit tests to simulate live
 * iOS 27.1+ Dynamic Island / Live Activity occlusion rectangles cleanly.
 */
export function setSystemOcclusionOverrideForTesting(
  snapshot: SystemOcclusionSnapshot | null,
): void {
  testOverrideSnapshot = snapshot;
  const effective = snapshot ?? cachedSnapshot;
  subscribers.forEach((listener) => listener(effective));
}

export function rectsIntersect(a: OcclusionRect, b: OcclusionRect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

/**
 * Computes conservative fallback occlusion metrics when live iOS 27.1+
 * `reservedRegions` are unavailable (older iOS, Jest without override, or mid-
 * rotation before the first native layout callback settles).
 */
export function buildFallbackOcclusionMetrics(
  insets: EdgeInsets,
  windowWidth: number,
  windowHeight: number,
): SystemOcclusionMetrics {
  const duoPosture = getIosDuoPosture(insets, windowWidth, windowHeight);

  const regions: OcclusionRect[] = [];
  let topRightRailOcclusionBottom = 0;
  let bottomRightRailOcclusionTop = Number.POSITIVE_INFINITY;
  let hasBottomRightOcclusion = false;
  let topLeftRailOcclusionBottom = 0;
  let topRightHeaderOcclusionWidth = 0;
  let verticalBarEdge: VerticalBarEdge = "unspecified";

  if (duoPosture.isSingleRightRail) {
    verticalBarEdge = "trailing";
    if (duoPosture.isCoverLandscapeBounds) {
      // Duo Cover Landscape-Right puts the physical camera and Dynamic Island in the bottom-right corner.
      hasBottomRightOcclusion = true;
      bottomRightRailOcclusionTop = Math.max(
        0,
        windowHeight - IPHONE_DUO_METRICS.coverLandscapeIdleOcclusionBottom,
      );
      regions.push({
        x: Math.max(0, windowWidth - insets.right),
        y: bottomRightRailOcclusionTop,
        width: insets.right,
        height: windowHeight - bottomRightRailOcclusionTop,
      });
    } else if (windowHeight > windowWidth) {
      // Duo Cover Portrait idle status cluster reaches y=174pt.
      topRightRailOcclusionBottom =
        IPHONE_DUO_METRICS.coverPortraitIdleOcclusionBottom;
      regions.push({
        x: Math.max(0, windowWidth - insets.right),
        y: 0,
        width: insets.right,
        height: topRightRailOcclusionBottom,
      });
    } else {
      // Duo Unfolded Landscape idle status cluster reaches y=124pt.
      topRightRailOcclusionBottom =
        IPHONE_DUO_METRICS.unfoldedLandscapeIdleOcclusionBottom;
      regions.push({
        x: Math.max(0, windowWidth - insets.right),
        y: 0,
        width: insets.right,
        height: topRightRailOcclusionBottom,
      });
    }
  } else if (duoPosture.isSingleLeftRail) {
    verticalBarEdge = "leading";
    // Duo Cover Landscape-Left top-left camera + status/LA rail.
    topLeftRailOcclusionBottom = duoPosture.isCoverLandscapeBounds
      ? IPHONE_DUO_METRICS.coverLandscapeIdleOcclusionBottom
      : IPHONE_DUO_METRICS.coverPortraitIdleOcclusionBottom;
    regions.push({
      x: 0,
      y: 0,
      width: insets.left,
      height: topLeftRailOcclusionBottom,
    });
  } else if (duoPosture.isUnfoldedPortraitInlineHeader) {
    // Duo Unfolded Portrait idle top-right status cluster is 144pt wide.
    topRightHeaderOcclusionWidth =
      IPHONE_DUO_METRICS.unfoldedPortraitIdleHeaderOcclusionWidth;
    regions.push({
      x: Math.max(0, windowWidth - topRightHeaderOcclusionWidth),
      y: 0,
      width: topRightHeaderOcclusionWidth,
      height: insets.top,
    });
  }

  return {
    regions,
    topRightRailOcclusionBottom,
    bottomRightRailOcclusionTop,
    hasBottomRightOcclusion,
    topLeftRailOcclusionBottom,
    topRightHeaderOcclusionWidth,
    isNativeMeasured: false,
    verticalBarEdge,
  };
}

/**
 * Resolves live occlusion metrics for the current `(windowWidth, windowHeight)`
 * and `insets`, using exact native iOS 27.1+ `reservedRegions(kind: .occlusion)`
 * when available and matching current window bounds, or conservative fallbacks
 * otherwise.
 */
export function resolveSystemOcclusionMetrics(
  snapshot: SystemOcclusionSnapshot | null | undefined,
  insets: EdgeInsets,
  windowWidth: number,
  windowHeight: number,
): SystemOcclusionMetrics {
  const fallback = buildFallbackOcclusionMetrics(
    insets,
    windowWidth,
    windowHeight,
  );
  if (
    Platform.OS !== "ios" ||
    !snapshot ||
    !snapshot.supported ||
    Math.abs(snapshot.boundsWidth - windowWidth) > 4 ||
    Math.abs(snapshot.boundsHeight - windowHeight) > 4
  ) {
    return fallback;
  }

  const regions = snapshot.regions;
  const duoPosture = getIosDuoPosture(insets, windowWidth, windowHeight);
  const railRightWidth = Math.max(insets.right, 96);
  const railLeftWidth = Math.max(insets.left, 96);
  const isCoverLandscape = duoPosture.isCoverLandscapeBounds;

  let topRightRailOcclusionBottom = 0;
  let bottomRightRailOcclusionTop = Number.POSITIVE_INFINITY;
  let hasBottomRightOcclusion = false;
  let topLeftRailOcclusionBottom = 0;
  let topRightHeaderOcclusionWidth = 0;

  for (const r of regions) {
    const inRightRail =
      insets.right >= IPHONE_DUO_METRICS.sideRailInsetThreshold &&
      r.width <= railRightWidth + 4 &&
      r.x + r.width >= windowWidth - railRightWidth - 4 &&
      r.x >= windowWidth - railRightWidth - 12 &&
      r.x >= windowWidth / 2;
    const inLeftRail =
      insets.left >= IPHONE_DUO_METRICS.sideRailInsetThreshold &&
      r.width <= railLeftWidth + 4 &&
      r.x <= railLeftWidth + 4 &&
      r.x + r.width <= railLeftWidth + 12 &&
      r.x < windowWidth / 2;
    const nearTop = r.y <= 40;
    const nearBottom = r.y + r.height >= windowHeight - 40 && r.y > 40;

    if (inRightRail) {
      if (isCoverLandscape) {
        if (nearTop && r.y + r.height <= windowHeight / 2) {
          topRightRailOcclusionBottom = Math.max(
            topRightRailOcclusionBottom,
            r.y + r.height,
          );
        } else {
          hasBottomRightOcclusion = true;
          bottomRightRailOcclusionTop = Math.min(bottomRightRailOcclusionTop, r.y);
        }
      } else if (nearBottom) {
        hasBottomRightOcclusion = true;
        bottomRightRailOcclusionTop = Math.min(bottomRightRailOcclusionTop, r.y);
      } else if (r.y < windowHeight * 0.75) {
        topRightRailOcclusionBottom = Math.max(
          topRightRailOcclusionBottom,
          r.y + r.height,
        );
      }
    }
    if (inLeftRail && r.y < windowHeight * 0.75) {
      topLeftRailOcclusionBottom = Math.max(
        topLeftRailOcclusionBottom,
        r.y + r.height,
      );
    }
    if (
      duoPosture.isUnfoldedPortraitInlineHeader &&
      r.y <= insets.top &&
      r.y + r.height <= insets.top + 12 &&
      r.x >= windowWidth * 0.35
    ) {
      topRightHeaderOcclusionWidth = Math.max(
        topRightHeaderOcclusionWidth,
        windowWidth - r.x,
      );
    }
  }

  const resolvedHasBottomRightOcclusion =
    hasBottomRightOcclusion || fallback.hasBottomRightOcclusion;
  const resolvedBottomRightRailOcclusionTop = Math.min(
    bottomRightRailOcclusionTop,
    fallback.bottomRightRailOcclusionTop,
  );

  return {
    regions,
    topRightRailOcclusionBottom: Math.max(
      topRightRailOcclusionBottom,
      resolvedHasBottomRightOcclusion ? 0 : fallback.topRightRailOcclusionBottom,
    ),
    bottomRightRailOcclusionTop: resolvedBottomRightRailOcclusionTop,
    hasBottomRightOcclusion: resolvedHasBottomRightOcclusion,
    topLeftRailOcclusionBottom: Math.max(
      topLeftRailOcclusionBottom,
      fallback.topLeftRailOcclusionBottom,
    ),
    topRightHeaderOcclusionWidth: Math.max(
      topRightHeaderOcclusionWidth,
      fallback.topRightHeaderOcclusionWidth,
    ),
    isNativeMeasured: true,
    verticalBarEdge: snapshot.verticalBarEdge,
  };
}

function subscribeSystemOcclusion(
  listener: () => void,
): () => void {
  const wrapped = () => listener();
  subscribers.add(wrapped);
  ensureNativeSubscription();
  return () => {
    subscribers.delete(wrapped);
    maybeReleaseNativeSubscription();
  };
}

function getSystemOcclusionSnapshot(): SystemOcclusionSnapshot {
  return testOverrideSnapshot ?? cachedSnapshot;
}

/**
 * Subscribes to the raw live iOS 27.1+ `SystemOcclusionSnapshot` so root
 * safe-area synchronization can resolve display-matched insets on Frame 0
 * before `RNCSafeAreaProvider` finishes its asynchronous layout pass.
 */
export function useSystemOcclusionSnapshot(): SystemOcclusionSnapshot {
  return useSyncExternalStore(
    subscribeSystemOcclusion,
    getSystemOcclusionSnapshot,
    getSystemOcclusionSnapshot,
  );
}

export function useSystemOcclusion(
  insets: EdgeInsets,
  windowWidth: number,
  windowHeight: number,
): SystemOcclusionMetrics {
  const snapshot = useSystemOcclusionSnapshot();
  const { top, right, bottom, left } = insets;

  return useMemo(
    () =>
      resolveSystemOcclusionMetrics(
        snapshot,
        { top, right, bottom, left },
        windowWidth,
        windowHeight,
      ),
    [snapshot, top, right, bottom, left, windowWidth, windowHeight],
  );
}
