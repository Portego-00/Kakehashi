import { useState } from "react";
import { useSettingsStore } from "../utils/store";
import { useAnkiReviewUndo } from "./useAnkiReviewUndo";

type Kind = "meaning" | "reading";
type Mode = { enabled: boolean; scope: Kind | "both" };

// Extra Study grades are local. Capture the session before the first half of a
// card so grouped meaning/reading callbacks share one undo operation.
export function useExtraStudyAnkiUndo(capture: (itemId: number) => () => void, override?: Mode) {
  const { ankiCardMode, ankiCardModeScope, ankiUndoEnabled } = useSettingsStore();
  const enabled = Boolean(ankiUndoEnabled && (override?.enabled ?? ankiCardMode));
  const scope = override?.scope ?? ankiCardModeScope;
  const slot = useAnkiReviewUndo(enabled, true, scope, null);
  const [revision, setRevision] = useState(0);

  function record(id: number, kind: Kind, grouped = false) {
    if (!enabled || (grouped && kind === "reading")) return;
    slot.close();
    if (scope !== "both" && scope !== kind) return;
    const restore = capture(id);
    slot.offer(slot.begin(() => {
      restore();
      setRevision(value => value + 1);
    }));
  }

  return { record, close: slot.close, revision, enabled, hasGrade: () => slot.grade.current !== null, undo: slot.undo };
}
