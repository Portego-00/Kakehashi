"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type Grade = { restore: () => void; draft?: { cancel(): boolean; release(): boolean } };

export function useAnkiUndo(enabled: boolean, session: string) {
  const active = useRef<Grade | null>(null);
  const [visible, setVisible] = useState<Grade | null>(null);
  const close = useCallback(() => {
    const grade = active.current;
    if (!grade) return;
    active.current = null;
    setVisible(null);
    try { grade.draft?.release(); } catch { /* The durable draft is recovered on the next sync. */ }
  }, []);
  useEffect(() => {
    if (!enabled) return;
    const hidden = () => { if (document.visibilityState === "hidden") close(); };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", close);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", close);
      close();
    };
  }, [enabled, session, close]);
  function begin(restore: () => void) {
    close();
    if (!enabled) return;
    active.current = { restore };
    setVisible(active.current);
  }
  function undo() {
    if (!visible || active.current !== visible) return;
    active.current = null;
    setVisible(null);
    if (visible.draft) {
      try {
        if (!visible.draft.cancel()) { window.alert("This answer has already been saved."); return; }
      } catch { window.alert("Couldn’t undo this answer. Your grade has been kept."); return; }
    }
    visible.restore();
  }
  return { active, begin, close, undo: enabled && visible ? undo : undefined };
}
