import {
  resolveMixedReviewSettingsButtonPosition,
  resolveReviewFloatingToolsLayout,
  resolveReviewRightRailReclaim,
} from "../review-layout";
import { getIosDuoPosture } from "../foldable-posture";
import { resolveSystemOcclusionMetrics } from "../system-occlusion";

describe("resolveMixedReviewSettingsButtonPosition", () => {
  it("keeps ⚙ on Row 2 left of the Wi-Fi rail on Duo Cover 0-LA so it clears Search/Wrap Up even when a vocab card shows a context sentence hint", () => {
    const insets = { top: 0, right: 84, bottom: 18, left: 0 };
    const occlusion = resolveSystemOcclusionMetrics(
      {
        boundsWidth: 466,
        boundsHeight: 678,
        verticalBarEdge: "trailing",
        supported: true,
        regions: [{ x: 382, y: 0, width: 84, height: 150 }],
      },
      insets,
      466,
      678,
    );
    const duoPosture = getIosDuoPosture(insets, 466, 678, occlusion, "ios");
    const floatingToolsNoHint = resolveReviewFloatingToolsLayout({
      insets,
      windowHeight: 678,
      duoPosture,
      systemOcclusion: occlusion,
      adaptiveDuoReviewLayout: true,
      reviewHeaderBottom: 56,
      normalizedAppTextScale: 1,
      dockedKeyboardInset: 0,
      pausedScaleExtraHeight: 0,
      effectiveAnkiCardMode: false,
      isContextHintVisible: false,
      isPausedWithDetailsSheet: false,
      sessionHasFloatingWrapUpPill: true,
      sessionHasFloatingToolButtonsRow: true,
      sessionShowReviewSearchButton: true,
      sessionCanToggleJitaiFont: true,
      useCompactFloatingOffsets: true,
      questionContainerBaseBottomPadding: 0,
    });
    const floatingToolsWithHint = resolveReviewFloatingToolsLayout({
      insets,
      windowHeight: 678,
      duoPosture,
      systemOcclusion: occlusion,
      adaptiveDuoReviewLayout: true,
      reviewHeaderBottom: 56,
      normalizedAppTextScale: 1,
      dockedKeyboardInset: 0,
      pausedScaleExtraHeight: 0,
      effectiveAnkiCardMode: false,
      isContextHintVisible: true,
      isPausedWithDetailsSheet: false,
      sessionHasFloatingWrapUpPill: true,
      sessionHasFloatingToolButtonsRow: true,
      sessionShowReviewSearchButton: true,
      sessionCanToggleJitaiFont: true,
      useCompactFloatingOffsets: true,
      questionContainerBaseBottomPadding: 0,
    });
    expect(floatingToolsNoHint.sessionIsDuoCoverUnderWifiTools).toBe(true);
    expect(floatingToolsWithHint.useSingleRowCompactCoverTools).toBe(true);
    const posNoHint = resolveMixedReviewSettingsButtonPosition({
      floatingTools: floatingToolsNoHint,
      insets,
      reviewHeaderBottom: 56,
      reviewSearchEnabled: true,
      jitaiEnabled: true,
    });
    const posWithHint = resolveMixedReviewSettingsButtonPosition({
      floatingTools: floatingToolsWithHint,
      insets,
      reviewHeaderBottom: 56,
      reviewSearchEnabled: true,
      jitaiEnabled: true,
    });
    // Row 2 = reviewHeaderBottom (56) + 6 + buttonSize (34) + 6 = 102, right = 84 + 12 = 96.
    // Clears ReviewQuestionScreen's Row 1 Search button (top=62, bottom=96) with zero overlap!
    expect(posNoHint).toEqual({ top: 102, right: 96 });
    expect(posWithHint).toEqual({ top: 102, right: 96 });
    expect(posNoHint.top).toBeGreaterThanOrEqual(
      floatingToolsWithHint.floatingSearchButtonTop +
        floatingToolsWithHint.floatingToolButtonSize +
        6,
    );
  });

  it("places ⚙ cleanly below the compact single-row tools on Duo Cover 1-LA and iPhone SE", () => {
    const coverInsets = { top: 0, right: 84, bottom: 18, left: 0 };
    const coverLaOcclusion = resolveSystemOcclusionMetrics(
      {
        boundsWidth: 466,
        boundsHeight: 678,
        verticalBarEdge: "trailing",
        supported: true,
        regions: [
          { x: 382, y: 0, width: 84, height: 174 },
          { x: 390, y: 184, width: 66, height: 68 },
        ],
      },
      coverInsets,
      466,
      678,
    );
    const coverPosture = getIosDuoPosture(coverInsets, 466, 678, coverLaOcclusion, "ios");
    const coverTools = resolveReviewFloatingToolsLayout({
      insets: coverInsets,
      windowHeight: 678,
      duoPosture: coverPosture,
      systemOcclusion: coverLaOcclusion,
      adaptiveDuoReviewLayout: true,
      reviewHeaderBottom: 56,
      normalizedAppTextScale: 1,
      dockedKeyboardInset: 0,
      pausedScaleExtraHeight: 0,
      effectiveAnkiCardMode: false,
      isContextHintVisible: false,
      isPausedWithDetailsSheet: false,
      sessionHasFloatingWrapUpPill: true,
      sessionHasFloatingToolButtonsRow: true,
      sessionShowReviewSearchButton: true,
      sessionCanToggleJitaiFont: true,
      useCompactFloatingOffsets: true,
      questionContainerBaseBottomPadding: 0,
    });
    expect(coverTools.useSingleRowCompactCoverTools).toBe(true);
    const coverPos = resolveMixedReviewSettingsButtonPosition({
      floatingTools: coverTools,
      insets: coverInsets,
      reviewHeaderBottom: 56,
      reviewSearchEnabled: true,
      jitaiEnabled: true,
    });
    expect(coverPos.top).toBe(coverTools.floatingToolButtonsTop + coverTools.floatingToolButtonSize + 6);
    expect(coverPos.right).toBe(coverTools.floatingSearchButtonRight);

    // iPhone SE (375x667)
    const seInsets = { top: 20, right: 0, bottom: 0, left: 0 };
    const seOcclusion = resolveSystemOcclusionMetrics(null, seInsets, 375, 667);
    const sePosture = getIosDuoPosture(seInsets, 375, 667, seOcclusion, "ios");
    const seTools = resolveReviewFloatingToolsLayout({
      insets: seInsets,
      windowHeight: 667,
      duoPosture: sePosture,
      systemOcclusion: seOcclusion,
      adaptiveDuoReviewLayout: true,
      reviewHeaderBottom: 68,
      normalizedAppTextScale: 1,
      dockedKeyboardInset: 0,
      pausedScaleExtraHeight: 0,
      effectiveAnkiCardMode: false,
      isContextHintVisible: false,
      isPausedWithDetailsSheet: false,
      sessionHasFloatingWrapUpPill: true,
      sessionHasFloatingToolButtonsRow: true,
      sessionShowReviewSearchButton: true,
      sessionCanToggleJitaiFont: true,
      useCompactFloatingOffsets: true,
      questionContainerBaseBottomPadding: 0,
    });
    expect(seTools.useSingleRowCompactCoverTools).toBe(true);
    const sePos = resolveMixedReviewSettingsButtonPosition({
      floatingTools: seTools,
      insets: seInsets,
      reviewHeaderBottom: 68,
      reviewSearchEnabled: true,
      jitaiEnabled: true,
    });
    expect(sePos.top).toBe(seTools.floatingToolButtonsTop + seTools.floatingToolButtonSize + 6);
    expect(sePos.right).toBe(16);
  });
});

