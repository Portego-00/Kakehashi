import { Platform } from "react-native";
import type { EdgeInsets } from "react-native-safe-area-context";
import { IPHONE_DUO_METRICS, type IosDuoPosture } from "./foldable-posture";
import type { SystemOcclusionMetrics } from "./system-occlusion";

export const REVIEW_ANSWER_INPUT_HEIGHT = 52;
export const REVIEW_TOP_STATUS_POPUP_OFFSET = 138;
export const FLOATING_REVIEW_TOOL_BUTTON_SIZE = 40;
export const FLOATING_REVIEW_TOOL_BUTTON_COVER_SIZE = 34;
export const FLOATING_REVIEW_TOOL_BUTTON_TOP_WITH_WRAP_UP = 184;
export const FLOATING_REVIEW_TOOL_BUTTON_TOP_WITHOUT_WRAP_UP = 140;
export const FLOATING_REVIEW_TOOL_BUTTON_GAP = 8;
export const FLOATING_REVIEW_TOOL_BUTTON_RIGHT = 16;

// Japanese text has empty space below the strokes inside React Native's line
// box. Progression cards and retry messages can both use this space.
export function reviewPromptBottomLeading(scaledFontSize: number): number {
  return Math.round(scaledFontSize * 0.14);
}

/**
 * Word-aware wrapped line estimator calibrated against iOS SF Pro Semibold
 * (~0.56× fontSize per Latin char, ~1.0× per CJK char) so floating retry pills
 * never underestimate wrapping and collide with the subject prompt.
 */
export function estimateWrappedRetryLineCount(
  message: string,
  maxTextWidth: number,
  effectiveFontSize: number,
): number {
  const safeMaxWidth = Math.max(80, maxTextWidth);
  const words = message.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 0;
  const measureWord = (word: string) => {
    let width = 0;
    for (const ch of Array.from(word)) {
      const cp = ch.codePointAt(0) ?? 0;
      width += cp >= 0x2e80 ? effectiveFontSize : effectiveFontSize * 0.56;
    }
    return width;
  };
  const spaceWidth = effectiveFontSize * 0.3;
  let lines = 1;
  let currentWidth = 0;
  for (const word of words) {
    const wordWidth = measureWord(word);
    if (currentWidth === 0) {
      if (wordWidth <= safeMaxWidth) {
        currentWidth = wordWidth;
      } else {
        const extraLines = Math.ceil(wordWidth / safeMaxWidth) - 1;
        lines += extraLines;
        currentWidth = wordWidth - extraLines * safeMaxWidth;
      }
    } else if (currentWidth + spaceWidth + wordWidth <= safeMaxWidth) {
      currentWidth += spaceWidth + wordWidth;
    } else {
      lines += 1;
      if (wordWidth <= safeMaxWidth) {
        currentWidth = wordWidth;
      } else {
        const extraLines = Math.ceil(wordWidth / safeMaxWidth) - 1;
        lines += extraLines;
        currentWidth = wordWidth - extraLines * safeMaxWidth;
      }
    }
  }
  return lines;
}

export interface ReviewFloatingToolsLayoutInput {
  insets: EdgeInsets;
  windowHeight: number;
  duoPosture: IosDuoPosture;
  systemOcclusion: Pick<
    SystemOcclusionMetrics,
    "topRightRailOcclusionBottom" | "hasBottomRightOcclusion"
  >;
  adaptiveDuoReviewLayout: boolean;
  reviewHeaderBottom: number;
  normalizedAppTextScale: number;
  dockedKeyboardInset: number;
  pausedScaleExtraHeight: number;
  effectiveAnkiCardMode: boolean;
  isContextHintVisible: boolean;
  isPausedWithDetailsSheet: boolean;
  sessionHasFloatingWrapUpPill: boolean;
  sessionHasFloatingToolButtonsRow: boolean;
  sessionShowReviewSearchButton: boolean;
  sessionCanToggleJitaiFont: boolean;
  useCompactFloatingOffsets: boolean;
  questionContainerBaseBottomPadding: number;
}

export interface ReviewFloatingToolsLayout {
  extraWrapUpTextHeight: number;
  underWifiWrapUpTop: number;
  underWifiToolsBottom: number;
  sessionIsDuoCoverUnderWifiTools: boolean;
  isDuoCoverUnderWifiTools: boolean;
  useCompactCoverFloatingTools: boolean;
  useSingleRowCompactCoverTools: boolean;
  floatingWrapUpTop: number;
  floatingTopPopupOffset: number;
  floatingOverlayRight: number;
  floatingToolButtonsTop: number;
  floatingToolButtonSize: number;
  floatingSearchButtonRight: number;
  floatingSearchButtonTop: number;
  floatingJitaiButtonRight: number;
  floatingJitaiButtonTop: number;
}

/**
 * Computes floating Wrap Up, Search, Jitai, and top-status popup placement so
 * tools dock cleanly underneath Wi-Fi on idle Duo Cover Portrait (when clear of
 * both active Live Activities and unified lower answer chrome) and left of the
 * 84pt status rail otherwise.
 */
