import { useFocusEffect } from "expo-router/react-navigation";
import { useCallback, useState } from "react";
import { loadNativeJlptSession } from "../features/jlpt/storage";
import {
  RESUMABLE_EXTRA_STUDY_MODE_SESSION_ENTRIES,
  type ExtraStudyModeId,
} from "../utils/extraStudyModes";
import {
  getAccountScopedExtraStudySessionStorageKey,
  hasExtraStudySessionState,
} from "../utils/extraStudySessionPersistence";

export function useExtraStudySessions(
  userId?: string,
  username?: string,
  previewMode = false,
) {
  const [activeModes, setActiveModes] = useState<ExtraStudyModeId[]>([]);
  useFocusEffect(
    useCallback(() => {
      if (previewMode) return;
      let isFocused = true;
      const refreshExtraStudySessionIndicators = async () => {
        const regularSessionStates = await Promise.all(
          RESUMABLE_EXTRA_STUDY_MODE_SESSION_ENTRIES.map(
            async ([modeId, storageKey]) => {
              if (
                modeId === "context-sentence-practice" ||
                modeId === "audio-vocab"
              ) {
                if (!userId) {
                  return [modeId, false] as const;
                }

                const accountScopedKey =
                  getAccountScopedExtraStudySessionStorageKey(
                    storageKey,
                    userId,
                  );
                return [
                  modeId,
                  await hasExtraStudySessionState(accountScopedKey),
                ] as const;
              }

              return [
                modeId,
                await hasExtraStudySessionState(storageKey),
              ] as const;
            },
          ),
        );
        const jlptSession = await loadNativeJlptSession(
          userId ?? username ?? "anonymous",
        );
        const sessionStates: readonly (readonly [ExtraStudyModeId, boolean])[] =
          [
            ...regularSessionStates,
            [
              "jlpt-quiz",
              Boolean(jlptSession && jlptSession.status !== "complete"),
            ],
          ];

        if (isFocused) {
          setActiveModes(
            sessionStates
              .filter(([, hasSavedSession]) => hasSavedSession)
              .map(([modeId]) => modeId),
          );
        }
      };

      void refreshExtraStudySessionIndicators();
      return () => {
        isFocused = false;
      };
    }, [previewMode, userId, username]),
  );
  return activeModes;
}
