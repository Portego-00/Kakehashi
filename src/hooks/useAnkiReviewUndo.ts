import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState } from "react-native";

type Completion = { cancel: () => Promise<boolean>; commit: () => Promise<void> };
type Grade = { restore: () => void; completion?: Completion };

function commit(completion?: Completion) {
  // A failed handoff still has its durable draft for recovery on relaunch.
  void completion?.commit().catch(error => console.warn("[Reviews] Couldn't release Anki grade", error));
}

export function useAnkiReviewUndo(enabled: boolean, focused: boolean, policyKey: string, account: string | null) {
  const grade = useRef<Grade | null>(null);
  const cancelling = useRef(false);
  const [available, setAvailable] = useState<Grade | null>(null);

  const close = useCallback(() => {
    const previous = grade.current;
    grade.current = null;
    if (previous) {
      setAvailable(null);
      commit(previous.completion);
    }
  }, []);

  useEffect(() => {
    if (!enabled || !focused) return;
    const subscription = AppState.addEventListener("change", state => {
      if (state === "background") close();
    });
    return () => { subscription.remove(); close(); };
  }, [enabled, focused, policyKey, account, close]);

  function begin(restore: () => void) {
    const checkpoint: Grade = { restore };
    grade.current = checkpoint;
    return checkpoint;
  }

  function offer(checkpoint: Grade, completion?: Completion) {
    if (grade.current !== checkpoint) {
      // The app can background or leave while writing the draft.
      commit(completion);
      return;
    }
    checkpoint.completion = completion;
    setAvailable(checkpoint);
  }

  async function undo() {
    const previous = grade.current;
    if (!previous || available !== previous || cancelling.current) return;
    cancelling.current = true;
    grade.current = null;
    setAvailable(null);
    try {
      if (!previous.completion || await previous.completion.cancel()) {
        previous.restore();
      } else {
        Alert.alert("Answer already saved", "This answer can no longer be undone.");
      }
    } catch {
      commit(previous.completion);
      Alert.alert("Couldn't undo answer", "Your grade has been kept.");
    } finally {
      cancelling.current = false;
    }
  }

  return { grade, cancelling, begin, close, offer, undo: enabled && focused && available ? undo : undefined };
}