export function resolveReviewFloatingToolsLayout(
  input: ReviewFloatingToolsLayoutInput,
): ReviewFloatingToolsLayout {
  const {
    insets,
    windowHeight,
    duoPosture,
    systemOcclusion,
    adaptiveDuoReviewLayout,
    reviewHeaderBottom,
    normalizedAppTextScale,
    dockedKeyboardInset,
    pausedScaleExtraHeight,
    effectiveAnkiCardMode,
    isContextHintVisible,
    isPausedWithDetailsSheet,
    sessionHasFloatingWrapUpPill,
    sessionHasFloatingToolButtonsRow,
    sessionShowReviewSearchButton,
    sessionCanToggleJitaiFont,
    useCompactFloatingOffsets,
    questionContainerBaseBottomPadding,
  } = input;

  const extraWrapUpTextHeight = Math.ceil(
    Math.max(0, normalizedAppTextScale - 1) * 32,
  );
  const extraUnderWifiWrapUpTextHeight = Math.ceil(
    Math.max(0, normalizedAppTextScale - 1) * 24,
  );
  const underWifiWrapUpTop = Math.max(
    reviewHeaderBottom + 104,
    Math.ceil(systemOcclusion.topRightRailOcclusionBottom) + 6,
  );
  const underWifiToolsHeight =
    (sessionHasFloatingWrapUpPill ? 28 + extraUnderWifiWrapUpTextHeight : 0) +
    (sessionHasFloatingWrapUpPill && sessionHasFloatingToolButtonsRow ? 6 : 0) +
    (sessionHasFloatingToolButtonsRow
      ? FLOATING_REVIEW_TOOL_BUTTON_COVER_SIZE
      : 0);
  const underWifiToolsBottom = underWifiWrapUpTop + underWifiToolsHeight;
  const typedAnswerBarHeightForDock =
    (adaptiveDuoReviewLayout && windowHeight <= 720 ? 36 : 44) +
    REVIEW_ANSWER_INPUT_HEIGHT;
  const unifiedLowerChromeHeightForDock = Math.max(
    dockedKeyboardInset + typedAnswerBarHeightForDock,
    (windowHeight <= 720 ? 323 : 384) + pausedScaleExtraHeight,
    Math.round(288 + Math.max(0, normalizedAppTextScale - 1) * 60),
  );
  const estimatedLowerChromeTopForDock = effectiveAnkiCardMode
    ? windowHeight -
      insets.bottom -
      questionContainerBaseBottomPadding -
      Math.round(330 + Math.max(0, normalizedAppTextScale - 1) * 70)
    : windowHeight -
      insets.bottom -
      questionContainerBaseBottomPadding -
      unifiedLowerChromeHeightForDock;

  // Only dock Wrap Up / [Aa] / [Search] beneath the Cover right-rail Wi-Fi/battery
  // ring when idle (occlusion <= 185pt). An active Live Activity extends the rail
  // to ~245-260pt, leaving too little room below the ring without hitting the card.
  const sessionIsDuoCoverUnderWifiTools =
    adaptiveDuoReviewLayout &&
    duoPosture.isCoverPortraitSideRail &&
    insets.right >= IPHONE_DUO_METRICS.sideRailInsetThreshold &&
    !systemOcclusion.hasBottomRightOcclusion &&
    systemOcclusion.topRightRailOcclusionBottom <= 185 &&
    !isContextHintVisible &&
    underWifiToolsBottom <= estimatedLowerChromeTopForDock - 8;
  const isDuoCoverUnderWifiTools =
    sessionIsDuoCoverUnderWifiTools && !isPausedWithDetailsSheet;
  const duoCoverStatusRailCenterFromRight = Math.max(
    44,
    Math.round(insets.right * (48 / 84)),
  );

  const { isCoverPortraitSideRail, isUnfoldedPortraitInlineHeader, isLandscape } = duoPosture;
  // Compact single-row floating tools apply on Duo Cover Portrait (when tools
  // move left of the 84pt rail during a Live Activity / Dictation mic) AND on
  // short portrait phones (<=720pt, e.g. iPhone SE 375x667) so Wrap Up + [Aa] +
  // [Search] take ~34pt vertically instead of stealing ~72-130pt from the prompt.
  const useCompactCoverFloatingTools =
    adaptiveDuoReviewLayout &&
    (isCoverPortraitSideRail || (!isLandscape && windowHeight <= 720));
  const useSingleRowCompactCoverTools =
    useCompactCoverFloatingTools && !sessionIsDuoCoverUnderWifiTools;
  const floatingToolButtonSize =
    sessionIsDuoCoverUnderWifiTools || useCompactCoverFloatingTools
      ? FLOATING_REVIEW_TOOL_BUTTON_COVER_SIZE
      : FLOATING_REVIEW_TOOL_BUTTON_SIZE;
  const baseLeftOfRailRight =
    isCoverPortraitSideRail &&
    insets.right >= IPHONE_DUO_METRICS.sideRailInsetThreshold
      ? insets.right + 12
      : FLOATING_REVIEW_TOOL_BUTTON_RIGHT + insets.right;
  const singleRowToolSlotWidth =
    (sessionShowReviewSearchButton ? floatingToolButtonSize + 6 : 0) +
    (sessionCanToggleJitaiFont ? floatingToolButtonSize + 6 : 0);
  const floatingWrapUpTop = sessionIsDuoCoverUnderWifiTools
    ? underWifiWrapUpTop
    : useSingleRowCompactCoverTools
      ? reviewHeaderBottom + 8
      : isUnfoldedPortraitInlineHeader
        ? reviewHeaderBottom + 10
        : useCompactFloatingOffsets
          ? reviewHeaderBottom + (isCoverPortraitSideRail ? 10 : 17)
          : Math.max(
              FLOATING_REVIEW_TOOL_BUTTON_TOP_WITHOUT_WRAP_UP,
              reviewHeaderBottom + 10,
            );
  const floatingTopPopupOffset = isUnfoldedPortraitInlineHeader
    ? reviewHeaderBottom + 10
    : useCompactCoverFloatingTools
      ? reviewHeaderBottom + 6
      : useCompactFloatingOffsets
        ? reviewHeaderBottom + (isCoverPortraitSideRail ? 12 : 15)
        : Math.max(REVIEW_TOP_STATUS_POPUP_OFFSET, reviewHeaderBottom + 10);
  const floatingOverlayRight = sessionIsDuoCoverUnderWifiTools
    ? 8
    : useSingleRowCompactCoverTools
      ? baseLeftOfRailRight + singleRowToolSlotWidth
      : baseLeftOfRailRight;
  const floatingToolButtonsTop = sessionIsDuoCoverUnderWifiTools
    ? sessionHasFloatingWrapUpPill
      ? underWifiWrapUpTop + 34 + extraUnderWifiWrapUpTextHeight
      : underWifiWrapUpTop
    : useSingleRowCompactCoverTools
      ? reviewHeaderBottom + 6
      : sessionHasFloatingWrapUpPill
        ? floatingWrapUpTop +
          (isCoverPortraitSideRail
            ? 38
            : FLOATING_REVIEW_TOOL_BUTTON_TOP_WITH_WRAP_UP -
              FLOATING_REVIEW_TOOL_BUTTON_TOP_WITHOUT_WRAP_UP) +
          extraWrapUpTextHeight
        : floatingWrapUpTop;
  const floatingSearchButtonRight = sessionIsDuoCoverUnderWifiTools
    ? sessionCanToggleJitaiFont
      ? Math.max(
          8,
          duoCoverStatusRailCenterFromRight - floatingToolButtonSize - 3,
        )
      : Math.max(
          10,
          duoCoverStatusRailCenterFromRight -
            Math.round(floatingToolButtonSize / 2),
        )
    : useSingleRowCompactCoverTools
      ? baseLeftOfRailRight
      : floatingOverlayRight;
  const floatingJitaiButtonRight = sessionIsDuoCoverUnderWifiTools
    ? sessionShowReviewSearchButton
      ? floatingSearchButtonRight + floatingToolButtonSize + 6
      : Math.max(
          10,
          duoCoverStatusRailCenterFromRight -
            Math.round(floatingToolButtonSize / 2),
        )
    : (useSingleRowCompactCoverTools
        ? baseLeftOfRailRight
        : floatingOverlayRight) +
      (sessionShowReviewSearchButton
        ? floatingToolButtonSize +
          (useCompactCoverFloatingTools ? 6 : FLOATING_REVIEW_TOOL_BUTTON_GAP)
        : 0);

  return {
    extraWrapUpTextHeight,
    underWifiWrapUpTop,
    underWifiToolsBottom,
    sessionIsDuoCoverUnderWifiTools,
    isDuoCoverUnderWifiTools,
    useCompactCoverFloatingTools,
    useSingleRowCompactCoverTools,
    floatingWrapUpTop,
    floatingTopPopupOffset,
    floatingOverlayRight,
    floatingToolButtonsTop,
    floatingToolButtonSize,
    floatingSearchButtonRight,
    floatingSearchButtonTop: floatingToolButtonsTop,
    floatingJitaiButtonRight,
    floatingJitaiButtonTop: floatingToolButtonsTop,
  };
}

