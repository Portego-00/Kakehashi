import { findRadicalMatches } from "../../../shared/radicalSearch";
import { RadicalMatch } from "../../../src/components/RadicalMatch";
import { useLearningDisplay } from "../../../src/features/translation-packages/display";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  type FlatListInstance,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useInlineTopRightStatusHeaderPadding } from "../../../src/utils/safe-area";
import { useIsFocused } from "expo-router/react-navigation";
import { SvgXml } from "react-native-svg";
import {
  createDefaultSearchFilters,
  SearchFilterModal,
  SearchFilters,
} from "../../../src/components/SearchFilterModal";
import { CommonFilterModal } from "../../../src/components/CommonFilterModal";
import { matchesVocabularyTypes } from "../../../src/utils/vocabularyTypeFilter";
import { useVocabularyFrequencyRanks } from "../../../src/hooks/useVocabularyFrequencyRanks";
import { useSubjectListAudio } from "../../../src/hooks/use-subject-list-audio";
import { hasPronunciationAudio, type PronunciationAudioVoicePreference } from "../../../src/utils/pronunciationAudio";
import { matchesMaximumFrequencyRank } from "../../../src/utils/customReviewFrequencyFilter";
import { FrequencyLookupProgress } from "../../../src/components/FrequencyLookupProgress";
import { GlassButton } from "../../../src/components/GlassButton";
import TransferSubjectListsModal from "../../../src/components/TransferSubjectListsModal";
import { WaniKaniItemType } from "../../../src/types/wanikani";
import SubjectListStudyMenu from "../../../src/components/SubjectListStudyMenu";
import {
  fetchAllPages,
  getAllAssignmentsCached,
  getSubjects,
  Subject,
} from "../../../src/utils/api";
import {
  ALL_SUBJECTS_CACHE_KEY,
  getAllSubjects,
  saveToCache,
} from "../../../src/utils/cache";
import { fontStyles } from "../../../src/utils/fonts";
import { getJLPTLevelForSubject } from "../../../src/utils/jlptClassification";
import { pickBestImage, useRemoteSvg } from "../../../src/utils/radicalSvg";
import { getSubjectTypeColor } from "../../../src/utils/subjectColors";
import {
  deleteSubjectList,
  getSubjectLists,
  renameSubjectList,
  replaceSubjectIdsInList,
  SubjectList,
  type SubjectListTransferResult,
} from "../../../src/utils/subjectLists";
import { useAuthStore, useSettingsStore } from "../../../src/utils/store";
import {
  rankSubjectsByQuery,
  sortSubjectsByLevelAndType,
} from "../../../src/utils/subjectSearch";
import { formatLevelWithSrsStage } from "../../../src/utils/srsStageLabel";
import { useTheme } from "../../../src/utils/theme";
import {
  clearExtraStudySessionState,
  EXTRA_STUDY_SESSION_STORAGE_KEYS,
} from "../../../src/utils/extraStudySessionPersistence";
import {
  DEFAULT_SUBJECT_LIST_ITEM_SORT_MODE,
  isSubjectListItemSortMode,
  sortSubjectListItems,
  SUBJECT_LIST_ITEM_SORT_OPTIONS,
  SUBJECT_LIST_ITEM_SORT_STORAGE_KEY,
  SubjectListItemSortMode,
} from "../../../src/utils/subjectListItemSorting";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const SwiftUI = Platform.OS === "ios" ? require("@expo/ui/swift-ui") : null;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const SwiftUIModifiers = Platform.OS === "ios" ? require("@expo/ui/swift-ui/modifiers") : null;
const DEFAULT_ACTIVE_SRS_STAGES = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);
const SUBJECT_PAGE_SIZE = 250;
const HIDE_MEANINGS_STORAGE_KEY = "subject_list_hide_meanings";
const AUDIO_VOICE_STORAGE_KEY = "subject_list_audio_voice";
const AUDIO_VOICE_SECTIONS = [{
  id: "voice",
  title: "Voice for subject list audio",
  options: [
    { id: "female", label: "Female" },
    { id: "male", label: "Male" },
    { id: "random", label: "Random" },
    { id: "both", label: "Both" },
  ],
}];
const SELECTED_SUBJECT_SORT_SECTIONS = [
  {
    id: "sortMode",
    title: "Sort by",
    options: SUBJECT_LIST_ITEM_SORT_OPTIONS,
  },
];
type SubjectListEditorTab = "browse" | "selected";
type ListMenuAction = {
  text: string;
  onPress?: () => void;
  style?: "default" | "destructive" | "cancel";
  systemImage?: string;
};

function setsEqual(a: Set<number>, b: Set<number>): boolean {
  if (a.size !== b.size) return false;
  for (const value of a.values()) {
    if (!b.has(value)) return false;
  }
  return true;
}

