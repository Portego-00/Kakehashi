import { isReviewExcluded } from "../../../src/utils/reviewExclusions";
import { saveReviewExclusion } from "../../../src/utils/saveReviewExclusion";
import type { TextInputInstance } from "react-native";
import { scheduleIdleTask } from "../../../src/utils/scheduleIdleTask";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, {
  startTransition,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  KeyboardAvoidingView,
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AddToSubjectListsModal from "../../../src/components/AddToSubjectListsModal";
import KanjiDetails from "../../../src/components/KanjiDetails";
import RadicalDetails from "../../../src/components/RadicalDetails";
import VocabularyDetails from "../../../src/components/VocabularyDetails";
import {
  FormattedNoteEditor,
  type FormattedNoteEditorHandle,
} from "../../../src/components/formatted-note";
import { parseFormattedNote } from "../../../src/utils/note-formatting";
import { showStudyMaterialPermissionAlert } from "../../../src/utils/study-material-permission-alert";
import { joinNoteImages, splitNoteImages } from "../../../shared/note-images";
import { getNoteVisualEditorRunsSignature } from "../../../src/components/note-visual-editor-model";
import { useSubjectLists } from "../../../src/hooks/useSubjectLists";
import {
  createStudyMaterial,
  getAssignmentsForSubjectsCached,
  getReviewStatistics,
  getSpacedRepetitionSystems,
  getStudyMaterials,
  getSubject,
  getSubjects,
  updateStudyMaterial,
} from "../../../src/utils/api";
import {
  clearStudyMaterialsCache,
  getStudyMaterialsFromPermanentCache,
  getSubjectById,
} from "../../../src/utils/cache";
import { getNiaiSimilarKanjiSubjects } from "../../../src/utils/niaiSimilarKanji";
import { useAuthStore, useSettingsStore } from "../../../src/utils/store";
import { useTheme } from "../../../src/utils/theme";
import { mergeStudyMaterialUpdate, saveMeaningSynonyms } from "../../../src/utils/studyMaterialSynonyms";
import { useOptionalScreenIsFocused } from "../../../src/utils/navigation-focus";
import { useIsNoteSubjectPreviewOpen } from "../../../src/utils/note-subject-preview-state";
import { doesReviewShortcutMatchKey, resolveReviewIncorrectKeyboardShortcuts } from "../../../src/utils/reviewKeyboardShortcuts";

type ProgressionStatus = "loading" | "success" | "offline";
const PROGRESSION_REQUEST_TIMEOUT_MS = 9000;

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      reject(new Error(`${label} timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    promise.then(
      (value) => {
        clearTimeout(timeoutId);
        resolve(value);
      },
      (error) => {
        clearTimeout(timeoutId);
        reject(error);
      }
    );
  });
}

export default function SubjectDetailsScreen() {
  const noteModalInsets = useSafeAreaInsets();
  const { id, initialTab, from, returnToReview } = useLocalSearchParams<{
    id: string;
    initialTab?: string;
    from?: string;
    returnToReview?: string;
  }>();
  const { apiToken, userData } = useAuthStore();
  const { visuallySimilarKanjiSource, reviewIncorrectKeyboardShortcuts } = useSettingsStore();
  const { theme } = useTheme();
  const router = useRouter();
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [subjectData, setSubjectData] = useState<any>(null);
  const [assignmentData, setAssignmentData] = useState<any>(null);
  const [amalgamations, setAmalgamations] = useState<any[]>([]);
  const [studyMaterial, setStudyMaterial] = useState<any>(null);
  const [loadedMaterialSubjectId, setLoadedMaterialSubjectId] = useState<number | null>(null);
  const [srsSystem, setSrsSystem] = useState<any>(null);
  const [componentSubjects, setComponentSubjects] = useState<any[]>([]);
  const [visuallySimilarSubjects, setVisuallySimilarSubjects] = useState<any[]>(
    []
  );
  const [reviewStatistics, setReviewStatistics] = useState<any>(null);
  const [showNoteModal, setShowNoteModal] = useState(false);
  // Reset on open, keeping the editor intact during iOS modal dismissal.
  const [noteEditorSession, setNoteEditorSession] = useState(0);
  const [showAddToListModal, setShowAddToListModal] = useState(false);
  const [noteType, setNoteType] = useState<"meaning" | "reading">("meaning");
  const [noteText, setNoteText] = useState("");
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [isSavingExclusion, setIsSavingExclusion] = useState(false);
  const honorReviewExclusions = useSettingsStore((state) => state.honorReviewExclusions);
  const [noteImageComposerOpen, setNoteImageComposerOpen] = useState(false);
  const [progressionStatus, setProgressionStatus] =
    useState<ProgressionStatus>("loading");
  const {
    lists: subjectLists,
    reload: reloadSubjectLists,
  } = useSubjectLists();
  const requestIdRef = useRef(0);
  const studyMaterialRevisionRef = useRef(0);
  const deferredTaskRef = useRef<ReturnType<typeof scheduleIdleTask> | null>(null);
  const noteEditorRef = useRef<FormattedNoteEditorHandle>(null);
  const originalNoteSignatureRef = useRef("");
  const checkingNoteChangesRef = useRef(false);
  const returnShortcutInputRef = useRef<TextInputInstance>(null);
  const returningToReviewRef = useRef(false);
  const screenFocused = useOptionalScreenIsFocused();
  const noteSubjectPreviewOpen = useIsNoteSubjectPreviewOpen();
  const returnShortcutEnabled = returnToReview === "true" && screenFocused
    && !showNoteModal && !showAddToListModal && !noteSubjectPreviewOpen;
  const isBookmarked = subjectData
    ? subjectLists.some((list) => list.subjectIds.includes(subjectData.id))
    : false;

  useEffect(() => {
    returningToReviewRef.current = false;
  }, [id, screenFocused]);

  useEffect(() => {
    if (!returnShortcutEnabled) {
      returnShortcutInputRef.current?.blur();
      return;
    }
    const timer = setTimeout(() => returnShortcutInputRef.current?.focus(), Platform.OS === "android" ? 140 : 90);
    return () => clearTimeout(timer);
  }, [id, initialLoading, returnShortcutEnabled]);

  const handleReturnShortcut = (key: string) => {
    if (!returnShortcutEnabled || returningToReviewRef.current) return;
    const shortcut = resolveReviewIncorrectKeyboardShortcuts(reviewIncorrectKeyboardShortcuts).openDetails;
    if (!doesReviewShortcutMatchKey(key, shortcut)) return;
    returningToReviewRef.current = true;
    router.back();
  };

  const renderReturnShortcutInput = () => returnShortcutEnabled ? (
    <TextInput
      ref={returnShortcutInputRef}
      testID="review-details-shortcut-input"
      value=""
      onChangeText={() => {}}
      onKeyPress={(event) => handleReturnShortcut(event.nativeEvent.key)}
      onSubmitEditing={() => handleReturnShortcut("Enter")}
      style={styles.hiddenReturnShortcutInput}
      autoCorrect={false}
      autoCapitalize="none"
      blurOnSubmit={false}
      showSoftInputOnFocus={false}
      caretHidden
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  ) : null;

  // Helper to load related subjects from consolidated cache first for instant UI
  const loadSubjectsFromCache = async (ids: number[]) => {
    try {
      const results = await Promise.all(ids.map((sid) => getSubjectById(sid)));
      return results.filter(Boolean);
    } catch {
      return [];
    }
  };

  // Try to load from cache first for instant display
  useEffect(() => {
    if (!apiToken || !id) return;
    let cancelled = false;

    const loadFromCache = async () => {
      try {
        const parsedId = parseInt(id as string, 10);
        if (Number.isNaN(parsedId) || cancelled) {
          return;
        }

        const cachedSubject = await getSubjectById(parsedId);
        if (cancelled) {
          return;
        }

        if (cachedSubject) {
          setSubjectData(cachedSubject);
          setInitialLoading(false);
          // Still fetch fresh data in the background
          void fetchSubjectData(false, cachedSubject);

        } else {
          // No cached data, do a regular fetch
          void fetchSubjectData(true);
        }
      } catch (error) {
        console.warn("Error loading from cache:", error);
        if (!cancelled) {
          void fetchSubjectData(true);
        }
      }
    };

    void loadFromCache();

    return () => {
      cancelled = true;
      requestIdRef.current += 1;
      deferredTaskRef.current?.cancel();
      deferredTaskRef.current = null;
    };
    // We intentionally trigger this effect only when subject identity/auth changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, apiToken]);

  const loadRelatedSubjectsFromCache = async (
    subject: any,
    expectedRequestId?: number
  ) => {
    const subjectType = subject.object;
    const shouldUpdate =
      expectedRequestId === undefined
        ? () => true
        : () => requestIdRef.current === expectedRequestId;

    // For radicals, fetch the kanji they appear in (amalgamations)
    if (
      subjectType === "radical" &&
      subject.data.amalgamation_subject_ids?.length > 0
    ) {
      const cachedAmalgamations = await loadSubjectsFromCache(
        subject.data.amalgamation_subject_ids
      );
      if (!shouldUpdate()) {
        return;
      }
      if (cachedAmalgamations.length > 0) {
        startTransition(() => {
          if (shouldUpdate()) {
            setAmalgamations(cachedAmalgamations as any[]);
          }
        });
      }
      return;
    }

    // For kanji...
    if (subjectType === "kanji") {
      const componentPromise = subject.data.component_subject_ids?.length
        ? loadSubjectsFromCache(subject.data.component_subject_ids)
        : Promise.resolve([]);
      const similarPromise =
        visuallySimilarKanjiSource === "niai"
          ? subject.data?.characters
            ? getNiaiSimilarKanjiSubjects(subject.data.characters)
            : Promise.resolve([])
          : subject.data.visually_similar_subject_ids?.length
            ? loadSubjectsFromCache(subject.data.visually_similar_subject_ids)
            : Promise.resolve([]);
      const amalgamationPromise = subject.data.amalgamation_subject_ids?.length
        ? loadSubjectsFromCache(subject.data.amalgamation_subject_ids)
        : Promise.resolve([]);

      const [cachedComponents, cachedSimilarSubjects, cachedAmalgamations] =
        await Promise.all([componentPromise, similarPromise, amalgamationPromise]);

      if (!shouldUpdate()) {
        return;
      }

      startTransition(() => {
        if (!shouldUpdate()) {
          return;
        }
        if (cachedComponents.length > 0) {
          setComponentSubjects(cachedComponents as any[]);
        }
        if (cachedSimilarSubjects.length > 0) {
          setVisuallySimilarSubjects(cachedSimilarSubjects as any[]);
        }
        if (cachedAmalgamations.length > 0) {
          setAmalgamations(cachedAmalgamations as any[]);
        }
      });
      return;
    }

    // For vocabulary...
    if (
      (subjectType === "vocabulary" || subjectType === "kana_vocabulary") &&
      subject.data.component_subject_ids?.length > 0
    ) {
      const cachedComponents = await loadSubjectsFromCache(
        subject.data.component_subject_ids
      );
      if (!shouldUpdate()) {
        return;
      }
      if (cachedComponents.length > 0) {
        startTransition(() => {
          if (shouldUpdate()) {
            setComponentSubjects(cachedComponents as any[]);
          }
        });
      }
    }
  };

  const fetchSubjectData = async (showLoading = true, cachedSubject?: any) => {
    if (!apiToken || !id) {
      setError("Missing API token or subject ID");
      setInitialLoading(false);
      return;
    }

    const parsedId = parseInt(id as string, 10);
    if (Number.isNaN(parsedId)) {
      setError("Invalid subject ID");
      setInitialLoading(false);
      return;
    }

    const requestId = ++requestIdRef.current;
    deferredTaskRef.current?.cancel();
    deferredTaskRef.current = null;
    const isCurrentRequest = () => requestId === requestIdRef.current;

    try {
      if (showLoading) {
        setInitialLoading(true);
      }
      setError(null);

      // Cached content is enough to start independent account-detail requests.
      // Revalidating the subject itself must not hold up notes or progression.
      const subject = cachedSubject || await getSubject(apiToken, parsedId);
      if (cachedSubject) {
        void getSubject(apiToken, parsedId).then((freshSubject) => {
          if (isCurrentRequest()) setSubjectData(freshSubject);
        }).catch((refreshError) => {
          console.warn("Subject revalidation failed:", refreshError);
        });
      }
      if (!isCurrentRequest()) {
        return;
      }

      const subjectType = subject.object;
      setSubjectData(subject);

      // Trigger immediate cache load for related items (in case initial useEffect didn't have subjectData yet)
      void loadRelatedSubjectsFromCache(subject, requestId);

      // --- Parallel Data Fetching for Progression & Related Items ---

      const fetchProgressionData = () => {
        if (!isCurrentRequest()) return;
        setProgressionStatus("loading");
        const materialRevision = studyMaterialRevisionRef.current;
        const canApplyMaterial = () => isCurrentRequest() &&
          materialRevision === studyMaterialRevisionRef.current;
        let receivedMaterials = false;

        // Personal data can render from the offline cache while revalidating.
        void getStudyMaterialsFromPermanentCache([parsedId]).then((materials) => {
          if (materials !== null && !receivedMaterials && canApplyMaterial()) {
            setStudyMaterial(materials[0] ?? null);
            setLoadedMaterialSubjectId(parsedId);
          }
        }).catch(() => {});
        // The API already bounds network requests. A separate progression
        // deadline would discard personal data that arrives after a rate-limit
        // wait, leaving synonyms blank for the lifetime of this card.
        void getStudyMaterials(
          apiToken, { subject_ids: [parsedId] }, { skipCache: true }
        ).then((materials) => {
          receivedMaterials = true;
          if (canApplyMaterial()) {
            setStudyMaterial(materials?.data?.[0] ?? null);
            setLoadedMaterialSubjectId(parsedId);
          }
        }).catch((loadError) => {
          console.warn("Study materials load failed:", loadError);
        });

        void withTimeout(
          getReviewStatistics(apiToken, { subject_ids: [parsedId] }),
          PROGRESSION_REQUEST_TIMEOUT_MS,
          "review_statistics"
        ).then((statistics) => {
          if (isCurrentRequest()) setReviewStatistics(statistics?.data?.[0] ?? null);
        }).catch((loadError) => {
          console.warn("Review statistics load failed:", loadError);
        });

        void withTimeout(
          getAssignmentsForSubjectsCached(apiToken, [parsedId]),
          PROGRESSION_REQUEST_TIMEOUT_MS,
          "assignments"
        ).then(async (assignments) => {
          if (!isCurrentRequest()) return;
          const assignment = assignments?.data?.[0] ?? null;
          setAssignmentData(assignment);
          setProgressionStatus("success");
          const srsId = (assignment?.data as any)?.spaced_repetition_system_id;
          if (!srsId) return;
          try {
            const systems = await withTimeout(
              getSpacedRepetitionSystems(apiToken, { ids: [srsId] }),
              PROGRESSION_REQUEST_TIMEOUT_MS,
              "spaced_repetition_systems"
            );
            if (isCurrentRequest()) setSrsSystem(systems?.data?.[0] ?? null);
          } catch (loadError) {
            console.warn("SRS system load failed:", loadError);
          }
        }).catch((loadError) => {
          if (isCurrentRequest()) setProgressionStatus("offline");
          console.warn("Assignments load failed:", loadError);
        });
      };

      // 2. Related Subjects Revalidation (Background)
      const fetchRelatedSubjects = async () => {
        if (!isCurrentRequest()) {
          return;
        }

        try {
          // Radical Amalgamations
          if (
            subjectType === "radical" &&
            subject.data.amalgamation_subject_ids?.length > 0
          ) {
            const radicalAmalgamations = await getSubjects(
              apiToken,
              { ids: subject.data.amalgamation_subject_ids },
              { skipCollectionCache: true }
            );
            if (!isCurrentRequest()) {
              return;
            }
            if (radicalAmalgamations.data.length > 0) {
              startTransition(() => {
                if (isCurrentRequest()) {
                  setAmalgamations(radicalAmalgamations.data);
                }
              });
            }
            return;
          }

          // Kanji Components, Similar, Amalgamations
          if (subjectType === "kanji") {
            const componentPromise = subject.data.component_subject_ids?.length
              ? getSubjects(
                  apiToken,
                  { ids: subject.data.component_subject_ids },
                  { skipCollectionCache: true }
                )
                  .then((res) => res.data)
                  .catch((e) => {
                    console.warn("Error revalidating kanji components:", e);
                    return [];
                  })
              : Promise.resolve([]);

            const similarPromise =
              visuallySimilarKanjiSource === "niai"
                ? subject.data?.characters
                  ? getNiaiSimilarKanjiSubjects(subject.data.characters).catch((e) => {
                      console.warn("Error loading Niai similar kanji:", e);
                      return [];
                    })
                  : Promise.resolve([])
                : subject.data.visually_similar_subject_ids?.length
                  ? getSubjects(
                      apiToken,
                      { ids: subject.data.visually_similar_subject_ids },
                      { skipCollectionCache: true }
                    )
                      .then((res) => res.data)
                      .catch((e) => {
                        console.warn("Error revalidating similar subjects:", e);
                        return [];
                      })
                  : Promise.resolve([]);

            const amalgamationPromise = subject.data.amalgamation_subject_ids?.length
              ? getSubjects(
                  apiToken,
                  { ids: subject.data.amalgamation_subject_ids },
                  { skipCollectionCache: true }
                )
                  .then((res) => res.data)
                  .catch((e) => {
                    console.warn("Error revalidating kanji amalgamations:", e);
                    return [];
                  })
              : Promise.resolve([]);

            const [
              refreshedComponents,
              refreshedSimilarSubjects,
              refreshedAmalgamations,
            ] = await Promise.all([
              componentPromise,
              similarPromise,
              amalgamationPromise,
            ]);

            if (!isCurrentRequest()) {
              return;
            }

            startTransition(() => {
              if (!isCurrentRequest()) {
                return;
              }
              if (refreshedComponents.length > 0) {
                setComponentSubjects(refreshedComponents);
              }
              if (refreshedSimilarSubjects.length > 0) {
                setVisuallySimilarSubjects(refreshedSimilarSubjects);
              }
              if (refreshedAmalgamations.length > 0) {
                setAmalgamations(refreshedAmalgamations);
              }
            });
            return;
          }

          // Vocabulary Components
          if (
            (subjectType === "vocabulary" || subjectType === "kana_vocabulary") &&
            subject.data.component_subject_ids?.length > 0
          ) {
            const vocabComponents = await getSubjects(
              apiToken,
              { ids: subject.data.component_subject_ids },
              { skipCollectionCache: true }
            );
            if (!isCurrentRequest()) {
              return;
            }
            if (vocabComponents.data.length > 0) {
              startTransition(() => {
                if (isCurrentRequest()) {
                  setComponentSubjects(vocabComponents.data);
                }
              });
            }
          }
        } catch (revalidationError) {
          console.warn("Error revalidating related subjects:", revalidationError);
        }
      };

      // Execute fetches
      deferredTaskRef.current = scheduleIdleTask(() => {
        if (!isCurrentRequest()) {
          return;
        }
        void fetchProgressionData();
        void fetchRelatedSubjects();
      }, 350);

      setInitialLoading(false);
    } catch (error) {
      if (!isCurrentRequest()) {
        return;
      }

      console.error("Error fetching subject data:", error);
      // Only set error if we don't have cached data
      // If showLoading is false, we're doing background revalidation, so don't show error
      if (showLoading && !subjectData) {
        setError("Failed to load subject data. Please try again.");
      }
      setInitialLoading(false);
    }
  };

  const handleSubjectPress = useCallback(
    (subjectId: number) => {
      // Navigate to the subject details screen, propagating the 'from' parameter if it exists
      if (from) {
        router.push({
          pathname: "/subject/[id]",
          params: { id: subjectId.toString(), from: from as string },
        });
      } else {
        router.push({
          pathname: "/subject/[id]",
          params: { id: subjectId.toString() },
        });
      }
    },
    [router, from]
  );

  const handleToggleExclusion = async () => {
    if (!apiToken || !subjectData || isSavingExclusion || isSavingNote) return;
    const subjectId = subjectData.id;
    const excluded = !isReviewExcluded(studyMaterial?.data?.meaning_note);
    const requestId = requestIdRef.current;
    setIsSavingExclusion(true);
    studyMaterialRevisionRef.current += 1;
    try {
      const saved = await saveReviewExclusion(apiToken, subjectId, excluded);
      if (requestId !== requestIdRef.current) return;
      studyMaterialRevisionRef.current += 1;
      setStudyMaterial(saved);
    } catch (error) {
      if (!showStudyMaterialPermissionAlert(error)) {
        Alert.alert("Could not save exclusion", error instanceof Error ? error.message : "Please try again.");
      }
    } finally {
      setIsSavingExclusion(false);
    }
  };

  const handleSaveNote = async (imageUpdate?: { type: "meaning" | "reading"; text: string }) => {
    if (!apiToken || !id || !subjectData) return;

    const subjectId = parseInt(id as string, 10);
    if (Number.isNaN(subjectId)) return;

    setIsSavingNote(true);
    try {
      const currentNoteText =
        imageUpdate?.text ?? (await noteEditorRef.current?.flush()) ?? noteText;
      if (!imageUpdate && currentNoteText !== noteText) {
        setNoteText(currentNoteText);
      }
      // Prepare updates for the note
      const updates: any = {};
      if ((imageUpdate?.type ?? noteType) === "meaning") {
        updates.meaning_note = currentNoteText;
      } else {
        updates.reading_note = currentNoteText;
      }

      let savedMaterial: any;

      if (studyMaterial && studyMaterial.id) {
        // Update existing study material
        savedMaterial = await updateStudyMaterial(
          apiToken,
          studyMaterial.id,
          updates
        );
      } else {
        // Create new study material or handle case where we think there's no material but API says otherwise
        try {
          savedMaterial = await createStudyMaterial(apiToken, {
            subject_id: subjectId,
            ...updates,
          });
        } catch (createError: any) {
          // If we get a 422 error, it might mean the study material already exists
          // Try to fetch study materials again and then update
          if (createError.message?.includes("422")) {
            const studyMaterials = await getStudyMaterials(
              apiToken,
              {
                subject_ids: [subjectId],
              },
              { skipCache: true }
            );

            if (studyMaterials.data.length > 0) {
              const existingMaterial = studyMaterials.data[0];
              savedMaterial = await updateStudyMaterial(
                apiToken,
                existingMaterial.id,
                updates
              );
            } else {
              throw createError; // Re-throw if we still can't find the material
            }
          } else {
            throw createError; // Re-throw non-422 errors
          }
        }
      }

      await clearStudyMaterialsCache(subjectId);
      studyMaterialRevisionRef.current += 1;
      setStudyMaterial((currentMaterial: any) =>
        mergeStudyMaterialUpdate(currentMaterial, savedMaterial, updates, subjectId)
      );

      if (!imageUpdate) setShowNoteModal(false);
    } catch (error) {
      if (imageUpdate) throw error;
      if (showStudyMaterialPermissionAlert(error)) return;
      Alert.alert(
        "Error",
        `Failed to save note: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleRemoveNoteImage = async (type: "meaning" | "reading", index: number) => {
    const note = splitNoteImages(studyMaterial?.data?.[`${type}_note`] ?? "");
    await handleSaveNote({ type, text: joinNoteImages(note.text, note.images.filter((_, position) => position !== index)) });
  };

  const handleEditNote = (type: "meaning" | "reading") => {
    setNoteImageComposerOpen(false);
    setNoteEditorSession((session) => session + 1);
    setNoteType(type);
    const initialNoteText =
      (type === "meaning"
        ? studyMaterial?.data?.meaning_note
        : studyMaterial?.data?.reading_note) || "";
    originalNoteSignatureRef.current = getNoteVisualEditorRunsSignature(
      parseFormattedNote(initialNoteText),
    );
    setNoteText(initialNoteText);
    setShowNoteModal(true);
  };

  const handleSynonymsChange = async (
    synonyms: string[],
    originalSynonyms = studyMaterial?.data?.meaning_synonyms ?? []
  ) => {
    if (!apiToken || !id || !subjectData) return;

    const subjectId = parseInt(id as string, 10);
    if (Number.isNaN(subjectId)) return;

    try {
      const savedMaterial = await saveMeaningSynonyms(
        apiToken, subjectId, originalSynonyms, synonyms
      );
      studyMaterialRevisionRef.current += 1;
      setStudyMaterial((currentMaterial: any) => mergeStudyMaterialUpdate(
        currentMaterial, savedMaterial,
        { meaning_synonyms: savedMaterial.data.meaning_synonyms }, subjectId
      ));
    } catch (error) {
      console.error("❌ Error saving synonyms:", error);
      console.error("❌ Error details:", JSON.stringify(error, null, 2));
      Alert.alert(
        "Error",
        `Failed to save synonyms: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
      throw error; // Re-throw so the modal knows it failed
    }
  };

  // Only show loading screen if we don't have cached data yet
  if (initialLoading && !subjectData) {
    return (
      <View
        style={[
          styles.loadingContainer,
          { backgroundColor: theme.backgroundColor },
        ]}
      >
        <ActivityIndicator size="large" color={theme.secondary} />
        <Text style={[styles.loadingText, { color: theme.textColor }]}>
          Loading subject details...
        </Text>
      </View>
    );
  }

  if (error) {
    return (
      <View
        style={[
          styles.errorContainer,
          { backgroundColor: theme.backgroundColor },
        ]}
      >
        <Text style={[styles.errorText, { color: theme.error }]}>{error}</Text>
      </View>
    );
  }

  if (!subjectData) {
    return (
      <View
        style={[
          styles.errorContainer,
          { backgroundColor: theme.backgroundColor },
        ]}
      >
        <Text style={[styles.errorText, { color: theme.error }]}>
          No subject data found.
        </Text>
      </View>
    );
  }

  // Prepare data for the radical details component
  const prepareRadicalData = () => {
    const meanings = subjectData.data.meanings;
    const userSynonyms = studyMaterial?.data?.meaning_synonyms || [];
    const assignmentSrsStage = assignmentData?.data?.srs_stage;
    const nextReviewAt = assignmentData?.data?.available_at;

    // Get review statistics
    const meaningCorrect = reviewStatistics?.data?.meaning_correct || 0;
    const meaningIncorrect = reviewStatistics?.data?.meaning_incorrect || 0;
    const meaningCurrentStreak =
      reviewStatistics?.data?.meaning_current_streak || 0;
    const meaningMaxStreak = reviewStatistics?.data?.meaning_max_streak || 0;

    return {
      id: subjectData.id,
      object: subjectData.object,
      level: subjectData.data.level,
      characters: subjectData.data.characters,
      meanings: meanings,
      mnemonic: subjectData.data.meaning_mnemonic,
      characterImages: subjectData.data.character_images || [],
      imageUrl: subjectData.data.character_images?.[0]?.url,
      documentUrl: subjectData.data.document_url || null,
      amalgamationSubjects: amalgamations.map((subject) => ({
        id: subject.id,
        characters: subject.data.characters,
        meanings: subject.data.meanings.map((m: any) => m.meaning),
        readings: (subject.data.readings || []).map((reading: any) => ({
          reading: reading.reading,
          primary: reading.primary,
        })),
        level: subject.data.level,
      })),
      userSynonyms,
      srsStage: assignmentSrsStage,
      srsSystem: srsSystem?.data,
      currentStreak: meaningCurrentStreak,
      longestStreak: meaningMaxStreak,
      meaningNote: studyMaterial?.data?.meaning_note || "",
      meaningCorrect,
      meaningIncorrect,
      percentageCorrect: reviewStatistics?.data?.percentage_correct || 100,
      nextReviewAt,
      burnedAt: assignmentData?.data?.burned_at,
      onEditNote: () => handleEditNote("meaning"),
      onRemoveNoteImage: (index: number) => handleRemoveNoteImage("meaning", index),
    };
  };

  // Prepare data for the kanji details component
  const prepareKanjiData = () => {
    const meanings = subjectData.data.meanings;
    const readings = subjectData.data.readings || [];
    const userSynonyms = studyMaterial?.data?.meaning_synonyms || [];
    const assignmentSrsStage = assignmentData?.data?.srs_stage;
    const nextReviewAt = assignmentData?.data?.available_at;

    // Get review statistics
    const meaningCorrect = reviewStatistics?.data?.meaning_correct || 0;
    const meaningIncorrect = reviewStatistics?.data?.meaning_incorrect || 0;
    const readingCorrect = reviewStatistics?.data?.reading_correct || 0;
    const readingIncorrect = reviewStatistics?.data?.reading_incorrect || 0;
    const meaningCurrentStreak =
      reviewStatistics?.data?.meaning_current_streak || 0;
    const meaningMaxStreak = reviewStatistics?.data?.meaning_max_streak || 0;
    const readingCurrentStreak =
      reviewStatistics?.data?.reading_current_streak || 0;
    const readingMaxStreak = reviewStatistics?.data?.reading_max_streak || 0;

    return {
      id: subjectData.id,
      object: subjectData.object,
      level: subjectData.data.level,
      characters: subjectData.data.characters,
      meanings: meanings,
      readings: readings,
      meaningMnemonic: subjectData.data.meaning_mnemonic,
      readingMnemonic: subjectData.data.reading_mnemonic,
      meaningHint: subjectData.data.meaning_hint,
      readingHint: subjectData.data.reading_hint,
      componentSubjects: componentSubjects.map((subject) => ({
        id: subject.id,
        characters: subject.data.characters || null,
        meanings: subject.data.meanings.map((m: any) => m.meaning),
        characterImages: subject.data.character_images || [],
        imageUrl: subject.data.character_images?.[0]?.url || null,
        level: subject.data.level,
        mnemonic: subject.data.meaning_mnemonic || "",
        documentUrl: subject.data.document_url || null,
      })),
      visuallySimilarSubjects: visuallySimilarSubjects.map((subject) => ({
        id: subject.id,
        characters: subject.data.characters,
        meanings: subject.data.meanings.map((m: any) => m.meaning),
            readings: subject.data.readings || [],
        level: subject.data.level,
      })),
      amalgamationSubjects: amalgamations.map((subject) => ({
        id: subject.id,
        characters: subject.data.characters,
        meanings: subject.data.meanings.map((m: any) => m.meaning),
        readings: (subject.data.readings || []).map((reading: any) => ({
          reading: reading.reading,
          primary: reading.primary,
        })),
        level: subject.data.level,
      })),
      userSynonyms,
      srsStage: assignmentSrsStage,
      srsSystem: srsSystem?.data,
      currentStreak: meaningCurrentStreak,
      longestStreak: meaningMaxStreak,
      meaningNote: studyMaterial?.data?.meaning_note || "",
      readingNote: studyMaterial?.data?.reading_note || "",
      meaningCorrect,
      meaningIncorrect,
      readingCorrect,
      readingIncorrect,
      meaningCurrentStreak,
      meaningMaxStreak,
      readingCurrentStreak,
      readingMaxStreak,
      percentageCorrect: reviewStatistics?.data?.percentage_correct || 100,
      nextReviewAt,
      burnedAt: assignmentData?.data?.burned_at,
      onEditNote: handleEditNote,
      onRemoveNoteImage: handleRemoveNoteImage,
    };
  };

  // Prepare data for the vocabulary details component
  const prepareVocabularyData = () => {
    const meanings = subjectData.data.meanings;
    const readings = subjectData.data.readings || [];
    const userSynonyms = studyMaterial?.data?.meaning_synonyms || [];
    const assignmentSrsStage = assignmentData?.data?.srs_stage;
    const nextReviewAt = assignmentData?.data?.available_at;

    // Get review statistics
    const meaningCorrect = reviewStatistics?.data?.meaning_correct || 0;
    const meaningIncorrect = reviewStatistics?.data?.meaning_incorrect || 0;
    const readingCorrect = reviewStatistics?.data?.reading_correct || 0;
    const readingIncorrect = reviewStatistics?.data?.reading_incorrect || 0;
    const meaningCurrentStreak =
      reviewStatistics?.data?.meaning_current_streak || 0;
    const meaningMaxStreak = reviewStatistics?.data?.meaning_max_streak || 0;
    const readingCurrentStreak =
      reviewStatistics?.data?.reading_current_streak || 0;
    const readingMaxStreak = reviewStatistics?.data?.reading_max_streak || 0;

    return {
      id: subjectData.id,
      object: subjectData.object,
      level: subjectData.data.level,
      characters: subjectData.data.characters,
      meanings: meanings,
      readings: readings,
      partsOfSpeech: subjectData.data.parts_of_speech || [],
      meaningMnemonic: subjectData.data.meaning_mnemonic,
      readingMnemonic: subjectData.data.reading_mnemonic,
      meaningHint: subjectData.data.meaning_hint,
      readingHint: subjectData.data.reading_hint,
      componentSubjects: subjectData.data.component_subject_ids
        ? componentSubjects.map((subject) => ({
            id: subject.id,
            characters: subject.data.characters,
            meanings: subject.data.meanings.map((m: any) => m.meaning),
            readings: subject.data.readings || [],
            level: subject.data.level,
          }))
        : [],
      contextSentences: (subjectData.data.context_sentences || []).map(
        (sentence: any) => ({
          ja: sentence.ja || sentence.japanese,
          en: sentence.en || sentence.english,
        })
      ),
      audioFiles: subjectData.data.pronunciation_audios || [],
      userSynonyms,
      srsStage: assignmentSrsStage,
      srsSystem: srsSystem?.data,
      currentStreak: meaningCurrentStreak,
      longestStreak: meaningMaxStreak,
      meaningNote: studyMaterial?.data?.meaning_note || "",
      readingNote: studyMaterial?.data?.reading_note || "",
      meaningCorrect,
      meaningIncorrect,
      readingCorrect,
      readingIncorrect,
      meaningCurrentStreak,
      meaningMaxStreak,
      readingCurrentStreak,
      readingMaxStreak,
      percentageCorrect: reviewStatistics?.data?.percentage_correct || 100,
      nextReviewAt,
      burnedAt: assignmentData?.data?.burned_at,
      onEditNote: handleEditNote,
      onRemoveNoteImage: handleRemoveNoteImage,
    };
  };

  // Render the appropriate component based on subject type
  const subjectLabel =
    subjectData?.data?.meanings?.find((m: any) => m.primary)?.meaning ||
    subjectData?.data?.meanings?.[0]?.meaning ||
    subjectData?.data?.characters ||
    undefined;

  const closeNoteModal = async () => {
    if (noteEditorRef.current?.closeLinkPicker()) return;
    if (isSavingNote || checkingNoteChangesRef.current) return;

    checkingNoteChangesRef.current = true;
    try {
      const currentNoteText =
        (await noteEditorRef.current?.flush()) ?? noteText;
      if (
        getNoteVisualEditorRunsSignature(parseFormattedNote(currentNoteText)) ===
        originalNoteSignatureRef.current
      ) {
        setShowNoteModal(false);
        return;
      }

      setNoteText(currentNoteText);
      Alert.alert("Discard note changes?", "Your changes will not be saved.", [
        { text: "Keep editing", style: "cancel" },
        {
          text: "Discard",
          style: "destructive",
          onPress: () => setShowNoteModal(false),
        },
      ]);
    } catch {
      Alert.alert(
        "Unable to close note",
        "Please try again. Your changes are still here.",
      );
    } finally {
      checkingNoteChangesRef.current = false;
    }
  };

  const renderNoteModal = () => (
    <Modal
      visible={showNoteModal}
      transparent={true}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={closeNoteModal}
    >
      <KeyboardAvoidingView
        style={[
          styles.modalOverlay,
          {
            paddingTop: Math.max(16, noteModalInsets.top),
            paddingLeft: Math.max(16, noteModalInsets.left),
            paddingRight: Math.max(16, noteModalInsets.right),
            paddingBottom: Math.max(16, noteModalInsets.bottom),
          },
        ]}
      >
        <View
          style={[
            styles.modalContent,
            { backgroundColor: theme.cardBackground },
          ]}
        >
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: theme.textColor }]}>
              {noteType === "meaning" ? "Meaning Note" : "Reading Note"}
            </Text>

            <TouchableOpacity
              style={styles.modalCloseButton}
              onPress={closeNoteModal}
              disabled={isSavingNote}
              accessibilityRole="button"
              accessibilityLabel="Close note editor"
            >
              <Text
                style={[
                  styles.modalCloseButtonText,
                  { color: theme.textColor },
                ]}
              >
                X
              </Text>
            </TouchableOpacity>
          </View>

          <FormattedNoteEditor
            ref={noteEditorRef}
            key={noteEditorSession}
            containerStyle={styles.noteEditor}
            style={[
              styles.noteInput,
              {
                borderColor: theme.border,
                color: theme.textColor,
                backgroundColor: theme.isDark
                  ? "rgba(255,255,255,0.05)"
                  : "white",
              },
            ]}
            value={noteText}
            onChangeText={setNoteText}
            onImageComposerOpenChange={setNoteImageComposerOpen}
            editable={!isSavingNote}
            accessibilityLabel={`${
              noteType === "meaning" ? "Meaning" : "Reading"
            } note text`}
            placeholder={`Add your ${noteType} note here...`}
            placeholderTextColor={theme.textLight}
          />

          <View style={styles.modalButtons}>
            <TouchableOpacity
              style={styles.modalButton}
              onPress={closeNoteModal}
              disabled={isSavingNote}
            >
              <Text style={[styles.modalButtonText, { color: theme.textColor }]}>
                Cancel
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.modalButton,
                styles.saveButton,
                { backgroundColor: theme.primary },
                { opacity: noteImageComposerOpen ? 0.45 : 1 },
              ]}
              onPress={() => { void handleSaveNote(); }}
              accessibilityRole="button"
              accessibilityLabel="Save note"
              disabled={isSavingNote || noteImageComposerOpen}
              accessibilityState={{ disabled: isSavingNote || noteImageComposerOpen }}
            >
              {isSavingNote ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={[styles.modalButtonText, { color: "white" }]}>
                  Save note
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );

  switch (subjectData.object) {
    case "radical":
      return (
        <>
          <StatusBar style={theme.statusBarStyle} />
          {renderReturnShortcutInput()}
          <RadicalDetails
            radical={prepareRadicalData()}
            progressionStatus={progressionStatus}
            onSubjectPress={handleSubjectPress}
            userLevel={userData?.level}
            onSynonymsChange={handleSynonymsChange}
            onAddToList={() => setShowAddToListModal(true)}
            isBookmarked={isBookmarked}
            onOpenConstellation={() =>
              router.push({
                pathname: "/constellation",
                params: {
                  id: subjectData.id,
                  rootId: subjectData.id,
                  constellationDepth: "1",
                },
              })
            }
          />

          {renderNoteModal()}

          <AddToSubjectListsModal
            visible={showAddToListModal}
            subjectId={subjectData.id}
            subjectType={subjectData.object}
            subjectLabel={subjectLabel}
            onClose={() => setShowAddToListModal(false)}
            onSaved={reloadSubjectLists}
          />
        </>
      );
    case "kanji":
      return (
        <>
          <StatusBar style={theme.statusBarStyle} />
          {renderReturnShortcutInput()}
          <KanjiDetails
            kanji={prepareKanjiData()}
            progressionStatus={progressionStatus}
            onSubjectPress={handleSubjectPress}
            userLevel={userData?.level}
            initialTab={initialTab as "meaning" | "reading" | undefined}
            onSynonymsChange={handleSynonymsChange}
            onAddToList={() => setShowAddToListModal(true)}
            isBookmarked={isBookmarked}
            onOpenConstellation={() =>
              router.push({
                pathname: "/constellation",
                params: {
                  id: subjectData.id,
                  rootId: subjectData.id,
                  constellationDepth: "1",
                },
              })
            }
          />

          {renderNoteModal()}

          <AddToSubjectListsModal
            visible={showAddToListModal}
            subjectId={subjectData.id}
            subjectType={subjectData.object}
            subjectLabel={subjectLabel}
            onClose={() => setShowAddToListModal(false)}
            onSaved={reloadSubjectLists}
          />
        </>
      );
    case "vocabulary":
    case "kana_vocabulary":
      return (
        <>
          <StatusBar style={theme.statusBarStyle} />
          {renderReturnShortcutInput()}
          <View style={{ padding: 12, backgroundColor: theme.cardBackground }}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={isReviewExcluded(studyMaterial?.data?.meaning_note) ? "Restore vocabulary to reviews" : "Exclude vocabulary from reviews"}
              disabled={isSavingExclusion || isSavingNote || loadedMaterialSubjectId !== subjectData.id || !apiToken}
              accessibilityState={{ disabled: isSavingExclusion || isSavingNote || loadedMaterialSubjectId !== subjectData.id || !apiToken }}
              onPress={() => { void handleToggleExclusion(); }}
              style={{ paddingVertical: 8 }}
            >
              <Text style={{ color: theme.primary }}>
                {isSavingExclusion ? "Saving…" : isReviewExcluded(studyMaterial?.data?.meaning_note)
                  ? "Restore to reviews" : "Exclude from reviews"}
              </Text>
            </TouchableOpacity>
            <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
              {honorReviewExclusions
                ? "Applies to new review sessions. Lessons and WaniKani progress are unchanged."
                : "Exclusions are saved, but currently disabled in Review Settings."}
            </Text>
          </View>
          <VocabularyDetails
            vocabulary={prepareVocabularyData()}
            progressionStatus={progressionStatus}
            onSubjectPress={handleSubjectPress}
            userLevel={userData?.level}
            initialTab={initialTab as "meaning" | "reading" | "context" | undefined}
            onSynonymsChange={handleSynonymsChange}
            onAddToList={() => setShowAddToListModal(true)}
            isBookmarked={isBookmarked}
            onOpenConstellation={() =>
              router.push({
                pathname: "/constellation",
                params: {
                  id: subjectData.id,
                  rootId: subjectData.id,
                  constellationDepth: "1",
                },
              })
            }
          />

          {renderNoteModal()}

          <AddToSubjectListsModal
            visible={showAddToListModal}
            subjectId={subjectData.id}
            subjectType={subjectData.object}
            subjectLabel={subjectLabel}
            onClose={() => setShowAddToListModal(false)}
            onSaved={reloadSubjectLists}
          />
        </>
      );
    default:
      return (
        <View
          style={[
            styles.errorContainer,
            { backgroundColor: theme.backgroundColor },
          ]}
        >
          <Text style={[styles.errorText, { color: theme.error }]}>
            Unknown subject type: {subjectData.object}
          </Text>
        </View>
      );
  }
}

const styles = StyleSheet.create({
  hiddenReturnShortcutInput: {
    position: "absolute",
    opacity: 0,
    width: 1,
    height: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  errorText: {
    fontSize: 16,
    textAlign: "center",
  },
  notImplementedContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  notImplementedText: {
    fontSize: 18,
  },
  refreshingIndicator: {
    position: "absolute",
    top: 60,
    right: 16,
    backgroundColor: "rgba(0,0,0,0.5)",
    borderRadius: 12,
    padding: 4,
    zIndex: 100,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-start",
    alignItems: "center",
    padding: 16,
  },
  modalContent: {
    flex: 1,
    borderRadius: 16,
    padding: 16,
    width: "100%",
    maxWidth: 450,
    maxHeight: 640,
    flexShrink: 1,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "bold",
    flex: 1,
  },
  modalCloseButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  modalCloseButtonText: {
    fontSize: 18,
    fontWeight: "700",
    lineHeight: 22,
  },
  noteInput: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    minHeight: 120,
    textAlignVertical: "top",
  },
  noteEditor: {
    flex: 1,
    minHeight: 0,
    marginBottom: 16,
  },
  modalButtons: {
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  modalButton: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
    marginLeft: 8,
  },
  saveButton: {
    backgroundColor: "transparent",
    minWidth: 80,
    alignItems: "center",
  },
  modalButtonText: {
    fontSize: 16,
    fontWeight: "500",
  },
});