/**
 * Aligns Mixed Reviews' floating settings (⚙) button with ReviewQuestionScreen's
 * floating tools across Duo Cover (0-LA, 1-LA, and cards with/without inline
 * context sentence hints), compact portrait phones (iPhone SE <= 720pt), and
 * standard 2-row layouts without overlapping Wrap Up, Search, Jitai, or
 * hardware cutouts.
 */
export function resolveMixedReviewSettingsButtonPosition({
  floatingTools,
  insets,
  reviewHeaderBottom,
  reviewSearchEnabled,
  jitaiEnabled,
}: {
  floatingTools: ReviewFloatingToolsLayout;
  insets: EdgeInsets;
  reviewHeaderBottom: number;
  reviewSearchEnabled: boolean;
  jitaiEnabled: boolean;
}): { top: number; right: number } {
  if (floatingTools.useCompactCoverFloatingTools) {
    // Always place ⚙ on Row 2 left of the side rail / right margin on Duo Cover
    // Portrait and compact portrait phones (<= 720pt). ReviewQuestionScreen
    // dynamically shifts Wrap Up / [Aa] / [Search] from under Wi-Fi onto Row 1
    // (top = reviewHeaderBottom + 6, right = insets.right + 12) whenever a vocab
    // card displays a context sentence hint or a Live Activity expands, which
    // MixedReviewSession does not observe directly.
    const row1Top = floatingTools.useSingleRowCompactCoverTools
      ? floatingTools.floatingToolButtonsTop
      : reviewHeaderBottom + 6;
    const row1Right = floatingTools.useSingleRowCompactCoverTools
      ? floatingTools.floatingSearchButtonRight
      : insets.right >= IPHONE_DUO_METRICS.sideRailInsetThreshold
        ? insets.right + 12
        : FLOATING_REVIEW_TOOL_BUTTON_RIGHT + insets.right;
    return {
      top: row1Top + floatingTools.floatingToolButtonSize + 6,
      right: row1Right,
    };
  }
  const slotWidth = floatingTools.floatingToolButtonSize + FLOATING_REVIEW_TOOL_BUTTON_GAP;
  return {
    top: floatingTools.floatingToolButtonsTop,
    right:
      floatingTools.floatingOverlayRight +
      (reviewSearchEnabled ? slotWidth : 0) +
      (jitaiEnabled ? slotWidth : 0),
  };
}