describe("resolveReviewRightRailReclaim with typedUndoRow", () => {
  it("protects Duo Cover right rail when typedUndoRow lifts paused answer top into active Live Activity occlusion", () => {
    const insets = { top: 0, right: 84, bottom: 18, left: 0 };
    const occlusion = {
      topRightRailOcclusionBottom: 260,
      hasBottomRightOcclusion: false,
    };
    const duoPosture = getIosDuoPosture(insets, 466, 678, occlusion, "ios");
    const baseInput = {
      windowWidth: 466,
      windowHeight: 678,
      safeContentWidth: 382,
      insets,
      duoPosture,
      systemOcclusion: occlusion,
      useCompactTypedLayout: false,
      isPausedOnAnswer: true,
      shouldShowPausedSubjectDetails: false,
      hideTypedAnswerInput: false,
      activeBottomInset: 18,
      pausedSubjectDetailsPanelHeight: 0,
      detailsSheetChromeHeight: 204,
      pausedScaleExtraHeight: 50,
      questionContainerBaseBottomPadding: 0,
      estimatedMultipleChoiceCardHeight: 280,
      estimatedExtraAnswerHeight: 0,
      stableKeyboardInset: 285,
      answerBarHeight: 88,
      estimatedMetadataHeight: 34,
      belowWordSrsReserveHeight: 36,
      sessionIsDuoCoverUnderWifiTools: false,
      underWifiToolsBottom: 0,
      isCurrentQuestionAnkiRevealed: false,
      estimatedRevealedAnkiCardHeight: 260,
      hasAnkiPreCardRowItems: false,
      ankiPreCardOverlayHeight: 0,
      isContextHintVisible: false,
      sessionHasFloatingWrapUpPill: false,
      hasVisiblePreviousAnswerBox: false,
      normalizedAppTextScale: 1,
    };
    // Without Undo row: estimatedAnswerCardTop = 678 - 18 - 323 - 50 = 287 >= 264 -> reclaimable
    expect(resolveReviewRightRailReclaim(baseInput).reclaimAnswerRightSafeArea).toBe(true);
    // With 42pt Undo row: estimatedAnswerCardTop = 287 - 42 = 245 < 264 -> protects right rail!
    expect(
      resolveReviewRightRailReclaim({ ...baseInput, estimatedTypedUndoHeight: 42 })
        .reclaimAnswerRightSafeArea,
    ).toBe(false);

    // Duo Cover 0-LA (under-Wi-Fi tools reach y=248): answer card clears 174pt occlusion so
    // answer bar stays full-width, while typedUndoRow above metadata enters y < 252 and shifts left of rail.
    const coverIdleTyped = resolveReviewRightRailReclaim({
      ...baseInput,
      isPausedOnAnswer: false,
      systemOcclusion: { topRightRailOcclusionBottom: 174, hasBottomRightOcclusion: false },
      sessionIsDuoCoverUnderWifiTools: true,
      underWifiToolsBottom: 248,
      estimatedExtraAnswerHeight: 42,
      estimatedTypedUndoHeight: 42,
    });
    expect(coverIdleTyped.reclaimAnswerRightSafeArea).toBe(true);
    expect(coverIdleTyped.typedUndoNeedsRightRailClearance).toBe(true);

    // Anki pre-card actions (Undo/Skip) also shift left of the rail when entering under-Wi-Fi / LA zone.
    const coverIdleAnki = resolveReviewRightRailReclaim({
      ...baseInput,
      isPausedOnAnswer: false,
      systemOcclusion: { topRightRailOcclusionBottom: 174, hasBottomRightOcclusion: false },
      sessionIsDuoCoverUnderWifiTools: true,
      underWifiToolsBottom: 248,
      isCurrentQuestionAnkiRevealed: true,
      estimatedRevealedAnkiCardHeight: 380,
      hasAnkiPreCardRowItems: true,
      ankiPreCardOverlayHeight: 40,
    });
    expect(coverIdleAnki.reclaimAnkiCardRightSafeArea).toBe(true);
    expect(coverIdleAnki.ankiCardActionsNeedsRightRailClearance).toBe(true);

    // Paused Details: detailsSheetChromeHeight already includes estimatedTypedUndoHeight (no double subtraction).
    // 678 - 18 - 140 - 246 - 4 = 270 >= 264 -> still reclaimable (would have been 228 < 264 with double subtraction).
    const pausedDetails = resolveReviewRightRailReclaim({
      ...baseInput,
      shouldShowPausedSubjectDetails: true,
      pausedSubjectDetailsPanelHeight: 140,
      detailsSheetChromeHeight: 246,
      estimatedTypedUndoHeight: 42,
    });
    expect(pausedDetails.reclaimAnswerRightSafeArea).toBe(true);
  });
});
