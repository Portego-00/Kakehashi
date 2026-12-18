import { Platform } from "react-native";
import {
  type OcclusionRect,
  type SystemOcclusionSnapshot,
  rectsIntersect,
  resolveSystemOcclusionMetrics,
} from "../system-occlusion";

function makeSnapshot(
  boundsWidth: number,
  boundsHeight: number,
  verticalBarEdge: SystemOcclusionSnapshot["verticalBarEdge"],
  regions: OcclusionRect[],
): SystemOcclusionSnapshot {
  return {
    boundsWidth,
    boundsHeight,
    verticalBarEdge,
    supported: true,
    regions,
  };
}

describe("system-occlusion", () => {
  it("detects strict rectangle intersections without flagging edge-touching boxes", () => {
    const island: OcclusionRect = { x: 382, y: 0, width: 84, height: 174 };
    expect(rectsIntersect({ x: 390, y: 160, width: 40, height: 30 }, island)).toBe(true);
    expect(rectsIntersect({ x: 382, y: 174, width: 84, height: 34 }, island)).toBe(false);
    expect(rectsIntersect({ x: 298, y: 20, width: 84, height: 40 }, island)).toBe(false);
  });

  it("resolves Duo Cover Portrait idle, Live Activity, and detached bubble occlusion metrics", () => {
    const insets = { top: 0, right: 84, bottom: 34, left: 0 };

    const idle = resolveSystemOcclusionMetrics(
      makeSnapshot(466, 678, "trailing", [
        { x: 399.7, y: 29.3, width: 37, height: 37 },
        { x: 382, y: 0, width: 84, height: 174 },
      ]),
      insets,
      466,
      678,
    );
    expect(idle.topRightRailOcclusionBottom).toBe(174);
    expect(idle.hasBottomRightOcclusion).toBe(false);

    const expanded = resolveSystemOcclusionMetrics(
      makeSnapshot(466, 678, "trailing", [
        { x: 382, y: 0, width: 84, height: 174 },
        { x: 390, y: 184, width: 66, height: 68 },
      ]),
      insets,
      466,
      678,
    );
    expect(expanded.topRightRailOcclusionBottom).toBe(252);
    expect(expanded.hasBottomRightOcclusion).toBe(false);
  });

  it("distinguishes Cover Landscape-Left top-left rail from Cover Landscape-Right bottom-right cutout", () => {
    const leftRail = resolveSystemOcclusionMetrics(
      makeSnapshot(678, 466, "leading", [
        { x: 0, y: 0, width: 84, height: 173 },
        { x: 10, y: 182, width: 64, height: 64 },
      ]),
      { top: 0, right: 0, bottom: 21, left: 84 },
      678,
      466,
    );
    expect(leftRail.topLeftRailOcclusionBottom).toBe(246);
    expect(leftRail.hasBottomRightOcclusion).toBe(false);

    const rightBottomCutout = resolveSystemOcclusionMetrics(
      makeSnapshot(678, 466, "trailing", [
        { x: 594, y: 293, width: 84, height: 173 },
        { x: 600, y: 218, width: 66, height: 64 },
      ]),
      { top: 0, right: 84, bottom: 21, left: 0 },
      678,
      466,
    );
    expect(rightBottomCutout.hasBottomRightOcclusion).toBe(true);
    expect(rightBottomCutout.bottomRightRailOcclusionTop).toBe(218);
  });

  it("resolves Unfolded Portrait top-right status width and falls back conservatively when regions are empty", () => {
    const unfolded = resolveSystemOcclusionMetrics(
      makeSnapshot(669, 951, "unspecified", [
        { x: 525, y: 0, width: 144, height: 82 },
        { x: 345, y: 12, width: 72, height: 56 },
      ]),
      { top: 82, right: 0, bottom: 34, left: 0 },
      669,
      951,
    );
    expect(unfolded.topRightHeaderOcclusionWidth).toBe(669 - 345);

    const emptyCoverRight = resolveSystemOcclusionMetrics(
      makeSnapshot(678, 466, "trailing", []),
      { top: 0, right: 84, bottom: 21, left: 0 },
      678,
      466,
    );
    expect(emptyCoverRight.hasBottomRightOcclusion).toBe(true);
    expect(emptyCoverRight.bottomRightRailOcclusionTop).toBe(466 - 173);
    expect(emptyCoverRight.topRightRailOcclusionBottom).toBe(0);
  });

  it("never reports bogus Unfolded Portrait topRightHeaderOcclusionWidth on iPadOS 26/27", () => {
    const originalIsPad = (Platform as { isPad?: boolean }).isPad;
    const originalConstants = Platform.constants;
    try {
      Object.defineProperty(Platform, "isPad", { configurable: true, value: true });
      Object.defineProperty(Platform, "constants", {
        configurable: true,
        value: { interfaceIdiom: "pad" },
      });
      const ipadMetrics = resolveSystemOcclusionMetrics(
        makeSnapshot(744, 1133, "unspecified", [
          { x: 600, y: 0, width: 144, height: 82 },
        ]),
        { top: 82, right: 0, bottom: 20, left: 0 },
        744,
        1133,
      );
      expect(ipadMetrics.topRightHeaderOcclusionWidth).toBe(0);
    } finally {
      Object.defineProperty(Platform, "isPad", { configurable: true, value: originalIsPad });
      Object.defineProperty(Platform, "constants", {
        configurable: true,
        value: originalConstants,
      });
    }
  });
});