/**
 * Caps the Paused Details sheet below BOTH active top-right Live Activity
 * occlusion AND the locked prompt band's content bottom so opening the sheet
 * never shifts or resizes the kanji on any orientation.
 */
export function resolveReviewPausedDetailsHeight({
  windowWidth,
  windowHeight,
  insets,
  duoPosture,
  systemOcclusion,
  adaptiveDuoReviewLayout,
  isShortLandscapeReview,
  shortLandscapePausedPanelHeight,
  reviewHeaderBottom,
  sessionIsDuoCoverUnderWifiTools,
  useUnifiedPromptBand,
  promptViewportTopY,
  unifiedPromptBandHeight,
  belowWordSrsReserveHeight,
  detailsSheetChromeHeight,
  openContextHintReserveHeight = 0,
}: {
  windowWidth: number;
  windowHeight: number;
  insets: EdgeInsets;
  duoPosture: IosDuoPosture;
  systemOcclusion: Pick<
    SystemOcclusionMetrics,
    "topRightRailOcclusionBottom" | "hasBottomRightOcclusion"
  >;
  adaptiveDuoReviewLayout: boolean;
  isShortLandscapeReview: boolean;
  shortLandscapePausedPanelHeight: number;
  reviewHeaderBottom: number;
  sessionIsDuoCoverUnderWifiTools: boolean;
  useUnifiedPromptBand: boolean;
  promptViewportTopY: number;
  unifiedPromptBandHeight: number;
  belowWordSrsReserveHeight: number;
  detailsSheetChromeHeight: number;
  openContextHintReserveHeight?: number;
}): number {
  const baselinePausedDetailsPanelHeight = Math.round(
    Math.max(
      240,
      Math.min(
        windowHeight * (windowWidth > windowHeight ? 0.5 : 0.48),
        430,
      ),
    ),
  );
  if (!adaptiveDuoReviewLayout) {
    return baselinePausedDetailsPanelHeight;
  }

  const isShortPausedViewport = windowHeight <= 520;
  const isDuoTopRightRailForPausedSheet =
    duoPosture.hasReclaimableRightRail &&
    insets.right >= IPHONE_DUO_METRICS.sideRailInsetThreshold &&
    systemOcclusion.topRightRailOcclusionBottom > 0;
  // Cap the scrollable details body using actual scaled chrome height (including
  // optional + Synonym / audio rows and appTextSizeScale) so the sheet top never
  // climbs into an active Live Activity / Wi-Fi status ring on Duo Cover/Unfolded.
  const occlusionCappedPausedPanelHeight = isDuoTopRightRailForPausedSheet
    ? windowHeight -
      Math.ceil(systemOcclusion.topRightRailOcclusionBottom) -
      Math.max(208, detailsSheetChromeHeight + insets.bottom + 8)
    : Number.POSITIVE_INFINITY;
  // Anchor Paused Details below the full unifiedPromptBandHeight (including any
  // reserved below-word SRS toast slot) so idle 0-LA Duo Cover never lifts the
  // sheet up into the SRS toast and pushes the toast onto the prompt characters.
  const lockedPromptContentBottomY =
    promptViewportTopY + Math.max(0, unifiedPromptBandHeight);
  const promptAnchoredPausedPanelCap = useUnifiedPromptBand
    ? Math.max(
        isShortLandscapeReview
          ? 64
          : isDuoTopRightRailForPausedSheet
            ? 80
            : 110,
        Math.floor(
          windowHeight -
            lockedPromptContentBottomY -
            insets.bottom -
            (isShortLandscapeReview ? 0 : 12) -
            detailsSheetChromeHeight,
        ),
      )
    : Number.POSITIVE_INFINITY;
  // Also bound the sheet by actual scaled chrome + bottom safe area + prompt
  // clearance so tall unfolded displays (e.g., Duo Unfolded Portrait 669x951)
  // get a generous readable Details body instead of staying pinned below the
  // full typed prompt band, while still clearing kanji, SRS toasts, and hints.
  const minPromptClearanceAboveDetails =
    openContextHintReserveHeight > 0
      ? openContextHintReserveHeight
      : (windowHeight >= 800 ? 140 : 112) + belowWordSrsReserveHeight;
  const chromeAwarePausedPanelCap = isShortLandscapeReview
    ? shortLandscapePausedPanelHeight
    : Math.floor(
        windowHeight -
          reviewHeaderBottom -
          insets.bottom -
          detailsSheetChromeHeight -
          minPromptClearanceAboveDetails,
      );
  const maxPausedDetailsPanelHeight = Math.max(
    isShortLandscapeReview
      ? 64
      : isDuoTopRightRailForPausedSheet
        ? 80
        : 110,
    Math.min(
      isShortLandscapeReview
        ? shortLandscapePausedPanelHeight
        : windowHeight -
            reviewHeaderBottom -
            (sessionIsDuoCoverUnderWifiTools ? 290 : 270),
      chromeAwarePausedPanelCap,
      occlusionCappedPausedPanelHeight,
      promptAnchoredPausedPanelCap,
    ),
  );

  return Math.round(
    Math.min(
      maxPausedDetailsPanelHeight,
      isShortLandscapeReview
        ? shortLandscapePausedPanelHeight
        : Math.max(
            isShortPausedViewport ? 110 : 240,
            Math.min(
              windowHeight * (windowWidth > windowHeight ? 0.5 : 0.48),
              430,
            ),
          ),
    ),
  );
}

