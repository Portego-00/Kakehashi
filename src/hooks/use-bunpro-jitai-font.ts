import { useEffect, useMemo, useState } from "react";
import * as Font from "expo-font";
import {
  getCachedDownloadedJitaiFonts,
  getJitaiFontFamiliesForSelection,
  loadDownloadedJitaiFonts,
} from "../utils/jitaiFonts";
import { useSettingsStore } from "../utils/store";

export function useBunproJitaiFont(questionKey: string, index: number) {
  const enabled = useSettingsStore(state => state.jitaiEnabled);
  const cycleAll = useSettingsStore(state => state.jitaiCycleAllFonts);
  const selection = useSettingsStore(state => state.jitaiSelectedFontIds);
  const [downloaded, setDownloaded] = useState(() => getCachedDownloadedJitaiFonts() ?? []);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void loadDownloadedJitaiFonts()
      .then(fonts => { if (!cancelled) setDownloaded(fonts); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [enabled]);

  const fonts = useMemo(() => {
    if (!enabled) return [];
    const families = getJitaiFontFamiliesForSelection(selection ?? [], downloaded)
      .filter(family => Font.isLoaded(family));
    if (!families.length) return [];
    const hash = [...questionKey].reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 0);
    const initial = families[hash % families.length];
    // An unset family is the same font Bunpro uses with Jitai disabled.
    // Always make it the first tap, even when cycling all selected fonts.
    return [initial, undefined, ...(cycleAll ? families.filter(family => family !== initial) : [])];
  }, [enabled, selection, downloaded, questionKey, cycleAll]);

  if (!fonts.length) return undefined;
  return { family: fonts[index % fonts.length], cycleAll };
}
