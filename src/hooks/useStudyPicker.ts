import { useMemo } from "react";
import type { StudyPickerOptions } from "../components/SearchFilterModal";
import type { Subject } from "../utils/api";
import { useSettingsStore } from "../utils/store";
import { sortSubjectListItems } from "../utils/subjectListItemSorting";
import { sortSubjectsByLevelAndType } from "../utils/subjectSearch";

export function useStudyPicker(listCount: number, listSubjectIds: Set<number>) {
  const hideMeanings = useSettingsStore((state) => state.customStudyHideMeanings);
  const listOrder = useSettingsStore((state) => state.customStudyListOrder);
  const setOrder = useSettingsStore((state) => state.setCustomStudyListOrder);
  const setHidden = useSettingsStore((state) => state.setCustomStudyHideMeanings);
  const studyOptions = useMemo(() => ({ hideMeanings, listOrder }), [hideMeanings, listOrder]);

  // A single list preserves insertion order. Across lists there is no shared date.
  const sortStudyItems = useMemo(() => {
    if (listCount !== 1 || !listOrder || listOrder === "level")
      return sortSubjectsByLevelAndType;
    const positions = new Map(Array.from(listSubjectIds, (id, index) => [id, index]));
    return (subjects: Subject[]) =>
      sortSubjectListItems(subjects, listOrder, positions, new Map());
  }, [listCount, listOrder, listSubjectIds]);

  function onApplyStudyOptions(options: StudyPickerOptions) {
    setHidden(options.hideMeanings);
    setOrder(options.listOrder);
  }

  return { studyOptions, onApplyStudyOptions, sortStudyItems, hideMeanings };
}