/** Center prompts on the display while keeping text clear of the Duo status cluster. */
export function duoPromptHorizontalPadding(rightInset: number, hasWrapUpPill = false) {
  return Math.max(rightInset + 10, hasWrapUpPill ? 96 : 94);
}

export interface ReviewRightRailReclaimLayout {
  reclaimPortraitRightSafeArea: boolean;
  reclaimAnswerRightSafeArea: boolean;
  rightRailObstacleBottom: number;
  reviewMetadataNeedsRightRailClearance: boolean;
  typedUndoNeedsRightRailClearance: boolean;
  srsBelowWordNeedsRightRailClearance: boolean;
  reclaimAnkiCardRightSafeArea: boolean;
  ankiMetadataNeedsRightRailClearance: boolean;
  ankiCardActionsNeedsRightRailClearance: boolean;
  srsAnkiNeedsRightRailClearance: boolean;
  reclaimPromptRightSafeArea: boolean;
  duoCoverPromptHorizontalPadding: number;
  srsTopPopupLeftInset: number;
  srsTopPopupRightInset: number;
}

/**
 * Resolves right-rail reclaim permissions and obstacle clearances on Duo Cover
 * Portrait and Unfolded Landscape so full-width answer/Anki/prompt containers
 * reclaim the 84pt rail only below active Live Activities and under-Wi-Fi tools.
 */