export default function SubjectListEditorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { apiToken } = useAuthStore();
  const showVocabularyFrequency = useSettingsStore((state) => state.showVocabularyFrequency);
  const setShowVocabularyFrequency = useSettingsStore((state) => state.setShowVocabularyFrequency);
  const isScreenFocused = useIsFocused();
  const { theme } = useTheme();
  const display = useLearningDisplay();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const inlineHeaderPadding = useInlineTopRightStatusHeaderPadding(
    insets,
    windowWidth,
    windowHeight,
    insets.top > 0 ? insets.top + 8 : 60,
    16,
    16,
  );
  const listRef = useRef<FlatListInstance>(null);
  const tabScrollOffsetsRef = useRef<Record<SubjectListEditorTab, number>>({
    browse: 0,
    selected: 0,
  });
  const pendingTabScrollRestoreRef = useRef<SubjectListEditorTab | null>(null);

  const [isLoadingList, setIsLoadingList] = useState(true);
  const [list, setList] = useState<SubjectList | null>(null);
  const [listName, setListName] = useState("");
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<Set<number>>(
    new Set()
  );
  const [actionSubjectIds, setActionSubjectIds] = useState<Set<number>>(new Set());
  const [transferSubjectIds, setTransferSubjectIds] = useState<number[]>([]);
  const [initialName, setInitialName] = useState("");
  const [initialSubjectIds, setInitialSubjectIds] = useState<Set<number>>(
    new Set()
  );
  const [isSaving, setIsSaving] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<SubjectListEditorTab>("browse");
  const [browseSubjectLimit, setBrowseSubjectLimit] = useState(SUBJECT_PAGE_SIZE);
  const [selectedSubjectLimit, setSelectedSubjectLimit] = useState(SUBJECT_PAGE_SIZE);
  const [showFilters, setShowFilters] = useState(false);
  const [showSelectedSortModal, setShowSelectedSortModal] = useState(false);
  const [hideMeanings, setHideMeanings] = useState<boolean | null>(null);
  const [listAudioVoice, setListAudioVoice] = useState<PronunciationAudioVoicePreference | null>(null);
  const [showAudioVoiceModal, setShowAudioVoiceModal] = useState(false);
  const [fallbackMenu, setFallbackMenu] = useState<"list" | "selection" | null>(null);
  const audio = useSubjectListAudio(isScreenFocused && listAudioVoice !== null);
  const audioVoiceValues = useMemo(() => ({ voice: listAudioVoice }), [listAudioVoice]);
  const [selectedSubjectSortMode, setSelectedSubjectSortMode] =
    useState<SubjectListItemSortMode>(DEFAULT_SUBJECT_LIST_ITEM_SORT_MODE);
  const [filters, setFilters] = useState<SearchFilters>(() => {
    const defaults = createDefaultSearchFilters();
    defaults.srsStages = new Set(DEFAULT_ACTIVE_SRS_STAGES);
    return defaults;
  });
  const [isRenameModalVisible, setIsRenameModalVisible] = useState(false);
  const [isTransferModalVisible, setIsTransferModalVisible] = useState(false);
  const [pendingListName, setPendingListName] = useState("");
  const [isRenaming, setIsRenaming] = useState(false);

  const [allSubjects, setAllSubjects] = useState<Subject[] | null>(null);
  const radicalMatches = useMemo(
    () => findRadicalMatches(allSubjects ?? [], searchQuery),
    [allSubjects, searchQuery],
  );
  const [subjectSrsStageMap, setSubjectSrsStageMap] = useState<
    Map<number, number>
  >(new Map());
  const [isLoadingSubjects, setIsLoadingSubjects] = useState(false);
  const [isCacheMissing, setIsCacheMissing] = useState(false);
  const [isRebuildingCache, setIsRebuildingCache] = useState(false);
  const [cacheRebuildProgress, setCacheRebuildProgress] = useState(0);

  const updateSearchQuery = (query: string) => {
    setSearchQuery(query);
    setBrowseSubjectLimit(SUBJECT_PAGE_SIZE);
    setSelectedSubjectLimit(SUBJECT_PAGE_SIZE);
  };

  const updateFilters = useCallback((nextFilters: React.SetStateAction<SearchFilters>) => {
    setFilters(nextFilters);
    setBrowseSubjectLimit(SUBJECT_PAGE_SIZE);
    setSelectedSubjectLimit(SUBJECT_PAGE_SIZE);
  }, []);

  useEffect(() => {
    let isMounted = true;
    AsyncStorage.getItem(HIDE_MEANINGS_STORAGE_KEY)
      .then((stored) => {
        if (isMounted) {
          setHideMeanings(stored === "true");
        }
      })
      .catch((error) => {
        console.warn("Failed to load subject list meaning visibility:", error);
        if (isMounted) setHideMeanings(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const toggleMeaningVisibility = () => {
    const next = !hideMeanings;
    setHideMeanings(next);
    AsyncStorage.setItem(HIDE_MEANINGS_STORAGE_KEY, String(next)).catch((error) => {
      console.warn("Failed to save subject list meaning visibility:", error);
    });
  };

  useEffect(() => {
    let isMounted = true;
    AsyncStorage.getItem(AUDIO_VOICE_STORAGE_KEY)
      .then((stored) => {
        if (isMounted) setListAudioVoice(
          stored === "male" || stored === "random" || stored === "both" ? stored : "female",
        );
      })
      .catch((error) => {
        console.warn("Failed to load subject list audio preference:", error);
        if (isMounted) setListAudioVoice("female");
      });
    return () => { isMounted = false; };
  }, []);

  useEffect(() => {
    let isMounted = true;

    AsyncStorage.getItem(SUBJECT_LIST_ITEM_SORT_STORAGE_KEY)
      .then((storedMode) => {
        if (!isMounted || !isSubjectListItemSortMode(storedMode)) {
          return;
        }
        setSelectedSubjectSortMode(storedMode);
      })
      .catch((error) => {
        console.warn("Failed to load subject list sort preference:", error);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const updateSelectedSubjectSortMode = useCallback(
    (nextMode: SubjectListItemSortMode) => {
      setSelectedSubjectSortMode(nextMode);
      setSelectedSubjectLimit(SUBJECT_PAGE_SIZE);
      AsyncStorage.setItem(SUBJECT_LIST_ITEM_SORT_STORAGE_KEY, nextMode).catch(
        (error) => {
          console.warn("Failed to save subject list sort preference:", error);
        }
      );
    },
    []
  );

  const loadList = useCallback(async () => {
    if (!id) return;
    setIsLoadingList(true);
    setBrowseSubjectLimit(SUBJECT_PAGE_SIZE);
    setSelectedSubjectLimit(SUBJECT_PAGE_SIZE);
    try {
      const lists = await getSubjectLists();
      const found = lists.find((entry) => entry.id === id);
      if (!found) {
        Alert.alert("List not found", "This list may have been deleted.", [
          {
            text: "OK",
            onPress: () => router.back(),
          },
        ]);
        return;
      }
      setList(found);
      setListName(found.name);
      setInitialName(found.name);
      const subjectIdSet = new Set(found.subjectIds);
      setSelectedSubjectIds(subjectIdSet);
      setInitialSubjectIds(subjectIdSet);
      setActionSubjectIds(new Set());
    } catch (error) {
      console.error("Failed to load subject list:", error);
      Alert.alert("Error", "Failed to load this list.", [
        { text: "OK", onPress: () => router.back() },
      ]);
    } finally {
      setIsLoadingList(false);
    }
  }, [id, router]);

  const loadSubjectSrsStages = useCallback(async () => {
    if (!apiToken) return;
    try {
      const assignments = await getAllAssignmentsCached(apiToken);
      const stageMap = new Map<number, number>();
      assignments.data.forEach((assignment) => {
        stageMap.set(
          assignment.data.subject_id,
          assignment.data.srs_stage ?? 0
        );
      });
      setSubjectSrsStageMap(stageMap);
    } catch (error) {
      console.warn("Failed to load SRS stages for list editor:", error);
      setSubjectSrsStageMap(new Map());
    }
  }, [apiToken]);

  const loadAllSubjects = useCallback(async () => {
    if (!apiToken) return;
    setIsLoadingSubjects(true);
    setIsCacheMissing(false);
    try {
      const subjects = await getAllSubjects();
      if (!subjects || subjects.length === 0) {
        setIsCacheMissing(true);
        setAllSubjects([]);
      } else {
        setAllSubjects(sortSubjectsByLevelAndType(subjects));
      }
    } catch (error) {
      console.error("Failed to load subjects in list editor:", error);
      setIsCacheMissing(true);
      setAllSubjects([]);
    } finally {
      setIsLoadingSubjects(false);
    }
  }, [apiToken]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    loadAllSubjects();
    loadSubjectSrsStages();
  }, [loadAllSubjects, loadSubjectSrsStages]);

  const rebuildCache = useCallback(async () => {
    if (!apiToken) return;

    setIsRebuildingCache(true);
    setCacheRebuildProgress(0);
    try {
      setCacheRebuildProgress(10);
      const response = await getSubjects(
        apiToken,
        {},
        { skipCollectionCache: true }
      );
      setCacheRebuildProgress(30);
      const allSubjectsData = await fetchAllPages(response, apiToken);
      setCacheRebuildProgress(80);

      await saveToCache(
        ALL_SUBJECTS_CACHE_KEY,
        allSubjectsData.data,
        allSubjectsData.data_updated_at
      );

      setCacheRebuildProgress(95);
      setAllSubjects(sortSubjectsByLevelAndType(allSubjectsData.data));
      setIsCacheMissing(false);
      setCacheRebuildProgress(100);
    } catch (error) {
      console.error("Failed to rebuild cache for list editor:", error);
      Alert.alert("Error", "Failed to download subject data. Please try again.");
    } finally {
      setTimeout(() => {
        setIsRebuildingCache(false);
        setCacheRebuildProgress(0);
      }, 400);
    }
  }, [apiToken]);

  useEffect(() => {
    if (showVocabularyFrequency) return;
    setFilters((previous) => previous.maxFrequencyRank === null
      ? previous
      : { ...previous, maxFrequencyRank: null });
  }, [showVocabularyFrequency]);

  const hasActiveFrequencyFilter = showVocabularyFrequency && filters.maxFrequencyRank !== null;
  const subjectsMatchingNonFrequencyFilters = useMemo(() => {
    const filteredByFacets = (allSubjects ?? [])
      .filter((subject) => matchesVocabularyTypes(subject, filters.vocabularyTypes))
      .filter((subject) =>
        hasActiveFrequencyFilter
          ? subject.object === "vocabulary" || subject.object === "kana_vocabulary"
          : filters.types.has(subject.object as WaniKaniItemType)
      )
      .filter(
        (subject) =>
          subject.data.level >= filters.minLevel &&
          subject.data.level <= filters.maxLevel
      )
      .filter((subject) =>
        filters.srsStages.has(subjectSrsStageMap.get(subject.id) ?? 0)
      )
      .filter((subject) => {
        if (filters.jlptLevels.size === 0) return true;
        const jlptLevel = getJLPTLevelForSubject(subject);
        return jlptLevel !== null && filters.jlptLevels.has(jlptLevel);
      });

    const query = searchQuery.trim();
    return query
      ? rankSubjectsByQuery(filteredByFacets, query, { radicalMatches }).map(({ subject }) => subject)
      : sortSubjectsByLevelAndType(filteredByFacets);
  }, [allSubjects, filters, hasActiveFrequencyFilter, searchQuery, radicalMatches, subjectSrsStageMap]);

  const frequencyCandidates = useMemo(
    () => hasActiveFrequencyFilter ? subjectsMatchingNonFrequencyFilters : [],
    [hasActiveFrequencyFilter, subjectsMatchingNonFrequencyFilters],
  );
  const {
    ranks: frequencyRanks,
    isScanningCache: isScanningFrequencyCache,
    progress: frequencyProgress,
    dataReady: frequencyDataReady,
    canUseResults: canUseFrequencyResults,
    resolvedCount: resolvedFrequencyCount,
    needsApproval: needsFrequencyLookupApproval,
    unresolvedCount: unresolvedFrequencyCount,
    lookupError: frequencyLookupError,
    approveLookup: approveFrequencyLookup,
    retryLookup: retryFrequencyLookup,
    resetLookupState: resetFrequencyLookupState,
  } = useVocabularyFrequencyRanks({
    subjects: frequencyCandidates,
    enabled: isScreenFocused && activeTab === "browse" && hasActiveFrequencyFilter,
  });

  // Keep bulk selection in sync with the current rank before limiting visible rows.
  const matchingBrowseSubjects = useMemo(() =>
    hasActiveFrequencyFilter
      ? isScanningFrequencyCache || !canUseFrequencyResults
        ? []
        : subjectsMatchingNonFrequencyFilters.filter((subject) =>
            frequencyRanks.has(subject.id) &&
            matchesMaximumFrequencyRank(frequencyRanks.get(subject.id), filters.maxFrequencyRank),
          )
      : subjectsMatchingNonFrequencyFilters,
  [
    canUseFrequencyResults, filters.maxFrequencyRank, frequencyRanks,
    hasActiveFrequencyFilter, isScanningFrequencyCache, subjectsMatchingNonFrequencyFilters,
  ]);
  const matchingSubjectIds = useMemo(
    () => matchingBrowseSubjects.map((subject) => subject.id),
    [matchingBrowseSubjects],
  );
  const filteredSubjects = useMemo(
    () => matchingBrowseSubjects.slice(0, browseSubjectLimit),
    [matchingBrowseSubjects, browseSubjectLimit],
  );

  const clearFrequencyFilter = () => {
    resetFrequencyLookupState();
    updateFilters((previous) => ({ ...previous, maxFrequencyRank: null }));
  };
  const hasUnsavedChanges = useMemo(() => {
    const normalizedName = listName.trim();
    const effectiveName = normalizedName.length > 0 ? normalizedName : "Untitled List";
    if (effectiveName !== initialName) {
      return true;
    }
    return !setsEqual(selectedSubjectIds, initialSubjectIds);
  }, [initialName, initialSubjectIds, listName, selectedSubjectIds]);

  const toggleSubjectSelection = (subject: Subject) => {
    Keyboard.dismiss();
    setSelectedSubjectIds((prev) => {
      const next = new Set(prev);
      if (next.has(subject.id)) {
        next.delete(subject.id);
      } else {
        next.add(subject.id);
      }
      return next;
    });
  };

  const handleSubjectTilePress = (subject: Subject) => {
    router.push(`/subject/${subject.id}`);
  };

  const clearSelection = () => {
    setSelectedSubjectIds(new Set());
  };

  // Action selection must never change list membership until Remove is pressed.
  const selectedActionSubjectIds = useMemo(
    () => Array.from(selectedSubjectIds).filter((subjectId) => actionSubjectIds.has(subjectId)),
    [selectedSubjectIds, actionSubjectIds],
  );

  useEffect(() => {
    setActionSubjectIds((previous) => {
      const next = new Set(Array.from(previous).filter((subjectId) => selectedSubjectIds.has(subjectId)));
      return setsEqual(previous, next) ? previous : next;
    });
  }, [selectedSubjectIds]);

  const toggleActionSubject = (subjectId: number) => {
    Keyboard.dismiss();
    setActionSubjectIds((previous) => {
      const next = new Set(previous);
      if (next.has(subjectId)) next.delete(subjectId);
      else next.add(subjectId);
      return next;
    });
  };

  const removeSelectedSubjects = () => {
    setSelectedSubjectIds((previous) => new Set(
      Array.from(previous).filter((subjectId) => !actionSubjectIds.has(subjectId)),
    ));
    setActionSubjectIds(new Set());
  };

  const switchTab = useCallback(
    (nextTab: SubjectListEditorTab) => {
      if (nextTab === activeTab) {
        return;
      }
      pendingTabScrollRestoreRef.current = nextTab;
      setActiveTab(nextTab);
    },
    [activeTab]
  );

  const selectedSubjectOrderIndex = useMemo(() => {
    const orderIndex = new Map<number, number>();
    Array.from(selectedSubjectIds.values()).forEach((subjectId, index) => {
      orderIndex.set(subjectId, index);
    });
    return orderIndex;
  }, [selectedSubjectIds]);

  const selectedSortValues = useMemo(
    () => ({ sortMode: selectedSubjectSortMode }),
    [selectedSubjectSortMode]
  );

  const selectedFilterValues = useMemo(
    () => ({ vocabularyTypes: filters.vocabularyTypes }),
    [filters.vocabularyTypes],
  );

  const matchingListSubjects = useMemo(() => {
    if (!allSubjects) {
      return [];
    }

    const onlySelected = allSubjects.filter((subject) =>
      selectedSubjectIds.has(subject.id) &&
      matchesVocabularyTypes(subject, filters.vocabularyTypes)
    );
    const query = searchQuery.trim();

    const matchingSubjects = query
      ? rankSubjectsByQuery(onlySelected, query, { radicalMatches }).map(({ subject }) => subject)
      : onlySelected;

    const ranked = sortSubjectListItems(
      matchingSubjects,
      selectedSubjectSortMode,
      selectedSubjectOrderIndex,
      subjectSrsStageMap
    );

    return ranked;
  }, [
    allSubjects,
    searchQuery,
    radicalMatches,
    selectedSubjectIds,
    selectedSubjectOrderIndex,
    selectedSubjectSortMode,
    filters.vocabularyTypes,
    subjectSrsStageMap,
  ]);

  const selectedSubjects = useMemo(
    () => matchingListSubjects.slice(0, selectedSubjectLimit),
    [matchingListSubjects, selectedSubjectLimit],
  );
  const allMatchingActionSelected = matchingListSubjects.length > 0 &&
    matchingListSubjects.every((subject) => actionSubjectIds.has(subject.id));
  const hasListFilters = searchQuery.trim().length > 0 || filters.vocabularyTypes.length > 0;

  const toggleSelectAllListSubjects = () => {
    setActionSubjectIds((previous) => {
      const next = new Set(previous);
      matchingListSubjects.forEach((subject) => {
        if (allMatchingActionSelected) next.delete(subject.id);
        else next.add(subject.id);
      });
      return next;
    });
  };

  const selectedKanjiIds = useMemo(
    () =>
      (allSubjects ?? [])
        .filter(
          (subject) =>
            selectedSubjectIds.has(subject.id) &&
            subject.object === "kanji" &&
            Boolean(subject.data.characters?.trim()) &&
            subject.data.meanings.length > 0,
        )
        .map((subject) => subject.id),
    [allSubjects, selectedSubjectIds],
  );

  const allMatchingSelected =
    matchingSubjectIds.length > 0 &&
    matchingSubjectIds.every((subjectId) => selectedSubjectIds.has(subjectId));

  const hasNonDefaultSrsSelection =
    filters.srsStages.has(0) ||
    filters.srsStages.size !== DEFAULT_ACTIVE_SRS_STAGES.size ||
    !setsEqual(filters.srsStages, DEFAULT_ACTIVE_SRS_STAGES);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    filters.minLevel > 1 ||
    filters.maxLevel < 60 ||
    filters.types.size < 4 ||
    hasNonDefaultSrsSelection ||
    filters.jlptLevels.size > 0 ||
    filters.vocabularyTypes.length > 0 ||
    hasActiveFrequencyFilter;

  const toggleSelectAllMatching = () => {
    if (matchingSubjectIds.length === 0) return;
    setSelectedSubjectIds((prev) => {
      const next = new Set(prev);
      const shouldDeselect = matchingSubjectIds.every((id) => next.has(id));
      if (shouldDeselect) {
        matchingSubjectIds.forEach((id) => next.delete(id));
      } else {
        matchingSubjectIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const handleOpenSelectedSort = () => {
    switchTab("selected");
    setShowSelectedSortModal(true);
  };

  const handleListScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      tabScrollOffsetsRef.current[activeTab] = event.nativeEvent.contentOffset.y;
    },
    [activeTab]
  );

  const activeTabItemCount =
    activeTab === "browse" ? filteredSubjects.length : selectedSubjects.length;
  const activeTabMatchCount =
    activeTab === "browse" ? matchingBrowseSubjects.length : matchingListSubjects.length;
  const hasMoreSubjects = activeTabItemCount < activeTabMatchCount;
  const loadMoreSubjects = () => {
    if (activeTab === "browse") {
      setBrowseSubjectLimit((previous) => previous + SUBJECT_PAGE_SIZE);
    } else {
      setSelectedSubjectLimit((previous) => previous + SUBJECT_PAGE_SIZE);
    }
  };

  useLayoutEffect(() => {
    if (pendingTabScrollRestoreRef.current !== activeTab) {
      return;
    }

    pendingTabScrollRestoreRef.current = null;
    const offset = tabScrollOffsetsRef.current[activeTab] ?? 0;
    requestAnimationFrame(() => {
      listRef.current?.scrollToOffset({ offset, animated: false });
    });
  }, [activeTab, activeTabItemCount]);

  const getItemTypeColor = (itemType: string) => {
    return getSubjectTypeColor(itemType as any);
  };

  const SubjectRadicalCharacter = ({ item, meaningHidden = hideMeanings }: { item: Subject; meaningHidden?: boolean | null }) => {
    const bestImg = pickBestImage(item.data.character_images || undefined);
    const svgUrl = bestImg?.type === "svg" ? bestImg.url : null;
    const svgXml = useRemoteSvg(svgUrl, "#ffffff");
    const [processedImageUrl, setProcessedImageUrl] = useState<string | null>(
      null
    );

    useEffect(() => {
      if (bestImg?.type === "png") {
        setProcessedImageUrl(bestImg.url.replace(/^@/, ""));
      } else if ((item.data as any).image_url) {
        setProcessedImageUrl(String((item.data as any).image_url).replace(/^@/, ""));
      } else {
        setProcessedImageUrl(null);
      }
    }, [bestImg, item.data]);

    if (item.data.characters && item.data.characters.trim()) {
      return (
        <Text style={[styles.itemCharacter, fontStyles.japaneseText]}>
          {item.data.characters}
        </Text>
      );
    }
    if (svgXml) {
      return <SvgXml xml={svgXml} width={24} height={24} />;
    }
    if (processedImageUrl) {
      return (
        <Image
          source={{ uri: processedImageUrl }}
          style={{ width: 24, height: 24 }}
          resizeMode="contain"
        />
      );
    }
    return (
      <Text style={[styles.itemCharacter, fontStyles.japaneseText]}>
        {meaningHidden ? "?" : display.meaning(item, item.data.meanings[0].meaning)}
      </Text>
    );
  };

  const handleSave = async (): Promise<boolean> => {
    if (!list || !id) return false;
    setIsSaving(true);
    try {
      const trimmedName = listName.trim();
      const targetName = trimmedName.length > 0 ? trimmedName : "Untitled List";
      const targetSubjectIds = Array.from(selectedSubjectIds.values());
      let savedList = list;

      // These operations both persist the full local payload, so keep them
      // ordered when a user changes the name and membership together.
      if (targetName !== initialName) {
        const renamed = await renameSubjectList(list.id, targetName);
        if (!renamed) {
          throw new Error("Subject list is no longer available.");
        }
        savedList = renamed;
      }

      if (!setsEqual(selectedSubjectIds, initialSubjectIds)) {
        const updated = await replaceSubjectIdsInList(list.id, targetSubjectIds);
        if (!updated) {
          throw new Error("Subject list is no longer available.");
        }
        savedList = updated;
      }

      setInitialName(savedList.name);
      setInitialSubjectIds(new Set(savedList.subjectIds));
      setList(savedList);
      setListName(savedList.name);
      setSelectedSubjectIds(new Set(savedList.subjectIds));
      return true;
    } catch (error) {
      console.error("Failed to save list:", error);
      Alert.alert("Error", "Failed to save list changes.");
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const prepareListForStudy = async (): Promise<boolean> => {
    if (!hasUnsavedChanges) {
      return true;
    }
    return handleSave();
  };

  const handleOpenTransfer = async (subjectIds: number[]) => {
    const targets = subjectIds.filter((subjectId) => selectedSubjectIds.has(subjectId));
    if (!list || targets.length === 0) {
      return;
    }

    if (!(await prepareListForStudy())) {
      return;
    }

    setTransferSubjectIds(targets);
    setIsTransferModalVisible(true);
  };

  const handleTransferred = (result: SubjectListTransferResult) => {
    const nextSource = result.sourceList;
    const transferredCount = result.transferredSubjectIds.length;

    setList(nextSource);
    setListName(nextSource.name);
    setInitialName(nextSource.name);
    setSelectedSubjectIds(new Set(nextSource.subjectIds));
    setInitialSubjectIds(new Set(nextSource.subjectIds));
    setActionSubjectIds(new Set());

    if (transferredCount === 0) {
      Alert.alert(
        "Nothing Transferred",
        "Those subjects are no longer available in the source list."
      );
      return;
    }

    const subjectLabel = transferredCount === 1 ? "subject" : "subjects";
    if (result.mode === "move") {
      Alert.alert(
        "Subjects Moved",
        `${transferredCount} ${subjectLabel} moved to "${result.destinationList.name}".`
      );
      return;
    }

    Alert.alert(
      "Subjects Copied",
      `${transferredCount} ${subjectLabel} are now in "${result.destinationList.name}".`
    );
  };

  const startCustomReview = async (
    reviewMode: "standard" | "flashcard",
    subjectIds = Array.from(selectedSubjectIds),
  ) => {
    if (subjectIds.length === 0 || !(await prepareListForStudy())) {
      return;
    }

    await clearExtraStudySessionState(
      EXTRA_STUDY_SESSION_STORAGE_KEYS.CUSTOM_REVIEW,
    );
    router.push({
      pathname: "/custom-review",
      params: {
        subjectIds: subjectIds.join(","),
        reviewMode,
      },
    });
  };

  const startKanjiMatch = async () => {
    if (!list) {
      return;
    }
    if (selectedKanjiIds.length < 2) {
      Alert.alert(
        "Select More Kanji",
        "Choose at least two kanji to start a matching review.",
      );
      return;
    }
    if (!(await prepareListForStudy())) {
      return;
    }

    await clearExtraStudySessionState(
      EXTRA_STUDY_SESSION_STORAGE_KEYS.CUSTOM_KANJI_MATCH,
    );

    const config = {
      matchMode: "custom",
      selectedSubjectIds: selectedKanjiIds,
      selectedListIds: [list.id],
      numberOfQuestions: Math.ceil(selectedKanjiIds.length / 4),
      srsGroups: {
        apprentice: true,
        guru: true,
        master: true,
        enlightened: true,
        burned: true,
      },
      useCustomLevelRange: false,
      minLevel: 1,
      maxLevel: 60,
      onlyLearnedSimilarKanji: true,
      kanjiPerQuestion: 4,
      similarKanjiSource: "niai",
    };

    try {
      const sessionId = `custom_kanji_match_${Date.now()}`;
      await AsyncStorage.setItem(
        `similar_kanji_config_${sessionId}`,
        JSON.stringify(config),
      );
      router.push({
        pathname: "/similar-kanji-session" as any,
        params: { sessionId, matchMode: "custom" },
      });
    } catch (error) {
      console.error("Failed to save custom kanji match config:", error);
      router.push({
        pathname: "/similar-kanji-session" as any,
        params: {
          matchMode: "custom",
          subjectIds: selectedKanjiIds.join(","),
          kanjiPerQuestion: "4",
        },
      });
    }
  };

  const startCustomLessons = async () => {
    if (selectedSubjectIds.size === 0 || !(await prepareListForStudy())) {
      return;
    }

    router.push({
      pathname: "/custom-lesson",
      params: {
        subjectIds: Array.from(selectedSubjectIds.values()).join(","),
      },
    });
  };

  const openListStudyConfig = async (
    pathname:
      | "/test-config"
      | "/similar-kanji-config"
      | "/writing-practice-config",
  ) => {
    if (!list) {
      return;
    }
    if (!(await prepareListForStudy())) {
      return;
    }

    router.push({
      pathname: pathname as any,
      params: { selectedListIds: list.id },
    });
  };

  const handleDelete = () => {
    if (!list) return;
    Alert.alert(
      "Delete List",
      `Delete "${list.name}"? This won't delete any subjects.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            const deleted = await deleteSubjectList(list.id);
            if (deleted) {
              router.back();
            }
          },
        },
      ]
    );
  };

  const handleStartRename = () => {
    setPendingListName(listName);
    setIsRenameModalVisible(true);
  };

  const handleApplyRename = async () => {
    if (!list) return;

    const trimmed = pendingListName.trim();
    const targetName = trimmed.length > 0 ? trimmed : "Untitled List";

    if (targetName === listName) {
      setIsRenameModalVisible(false);
      return;
    }

    setIsRenaming(true);
    try {
      const renamed = await renameSubjectList(list.id, targetName);
      if (!renamed) {
        Alert.alert("Error", "Could not rename this list.");
        return;
      }

      setListName(targetName);
      setInitialName(targetName);
      setList((prev) => (prev ? { ...prev, name: targetName } : prev));
      setIsRenameModalVisible(false);
    } catch (error) {
      console.error("Failed to rename list:", error);
      Alert.alert("Error", "Failed to rename this list.");
    } finally {
      setIsRenaming(false);
    }
  };

  const getHeaderMenuActions = () => {
    const actions: ListMenuAction[] = [
      { text: hideMeanings ? "Show Meanings" : "Hide Meanings", onPress: toggleMeaningVisibility },
      { text: "List Audio Voice", onPress: () => setShowAudioVoiceModal(true) },
      { text: "Sort Items", onPress: handleOpenSelectedSort },
      { text: "Rename", onPress: handleStartRename },
    ];

    if (selectedSubjectIds.size > 0) {
      actions.push({
        text: "Remove All From List",
        style: "destructive",
        onPress: clearSelection,
      });
    }

    actions.push(
      { text: "Delete", style: "destructive", onPress: handleDelete },
      { text: "Cancel", style: "cancel" }
    );

    return actions;
  };

  const selectionActionsDisabled = selectedActionSubjectIds.length === 0 || isSaving;
  const selectionMenuActions: ListMenuAction[] = [
    { text: "Remove Selected", systemImage: "minus.circle", style: "destructive", onPress: removeSelectedSubjects },
    { text: "Transfer Selected", systemImage: "arrow.left.arrow.right", onPress: () => void handleOpenTransfer(selectedActionSubjectIds) },
    { text: "Review Selected", systemImage: "checkmark.circle", onPress: () => void startCustomReview("standard", selectedActionSubjectIds) },
    { text: "Flashcard Selected", systemImage: "rectangle.on.rectangle", onPress: () => void startCustomReview("flashcard", selectedActionSubjectIds) },
  ];

  const renderSelectionMenu = () => {
    const trigger = (
      <GlassButton
        iconName="ellipsis-horizontal"
        iconColor={selectionActionsDisabled ? theme.textSecondary : theme.textColor}
        style={styles.headerIconButton}
        variant={theme.isDark ? "colored" : "light"}
      />
    );
    if (selectionActionsDisabled) {
      return (
        <View
          accessibilityRole="button"
          accessibilityLabel="Selected item actions"
          accessibilityState={{ disabled: true }}
          style={{ opacity: 0.45 }}
        >
          {trigger}
        </View>
      );
    }
    if (Platform.OS === "ios" && SwiftUI) {
      return (
        <SwiftUI.Host matchContents style={styles.headerIconButton}>
          <SwiftUI.Menu modifiers={[SwiftUIModifiers.buttonStyle("plain")]} label={
            <SwiftUI.RNHostView matchContents>
              <View accessibilityLabel="Selected item actions" accessibilityRole="button">
                {trigger}
              </View>
            </SwiftUI.RNHostView>
          }>
            {selectionMenuActions.map((action) => (
              <SwiftUI.Button
                key={action.text}
                label={action.text}
                systemImage={action.systemImage}
                role={action.style === "destructive" ? "destructive" : undefined}
                onPress={() => { if (!selectionActionsDisabled) action.onPress?.(); }}
              />
            ))}
          </SwiftUI.Menu>
        </SwiftUI.Host>
      );
    }
    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Selected item actions"
        accessibilityState={{ disabled: false }}
        onPress={() => setFallbackMenu("selection")}
      >
        {trigger}
      </TouchableOpacity>
    );
  };

  const handleBack = () => {
    if (!hasUnsavedChanges) {
      router.back();
      return;
    }
    Alert.alert("Discard changes?", "You have unsaved changes in this list.", [
      { text: "Keep Editing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: () => router.back() },
    ]);
  };

  const renderAudioButton = (item: Subject) => {
    if ((item.object !== "vocabulary" && item.object !== "kana_vocabulary") ||
        !hasPronunciationAudio(item.data.pronunciation_audios)) return null;
    const isActive = audio.activeSubjectId === item.id;
    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`${isActive ? "Stop" : "Play"} pronunciation for ${item.data.characters?.trim() || `${item.object} ${item.id}`}`}
        accessibilityState={{ busy: isActive && audio.loading }}
        style={styles.audioButton}
        onPress={(event) => {
          event.stopPropagation();
          void audio.play(item, listAudioVoice ?? "female");
        }}
      >
        {isActive && audio.loading ? (
          <ActivityIndicator size="small" color={theme.primary} />
        ) : (
          <Ionicons name={isActive ? "stop-circle-outline" : "volume-medium-outline"} size={22} color={theme.primary} />
        )}
      </TouchableOpacity>
    );
  };

  const renderBrowseSubjectItem = ({ item }: { item: Subject }) => {
    const isSelected = selectedSubjectIds.has(item.id);
    const typeColor = getItemTypeColor(item.object);
    const srsStage = subjectSrsStageMap.get(item.id) ?? 0;
    const jlptLevel = getJLPTLevelForSubject(item);
    return (
      <View
        style={[
          styles.itemContainer,
          { backgroundColor: theme.cardBackground },
          isSelected && {
            borderColor: `${typeColor}cc`,
            borderWidth: 1.5,
            backgroundColor: `${typeColor}14`,
          },
        ]}
      >
        <TouchableOpacity
          style={styles.subjectSelection}
          accessible={false}
          onPress={() => toggleSubjectSelection(item)}
          activeOpacity={0.75}
        >
          <TouchableOpacity
            style={[
              styles.itemBox,
              { backgroundColor: typeColor },
              (item.object === "vocabulary" ||
                item.object === "kana_vocabulary") &&
                item.data.characters &&
                item.data.characters.length > 1 && {
                  width: 48 + (item.data.characters.length - 2) * 24 + 16,
                },
            ]}
            onPress={(event) => {
              event.stopPropagation();
              handleSubjectTilePress(item);
            }}
            activeOpacity={0.8}
          >
            {item.object === "radical" ? (
              <SubjectRadicalCharacter item={item} />
            ) : (
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.itemCharacter, fontStyles.japaneseText]}>
                {item.data.characters || (hideMeanings ? "?" : display.meaning(item, item.data.meanings[0].meaning))}
              </Text>
            )}
          </TouchableOpacity>
          <View style={styles.itemDetails}>
            <Text style={[styles.itemMeaning, { color: theme.textColor }, radicalMatches.has(item.id) && { paddingRight: 26 }]}>
              {hideMeanings ? " " : display.meaning(item, item.data.meanings[0].meaning)}
            </Text>
            <RadicalMatch match={radicalMatches.get(item.id)} />
            <View style={styles.itemMetadata}>
              <Text style={[styles.itemType, { color: theme.textSecondary }]}>
                {item.object}
              </Text>
              {jlptLevel && (
                <Text style={[styles.itemType, { color: theme.textSecondary }]}>
                  {jlptLevel}
                </Text>
              )}
              <Text style={[styles.itemLevel, { color: theme.textLight }]}>
                {formatLevelWithSrsStage(item.data.level, srsStage)}
              </Text>
            </View>
          </View>
        </TouchableOpacity>
        {renderAudioButton(item)}
        <TouchableOpacity
          style={styles.checkboxButton}
          accessibilityRole="checkbox"
          accessibilityLabel={`Include ${hideMeanings ? item.data.characters?.trim() || `${item.object} ${item.id}` : display.meaning(item, item.data.meanings[0].meaning)} in this list`}
          accessibilityState={{ checked: isSelected }}
          onPress={() => toggleSubjectSelection(item)}
        >
          <Ionicons name={isSelected ? "checkbox" : "square-outline"} size={22} color={isSelected ? typeColor : theme.textSecondary} />
        </TouchableOpacity>
      </View>
    );
  };

  const renderSelectedSubjectItem = ({ item }: { item: Subject }) => {
    const isActionSelected = actionSubjectIds.has(item.id);
    const meaningHidden = hideMeanings && !isActionSelected;
    const typeColor = getItemTypeColor(item.object);
    const srsStage = subjectSrsStageMap.get(item.id) ?? 0;
    const jlptLevel = getJLPTLevelForSubject(item);
    return (
      <View
        style={[
          styles.selectedItemContainer,
          {
            backgroundColor: isActionSelected ? `${theme.primary}10` : theme.cardBackground,
            borderColor: isActionSelected ? theme.primary : `${typeColor}55`,
          },
        ]}
      >
        <TouchableOpacity
          style={styles.subjectSelection}
          accessible={false}
          disabled={isSaving}
          onPress={() => toggleActionSubject(item.id)}
          activeOpacity={0.8}
        >
          <TouchableOpacity
            style={[
              styles.itemBox,
              { backgroundColor: typeColor },
              (item.object === "vocabulary" ||
                item.object === "kana_vocabulary") &&
                item.data.characters &&
                item.data.characters.length > 1 && {
                  width: 48 + (item.data.characters.length - 2) * 24 + 16,
                },
            ]}
            onPress={(event) => {
              event.stopPropagation();
              handleSubjectTilePress(item);
            }}
            activeOpacity={0.8}
          >
            {item.object === "radical" ? (
              <SubjectRadicalCharacter item={item} meaningHidden={meaningHidden} />
            ) : (
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.itemCharacter, fontStyles.japaneseText]}>
                {item.data.characters || (meaningHidden ? "?" : display.meaning(item, item.data.meanings[0].meaning))}
              </Text>
            )}
          </TouchableOpacity>
          <View style={styles.itemDetails}>
            <Text style={[styles.itemMeaning, { color: theme.textColor }, radicalMatches.has(item.id) && { paddingRight: 26 }]}>
              {meaningHidden ? " " : display.meaning(item, item.data.meanings[0].meaning)}
            </Text>
            <RadicalMatch match={radicalMatches.get(item.id)} />
            <View style={styles.itemMetadata}>
              <Text style={[styles.itemType, { color: theme.textSecondary }]}>
                {item.object}
              </Text>
              {jlptLevel && (
                <Text style={[styles.itemType, { color: theme.textSecondary }]}>
                  {jlptLevel}
                </Text>
              )}
              <Text style={[styles.itemLevel, { color: theme.textLight }]}>
                {formatLevelWithSrsStage(item.data.level, srsStage)}
              </Text>
            </View>
          </View>
        </TouchableOpacity>
        {renderAudioButton(item)}
        <TouchableOpacity
          style={styles.checkboxButton}
          accessibilityRole="checkbox"
          accessibilityLabel={`Select ${meaningHidden ? item.data.characters?.trim() || `${item.object} ${item.id}` : display.meaning(item, item.data.meanings[0].meaning)} for list actions`}
          accessibilityState={{ checked: isActionSelected, disabled: isSaving }}
          disabled={isSaving}
          onPress={() => toggleActionSubject(item.id)}
        >
          <Ionicons name={isActionSelected ? "checkbox" : "square-outline"} size={24} color={isActionSelected ? theme.primary : theme.textSecondary} />
        </TouchableOpacity>
      </View>
    );
  };

  if (isLoadingList || !list || hideMeanings === null || listAudioVoice === null) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: theme.backgroundColor }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={[styles.loadingText, { color: theme.textSecondary }]}>
          Loading list...
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundColor }]}>
        <View
          style={[
            styles.header,
            {
              paddingLeft: 16 + insets.left,
              ...inlineHeaderPadding,
            },
          ]}
        >
          <GlassButton
            iconName="arrow-back"
            onPress={handleBack}
            iconColor={theme.textColor}
            style={styles.headerIconButton}
            variant={theme.isDark ? "colored" : "light"}
          />
          <View style={styles.headerTitleContainer}>
            <Text
              style={[styles.headerTitle, { color: theme.textColor }]}
              numberOfLines={1}
            >
              {listName.trim() || "Untitled List"}
            </Text>
            <Text style={[styles.headerSubtitle, { color: theme.textSecondary }]}>
              {selectedSubjectIds.size} item
              {selectedSubjectIds.size === 1 ? "" : "s"} in list
            </Text>
          </View>
          <View style={styles.headerActions}>
            <SubjectListStudyMenu
              selectedItemCount={selectedSubjectIds.size}
              selectedKanjiCount={selectedKanjiIds.length}
              hasSelectedLists
              triggerStyle={styles.headerIconButton}
              onStandardReview={() => startCustomReview("standard")}
              onFlashcardReview={() => startCustomReview("flashcard")}
              onKanjiMatch={startKanjiMatch}
              onCustomLessons={startCustomLessons}
              onRandomTest={() => openListStudyConfig("/test-config")}
              onSimilarKanji={() =>
                openListStudyConfig("/similar-kanji-config")
              }
              onKanjiWriting={() =>
                openListStudyConfig("/writing-practice-config")
              }
            />
            {Platform.OS === "ios" && SwiftUI ? (
              <SwiftUI.Host matchContents style={styles.headerIconButton}>
                <SwiftUI.Menu
                  modifiers={[SwiftUIModifiers.buttonStyle("plain")]}
                  label={
                    <SwiftUI.RNHostView matchContents>
                      <GlassButton
                        iconName="ellipsis-horizontal"
                        iconColor={theme.textColor}
                        style={styles.headerIconButton}
                        variant={theme.isDark ? "colored" : "light"}
                      />
                    </SwiftUI.RNHostView>
                  }
                >
                  <SwiftUI.Button
                    label={hideMeanings ? "Show Meanings" : "Hide Meanings"}
                    systemImage={hideMeanings ? "eye" : "eye.slash"}
                    onPress={toggleMeaningVisibility}
                  />
                  <SwiftUI.Button
                    label="List Audio Voice"
                    systemImage="person.wave.2"
                    onPress={() => setShowAudioVoiceModal(true)}
                  />
                  <SwiftUI.Button
                    label="Sort Items"
                    systemImage="arrow.up.arrow.down"
                    onPress={handleOpenSelectedSort}
                  />
                  {selectedSubjectIds.size > 0 ? (
                    <SwiftUI.Button
                      label="Remove All From List"
                      systemImage="trash.slash"
                      role="destructive"
                      onPress={clearSelection}
                    />
                  ) : null}
                  <SwiftUI.Button
                    label="Rename"
                    systemImage="pencil"
                    onPress={handleStartRename}
                  />
                  <SwiftUI.Button
                    label="Delete"
                    systemImage="trash"
                    role="destructive"
                    onPress={handleDelete}
                  />
                </SwiftUI.Menu>
              </SwiftUI.Host>
            ) : (
              <GlassButton
                iconName="ellipsis-horizontal"
                onPress={() => setFallbackMenu("list")}
                iconColor={theme.textColor}
                style={styles.headerIconButton}
                variant={theme.isDark ? "colored" : "light"}
              />
            )}
          </View>
        </View>

        <View
          style={[
            styles.tabsContainer,
            {
              backgroundColor: theme.cardBackground,
              borderColor: theme.border,
              marginLeft: 16 + insets.left,
              marginRight: 16 + insets.right,
            },
          ]}
        >
          <TouchableOpacity
            style={[
              styles.tabButton,
              activeTab === "browse" && {
                backgroundColor: `${theme.primary}20`,
                borderColor: `${theme.primary}55`,
              },
            ]}
            onPress={() => switchTab("browse")}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.tabButtonText,
                { color: activeTab === "browse" ? theme.primary : theme.textSecondary },
              ]}
            >
              Browse
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.tabButton,
              activeTab === "selected" && {
                backgroundColor: `${theme.primary}20`,
                borderColor: `${theme.primary}55`,
              },
            ]}
            onPress={() => switchTab("selected")}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.tabButtonText,
                { color: activeTab === "selected" ? theme.primary : theme.textSecondary },
              ]}
            >
              In List ({selectedSubjectIds.size})
            </Text>
          </TouchableOpacity>
        </View>

        <View
          style={[
            styles.searchRow,
            {
              marginLeft: 16 + insets.left,
              marginRight: 16 + insets.right,
            },
          ]}
        >
          <View
            style={[
              styles.searchContainer,
              { backgroundColor: theme.cardBackground, borderColor: theme.border },
            ]}
          >
            <Ionicons name="search" size={18} color={theme.textSecondary} />
            <TextInput
              value={searchQuery}
              onChangeText={updateSearchQuery}
              placeholder={
                activeTab === "browse"
                  ? "Search subjects..."
                  : "Search subjects in this list..."
              }
              placeholderTextColor={theme.textSecondary}
              style={[styles.searchInput, { color: theme.textColor }]}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => updateSearchQuery("")}>
                <Ionicons
                  name="close-circle"
                  size={20}
                  color={theme.textSecondary}
                />
              </TouchableOpacity>
            )}
          </View>
          <GlassButton
            style={styles.filterButton}
            iconName="options"
            iconSize={20}
            iconColor={filters.vocabularyTypes.length > 0 || (activeTab === "browse" && hasActiveFrequencyFilter) ? theme.primary : theme.textSecondary}
            variant={theme.isDark ? "colored" : "light"}
            onPress={() => setShowFilters(true)}
            accessibilityLabel={filters.vocabularyTypes.length > 0
              ? `Filters, ${filters.vocabularyTypes.length} vocabulary types selected`
              : "Filters"}
            accessibilityHint={activeTab === "browse" && hasActiveFrequencyFilter
              ? `Maximum word frequency rank ${filters.maxFrequencyRank!.toLocaleString()}`
              : undefined}
          />
        </View>

        {activeTab === "browse" ? (
          <View
            style={[
              styles.bulkActionsRow,
              {
                marginLeft: 16 + insets.left,
                marginRight: 16 + insets.right,
              },
            ]}
          >
            <TouchableOpacity
              style={[
                styles.bulkActionButton,
                { backgroundColor: theme.cardBackground, borderColor: theme.border },
                matchingSubjectIds.length === 0 && styles.bulkActionButtonDisabled,
              ]}
              disabled={matchingSubjectIds.length === 0}
              onPress={toggleSelectAllMatching}
              accessibilityRole="button"
              accessibilityLabel={allMatchingSelected ? "Deselect matching subjects" : "Select matching subjects"}
              accessibilityState={{ disabled: matchingSubjectIds.length === 0 }}
            >
              <Ionicons
                name={
                  allMatchingSelected
                    ? "remove-circle-outline"
                    : "checkmark-done-outline"
                }
                size={18}
                color={theme.textSecondary}
              />
              <Text style={[styles.bulkActionText, { color: theme.textSecondary }]}>
                {allMatchingSelected
                  ? hasActiveFilters
                    ? "Deselect Filtered"
                    : "Deselect All"
                  : hasActiveFilters
                    ? "Select Filtered"
                    : "Select All"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              accessibilityLabel={`Transfer all ${selectedSubjectIds.size} subjects in this list`}
              accessibilityRole="button"
              accessibilityState={{
                disabled: selectedSubjectIds.size === 0 || isSaving,
              }}
              style={[
                styles.bulkActionButton,
                { backgroundColor: theme.cardBackground, borderColor: theme.border },
                (selectedSubjectIds.size === 0 || isSaving) &&
                  styles.bulkActionButtonDisabled,
              ]}
              disabled={selectedSubjectIds.size === 0 || isSaving}
              onPress={() => void handleOpenTransfer(Array.from(selectedSubjectIds))}
            >
              <Ionicons
                name="swap-horizontal-outline"
                size={18}
                color={theme.textSecondary}
              />
              <Text style={[styles.bulkActionText, { color: theme.textSecondary }]}>
                Transfer List
              </Text>
            </TouchableOpacity>

          </View>
        ) : (
          <View
            style={[
              styles.listActions,
              {
                marginLeft: 16 + insets.left,
                marginRight: 16 + insets.right,
              },
            ]}
          >
            <View style={styles.selectionSummary}>
              <Text style={[styles.selectionCount, { color: theme.textColor }]}>
                {selectedActionSubjectIds.length} selected
              </Text>
              <View style={styles.selectionControls}>
                <GlassButton
                  accessibilityLabel={allMatchingActionSelected
                    ? hasListFilters ? "Deselect Filtered" : "Deselect All"
                    : hasListFilters ? "Select Filtered" : "Select All"}
                  accessibilityState={{ disabled: matchingListSubjects.length === 0 || isSaving }}
                  disabled={matchingListSubjects.length === 0 || isSaving}
                  iconName={allMatchingActionSelected ? "remove-circle-outline" : "checkmark-done-outline"}
                  iconColor={matchingListSubjects.length === 0 || isSaving ? theme.textSecondary : theme.primary}
                  iconSize={22}
                  variant={theme.isDark ? "colored" : "light"}
                  onPress={toggleSelectAllListSubjects}
                  style={[styles.headerIconButton, (matchingListSubjects.length === 0 || isSaving) && styles.bulkActionButtonDisabled]}
                />
                {renderSelectionMenu()}
              </View>
            </View>
          </View>
        )}

        {audio.error ? (
          <Text accessibilityRole="alert" style={{ color: theme.error, marginHorizontal: 16, marginBottom: 8 }}>
            {audio.error}
          </Text>
        ) : null}

        {activeTab === "browse" && hasActiveFrequencyFilter && (!frequencyDataReady || frequencyLookupError) ? (
          <FrequencyLookupProgress
            total={frequencyCandidates.length}
            resolvedCount={resolvedFrequencyCount}
            unresolvedCount={unresolvedFrequencyCount}
            isScanningCache={isScanningFrequencyCache}
            progress={frequencyProgress}
            needsApproval={needsFrequencyLookupApproval}
            lookupError={frequencyLookupError}
            onApprove={approveFrequencyLookup}
            onRetry={retryFrequencyLookup}
            onClear={clearFrequencyFilter}
          />
        ) : null}

        {isLoadingSubjects ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={theme.primary} />
            <Text style={[styles.loadingText, { color: theme.textSecondary }]}>
              Loading subjects...
            </Text>
          </View>
        ) : isCacheMissing && !isRebuildingCache ? (
          <View style={styles.centerState}>
            <Ionicons name="warning-outline" size={56} color={theme.textSecondary} />
            <Text style={[styles.centerStateTitle, { color: theme.textColor }]}>
              Data Missing
            </Text>
            <Text style={[styles.centerStateText, { color: theme.textSecondary }]}>
              Subject data is missing. Download it to edit this list.
            </Text>
            <TouchableOpacity
              style={[styles.downloadButton, { backgroundColor: theme.primary }]}
              onPress={rebuildCache}
            >
              <Text style={styles.downloadButtonText}>Download Data</Text>
            </TouchableOpacity>
          </View>
        ) : isRebuildingCache ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={theme.primary} />
            <Text style={[styles.centerStateTitle, { color: theme.textColor }]}>
              Downloading Data
            </Text>
            <Text style={[styles.centerStateText, { color: theme.textSecondary }]}>
              {cacheRebuildProgress}% complete
            </Text>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={activeTab === "browse" ? filteredSubjects : selectedSubjects}
            renderItem={
              activeTab === "browse"
                ? renderBrowseSubjectItem
                : renderSelectedSubjectItem
            }
            keyExtractor={(item) => item.id.toString()}
            contentContainerStyle={[
              styles.listContent,
              {
                paddingLeft: 16 + insets.left,
                paddingRight: 16 + insets.right,
                paddingBottom: 112 + insets.bottom,
              },
            ]}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            onScroll={handleListScroll}
            scrollEventThrottle={16}
            ItemSeparatorComponent={() => <View style={{ height: 6 }} />}
            ListFooterComponent={hasMoreSubjects ? (
              <View style={styles.loadMoreContainer}>
                <TouchableOpacity
                  style={[
                    styles.loadMoreButton,
                    { backgroundColor: theme.cardBackground, borderColor: theme.border },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Load more"
                  accessibilityHint={`${activeTabItemCount} of ${activeTabMatchCount} subjects shown`}
                  onPress={loadMoreSubjects}
                >
                  <Text style={[styles.loadMoreText, { color: theme.primary }]}>Load more</Text>
                </TouchableOpacity>
              </View>
            ) : undefined}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Text style={[styles.emptyStateText, { color: theme.textSecondary }]}>
                  {activeTab === "browse"
                    ? hasActiveFrequencyFilter && !frequencyDataReady
                      ? "No checked words match yet."
                      : "No subjects match your current search and filters."
                    : "No subjects in this list match your search."}
                </Text>
              </View>
            }
          />
        )}

        <View
          style={[
            styles.footer,
            {
              backgroundColor: theme.cardBackground,
              borderTopColor: theme.border,
              paddingLeft: 16 + insets.left,
              paddingRight: 16 + insets.right,
              paddingBottom: 12 + insets.bottom,
            },
          ]}
        >
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Save list changes"
            accessibilityState={{ disabled: !hasUnsavedChanges || isSaving }}
            style={[
              styles.saveButton,
              {
                backgroundColor: hasUnsavedChanges ? theme.primary : theme.border,
                opacity: hasUnsavedChanges ? 1 : 0.7,
              },
            ]}
            onPress={handleSave}
            disabled={!hasUnsavedChanges || isSaving}
          >
            {isSaving ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <>
                <Ionicons name="save-outline" size={20} color="#fff" />
                <Text style={styles.saveButtonText}>Save Changes</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        <TransferSubjectListsModal
          visible={isTransferModalVisible}
          sourceListId={list.id}
          sourceListName={listName}
          subjectIds={transferSubjectIds}
          onClose={() => setIsTransferModalVisible(false)}
          onTransferred={handleTransferred}
        />

        <Modal
          visible={isRenameModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setIsRenameModalVisible(false)}
        >
          <KeyboardAvoidingView
            behavior="padding"
            enabled={Platform.OS === "ios"}
            style={[
              styles.modalOverlay,
              {
                paddingTop: Math.max(20, insets.top + 8),
                paddingBottom: Math.max(20, insets.bottom + 8),
                paddingLeft: 20 + insets.left,
                paddingRight: 20 + insets.right,
              },
            ]}
          >
            <View
              style={[
                styles.modalCard,
                { backgroundColor: theme.cardBackground, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.modalTitle, { color: theme.textColor }]}>
                Rename List
              </Text>
              <TextInput
                value={pendingListName}
                onChangeText={setPendingListName}
                style={[
                  styles.modalInput,
                  {
                    borderColor: theme.border,
                    backgroundColor: theme.backgroundColor,
                    color: theme.textColor,
                  },
                ]}
                placeholder="List name"
                placeholderTextColor={theme.textLight}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={() => {
                  void handleApplyRename();
                }}
              />
              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={[styles.modalButton, { borderColor: theme.border }]}
                  onPress={() => setIsRenameModalVisible(false)}
                  disabled={isRenaming}
                >
                  <Text style={[styles.modalButtonText, { color: theme.textColor }]}>
                    Cancel
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.modalButton,
                    { backgroundColor: theme.primary, opacity: isRenaming ? 0.7 : 1 },
                  ]}
                  onPress={() => {
                    void handleApplyRename();
                  }}
                  disabled={isRenaming}
                >
                  <Text style={styles.modalPrimaryButtonText}>
                    {isRenaming ? "Saving..." : "Save"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        <SearchFilterModal
          visible={showFilters && activeTab === "browse"}
          currentFilters={filters}
          onClose={() => setShowFilters(false)}
          onApply={(nextFilters) => {
            updateFilters(nextFilters);
            setShowFilters(false);
          }}
          showJlptFilters
          showFrequencyFilters
          frequencyFiltersEnabled={showVocabularyFrequency}
          onEnableFrequencyFilters={() => setShowVocabularyFrequency(true)}
          subjects={allSubjects ?? []}
        />
        <Modal
          visible={fallbackMenu !== null}
          transparent
          animationType="fade"
          onRequestClose={() => setFallbackMenu(null)}
        >
          <View
            style={[
              styles.modalOverlay,
              {
                paddingTop: Math.max(20, insets.top + 8),
                paddingBottom: Math.max(20, insets.bottom + 8),
                paddingLeft: 20 + insets.left,
                paddingRight: 20 + insets.right,
              },
            ]}
          >
            <View style={[styles.modalCard, { backgroundColor: theme.cardBackground, borderColor: theme.border, maxHeight: "85%" }]}>
              <ScrollView>
                <Text style={[styles.modalTitle, { color: theme.textColor }]}>
                  {fallbackMenu === "selection" ? `${selectedActionSubjectIds.length} selected` : listName || "List options"}
                </Text>
                {(fallbackMenu === "selection"
                  ? [...selectionMenuActions, { text: "Cancel", style: "cancel" as const }]
                  : getHeaderMenuActions()).map((action) => (
                  <TouchableOpacity
                    key={action.text}
                    accessibilityRole="button"
                    style={styles.menuAction}
                    onPress={() => {
                      setFallbackMenu(null);
                      if (fallbackMenu !== "selection" || !selectionActionsDisabled) action.onPress?.();
                    }}
                  >
                    <Text style={{ color: action.style === "destructive" ? theme.error : theme.textColor, fontSize: 16 }}>
                      {action.text}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </View>
        </Modal>
        <CommonFilterModal
          visible={showAudioVoiceModal}
          title="List Audio Voice"
          currentValues={audioVoiceValues}
          sections={AUDIO_VOICE_SECTIONS}
          applyButtonLabel="Save Voice"
          onClose={() => setShowAudioVoiceModal(false)}
          onApply={({ voice }) => {
            if (voice === "female" || voice === "male" || voice === "random" || voice === "both") {
              audio.stop();
              setListAudioVoice(voice);
              AsyncStorage.setItem(AUDIO_VOICE_STORAGE_KEY, voice)
                .catch((error) => console.warn("Failed to save subject list audio voice:", error));
            }
            setShowAudioVoiceModal(false);
          }}
        />
        <CommonFilterModal
          visible={showFilters && activeTab === "selected"}
          title="Filter List"
          currentValues={selectedFilterValues}
          sections={[]}
          showVocabularyTypes
          subjects={allSubjects ?? []}
          onClose={() => setShowFilters(false)}
          onApply={(values) => {
            updateFilters((previous) => ({
              ...previous,
              vocabularyTypes: values.vocabularyTypes,
            }));
            setShowFilters(false);
          }}
        />
        <CommonFilterModal
          visible={showSelectedSortModal && activeTab === "selected"}
          title="Sort List"
          currentValues={selectedSortValues}
          sections={SELECTED_SUBJECT_SORT_SECTIONS}
          applyButtonLabel="Apply Sort"
          onClose={() => setShowSelectedSortModal(false)}
          onApply={(values) => {
            if (isSubjectListItemSortMode(values.sortMode)) {
              updateSelectedSubjectSortMode(values.sortMode);
            }
          }}
        />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  headerIconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  headerTitleContainer: {
    flex: 1,
    paddingHorizontal: 10,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
  },
  headerSubtitle: {
    marginTop: 2,
    fontSize: 13,
  },
  tabsContainer: {
    marginHorizontal: 16,
    marginBottom: 10,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    flexDirection: "row",
  },
  tabButton: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "transparent",
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  tabButtonText: {
    fontSize: 13,
    fontWeight: "700",
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 8,
  },
  searchContainer: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    gap: 10,
    height: 46,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
  },
  filterButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },
  bulkActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginBottom: 8,
    gap: 8,
  },
  bulkActionButton: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
  },
  bulkActionButtonDisabled: {
    opacity: 0.45,
  },
  bulkActionText: {
    fontSize: 12,
    fontWeight: "600",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  loadMoreContainer: {
    paddingVertical: 16,
    alignItems: "center",
  },
  loadMoreButton: {
    minHeight: 44,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderWidth: 1,
    borderRadius: 8,
  },
  loadMoreText: {
    fontSize: 15,
    fontWeight: "600",
  },
  itemContainer: {
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.06)",
    borderRadius: 12,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
  },
  selectedItemContainer: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
  },
  itemBox: {
    width: 48,
    maxWidth: "55%",
    height: 48,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  itemCharacter: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "700",
    textAlign: "center",
  },
  itemDetails: {
    flex: 1,
    marginRight: 10,
  },
  listActions: {
    marginHorizontal: 16,
    marginBottom: 8,
  },
  selectionSummary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  selectionCount: {
    fontSize: 18,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    flexShrink: 1,
  },
  selectionControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  audioButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  menuAction: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 8,
    paddingVertical: 12,
  },
  subjectSelection: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    minWidth: 0,
  },
  itemMeaning: {
    fontSize: 15,
    fontWeight: "600",
  },
  itemMetadata: {
    flexDirection: "row",
    marginTop: 4,
  },
  itemType: {
    fontSize: 12,
    textTransform: "capitalize",
    marginRight: 8,
  },
  itemLevel: {
    fontSize: 12,
  },
  emptyState: {
    paddingVertical: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyStateText: {
    fontSize: 15,
    textAlign: "center",
  },
  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 30,
  },
  centerStateTitle: {
    fontSize: 20,
    fontWeight: "700",
    marginTop: 12,
    marginBottom: 8,
    textAlign: "center",
  },
  centerStateText: {
    fontSize: 15,
    textAlign: "center",
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    marginTop: 12,
    fontSize: 15,
  },
  downloadButton: {
    marginTop: 16,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
  },
  downloadButtonText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 15,
  },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  saveButton: {
    borderRadius: 12,
    paddingVertical: 14,
    justifyContent: "center",
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  saveButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "700",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 10,
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: 10,
    fontSize: 15,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  modalActions: {
    marginTop: 14,
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
  },
  modalButton: {
    minWidth: 90,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: "center",
  },
  modalButtonText: {
    fontSize: 14,
    fontWeight: "600",
  },
  modalPrimaryButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "700",
  },
});