export function resolveReviewRightRailReclaim({
  windowWidth,
  windowHeight,
  safeContentWidth,
  insets,
  duoPosture,
  systemOcclusion,
  useCompactTypedLayout,
  isPausedOnAnswer,
  shouldShowPausedSubjectDetails,
  hideTypedAnswerInput,
  activeBottomInset,
  pausedSubjectDetailsPanelHeight,
  detailsSheetChromeHeight,
  pausedScaleExtraHeight,
  questionContainerBaseBottomPadding,
  estimatedMultipleChoiceCardHeight,
  estimatedExtraAnswerHeight,
  estimatedTypedUndoHeight = 0,
  stableKeyboardInset,
  answerBarHeight,
  estimatedMetadataHeight,
  belowWordSrsReserveHeight,
  sessionIsDuoCoverUnderWifiTools,
  underWifiToolsBottom,
  isCurrentQuestionAnkiRevealed,
  estimatedRevealedAnkiCardHeight,
  hasAnkiPreCardRowItems,
  ankiPreCardOverlayHeight,
  isContextHintVisible,
  sessionHasFloatingWrapUpPill,
  hasVisiblePreviousAnswerBox,
  hideFloatingToolsForTopToast = false,
  normalizedAppTextScale,
}: {
  windowWidth: number;
  windowHeight: number;
  safeContentWidth: number;
  insets: EdgeInsets;
  duoPosture: IosDuoPosture;
  systemOcclusion: Pick<
    SystemOcclusionMetrics,
    "topRightRailOcclusionBottom" | "hasBottomRightOcclusion"
  >;
  useCompactTypedLayout: boolean;
  isPausedOnAnswer: boolean;
  shouldShowPausedSubjectDetails: boolean;
  hideTypedAnswerInput: boolean;
  activeBottomInset: number;
  pausedSubjectDetailsPanelHeight: number;
  detailsSheetChromeHeight: number;
  pausedScaleExtraHeight: number;
  questionContainerBaseBottomPadding: number;
  estimatedMultipleChoiceCardHeight: number;
  estimatedExtraAnswerHeight: number;
  estimatedTypedUndoHeight?: number;
  stableKeyboardInset: number;
  answerBarHeight: number;
  estimatedMetadataHeight: number;
  belowWordSrsReserveHeight: number;
  sessionIsDuoCoverUnderWifiTools: boolean;
  underWifiToolsBottom: number;
  isCurrentQuestionAnkiRevealed: boolean;
  estimatedRevealedAnkiCardHeight: number;
  hasAnkiPreCardRowItems: boolean;
  ankiPreCardOverlayHeight: number;
  isContextHintVisible: boolean;
  sessionHasFloatingWrapUpPill: boolean;
  hasVisiblePreviousAnswerBox: boolean;
  hideFloatingToolsForTopToast?: boolean;
  normalizedAppTextScale: number;
}): ReviewRightRailReclaimLayout {
  const reclaimPortraitRightSafeArea =
    !useCompactTypedLayout && duoPosture.hasReclaimableRightRail;

  const estimatedAnswerCardTop = isPausedOnAnswer
    ? shouldShowPausedSubjectDetails
      ? windowHeight -
        activeBottomInset -
        pausedSubjectDetailsPanelHeight -
        detailsSheetChromeHeight -
        4
      : windowHeight -
        activeBottomInset -
        (windowHeight <= 720 ? 323 : 384) -
        pausedScaleExtraHeight -
        estimatedTypedUndoHeight -
        questionContainerBaseBottomPadding
    : hideTypedAnswerInput
      ? windowHeight -
        activeBottomInset -
        estimatedMultipleChoiceCardHeight -
        estimatedExtraAnswerHeight -
        questionContainerBaseBottomPadding
      : windowHeight -
        activeBottomInset -
        stableKeyboardInset -
        answerBarHeight -
        estimatedExtraAnswerHeight -
        questionContainerBaseBottomPadding;

  const answerClearsTopRightOcclusion =
    estimatedAnswerCardTop >= systemOcclusion.topRightRailOcclusionBottom + 4;
  const reclaimAnswerRightSafeArea =
    reclaimPortraitRightSafeArea && answerClearsTopRightOcclusion;
  const rightRailObstacleBottom = Math.max(
    systemOcclusion.topRightRailOcclusionBottom,
    sessionIsDuoCoverUnderWifiTools ? underWifiToolsBottom : 0,
  );
  const reviewMetadataNeedsRightRailClearance =
    reclaimAnswerRightSafeArea &&
    estimatedAnswerCardTop - estimatedMetadataHeight <
      rightRailObstacleBottom + 4;
  const typedUndoTopY =
    estimatedAnswerCardTop -
    (shouldShowPausedSubjectDetails ? 0 : estimatedMetadataHeight);
  const typedUndoNeedsRightRailClearance =
    reclaimAnswerRightSafeArea &&
    estimatedTypedUndoHeight > 0 &&
    typedUndoTopY < rightRailObstacleBottom + 4;
  const srsBelowWordNeedsRightRailClearance =
    reclaimAnswerRightSafeArea &&
    estimatedAnswerCardTop -
      estimatedMetadataHeight -
      belowWordSrsReserveHeight -
      10 <
      rightRailObstacleBottom + 4;

  const estimatedAnkiCardTop =
    windowHeight -
    activeBottomInset -
    (isCurrentQuestionAnkiRevealed ? estimatedRevealedAnkiCardHeight : 210) -
    questionContainerBaseBottomPadding;
  const reclaimAnkiCardRightSafeArea =
    reclaimPortraitRightSafeArea &&
    estimatedAnkiCardTop >= systemOcclusion.topRightRailOcclusionBottom + 4;
  const ankiPreCardTopY =
    estimatedAnkiCardTop - Math.max(ankiPreCardOverlayHeight, 38);
  const ankiMetadataNeedsRightRailClearance =
    reclaimAnkiCardRightSafeArea &&
    ankiPreCardTopY < rightRailObstacleBottom + 4;
  const ankiCardActionsNeedsRightRailClearance =
    ankiMetadataNeedsRightRailClearance;
  const srsAnkiNeedsRightRailClearance =
    reclaimAnkiCardRightSafeArea &&
    estimatedAnkiCardTop -
      (hasAnkiPreCardRowItems ? Math.max(ankiPreCardOverlayHeight, 38) : 0) -
      54 <
      rightRailObstacleBottom + 4;

  const reclaimPromptRightSafeArea =
    reclaimPortraitRightSafeArea && !isContextHintVisible;
  const duoCoverPromptHorizontalPadding = reclaimPromptRightSafeArea
    ? duoPromptHorizontalPadding(insets.right, sessionHasFloatingWrapUpPill)
    : 0;
  const srsTopPopupLeftInset =
    safeContentWidth <= 430
      ? (hasVisiblePreviousAnswerBox ? 86 : 0) + insets.left
      : reclaimPromptRightSafeArea
        ? Math.max(insets.left, insets.right)
        : insets.left;
  const srsTopPopupRightInset =
    safeContentWidth <= 430
      ? (sessionHasFloatingWrapUpPill &&
        !sessionIsDuoCoverUnderWifiTools &&
        !hideFloatingToolsForTopToast
          ? Math.ceil(122 * normalizedAppTextScale)
          : 0) + insets.right
      : insets.right;

  return {
    reclaimPortraitRightSafeArea,
    reclaimAnswerRightSafeArea,
    rightRailObstacleBottom,
    reviewMetadataNeedsRightRailClearance,
    typedUndoNeedsRightRailClearance,
    srsBelowWordNeedsRightRailClearance,
    reclaimAnkiCardRightSafeArea,
    ankiMetadataNeedsRightRailClearance,
    ankiCardActionsNeedsRightRailClearance,
    srsAnkiNeedsRightRailClearance,
    reclaimPromptRightSafeArea,
    duoCoverPromptHorizontalPadding,
    srsTopPopupLeftInset,
    srsTopPopupRightInset,
  };
}

export interface ReviewRetryOverlayLayout {
  isCompactRetryFeedback: boolean;
  retryFeedbackFontSize: number;
  retryFeedbackLineHeight: number;
  retryFeedbackPaddingVertical: number;
  retryFeedbackPaddingHorizontal: number;
  retryFeedbackMarginBottom: number;
  retryFeedbackNeedsRightRailClearance: boolean;
  retryFeedbackPillMaxWidth: number;
  shouldShowRetryFeedbackBelowWord: boolean;
  shouldShowRetryFeedbackBannerOverlay: boolean;
  retryFeedbackBannerOverlayRightInset: number;
}

/**
 * Computes zero-layout-shift placement for retry feedback warnings (floating
 * pill above the answer banner vs tight-gap in-place banner overlay) strictly
 * from live keyboard/prompt geometry without feeding back into prompt sizing.
 */
export function resolveReviewRetryOverlayLayout({
  activeRetryFeedbackMessage,
  windowWidth,
  windowHeight,
  safeContentWidth,
  insets,
  normalizedAppTextScale,
  isCompactVerticalReviewLayout,
  useCompactTypedLayout,
  isContextHintVisible,
  audioPrompt,
  srsBelowWordTier,
  iosKeyboardAvoidingEnabled,
  activeKeyboardHeight,
  retryObservedKeyboardHeight,
  activeBottomInset,
  questionContainerBaseBottomPadding,
  estimatedMetadataHeight,
  estimatedExtraAnswerHeight,
  reclaimAnswerRightSafeArea,
  rightRailObstacleBottom,
  overridePromptText,
  isImageRadicalPrompt,
  effectivePromptCharacterSize,
  estimatedPromptTopY,
  renderedPromptGlyphHeight,
  isVocabularyFrequencyBadgeVisible,
  vocabularyFrequencyBadgeReserve,
  platformOS = Platform.OS,
}: {
  activeRetryFeedbackMessage: string | null;
  windowWidth: number;
  windowHeight: number;
  safeContentWidth: number;
  insets: EdgeInsets;
  normalizedAppTextScale: number;
  isCompactVerticalReviewLayout: boolean;
  useCompactTypedLayout: boolean;
  isContextHintVisible: boolean;
  audioPrompt: boolean;
  srsBelowWordTier: "micro" | "compact" | "standard";
  iosKeyboardAvoidingEnabled: boolean;
  activeKeyboardHeight: number;
  retryObservedKeyboardHeight: number;
  activeBottomInset: number;
  questionContainerBaseBottomPadding: number;
  estimatedMetadataHeight: number;
  estimatedExtraAnswerHeight: number;
  reclaimAnswerRightSafeArea: boolean;
  rightRailObstacleBottom: number;
  overridePromptText: boolean;
  isImageRadicalPrompt: boolean;
  effectivePromptCharacterSize: number;
  estimatedPromptTopY: number;
  renderedPromptGlyphHeight: number;
  isVocabularyFrequencyBadgeVisible: boolean;
  vocabularyFrequencyBadgeReserve: number;
  platformOS?: string;
}): ReviewRetryOverlayLayout {
  const isCompactRetryFeedback =
    isCompactVerticalReviewLayout || useCompactTypedLayout || windowHeight <= 520;
  const retryFeedbackFontSize = isCompactRetryFeedback ? 12 : 14;
  const retryFeedbackLineHeight = isCompactRetryFeedback ? 16 : 19;
  const retryFeedbackPaddingVertical = isCompactRetryFeedback ? 5 : 8;
  const retryFeedbackPaddingHorizontal = isCompactRetryFeedback ? 10 : 12;
  const retryFeedbackMarginBottom = srsBelowWordTier === "micro" ? 4 : 6;
  const retryBannerHeight = Math.round(
    (isCompactVerticalReviewLayout ? 36 : 44) *
      (1 + Math.max(0, normalizedAppTextScale - 1) * 0.45),
  );

  const liveKeyboardHeightForRetry =
    platformOS === "ios"
      ? iosKeyboardAvoidingEnabled
        ? Math.max(activeKeyboardHeight, retryObservedKeyboardHeight)
        : 0
      : activeKeyboardHeight;
  const liveAnswerBottomYForRetry =
    platformOS === "ios"
      ? liveKeyboardHeightForRetry > 0
        ? windowHeight -
          Math.max(activeBottomInset, liveKeyboardHeightForRetry + 10)
        : windowHeight - activeBottomInset
      : windowHeight -
        activeBottomInset -
        liveKeyboardHeightForRetry -
        questionContainerBaseBottomPadding;
  const liveAnswerTopYForRetry =
    liveAnswerBottomYForRetry -
    (retryBannerHeight + REVIEW_ANSWER_INPUT_HEIGHT) -
    estimatedMetadataHeight -
    estimatedExtraAnswerHeight;

  const retryFeedbackFullPillMaxWidth = Math.max(
    200,
    (reclaimAnswerRightSafeArea ? windowWidth : safeContentWidth) - 32,
  );
  const retryFeedbackConstrainedPillMaxWidth = Math.max(
    160,
    Math.min(
      safeContentWidth - 16,
      windowWidth - 2 * (insets.right + 8),
    ),
  );
  const measureRetryPillHeight = (pillMaxWidth: number) => {
    if (!activeRetryFeedbackMessage) return 0;
    const innerTextWidth = Math.max(
      100,
      pillMaxWidth - retryFeedbackPaddingHorizontal * 2 - 2,
    );
    const lines = estimateWrappedRetryLineCount(
      activeRetryFeedbackMessage,
      innerTextWidth,
      retryFeedbackFontSize * normalizedAppTextScale,
    );
    return (
      lines * Math.ceil(retryFeedbackLineHeight * normalizedAppTextScale) +
      retryFeedbackPaddingVertical * 2 +
      2 +
      retryFeedbackMarginBottom
    );
  };
  const retryFeedbackFullPillEstimatedHeight = measureRetryPillHeight(
    retryFeedbackFullPillMaxWidth,
  );
  const retryFeedbackNeedsRightRailClearance =
    reclaimAnswerRightSafeArea &&
    liveAnswerTopYForRetry - retryFeedbackFullPillEstimatedHeight <
      rightRailObstacleBottom + 4;
  const retryFeedbackPillMaxWidth = retryFeedbackNeedsRightRailClearance
    ? retryFeedbackConstrainedPillMaxWidth
    : retryFeedbackFullPillMaxWidth;
  const retryFeedbackEstimatedHeight = retryFeedbackNeedsRightRailClearance
    ? measureRetryPillHeight(retryFeedbackConstrainedPillMaxWidth)
    : retryFeedbackFullPillEstimatedHeight;

  const promptGlyphBottomLineBoxPadding =
    !overridePromptText && !isImageRadicalPrompt
      ? reviewPromptBottomLeading(effectivePromptCharacterSize * normalizedAppTextScale)
      : 0;
  const promptContentBottomYForRetry =
    estimatedPromptTopY +
    renderedPromptGlyphHeight -
    promptGlyphBottomLineBoxPadding +
    (isVocabularyFrequencyBadgeVisible ? vocabularyFrequencyBadgeReserve : 0);
  const liveGapBelowPromptForRetry =
    liveAnswerTopYForRetry - promptContentBottomYForRetry;
  const shouldShowRetryFeedbackBelowWord =
    Boolean(activeRetryFeedbackMessage) &&
    !useCompactTypedLayout &&
    !isContextHintVisible &&
    !audioPrompt &&
    liveGapBelowPromptForRetry >= retryFeedbackEstimatedHeight + 10;
  const shouldShowRetryFeedbackBannerOverlay =
    Boolean(activeRetryFeedbackMessage) && !shouldShowRetryFeedbackBelowWord;
  const liveBannerTopYForRetry =
    liveAnswerBottomYForRetry - REVIEW_ANSWER_INPUT_HEIGHT - retryBannerHeight;
  const retryFeedbackBannerOverlayRightInset =
    shouldShowRetryFeedbackBannerOverlay &&
    reclaimAnswerRightSafeArea &&
    liveBannerTopYForRetry < rightRailObstacleBottom
      ? Math.max(0, insets.right - 12)
      : 0;

  return {
    isCompactRetryFeedback,
    retryFeedbackFontSize,
    retryFeedbackLineHeight,
    retryFeedbackPaddingVertical,
    retryFeedbackPaddingHorizontal,
    retryFeedbackMarginBottom,
    retryFeedbackNeedsRightRailClearance,
    retryFeedbackPillMaxWidth,
    shouldShowRetryFeedbackBelowWord,
    shouldShowRetryFeedbackBannerOverlay,
    retryFeedbackBannerOverlayRightInset,
  };
}
