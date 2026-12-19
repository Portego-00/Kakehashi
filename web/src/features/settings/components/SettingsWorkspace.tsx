"use client";

import { LESSON_ORDER_OPTIONS } from "../../../../../src/utils/lessonOrdering";
import { LESSON_SRS_THRESHOLD_MAX } from "../../../../../src/utils/lessonSrsThreshold";
import { StudyShortcutSettings } from "./StudyShortcutSettings";
import { ReviewPresetsSettings } from "./review-presets-settings";
import { REVIEW_ORDER_OPTIONS } from "./review-order-options";
import { SettingsToggleRow as ToggleRow } from "./SettingsToggleRow";
import { SettingsDescription } from "./SettingsDescription";
import { BunproReviewPreferences } from "./BunproReviewPreferences";
import { ReviewPromptColorSetting } from "./ReviewPromptColorSetting";
import { ReviewAsrSetting } from "./ReviewAsrSetting";
import { canUseReviewAsr } from "@/features/speech/review-asr-access";
import { BunproSettings } from "@/features/bunpro/BunproSettings";

import { AnkiExportSettingsButton } from "../../anki-export/AnkiExportButton";

import { type DragEvent, type KeyboardEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, BookOpenText, Check, Download, ExternalLink, EyeOff, FileUp, GripVertical, HeartHandshake, Keyboard, LayoutDashboard, LogOut, Moon, Palette, Plus, RotateCcw, ReviewQueue, Trash2, Type, UserRound, ShieldUser, Volume2 } from "./settings-symbols";
import { GitHubMark, PatreonIcon } from "@/components/icons/BrandIcons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { AnimePicker } from "@/features/anime/AnimePicker";
import type { AnimeListProvider } from "@/features/anime/types";
import { CustomSrsSettingsSection } from "@/features/custom-srs/CustomSrsSettings";
import { waniKaniUserId } from "@/lib/wanikani/user-identity";
import { canAccessCustomSrs } from "@/features/custom-srs/access";
import { isPortegoUsername } from "../../../../../src/utils/portegoAccess";
import { canAccessLevelGoals } from "../../../../../src/features/level-goals/model";
import { DashboardWidgetPreview } from "@/features/dashboard/DashboardWidgetPreview";
import { JAPANESE_VOICE_DOWNLOAD_LABEL, JAPANESE_VOICE_NAME } from "@/features/speech/japanese-voice-assets";
import { useJapaneseVoice } from "@/features/speech/use-japanese-voice";
import { useSession } from "@/lib/session";
import { useTheme, type ThemeMode } from "@/lib/theme";
import { normalizeGravatarEmail } from "@/lib/gravatar";
import { GITHUB_REPOSITORY_URL, PATREON_URL } from "@/lib/project-links";
import { BUILT_IN_JITAI_FONTS, deleteCustomJitaiFont, installCustomJitaiFonts, readFontFile, saveCustomJitaiFont } from "../jitai";
import { LESSON_BATCH_SIZE_VALUES, applyWebSettings, DASHBOARD_SECTION_DEFINITIONS, DEFAULT_DASHBOARD_SECTION_ORDER, DEFAULT_DASHBOARD_SECTION_WIDTHS, DEFAULT_HIDDEN_DASHBOARD_SECTIONS, DEFAULT_WEB_SETTINGS, notifyWebSettingsChanged, NAVBAR_TAB_IDS, OPTIONAL_NAV_ITEMS, REQUIRED_NAVBAR_TAB_IDS, REVIEW_BATCH_SIZE_VALUES, REVIEW_CHARACTER_FONT_SCALES, updateWebSettings, WEB_SETTINGS_READ_ERROR, WEB_SETTINGS_SAVE_ERROR, SUBJECT_COLOR_PRESETS, type DashboardSectionId, type DashboardSectionWidth, type NavbarTabId, type QuestionOrder, type TextScale, type WebSettings, type WebSettingsUpdate } from "../settings";
import { SettingsSearch } from "./SettingsSearch";
import { useWebSettingsState } from "../use-workspace-preferences";
import { SettingsRowIcon } from "./settings-row-icon";
import styles from "../settings.module.css";
import { SettingsIcon, SettingsIllustration, type SettingsArtworkName } from "./settings-artwork";
import { ReaderRecognitionCards } from "./reader-recognition-cards";
import {ReviewAnswerModeCards} from "./review-answer-mode-cards";
import {SettingsDisclosure} from "./settings-disclosure";

const storage = {
  getItem: (key: string) => typeof window === "undefined" ? null : window.localStorage.getItem(key),
  setItem: (key: string, value: string) => { if (typeof window !== "undefined") window.localStorage.setItem(key, value); },
};
const noopSubscribe = () => () => {};
const THEMES: Array<{ id: ThemeMode; label: string; description: string }> = [
  { id: "system", label: "System", description: "Follow this device" },
  { id: "light", label: "Light", description: "Bright neutral paper" },
  { id: "dark", label: "Dark", description: "Low-light workspace" },
  { id: "sepia", label: "Sepia", description: "Warm reading paper" },
  { id: "midnight", label: "Midnight", description: "Highest dark contrast" },
];
const TEXT_SCALES: Array<{ value: TextScale; label: string; description: string }> = [
  { value: 0.9, label: "Compact", description: "Fit more on screen" },
  { value: 1, label: "Standard", description: "Default balance" },
  { value: 1.1, label: "Large", description: "More comfortable text" },
  { value: 1.2, label: "Extra large", description: "Maximum readability" },
];
const REVIEW_TYPE_LABELS = {
  radical: "Radicals",
  kanji: "Kanji",
  vocabulary: "Vocabulary",
} as const;
const REVIEW_TYPE_POSITIONS = ["First", "Second", "Third"] as const;
const WORKSPACE_LABELS: Record<string, string> = { analytics: "Analytics", items: "Items", search: "Search", lists: "Subject lists", news: "News", reader: "Text reader", epubs: "Books", music: "Songs", video: "Video", manga: "Manga", translator: "Translator", community: "Community" };
const NAVIGATION_SETTINGS_ICONS: Record<string, SettingsArtworkName> = {
  home: "widget", level: "progress", items: "layers", analytics: "chart",
  news: "newspaper", reader: "reader", epubs: "reader", music: "music",
  video: "video", manga: "rowPanelsTopLeft", notebooks: "notes", lists: "rowListChecks",
  translator: "kanji", community: "chat", search: "search",
};
const NAVBAR_TAB_OPTIONS: Array<{ id: NavbarTabId; label: string; description: string }> = [
  { id: "home", label: "Home", description: "Dashboard with lessons, reviews, and progress." },
  { id: "level", label: "Level", description: "Current level progress and SRS stages." },
  { id: "items", label: "Items", description: "Browse radicals, kanji, and vocabulary." },
  { id: "analytics", label: "Analytics", description: "Detailed statistics and review history." },
  { id: "news", label: "News", description: "NHK Easier articles and reading practice." },
  { id: "epubs", label: "Books", description: "Your EPUB library and reader." },
  { id: "video", label: "Video", description: "Local video with Japanese subtitles." },
  { id: "manga", label: "Manga", description: "Manga reading with on-device OCR." },
  { id: "music", label: "Songs", description: "Japanese music, synced lyrics, and translation." },
  { id: "notebooks", label: "Notebooks", description: "Your study notes, linked vocabulary, and shared sentences." },
];
const REQUIRED_NAVBAR_TABS = new Set<NavbarTabId>(REQUIRED_NAVBAR_TAB_IDS);
const DASHBOARD_DEFINITION_BY_ID = new Map(DASHBOARD_SECTION_DEFINITIONS.map((definition) => [definition.id, definition]));
const DASHBOARD_WIDTH_LABELS: Record<DashboardSectionWidth, string> = { 4: "⅓", 6: "½", 8: "⅔", 12: "Full" };
const DASHBOARD_WIDTH_NAMES: Record<DashboardSectionWidth, string> = { 4: "one third", 6: "one half", 8: "two thirds", 12: "full width" };

type DashboardCanvasItemBounds = { id: DashboardSectionId; left: number; top: number; right: number; bottom: number };
type DashboardCanvasDropTarget = {
  beforeId: DashboardSectionId | null;
  kind: "item" | "slot" | "row";
  indicator: { left: number; top: number; width: number; height: number };
};

function dashboardCanvasDropTarget(items: DashboardCanvasItemBounds[], point: { x: number; y: number }, innerBounds: { left: number; top: number; right: number; bottom: number }): DashboardCanvasDropTarget | null {
  if (!items.length) return { beforeId: null, kind: "row", indicator: { left: innerBounds.left, top: innerBounds.top, width: innerBounds.right - innerBounds.left, height: 4 } };

  const rows: Array<{ items: DashboardCanvasItemBounds[]; top: number; bottom: number }> = [];
  items.forEach((item) => {
    const current = rows.at(-1);
    if (current && item.top < current.bottom && item.bottom > current.top) {
      current.items.push(item);
      current.top = Math.min(current.top, item.top);
      current.bottom = Math.max(current.bottom, item.bottom);
    } else {
      rows.push({ items: [item], top: item.top, bottom: item.bottom });
    }
  });

  const indicatorLine = (beforeId: DashboardSectionId | null, top: number, left = innerBounds.left, width = innerBounds.right - innerBounds.left): DashboardCanvasDropTarget => ({ beforeId, kind: "row", indicator: { left, top: top - 2, width, height: 4 } });
  const rowAtPoint = rows.find((row) => point.y >= row.top && point.y <= row.bottom);
  if (rowAtPoint) {
    const rowItems = [...rowAtPoint.items].sort((a, b) => a.left - b.left);
    const hovered = rowItems.find((item) => point.x >= item.left && point.x <= item.right);
    if (hovered) {
      const index = items.indexOf(hovered);
      const placeAfter = point.y > (hovered.top + hovered.bottom) / 2;
      const beforeId = placeAfter ? items[index + 1]?.id ?? null : hovered.id;
      return { beforeId, kind: "item", indicator: { left: hovered.left, top: (placeAfter ? hovered.bottom : hovered.top) - 2, width: hovered.right - hovered.left, height: 4 } };
    }

    const itemToRight = rowItems.find((item) => point.x < item.left);
    if (itemToRight) return { beforeId: itemToRight.id, kind: "item", indicator: { left: itemToRight.left, top: itemToRight.top - 2, width: itemToRight.right - itemToRight.left, height: 4 } };

    const rowLastItem = rowItems.at(-1)!;
    const rowLastIndex = items.indexOf(rowLastItem);
    const slotLeft = Math.min(innerBounds.right, rowLastItem.right + 8);
    return {
      beforeId: items[rowLastIndex + 1]?.id ?? null,
      kind: "slot",
      indicator: { left: slotLeft, top: rowAtPoint.top, width: Math.max(0, innerBounds.right - slotLeft), height: rowAtPoint.bottom - rowAtPoint.top },
    };
  }

  const nextRowIndex = rows.findIndex((row) => point.y < row.top);
  if (nextRowIndex === 0) return indicatorLine(rows[0].items[0].id, rows[0].top);
  if (nextRowIndex > 0) {
    const previous = rows[nextRowIndex - 1];
    const next = rows[nextRowIndex];
    return indicatorLine(next.items[0].id, previous.bottom + (next.top - previous.bottom) / 2);
  }
  const lastRow = rows.at(-1)!;
  return indicatorLine(null, Math.min(innerBounds.bottom, lastRow.bottom + 12));
}

function moveRadio(event: KeyboardEvent<HTMLButtonElement>, index: number, total: number, select: (index: number) => void) {
  const keyOffset = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
  const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? total - 1 : keyOffset ? (index + keyOffset + total) % total : -1;
  if (nextIndex < 0) return;
  event.preventDefault();
  select(nextIndex);
  const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
  buttons?.[nextIndex]?.focus();
}

export function SettingsWorkspace() {
  const { user } = useSession();
  const username = user?.data.username ?? "anonymous";
  const state = useWebSettingsState(username);
  if (state.status !== "ready") return <main className={`page ${styles.page}`} aria-busy={state.status === "loading"}>
    <h1>Settings</h1>
    {state.status === "error" ? <div className={styles.persistenceNotice} role="alert"><p>{WEB_SETTINGS_READ_ERROR}</p><Button type="button" onClick={() => notifyWebSettingsChanged(username)}>Try again</Button></div> : <p role="status">Loading saved settings…</p>}
  </main>;
  return <LoadedSettingsWorkspace key={username} username={username} settings={state.settings} />;
}

function LoadedSettingsWorkspace({ username, settings }: { username: string; settings: WebSettings }) {
  const router = useRouter();
  const { user, status, signOut, isDemo } = useSession();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const notebooksAllowed = status === "authenticated" && !isDemo;
  const [saved, setSaved] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const active = useRef(true);
  const [confirmReset, setConfirmReset] = useState(false);
  const [fontError, setFontError] = useState("");
  const [gravatarDraft, setGravatarDraft] = useState({ saved: settings.profile.gravatarEmail, value: settings.profile.gravatarEmail });
  const gravatarEmailInput = gravatarDraft.saved === settings.profile.gravatarEmail ? gravatarDraft.value : settings.profile.gravatarEmail;
  const setGravatarEmailInput = (value: string) => setGravatarDraft({ saved: settings.profile.gravatarEmail, value });
  const [gravatarEmailError, setGravatarEmailError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const voiceSupported = useSyncExternalStore(noopSubscribe, () => {
    const browser = window as typeof window & { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
    return Boolean(browser.SpeechRecognition || browser.webkitSpeechRecognition);
  }, () => false);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useEffect(() => { void installCustomJitaiFonts(settings.study.jitaiCustomFonts).catch(() => setFontError("A saved custom font could not be loaded by this browser.")); }, [settings.study.jitaiCustomFonts]);

  const update = (change: WebSettingsUpdate) => {
    if (!active.current) return false;
    try {
      const next = updateWebSettings(storage, username, change);
      applyWebSettings(next);
      setSettingsError("");
      setSaved(true);
      window.setTimeout(() => { if (active.current) setSaved(false); }, 1200);
      return true;
    } catch {
      setSaved(false);
      setSettingsError(WEB_SETTINGS_SAVE_ERROR);
      return false;
    }
  };
  const changeTheme = (next: ThemeMode) => {
    try { setTheme(next); setSettingsError(""); return true; }
    catch { setSaved(false); setSettingsError(WEB_SETTINGS_SAVE_ERROR); return false; }
  };
  const updateStudy = <Key extends keyof WebSettings["study"],>(key: Key, value: WebSettings["study"][Key]) => update((settings) => ({ ...settings, study: { ...settings.study, [key]: value } }));
  const updateLessonOrder = (lessonOrder: WebSettings["study"]["lessonOrder"]) => update((current) => ({
    ...current,
    study: {
      ...current.study,
      lessonOrder,
      interleaveLessonTypesEnabled: lessonOrder !== "subject-type" && current.study.interleaveLessonTypesEnabled,
    },
  }));
  const updateLessonInterleaving = (enabled: boolean) => update((current) => ({
    ...current,
    study: {
      ...current.study,
      // Fixed type groups already use ascending subject IDs within each group.
      lessonOrder: enabled && current.study.lessonOrder === "subject-type" ? "ascendingSubjectId" : current.study.lessonOrder,
      interleaveLessonTypesEnabled: enabled,
    },
  }));
  const updateReviewTypePosition = (position: number, value: WebSettings["study"]["reviewTypeOrder"][number]) => update((current) => {
    const reviewTypeOrder = [...current.study.reviewTypeOrder];
    const previousPosition = reviewTypeOrder.indexOf(value);
    if (previousPosition < 0 || previousPosition === position) return current;
    [reviewTypeOrder[position], reviewTypeOrder[previousPosition]] = [reviewTypeOrder[previousPosition], reviewTypeOrder[position]];
    return { ...current, study: { ...current.study, reviewTypeOrder } };
  });
  const updateReader = <Key extends keyof WebSettings["reader"],>(key: Key, value: WebSettings["reader"][Key]) => update((settings) => ({ ...settings, reader: { ...settings.reader, [key]: value } }));
  const updateAnimeUsername = (provider: AnimeListProvider, value: string) => update((settings) => ({ ...settings, integrations: { ...settings.integrations, [provider === "myanimelist" ? "myAnimeListUsername" : "aniListUsername"]: value } }));
  const updateSubjectDetails = <Key extends keyof WebSettings["subjectDetails"],>(key: Key, value: WebSettings["subjectDetails"][Key]) => update((settings) => ({ ...settings, subjectDetails: { ...settings.subjectDetails, [key]: value } }));
  const saveGravatarEmail = () => {
    const trimmedEmail = gravatarEmailInput.trim();
    const gravatarEmail = normalizeGravatarEmail(trimmedEmail);
    if (trimmedEmail && !gravatarEmail) {
      setGravatarEmailError("Enter a valid email address.");
      return;
    }
    setGravatarEmailError("");
    setGravatarEmailInput(gravatarEmail);
    update((settings) => ({ ...settings, profile: { ...settings.profile, gravatarEmail } }));
  };
  const toggleNav = (id: string) => update((settings) => ({ ...settings, workspace: { ...settings.workspace, visibleNav: settings.workspace.visibleNav.includes(id) ? settings.workspace.visibleNav.filter((item) => item !== id) : [...settings.workspace.visibleNav, id] } }));
  const toggleNavbarTab = (id: NavbarTabId) => {
    if (REQUIRED_NAVBAR_TABS.has(id)) return;
    update((current) => {
      const selected = new Set(current.workspace.navbarTabs);
      if (selected.has(id)) selected.delete(id);
      else selected.add(id);
      return { ...current, workspace: { ...current.workspace, navbarTabs: NAVBAR_TAB_IDS.filter((tabId) => selected.has(tabId)) } };
    });
  };
  const reset = () => {
    if (!update(() => DEFAULT_WEB_SETTINGS)) return;
    settings.study.jitaiCustomFonts.forEach((font) => { void deleteCustomJitaiFont(font.id).catch(() => undefined); });
    setGravatarEmailInput(DEFAULT_WEB_SETTINGS.profile.gravatarEmail);
    setGravatarEmailError("");
    changeTheme("system");
    setConfirmReset(false);
  };
  const handleSignOut = async () => {
    setSigningOut(true);
    setSignOutError("");
    try {
      await signOut();
      router.replace("/login");
    } catch (cause) {
      setSignOutError(cause instanceof Error ? cause.message : "Kakehashi could not sign out. Check your connection and try again.");
    } finally {
      setSigningOut(false);
    }
  };
  const toggleJitaiFont = (id: string) => update((current) => {
    const selected = current.study.jitaiSelectedFontIds;
    if (selected.includes(id) && selected.length === 1) return current;
    return { ...current, study: { ...current.study, jitaiSelectedFontIds: selected.includes(id) ? selected.filter((fontId) => fontId !== id) : [...selected, id] } };
  });
  const importFont = async (file?: File) => {
    if (!file) return;
    setFontError("");
    try {
      if (settings.study.jitaiCustomFonts.length >= 3) throw new Error("Remove a custom font before adding another (maximum 3). ");
      const font = await readFontFile(file);
      await saveCustomJitaiFont(font);
      await installCustomJitaiFonts([font]);
      const saved = update((current) => {
        if (current.study.jitaiCustomFonts.length >= 3) throw new Error("Remove a custom font before adding another (maximum 3).");
        return { ...current, study: { ...current.study, jitaiEnabled: true, jitaiCustomFonts: [...current.study.jitaiCustomFonts, font], jitaiSelectedFontIds: [...current.study.jitaiSelectedFontIds, font.id] } };
      });
      if (!saved) void deleteCustomJitaiFont(font.id).catch(() => undefined);
    } catch (cause) { setFontError(cause instanceof Error ? cause.message : "That font could not be imported."); }
  };
  const removeFont = (id: string) => {
    if (!update((settings) => ({ ...settings, study: { ...settings.study, jitaiCustomFonts: settings.study.jitaiCustomFonts.filter((font) => font.id !== id), jitaiSelectedFontIds: settings.study.jitaiSelectedFontIds.filter((fontId) => fontId !== id) } }))) return;
    void deleteCustomJitaiFont(id).catch(() => setFontError("The font was removed from settings, but its browser asset could not be deleted."));
  };
  const groupedAnkiQuestions = settings.study.ankiMode === "both" && settings.study.ankiGroupQuestions;
  const typingBeforeBurn = <ToggleRow setting="typing-before-burn" label="Require typing before burn"
    description="Type each answer for Enlightened items in WaniKani reviews, even when Anki cards are grouped."
    checked={settings.study.requireTypingBeforeBurn} onChange={(value) => updateStudy("requireTypingBeforeBurn", value)} />;

  return <main className={`page ${styles.page}`}>
    {settingsError ? <div className={styles.persistenceNotice} role="alert"><p>{settingsError}</p></div> : null}
    <SettingsSearch organized actions={<div className={styles.headerActions}><span className={styles.savedStatus} role="status" aria-live="polite">{saved ? <Badge tone="success"><Check size={13} /> Saved</Badge> : null}</span>{confirmReset ? <><Button tone="danger" onClick={reset}>Confirm Reset</Button><Button tone="ghost" onClick={() => setConfirmReset(false)}>Cancel</Button></> : <Button tone="ghost" onClick={() => setConfirmReset(true)}><RotateCcw size={16} /> Reset</Button>}</div>}>
    <section data-settings-category="profile" data-settings-search="" className={styles.settingsSection} aria-labelledby="profile-heading">
      <div className={styles.sectionIntro}><UserRound size={19} aria-hidden /><div><h2 id="profile-heading">Profile</h2><SettingsDescription>Use your Gravatar picture in the app header.</SettingsDescription></div></div>
      <Card padding="none" className={styles.preferenceCard}>
        <form className={styles.profileRow} noValidate onSubmit={(event) => { event.preventDefault(); saveGravatarEmail(); }}>
          <div className={styles.profileLabel}><SettingsRowIcon setting="gravatar"/><span><label htmlFor="gravatar-email"><strong>Gravatar email</strong></label><SettingsDescription label="Gravatar email" id="gravatar-email-help">Saved in this browser and attached to your community posts for cross-app avatars. Public web responses expose only its Gravatar hash.</SettingsDescription></span></div>
          <div className={styles.profileControls}>
            <input id="gravatar-email" className={styles.textInput} type="email" autoComplete="email" spellCheck={false} value={gravatarEmailInput} aria-invalid={gravatarEmailError ? true : undefined} aria-describedby={`gravatar-email-help${gravatarEmailError ? " gravatar-email-error" : ""}`} onChange={(event) => { setGravatarEmailInput(event.target.value); setGravatarEmailError(""); }} placeholder="you@example.com" />
            <Button type="submit" size="small">Save email</Button>
          </div>
          {gravatarEmailError ? <small className={styles.inlineError} id="gravatar-email-error" role="alert">{gravatarEmailError}</small> : null}
        </form>
      </Card>
    </section>

    <section data-settings-category="support" data-settings-search="" className={styles.settingsSection} aria-labelledby="support-heading">
      <div className={styles.sectionIntro}><HeartHandshake size={19} aria-hidden /><div><h2 id="support-heading">Support Kakehashi</h2><SettingsDescription>Star the project for free, or fund ongoing development with a paid Patreon membership.</SettingsDescription></div></div>
      <Card padding="none" className={styles.preferenceCard}>
        <nav className={styles.supportLinks} aria-label="Support Kakehashi">
          <a className={styles.supportLink} href={GITHUB_REPOSITORY_URL} target="_blank" rel="noopener noreferrer">
            <GitHubMark className={styles.supportBrandIcon} />
            <span className={styles.supportLinkCopy}><strong>Star Kakehashi on GitHub</strong><small>Follow development and help other learners find the project.</small></span>
            <span className={styles.supportLinkMeta}><span className={styles.supportCost} data-cost="free">Free</span><ExternalLink className={styles.supportExternalIcon} size={16} aria-hidden /></span>
          </a>
          <a className={styles.supportLink} href={PATREON_URL} target="_blank" rel="noopener noreferrer">
            <PatreonIcon className={styles.supportBrandIcon} />
            <span className={styles.supportLinkCopy}><strong>Support Kakehashi on Patreon</strong><small>Choose a paid membership to fund development and join the supporter community.</small></span>
            <span className={styles.supportLinkMeta}><span className={styles.supportCost}>Paid</span><ExternalLink className={styles.supportExternalIcon} size={16} aria-hidden /></span>
          </a>
        </nav>
      </Card>
    </section>

    <div data-settings-category="voice"><JapaneseVoiceDownloadSetting /></div>

    <section data-settings-category="appearance" data-settings-search="" className={styles.settingsSection} aria-labelledby="appearance-heading" data-search-keywords="theme system light dark midnight sepia">
      <div className={styles.sectionIntro}><Moon size={19} /><div><h2 id="appearance-heading">Appearance</h2><SettingsDescription>Choose a base theme. System mode tracks the browser setting.</SettingsDescription></div></div>
      <Card padding="none" className={styles.optionCard}><div className={styles.themeOptions} role="radiogroup" aria-label="Theme">{THEMES.map((option, index) => <button type="button" role="radio" aria-checked={theme === option.id} tabIndex={theme === option.id ? 0 : -1} key={option.id} onClick={() => changeTheme(option.id)} onKeyDown={(event) => moveRadio(event, index, THEMES.length, (next) => changeTheme(THEMES[next].id))}><span className={styles.themeSwatch} data-theme-swatch={option.id === "system" ? resolvedTheme : option.id}><SettingsIllustration name={option.id}/></span><span><strong>{option.label}</strong><small>{option.description}</small></span>{theme === option.id ? <Check size={17} aria-hidden /> : null}</button>)}</div></Card>
    </section>

    <section data-settings-category="appearance" data-settings-search="" className={styles.settingsSection} aria-labelledby="text-heading" data-search-keywords="font scale size compact standard large accessibility">
      <div className={styles.sectionIntro}><Type size={19} /><div><h2 id="text-heading">Text size</h2><SettingsDescription>Scale the entire interface without changing browser zoom.</SettingsDescription></div></div>
      <Card padding="none" className={styles.optionCard}><div className={styles.rowOptions} role="radiogroup" aria-label="Text size">{TEXT_SCALES.map((option, index) => <button type="button" role="radio" aria-checked={settings.textScale === option.value} tabIndex={settings.textScale === option.value ? 0 : -1} key={option.value} onClick={() => update((settings) => ({ ...settings, textScale: option.value }))} onKeyDown={(event) => moveRadio(event, index, TEXT_SCALES.length, (next) => update((settings) => ({ ...settings, textScale: TEXT_SCALES[next].value })))}><span><strong>{option.label}</strong><small>{option.description}</small></span><span>{Math.round(option.value * 100)}%</span>{settings.textScale === option.value ? <Check size={17} aria-hidden /> : null}</button>)}</div><div className={styles.textPreview}><strong lang="ja">日本語を学ぶ</strong><p>Kanji, vocabulary, and review details remain comfortable on a larger display.</p></div></Card>
    </section>

    <section data-settings-category="appearance" data-settings-search="" className={styles.settingsSection} aria-labelledby="colors-heading" data-search-keywords="radical kanji vocabulary palette color colour">
      <div className={styles.sectionIntro}><Palette size={19} /><div><h2 id="colors-heading">Subject colors</h2><SettingsDescription>Customize the three visual anchors used across search, lists, and progress.</SettingsDescription></div></div>
      <Card className={styles.colorCard}>
        <div className={styles.presetButtons}>{Object.entries(SUBJECT_COLOR_PRESETS).map(([name, colors]) => <button type="button" key={name} onClick={() => update((settings) => ({ ...settings, colors: { ...colors } }))}><span>{Object.values(colors).map((color) => <i key={color} style={{ background: color }} />)}</span><strong>{name[0].toUpperCase() + name.slice(1)}</strong></button>)}</div>
        <div className={styles.colorInputs}>{(["radical", "kanji", "vocabulary"] as const).map((key) => <label key={key}><span><i style={{ background: settings.colors[key] }} /><strong>{key[0].toUpperCase() + key.slice(1)}</strong></span><span><input type="color" value={settings.colors[key]} onChange={(event) => update((settings) => ({ ...settings, colors: { ...settings.colors, [key]: event.target.value } }))} aria-label={`${key} color picker`} /><input type="text" value={settings.colors[key].toLocaleUpperCase()} readOnly aria-label={`${key} hexadecimal color`} /></span></label>)}</div>
      </Card>
    </section>

    <section data-settings-category="lessons" className={styles.settingsSection} aria-labelledby="lessons-heading">
      <div className={styles.sectionIntro}><BookOpenText size={19} aria-hidden /><div><h2 id="lessons-heading">Lessons</h2><SettingsDescription>Choose how lessons are selected, grouped, and quizzed.</SettingsDescription></div></div>
      <Card padding="none" className={styles.preferenceCard}><label data-settings-search="" className={styles.selectRow} htmlFor="settings-lesson-batch-size"><span className={styles.preferenceLabel}><SettingsRowIcon setting="lesson-count"/><span><strong>Lesson batch size</strong><SettingsDescription>Subjects shown together in one lesson batch.</SettingsDescription></span></span><select aria-label="Lesson batch size" value={settings.study.lessonsBatchSize} onChange={(event) => updateStudy("lessonsBatchSize", Number(event.target.value))} id="settings-lesson-batch-size">{LESSON_BATCH_SIZE_VALUES.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
<label data-settings-search="" className={styles.selectRow} htmlFor="settings-daily-lesson-limit"><span className={styles.preferenceLabel}><SettingsRowIcon setting="daily-cap"/><span><strong>Daily lesson limit</strong><SettingsDescription>Limit new WaniKani lessons per day, including lessons completed on other devices. Set 0 for no limit.</SettingsDescription></span></span><input aria-label="Daily lesson limit" type="number" min={0} max={500} step={1} value={settings.study.dailyLessonLimit} onChange={(event) => { const value = Number(event.target.value); if (Number.isInteger(value) && value >= 0 && value <= 500) updateStudy("dailyLessonLimit", value); }} id="settings-daily-lesson-limit" /></label></Card><div className={styles.disclosureStack}><SettingsDisclosure title="Lesson order & content" description="Order, interleaving and lesson quizzes" icon="lessons"><label data-settings-search="" className={styles.selectRow} htmlFor="settings-lesson-order"><span className={styles.preferenceLabel}><SettingsRowIcon setting="lesson-order"/><span><strong>Lesson order</strong><SettingsDescription>{settings.study.lessonOrder === "wanikaniOrder" ? "Picks and mixes lessons like WaniKani's Today's Lessons, so interleaving, batch minimums and critical-item priority don't change lesson order." : "Choose how available lessons enter a batch."}</SettingsDescription></span></span><select aria-label="Lesson order" value={settings.study.lessonOrder} onChange={(event) => updateLessonOrder(event.target.value as WebSettings["study"]["lessonOrder"])} id="settings-lesson-order">{LESSON_ORDER_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}<option value="subject-type">Radicals, kanji, vocabulary</option></select></label>
<ToggleRow
  setting="shuffle-subjects"
  label="Interleave item types"
  keywords="interleave lessons interleaving mix WaniKani"
  description="Mix radicals, kanji, and vocabulary in proportion to the lessons available. This turns off fixed grouping by item type."
  checked={settings.study.interleaveLessonTypesEnabled}
  disabled={settings.study.lessonOrder === "wanikaniOrder"}
  onChange={updateLessonInterleaving}
/>
<ToggleRow setting="priority" label="Prioritize critical lesson items" description="Put current-level radicals and kanji first. Also applies to reviews." checked={settings.study.prioritizeCriticalItems} onChange={(value) => updateStudy("prioritizeCriticalItems", value)} />
<ToggleRow setting="exclude-kana" label="Hide kana vocabulary" description="Exclude kana-only vocabulary from lessons and lesson counts." checked={settings.study.excludeKanaVocabularyFromLessons} onChange={(value) => updateStudy("excludeKanaVocabularyFromLessons", value)} />
<ToggleRow setting="balance-types" label="Minimum radicals and kanji" description="Pull at least one radical and one kanji into each lesson batch when those item types are available." checked={settings.study.minimumRadicalKanjiPerBatchEnabled} disabled={settings.study.lessonOrder === "wanikaniOrder"} onChange={(value) => updateStudy("minimumRadicalKanjiPerBatchEnabled", value)} />
<label data-settings-search="" className={styles.selectRow} htmlFor="settings-lesson-question-order"><span className={styles.preferenceLabel}><SettingsRowIcon setting="lesson-question-order"/><span><strong>Lesson question order</strong><SettingsDescription>Order meaning and reading prompts in lesson quizzes.</SettingsDescription></span></span><select aria-label="Lesson question order" value={settings.study.lessonQuestionOrder} onChange={(event) => updateStudy("lessonQuestionOrder", event.target.value as QuestionOrder)} id="settings-lesson-question-order"><option value="mixed">Per subject</option><option value="meaning-first">All meanings first</option><option value="reading-first">All readings first</option></select></label></SettingsDisclosure>
<SettingsDisclosure title="Advanced lesson preferences" description="Optional details in the lesson picker" icon="lessons">
<ToggleRow setting="lesson-count" label="Vocabulary unlock counts" description="Show how many same-level vocabulary words depend on each kanji in the lesson picker. All kanji in a word must reach Guru to unlock it." checked={settings.study.showLessonVocabularyUnlockCounts} onChange={(value) => updateStudy("showLessonVocabularyUnlockCounts", value)} />
</SettingsDisclosure>
<SettingsDisclosure title="Workload limits" description="Apprentice and Guru thresholds" icon="limit">{(["apprenticeLessonThreshold", "guruLessonThreshold"] as const).map((key) => {
          const label = key === "apprenticeLessonThreshold" ? "Apprentice lesson threshold" : "Guru lesson threshold";
          return <label key={key} data-settings-search="" className={styles.selectRow} htmlFor={`settings-${(label).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}><span className={styles.preferenceLabel}><SettingsRowIcon setting={key === "apprenticeLessonThreshold" ? "apprentice-cap" : "guru-cap"} /><span><strong>{label}</strong><SettingsDescription>Stop offering home-page lessons above this count. Set 0 for no limit.</SettingsDescription></span></span><input aria-label={label} type="number" min={0} max={LESSON_SRS_THRESHOLD_MAX} step={1} value={settings.study[key]} onChange={(event) => { const value = Number(event.target.value); if (Number.isInteger(value) && value >= 0 && value <= LESSON_SRS_THRESHOLD_MAX) updateStudy(key, value); }} id={`settings-${(label).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} /></label>;
        })}</SettingsDisclosure></div>
    </section>

    <section data-settings-category="reviews" className={styles.settingsSection} aria-labelledby="reviews-heading">
      <div className={styles.sectionIntro}><ReviewQueue size={19} aria-hidden /><div><h2 id="reviews-heading">Reviews</h2><SettingsDescription>Match the mobile app’s review order, prompt, answer, and Anki behavior.</SettingsDescription></div></div>
      <ReviewAnswerModeCards study={settings.study} onChange={patch=>update((settings) => ({...settings,study:{...settings.study,...patch}}))}/><Card padding="none" className={styles.preferenceCard}><ToggleRow setting="pause-wrong" label="Pause on wrong answer" description="Wait so you can inspect the correct answer before continuing." checked={settings.study.pauseOnWrong} onChange={(value) => updateStudy("pauseOnWrong", value)} />
{settings.study.ankiMode === "off" ? typingBeforeBurn : null}
<ToggleRow setting="feedback-sound" label="Answer feedback sounds" description="Enable or mute the feedback sound after submitting a correct or incorrect answer." checked={settings.study.answerFeedbackSoundEnabled} onChange={(value) => updateStudy("answerFeedbackSoundEnabled", value)} />
<ToggleRow setting="autoplay-vocabulary" label="Autoplay vocabulary audio" keywords="voice actor pronunciation Kyoko Kenichi female male" description="Play pronunciation after a correct reading or when an Anki reading is revealed." checked={settings.study.autoplayAudio} onChange={(value) => updateStudy("autoplayAudio", value)} /></Card><div className={styles.disclosureStack}><SettingsDisclosure title="Review order" description="Priority, subject groups and question order" icon="order"><label data-settings-search="" className={styles.selectRow} htmlFor="settings-review-subject-order"><span className={styles.preferenceLabel}><SettingsRowIcon setting="subject-order"/><span><strong>Review subject order</strong><SettingsDescription>Used by regular WaniKani review sessions.</SettingsDescription></span></span><select aria-label="Review subject order" value={settings.study.reviewOrder} onChange={(event) => updateStudy("reviewOrder", event.target.value as WebSettings["study"]["reviewOrder"])} id="settings-review-subject-order">{REVIEW_ORDER_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
<label data-settings-search="" className={styles.selectRow} htmlFor="settings-custom-review-subject-order"><span className={styles.preferenceLabel}><SettingsRowIcon setting="subject-order"/><span><strong>Custom review subject order</strong><SettingsDescription>Used by custom reviews.</SettingsDescription></span></span><select aria-label="Custom review subject order" value={settings.study.customReviewOrder} onChange={(event) => updateStudy("customReviewOrder", event.target.value as WebSettings["study"]["customReviewOrder"])} id="settings-custom-review-subject-order">{REVIEW_ORDER_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
<ToggleRow setting="group-types" label="Group by item type" description="Keep radicals, kanji, and vocabulary grouped in your chosen order." checked={settings.study.reviewTypeOrderEnabled} onChange={(value) => updateStudy("reviewTypeOrderEnabled", value)} />
{settings.study.reviewTypeOrderEnabled ? REVIEW_TYPE_POSITIONS.map((positionLabel, position) => {
          const reviewType = settings.study.reviewTypeOrder[position];
          if (!reviewType) return null;
          return <label data-settings-search="" className={styles.selectRow} key={positionLabel} htmlFor={`settings-${(`${positionLabel} item type`).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}><span className={styles.preferenceLabel}><SettingsRowIcon setting="group-types"/><span><strong>{positionLabel} item type</strong><SettingsDescription>{positionLabel} group shown when item type grouping is enabled.</SettingsDescription></span></span><select aria-label={`${positionLabel} item type`} value={reviewType} onChange={(event) => updateReviewTypePosition(position, event.target.value as WebSettings["study"]["reviewTypeOrder"][number])} id={`settings-${(`${positionLabel} item type`).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}>{Object.entries(REVIEW_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>;
        }) : null}
<ToggleRow setting="question-order" label="Force meaning/reading order" description="Always ask your preferred question type first when both are available." checked={settings.study.reviewQuestionOrderEnabled} onChange={(value) => updateStudy("reviewQuestionOrderEnabled", value)} />
{settings.study.reviewQuestionOrderEnabled
          ? <label data-settings-search="" className={styles.selectRow} htmlFor="settings-review-question-order"><span className={styles.preferenceLabel}><SettingsRowIcon setting="question-order"/><span><strong>Review question order</strong><SettingsDescription>Choose whether meaning or reading comes first.</SettingsDescription></span></span><select aria-label="Review question order" value={settings.study.reviewQuestionOrder === "reading-first" ? "reading-first" : "meaning-first"} onChange={(event) => updateStudy("reviewQuestionOrder", event.target.value as QuestionOrder)} id="settings-review-question-order"><option value="meaning-first">Meaning first</option><option value="reading-first">Reading first</option></select></label>
          : <p className={styles.conditionalHint}>Turn this on to always show your preferred question type first.</p>}
<ToggleRow setting="priority" label="Prioritize critical items" description="Show current-level Apprentice radicals and kanji first in reviews. Also prioritizes current-level radicals and kanji in lessons." checked={settings.study.prioritizeCriticalItems} onChange={(value) => updateStudy("prioritizeCriticalItems", value)} /></SettingsDisclosure>
<SettingsDisclosure title="Prompt" description="Text, hints and the information on screen" icon="text"><ReviewPromptColorSetting provider="wanikani" value={settings.study.reviewPromptTextColor} onChange={(value) => updateStudy("reviewPromptTextColor", value)} /><ToggleRow setting="subject-meta" label="Show item level & SRS stage" description="Display the subject level and current SRS stage together during reviews." checked={settings.study.showReviewItemLevelAndSrsStage} onChange={(value) => updateStudy("showReviewItemLevelAndSrsStage", value)} />
        <ToggleRow setting="subject-meta" label="Hide level & SRS text" description="Keep only the level number and SRS icon beneath the item, with no English labels." keywords="English labels symbol emoji minimal Apprentice Guru Master Enlightened Burned" checked={settings.study.hideReviewItemLevelAndSrsStageText} disabled={!settings.study.showReviewItemLevelAndSrsStage} onChange={(value) => updateStudy("hideReviewItemLevelAndSrsStageText", value)} />
<ToggleRow setting="vocab-frequency" label="Show vocabulary frequency" description="Look up and display the word’s Jiten frequency rank on vocabulary prompts, subject details, and reader word details." checked={settings.study.showVocabularyFrequency} onChange={(value) => updateStudy("showVocabularyFrequency", value)} />
<ToggleRow setting="review-context" label="Vocabulary context sentence hints" description="Offer Japanese context during vocabulary reviews; translations remain hidden until revealed." checked={settings.study.showVocabContextSentencesInReviews} onChange={(value) => updateStudy("showVocabContextSentencesInReviews", value)} />
<ToggleRow setting="review-search" label="Review search button" description="Open this subject in Search without closing the review tab." checked={settings.study.reviewSearchButtonEnabled} onChange={(value) => updateStudy("reviewSearchButtonEnabled", value)} />
<ToggleRow setting="compact-layout" label="Compact review layout" keywords="condense desktop tiles density" description="Keep core information below your answer, with notes, hints, and other extras under Show more. Text sizes and spacing stay the same. Off by default." checked={settings.study.compactReviews} onChange={(value) => updateStudy("compactReviews", value)} />
<label data-settings-search="" data-search-keywords="default Meaning Reading Stroke review tab" className={styles.selectRow} htmlFor="settings-default-review-panel"><span className={styles.preferenceLabel}><SettingsRowIcon setting="details-default"/><span><strong>Default review panel</strong><SettingsDescription>Open this panel when revealing subject details. Unavailable panels open on Meaning.</SettingsDescription></span></span><select aria-label="Default review panel" value={settings.study.reviewDefaultDetailsTab} onChange={(event) => updateStudy("reviewDefaultDetailsTab", event.target.value as WebSettings["study"]["reviewDefaultDetailsTab"])} id="settings-default-review-panel"><option value="question">Follow the question</option><option value="meaning">Meaning</option><option value="reading">Reading</option><option value="stroke">Stroke</option></select></label>
<label data-settings-search="" className={styles.selectRow} htmlFor="settings-review-character-size"><span className={styles.preferenceLabel}><SettingsRowIcon setting="character-size"/><span><strong>Review character size</strong><SettingsDescription>Make review characters smaller or larger without changing other text.</SettingsDescription></span></span><select aria-label="Review character size" value={settings.study.reviewCharacterFontScale} onChange={(event) => updateStudy("reviewCharacterFontScale", Number(event.target.value))} id="settings-review-character-size">{REVIEW_CHARACTER_FONT_SCALES.map((value) => <option key={value} value={value}>{Math.round(value * 100)}%</option>)}</select></label></SettingsDisclosure>
<SettingsDisclosure title="Answer behavior" description="Pauses, details, skipping and input" icon="answer"><ToggleRow label="Keyboard shortcuts" description="Use number keys, Enter, and Space in review sessions." checked={settings.study.keyboardShortcuts} onChange={(value) => updateStudy("keyboardShortcuts", value)} icon={<Keyboard size={17} />} />
<ToggleRow setting="pause-close" label="Pause on close answer" description="Wait after a fuzzy meaning match so you can inspect what was accepted." checked={settings.study.pauseOnCorrect || settings.study.pauseOnClose} disabled={settings.study.pauseOnCorrect} onChange={(value) => updateStudy("pauseOnClose", value)} />
<ToggleRow setting="pause-correct" label="Pause on correct answer" description="Wait after precise answers instead of progressing automatically." checked={settings.study.pauseOnCorrect} onChange={(value) => updateStudy("pauseOnCorrect", value)} />
<label data-settings-search="" className={styles.selectRow} htmlFor="settings-srs-progression"><span className={styles.preferenceLabel}><SettingsRowIcon setting="srs-progress"/><span><strong>SRS progression</strong><SettingsDescription>Show the new SRS stage after a review subject is submitted.</SettingsDescription></span></span><select aria-label="SRS progression" value={settings.study.srsProgressionCardDisplayMode} onChange={(event) => updateStudy("srsProgressionCardDisplayMode", event.target.value as WebSettings["study"]["srsProgressionCardDisplayMode"])} id="settings-srs-progression"><option value="normal">Normal</option><option value="compact">Compact</option><option value="hidden">Hidden</option></select></label>
<ToggleRow setting="details-auto" label="Show details on wrong answer" description="Automatically open and scroll to the item details after a wrong answer. Waits for you to continue, even if Pause on wrong answer is off." checked={settings.study.showDetailsOnWrongAnswer} onChange={(value) => updateStudy("showDetailsOnWrongAnswer", value)} />
<ToggleRow setting="details-auto" label="Show details on answer pause" description="Open the full subject details when the selected answer outcome pauses." checked={settings.study.showAnswerStopSubjectDetails} onChange={(value) => updateStudy("showAnswerStopSubjectDetails", value)} />
<ToggleRow setting="skip" label="Allow skipping reviews" description="Move the current question to the end without recording an incorrect answer." checked={settings.study.allowSkippingReviews} onChange={(value) => updateStudy("allowSkippingReviews", value)} />
{!(status === "authenticated" && canUseReviewAsr(user?.data.username, isDemo)) ? <ToggleRow setting="voice-input" label="Voice answers" description={voiceSupported ? "Dictate into the focused answer field using browser speech recognition." : "Unavailable in this browser; typed answers remain available."} checked={voiceSupported && settings.study.voiceAnswers} disabled={!voiceSupported} onChange={(value) => updateStudy("voiceAnswers", value)} /> : null}
<ToggleRow setting="back-to-back" label="Back-to-back questions" description="Show meaning and reading questions consecutively for each item." checked={settings.study.backToBackQuestions} disabled={groupedAnkiQuestions} onChange={(value) => updateStudy("backToBackQuestions", value)} />
{settings.study.backToBackQuestions && !groupedAnkiQuestions ? <ToggleRow setting="retry" label="Immediate retry on wrong" description="Re-ask failed questions right away in back-to-back mode." checked={settings.study.backToBackImmediateRetryIncorrect} onChange={(value) => updateStudy("backToBackImmediateRetryIncorrect", value)} /> : null}
<ToggleRow setting="question-motion" label="Animate previous question" description="Move the previous answer card from the center to the top-left." checked={settings.study.reviewAnimatePreviousQuestion} onChange={(value) => updateStudy("reviewAnimatePreviousQuestion", value)} /></SettingsDisclosure>
{settings.study.ankiMode !== "off" ? <SettingsDisclosure title="Anki mode" description="Reveal, grade and choose card details" icon="cards"><>
          <ToggleRow setting="hide-answer" label="Hide answer completely" description="Hide the answer until reveal, including its length. Turn off for a blurred preview." checked={settings.study.ankiHideAnswerCompletely} onChange={(value) => updateStudy("ankiHideAnswerCompletely", value)} />
          <ToggleRow setting="group-anki" label="Undo last answer" description="Regrade the last Anki card in WaniKani reviews and Extra Study." checked={settings.study.ankiUndoEnabled} onChange={(value) => updateStudy("ankiUndoEnabled", value)} />
          {typingBeforeBurn}
          <ToggleRow setting="group-anki" label="Group meaning and reading" description={settings.study.ankiMode === "both" ? "Reveal and grade both sides of a subject on one card." : "Choose Both above to group meanings and readings."} checked={settings.study.ankiGroupQuestions} disabled={settings.study.ankiMode !== "both"} onChange={(value) => updateStudy("ankiGroupQuestions", value)} />
          {groupedAnkiQuestions ? <label data-settings-search="" data-search-keywords="combined grouped Anki default details panel Meaning Reading Stroke" className={styles.selectRow} htmlFor="settings-combined-anki-details-tab"><span className={styles.preferenceLabel}><SettingsRowIcon setting="anki-tab"/><span><strong>Combined Anki details tab</strong><SettingsDescription>Choose which panel opens first when meaning and reading share one card.</SettingsDescription></span></span><select aria-label="Combined Anki details tab" value={settings.study.ankiCombinedDetailsTab} onChange={(event) => updateStudy("ankiCombinedDetailsTab", event.target.value as WebSettings["study"]["ankiCombinedDetailsTab"])} id="settings-combined-anki-details-tab"><option value="meaning">Meaning</option><option value="reading">Reading</option><option value="stroke">Stroke</option></select></label> : null}
          <StudyShortcutSettings value={settings.study.studyShortcuts} onChange={(value) => updateStudy("studyShortcuts", value)} />
          <ToggleRow setting="anki-gesture" label="Buttonless Anki mode" description="After reveal, tap or swipe the card to grade, show details, or skip." checked={settings.study.ankiButtonlessMode} onChange={(value) => updateStudy("ankiButtonlessMode", value)} />
          <ToggleRow setting="alternate-answers" label="Show other accepted answers" description="Include alternate accepted answers and your user synonyms after reveal." checked={settings.study.ankiShowOtherAcceptedAnswersAndUserSynonyms} onChange={(value) => updateStudy("ankiShowOtherAcceptedAnswersAndUserSynonyms", value)} />
          <ToggleRow setting="parts-of-speech" label="Show parts of speech" description="Include WaniKani vocabulary grammar tags after reveal." checked={settings.study.ankiShowWaniKaniGrammarTags} onChange={(value) => updateStudy("ankiShowWaniKaniGrammarTags", value)} />
          <ToggleRow setting="pitch-numbers" label="Show pitch accent numbers" description="Add compact pitch numbers to vocabulary reading cards." checked={settings.study.ankiShowPitchAccentNumbers} onChange={(value) => updateStudy("ankiShowPitchAccentNumbers", value)} />
          <ToggleRow setting="pitch-graph" label="Show pitch accent graph" description="Add the mobile-style pitch contour after revealing a reading." checked={settings.study.ankiShowPitchAccentGraph} onChange={(value) => updateStudy("ankiShowPitchAccentGraph", value)} />
          <ToggleRow setting="replay-audio" label="Show replay audio button" description="Add a pronunciation replay action beside the revealed answer." checked={settings.study.ankiShowReplayAudioButton} onChange={(value) => updateStudy("ankiShowReplayAudioButton", value)} />
        </></SettingsDisclosure> : null}
<SettingsDisclosure title="Anki export" description="Decks, fields and sentence export" icon="connection"><div data-settings-search="Anki export" data-search-keywords="AnkiConnect desktop sentences translations"><AnkiExportSettingsButton /></div></SettingsDisclosure>
<SettingsDisclosure title="Vocabulary audio" description="Pronunciation and voice actor" icon="audio">{settings.study.autoplayAudio ? <label data-settings-search="" className={styles.selectRow} htmlFor="settings-voice-actor"><span className={styles.preferenceLabel}><SettingsRowIcon setting="voice-actor"/><span><strong>Voice actor</strong><SettingsDescription>Prefer Kyoko, Kenichi, a random voice, or play both.</SettingsDescription></span></span><select aria-label="Voice actor" value={settings.study.vocabularyAudioVoice} onChange={(event) => updateStudy("vocabularyAudioVoice", event.target.value as WebSettings["study"]["vocabularyAudioVoice"])} id="settings-voice-actor"><option value="female">Female · Kyoko</option><option value="male">Male · Kenichi</option><option value="random">Random</option><option value="both">Both</option></select></label> : null}</SettingsDisclosure>
{status === "authenticated" && canUseReviewAsr(user?.data.username, isDemo) ? <ReviewAsrSetting enabled={settings.study.reviewAsrEnabled} onChange={(value) => updateStudy("reviewAsrEnabled", value)} /> : null}
<SettingsDisclosure title="Session size & presets" description="Batch limits, wrap-up and saved sessions" icon="limit"><label data-settings-search="" className={styles.selectRow} htmlFor="settings-wrap-up-size"><span className={styles.preferenceLabel}><SettingsRowIcon setting="wrap-up"/><span><strong>Wrap-up size</strong><SettingsDescription>Subjects left after choosing Wrap Up.</SettingsDescription></span></span><select aria-label="Wrap-up size" value={settings.study.reviewWrapUpSize} onChange={(event) => updateStudy("reviewWrapUpSize", Number(event.target.value))} id="settings-wrap-up-size">{[5, 10, 15, 20].map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
<ToggleRow setting="review-cap" label="Limit review batch size" description="Cap the number of reviews loaded into the queue." checked={settings.study.reviewBatchSizeEnabled} onChange={(value) => updateStudy("reviewBatchSizeEnabled", value)} />
{settings.study.reviewBatchSizeEnabled ? <label data-settings-search="" className={styles.selectRow} htmlFor="settings-review-batch-size"><span className={styles.preferenceLabel}><SettingsRowIcon setting="review-count"/><span><strong>Review batch size</strong><SettingsDescription>Number of subjects loaded per review session.</SettingsDescription></span></span><select aria-label="Review batch size" value={settings.study.reviewBatchSize} onChange={(event) => updateStudy("reviewBatchSize", Number(event.target.value))} id="settings-review-batch-size">{REVIEW_BATCH_SIZE_VALUES.map((value) => <option key={value} value={value}>{value}</option>)}</select></label> : null}
{settings.study.reviewBatchSizeEnabled ? <>
          <ToggleRow setting="review-presets" label="Review Presets" description="Choose up to 3 presets from the Home card." checked={settings.study.reviewPresetsEnabled} onChange={(value) => updateStudy("reviewPresetsEnabled", value)} />
          {settings.study.reviewPresetsEnabled ? <ReviewPresetsSettings presets={settings.study.reviewPresets} onChange={(value) => updateStudy("reviewPresets", value)} /> : null}
        </> : null}</SettingsDisclosure>
<SettingsDisclosure title="Accepted answers" description="Your synonyms and reading alternatives" icon="synonyms"><ToggleRow setting="synonyms" label="Accept user synonyms" description="Treat your WaniKani meaning synonyms as correct review answers." checked={settings.study.acceptUserSynonymsAsAnswers} onChange={(value) => updateStudy("acceptUserSynonymsAsAnswers", value)} />
<ToggleRow setting="add-synonym" label="Show + Synonym button" description="Show the synonym action when a meaning answer is paused as wrong." checked={settings.study.showAddSynonymButton} onChange={(value) => updateStudy("showAddSynonymButton", value)} />
<ToggleRow setting="onyomi" label="Accept any kanji on’yomi reading" description="Treat every accepted on’yomi as correct on kanji reading questions." checked={settings.study.acceptAnyKanjiOnyomiReading} onChange={(value) => updateStudy("acceptAnyKanjiOnyomiReading", value)} /></SettingsDisclosure>
<SettingsDisclosure title="Font practice" description="Varied Japanese typefaces and your font pool" icon="font"><div className={styles.jitaiRow}><div><strong>Jitai font randomization</strong><SettingsDescription>Randomize the Japanese prompt font per question from your selected pool. Hover over the prompt to reveal the standard font.</SettingsDescription></div><ToggleRow setting="font-shuffle" label="Enable Jitai" keywords="font fonts randomization custom upload ttf otf woff" description="" checked={settings.study.jitaiEnabled} onChange={(value) => updateStudy("jitaiEnabled", value)} /><div className={styles.fontGrid}>{BUILT_IN_JITAI_FONTS.map((font) => <label key={font.id} style={{ fontFamily: font.family }}><input type="checkbox" checked={settings.study.jitaiSelectedFontIds.includes(font.id)} onChange={() => toggleJitaiFont(font.id)} />{font.name} 日本語</label>)}{settings.study.jitaiCustomFonts.map((font) => <div key={font.id}><label style={{ fontFamily: `KakehashiJitai_${font.id.replace(/[^a-z0-9_]/gi, "_")}` }}><input type="checkbox" checked={settings.study.jitaiSelectedFontIds.includes(font.id)} onChange={() => toggleJitaiFont(font.id)} />{font.name} 日本語</label><button type="button" onClick={() => removeFont(font.id)} aria-label={`Remove ${font.name}`}><Trash2 size={15} aria-hidden /></button></div>)}</div><label className={styles.fontUpload}><FileUp size={16} aria-hidden />Upload font<input type="file" accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2" onChange={(event) => { void importFont(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label>{fontError ? <p className={styles.inlineError} role="alert">{fontError}</p> : null}</div></SettingsDisclosure></div>
    </section>

    {user && !isDemo && canAccessCustomSrs(username) && waniKaniUserId(user) ? <div data-settings-category="custom"><CustomSrsSettingsSection key={waniKaniUserId(user)} accountId={waniKaniUserId(user)} /></div> : null}

    <section data-settings-category="practice" className={styles.settingsSection} aria-labelledby="extra-study-reading-heading">
      <div className={styles.sectionIntro}><Check size={19} aria-hidden /><div><h2 id="extra-study-reading-heading">Extra study &amp; reading</h2><SettingsDescription>Set defaults for custom quizzes, listening practice, and books.</SettingsDescription></div></div>
      <Card padding="none" className={styles.preferenceCard}>
        <ToggleRow setting="shuffle-subjects" label="Shuffle subjects" description="Randomize selected subjects before an extra study session starts." checked={settings.study.shuffleSubjects} onChange={(value) => updateStudy("shuffleSubjects", value)} />
        <ToggleRow setting="listening-translation" label="Show listening translation control" description="Add a reveal button to anime listening prompts. Translations stay hidden until you choose to show them." checked={settings.study.showListeningTranslation} onChange={(value) => updateStudy("showListeningTranslation", value)} />
        <div data-settings-search="" className={styles.animePickerRow}><span><strong>Anime listening sources</strong><SettingsDescription>Choose visually or sync the shows you watch on MyAnimeList or AniList.</SettingsDescription></span><AnimePicker selectedSources={settings.study.immersionKitAnimeSources} onChange={(sources) => updateStudy("immersionKitAnimeSources", sources)} label="Anime listening sources" syncUsernames={{ myanimelist: settings.integrations.myAnimeListUsername, anilist: settings.integrations.aniListUsername }} onSyncUsernameChange={updateAnimeUsername} /></div>
        <label data-settings-search="" className={styles.selectRow} htmlFor="settings-epub-daily-goal"><span className={styles.preferenceLabel}><SettingsRowIcon setting="epub-goal"/><span><strong>EPUB daily goal</strong><SettingsDescription>Active reading time counted locally while a book is open.</SettingsDescription></span></span><select aria-label="EPUB daily goal" value={settings.study.epubDailyGoalMinutes} onChange={(event) => updateStudy("epubDailyGoalMinutes", Number(event.target.value))} id="settings-epub-daily-goal">{[5, 10, 15, 20, 30, 45, 60].map((value) => <option key={value} value={value}>{value} minutes</option>)}</select></label>
      </Card>
    </section>

    <section data-settings-category="context" className={styles.settingsSection} aria-labelledby="subject-details-heading">
      <div className={styles.sectionIntro}><BookOpenText size={19} aria-hidden /><div><h2 id="subject-details-heading">Subject details</h2><SettingsDescription>Choose the extra learning aids shown on radical, kanji, and vocabulary pages.</SettingsDescription></div></div>
      <Card padding="none" className={styles.preferenceCard}>
        <ToggleRow setting="pitch-graph" label="Show pitch accent" description="Add pitch patterns to kanji and vocabulary readings." checked={settings.subjectDetails.showPitchAccent} onChange={(value) => updateSubjectDetails("showPitchAccent", value)} />
        <ToggleRow setting="reading-examples" label="Examples by kanji reading" description="Group vocabulary examples under the kanji reading they use." checked={settings.subjectDetails.showKanjiReadingExamples} onChange={(value) => updateSubjectDetails("showKanjiReadingExamples", value)} />
        <ToggleRow setting="stroke-animation" label="Show kanji stroke order" description="Add an animated Stroke tab to kanji details." checked={settings.subjectDetails.showStrokeOrder} onChange={(value) => updateSubjectDetails("showStrokeOrder", value)} />
        <ToggleRow setting="patterns" label="Show vocabulary patterns of use" description="Add selectable collocation patterns and examples to vocabulary context." checked={settings.subjectDetails.showPatternsOfUse} onChange={(value) => updateSubjectDetails("showPatternsOfUse", value)} />
        <ToggleRow setting="wk-context" label="Show WaniKani context sentences" description="Include the official example sentences supplied with vocabulary subjects." checked={settings.subjectDetails.showContextSentences} onChange={(value) => updateSubjectDetails("showContextSentences", value)} />
        <ToggleRow setting="media-context" label="Show anime context examples" description="Look up an ImmersionKit scene using your saved anime source preferences." checked={settings.subjectDetails.showImmersionExamples} onChange={(value) => updateSubjectDetails("showImmersionExamples", value)} />
        {!isDemo && isPortegoUsername(username) ? <ToggleRow setting="media-context" label="YouGlish Context" description="Add a YouGlish source in vocabulary Context tabs to find Japanese video examples of the current word. Loads YouGlish and YouTube when selected." checked={settings.subjectDetails.showYouGlishContext === true} onChange={(value) => updateSubjectDetails("showYouGlishContext", value)} /> : null}
      </Card>
    </section>

    <section data-settings-category="reading" className={styles.settingsSection} aria-labelledby="reader-integrations-heading">
      <div className={styles.sectionIntro}><BookOpenText size={19} /><div><h2 id="reader-integrations-heading">Reader interactions</h2><SettingsDescription>Use the same word selection and recognition behavior across manga, news, lyrics, video, and books.</SettingsDescription></div></div>
      <Card padding="none" className={styles.preferenceCard}>
        <label data-settings-search="" className={styles.selectRow} htmlFor="settings-word-details"><span className={styles.preferenceLabel}><SettingsRowIcon setting="word-interaction"/><span><strong>Word details</strong><SettingsDescription>Click keeps hover as a visual highlight only. Hover opens details as soon as the pointer enters a word.</SettingsDescription></span></span><select aria-label="Word details" value={settings.reader.detailsInteraction} onChange={(event) => updateReader("detailsInteraction", event.target.value as WebSettings["reader"]["detailsInteraction"])} id="settings-word-details"><option value="click">Click</option><option value="hover">Hover</option></select></label>
        <ReaderRecognitionCards value={settings.reader.recognitionMode} onChange={(value) => updateReader("recognitionMode", value)} />
        {isDemo ? <div id="jpdb-api-key" className={`${styles.selectRow} ${styles.settingsAnchor}`}><span><strong>JPDB included in the demo</strong><SettingsDescription>Word readings, definitions, and Japanese-to-English translations are ready to try. No personal API key is needed.</SettingsDescription></span></div> : <label data-settings-search="" id="jpdb-api-key" className={`${styles.selectRow} ${styles.settingsAnchor}`}><span className={styles.preferenceLabel}><SettingsRowIcon setting="jpdb-key"/><span><strong>JPDB API key</strong><SettingsDescription>Saved only in this browser and sent through Kakehashi when you analyze Japanese, translate a manga selection, song lyrics, or a video transcript. Copy your free key from JPDB account settings.</SettingsDescription></span></span><input className={styles.textInput} type="password" autoComplete="off" spellCheck={false} value={settings.integrations.jpdbApiKey} onChange={(event) => update((settings) => ({ ...settings, integrations: { ...settings.integrations, jpdbApiKey: event.target.value } }))} placeholder="Paste JPDB key" /></label>}
        <ToggleRow setting="lyric-translation" label="English lyric translations" description={isDemo || settings.integrations.jpdbApiKey.trim() ? "Show JPDB machine translations beneath each Japanese lyric line." : "Save a JPDB API key to enable line-by-line song translations."} checked={settings.study.songsLyricsLineTranslationsEnabled} disabled={!isDemo && !settings.integrations.jpdbApiKey.trim()} onChange={(value) => updateStudy("songsLyricsLineTranslationsEnabled", value)} />
      </Card>
    </section>

    <section data-settings-category="workspace" className={styles.settingsSection} aria-labelledby="workspace-heading">
      <div className={styles.sectionIntro}><LayoutDashboard size={19} /><div><h2 id="workspace-heading">Workspace layout</h2><SettingsDescription>Choose your desktop navbar tabs, trim optional destinations, and arrange dashboard sections.</SettingsDescription></div></div>
      <div className={styles.workspaceOptions}>
        <Card padding="none" className={styles.preferenceCard}>
          <div className={styles.subsectionHead}><h3>Desktop navbar tabs</h3><p>{settings.workspace.navbarTabs.filter((id) => id !== "notebooks" || notebooksAllowed).length} shown. Home and Level are fixed; other tabs stay in More unless hidden below.</p></div>
          {NAVBAR_TAB_OPTIONS.filter((option) => option.id !== "notebooks" || notebooksAllowed).map((option) => {
            const checked = settings.workspace.navbarTabs.includes(option.id);
            const required = REQUIRED_NAVBAR_TABS.has(option.id);
            const description = required ? `${option.description} Always shown.` : option.description;
            return <ToggleRow icon={<SettingsIcon name={NAVIGATION_SETTINGS_ICONS[option.id]} size={20} className={styles.rowIcon} />} key={option.id} label={option.label} description={description} checked={checked} disabled={required} onChange={() => toggleNavbarTab(option.id)} />;
          })}
          <div className={styles.subsectionHead}><h3>More menu</h3><p>Choose which optional destinations appear in More and in standalone header shortcuts.</p></div>
          {OPTIONAL_NAV_ITEMS.map((id) => <ToggleRow icon={<SettingsIcon name={NAVIGATION_SETTINGS_ICONS[id]} size={20} className={styles.rowIcon} />} key={id} label={WORKSPACE_LABELS[id]} description={`Show ${WORKSPACE_LABELS[id].toLocaleLowerCase()} in More and related shortcuts.`} checked={settings.workspace.visibleNav.includes(id)} onChange={() => toggleNav(id)} />)}
        </Card>
        <DashboardLayoutEditor settings={settings} onChange={update} customSrsAccessible={!isDemo && canAccessCustomSrs(username)} studyPacePlannerAccessible={canAccessLevelGoals(user?.data.username)} />
      </div>
    </section>

    <div data-settings-category="bunpro"><BunproSettings><BunproReviewPreferences study={settings.study} onChange={(patch) => update((settings) => ({ ...settings, study: { ...settings.study, ...patch } }))} /></BunproSettings></div>

    <section data-settings-category="account" data-settings-search="" className={styles.settingsSection} aria-labelledby="account-heading">
      <div className={styles.sectionIntro}><ShieldUser size={19} aria-hidden /><div><h2 id="account-heading">Account</h2><SettingsDescription>Manage the active WaniKani session on this browser.</SettingsDescription></div></div>
      <Card padding="none" className={styles.preferenceCard}>
        <div className={styles.accountRow}>
          <span>
            <strong>Sign out</strong>
            <SettingsDescription>Your settings and locally stored reading data will stay on this device.</SettingsDescription>
            {signOutError ? <small className={styles.inlineError} role="alert">{signOutError}</small> : null}
          </span>
          <Button type="button" tone="danger" state={signingOut ? "loading" : signOutError ? "error" : "idle"} onClick={() => void handleSignOut()}>
            {!signingOut && !signOutError ? <LogOut size={16} aria-hidden /> : null}
            {signingOut ? "Signing out…" : signOutError ? "Try again" : "Sign out"}
          </Button>
        </div>
      </Card>
    </section>
    </SettingsSearch>
  </main>;
}

function DashboardLayoutEditor({ settings, onChange, customSrsAccessible, studyPacePlannerAccessible }: { settings: WebSettings; onChange: (change: WebSettingsUpdate) => boolean; customSrsAccessible: boolean; studyPacePlannerAccessible: boolean }) {
  const [draggedId, setDraggedId] = useState<DashboardSectionId | null>(null);
  const draggedIdRef = useRef<DashboardSectionId | null>(null);
  const [dropTargetId, setDropTargetId] = useState<DashboardSectionId | "available" | "end" | null>(null);
  const [canvasDropTarget, setCanvasDropTarget] = useState<DashboardCanvasDropTarget | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const hidden = new Set(settings.workspace.hiddenDashboard);
  const isEditableSection = (id: string): id is DashboardSectionId => DASHBOARD_DEFINITION_BY_ID.has(id as DashboardSectionId) && (id !== "custom-vocabulary" || customSrsAccessible);
  const editableIds = settings.workspace.dashboardOrder.filter(isEditableSection);
  const activeIds = editableIds.filter((id) => !hidden.has(id));
  const availableIds = editableIds.filter((id) => hidden.has(id));
  const rowStarts = settings.workspace.dashboardRowStarts ?? [];

  const saveLayout = (nextActive: DashboardSectionId[], nextAvailable: DashboardSectionId[], message: string, nextRowStarts = rowStarts) => {
    const nextOrder: string[] = [...nextActive, ...nextAvailable];
    // Keep restricted widgets' saved positions and visibility while editing the available layout.
    settings.workspace.dashboardOrder.forEach((id, index) => {
      if (!isEditableSection(id)) nextOrder.splice(index, 0, id);
    });
    const saved = onChange((settings) => ({
      ...settings,
      workspace: {
        ...settings.workspace,
        dashboardOrder: nextOrder,
        hiddenDashboard: [...nextAvailable, ...settings.workspace.hiddenDashboard.filter((id) => !isEditableSection(id))],
        dashboardRowStarts: [...new Set([...nextRowStarts.filter((id) => nextActive.includes(id) && id !== nextActive[0]), ...rowStarts.filter((id) => !isEditableSection(id))])],
      },
    }));
    if (saved) setAnnouncement(message);
  };
  const addSection = (id: DashboardSectionId, beforeId?: DashboardSectionId) => {
    const nextActive = [...activeIds];
    const targetIndex = beforeId ? nextActive.indexOf(beforeId) : -1;
    if (targetIndex >= 0) nextActive.splice(targetIndex, 0, id);
    else nextActive.push(id);
    saveLayout(nextActive, availableIds.filter((item) => item !== id), `${DASHBOARD_DEFINITION_BY_ID.get(id)?.label} added to the dashboard.`);
  };
  const hideSection = (id: DashboardSectionId) => saveLayout(activeIds.filter((item) => item !== id), [...availableIds, id], `${DASHBOARD_DEFINITION_BY_ID.get(id)?.label} hidden.`);
  const moveSection = (id: DashboardSectionId, offset: -1 | 1) => {
    const index = activeIds.indexOf(id);
    const targetIndex = index + offset;
    if (targetIndex < 0 || targetIndex >= activeIds.length) return;
    const next = [...activeIds];
    [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
    saveLayout(next, availableIds, `${DASHBOARD_DEFINITION_BY_ID.get(id)?.label} moved ${offset < 0 ? "up" : "down"}.`);
  };
  const resizeSection = (id: DashboardSectionId, width: DashboardSectionWidth) => {
    const saved = onChange((settings) => ({ ...settings, workspace: { ...settings.workspace, dashboardWidths: { ...settings.workspace.dashboardWidths, [id]: width } } }));
    if (saved) setAnnouncement(`${DASHBOARD_DEFINITION_BY_ID.get(id)?.label} set to ${DASHBOARD_WIDTH_NAMES[width]}.`);
  };
  const restoreDashboard = () => {
    const saved = onChange((settings) => ({ ...settings, workspace: { ...settings.workspace, dashboardOrder: [...DEFAULT_DASHBOARD_SECTION_ORDER], hiddenDashboard: [...DEFAULT_HIDDEN_DASHBOARD_SECTIONS], dashboardWidths: { ...DEFAULT_DASHBOARD_SECTION_WIDTHS }, dashboardRowStarts: [], studyPacePlannerEnabled: false } }));
    if (saved) setAnnouncement("Dashboard layout restored to its default sections and sizes.");
  };
  const startDrag = (event: DragEvent<HTMLElement>, id: DashboardSectionId) => {
    draggedIdRef.current = id;
    setDraggedId(id);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", id);
  };
  const sourceFromDrop = (event: DragEvent<HTMLElement>) => {
    const transferredId = event.dataTransfer.getData("text/plain");
    const source = transferredId || draggedIdRef.current;
    return source && editableIds.includes(source as DashboardSectionId) ? source as DashboardSectionId : null;
  };
  const finishDrag = () => { draggedIdRef.current = null; setDraggedId(null); setDropTargetId(null); setCanvasDropTarget(null); };
  const canvasTargetFromEvent = (event: DragEvent<HTMLOListElement>) => {
    const list = event.currentTarget;
    const listBounds = list.getBoundingClientRect();
    const computed = window.getComputedStyle(list);
    const paddingLeft = Number.parseFloat(computed.paddingLeft) || 0;
    const paddingRight = Number.parseFloat(computed.paddingRight) || 0;
    const paddingTop = Number.parseFloat(computed.paddingTop) || 0;
    const paddingBottom = Number.parseFloat(computed.paddingBottom) || 0;
    const items = [...list.querySelectorAll<HTMLElement>(":scope > li[data-editor-section]")].map((item) => {
      const bounds = item.getBoundingClientRect();
      return { id: item.dataset.editorSection as DashboardSectionId, left: bounds.left, top: bounds.top, right: bounds.right, bottom: bounds.bottom };
    });
    const target = dashboardCanvasDropTarget(items, { x: event.clientX, y: event.clientY }, { left: listBounds.left + paddingLeft, top: listBounds.top + paddingTop, right: listBounds.right - paddingRight, bottom: listBounds.bottom - paddingBottom });
    if (!target) return null;
    return { ...target, indicator: { ...target.indicator, left: target.indicator.left - listBounds.left, top: target.indicator.top - listBounds.top } };
  };
  const dragOverCanvas = (event: DragEvent<HTMLOListElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setDropTargetId(null);
    setCanvasDropTarget(canvasTargetFromEvent(event));
  };
  const dropOnCanvas = (event: DragEvent<HTMLOListElement>) => {
    event.preventDefault();
    const source = sourceFromDrop(event);
    const target = canvasTargetFromEvent(event) ?? canvasDropTarget;
    if (!source || !target || (source === target.beforeId && target.kind === "item")) return finishDrag();
    const nextActive = activeIds.filter((id) => id !== source);
    const targetIndex = target.beforeId === source ? Math.min(activeIds.indexOf(source), nextActive.length) : target.beforeId ? nextActive.indexOf(target.beforeId) : -1;
    nextActive.splice(targetIndex >= 0 ? targetIndex : nextActive.length, 0, source);
    const nextRowStarts = rowStarts.filter((id) => id !== source);
    if (target.kind === "row") nextRowStarts.push(source);
    saveLayout(nextActive, availableIds.filter((id) => id !== source), `${DASHBOARD_DEFINITION_BY_ID.get(source)?.label} ${target.kind === "row" ? "moved to a new row" : "moved"}.`, nextRowStarts);
    finishDrag();
  };
  const dropAtEnd = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    const source = sourceFromDrop(event);
    if (!source) return finishDrag();
    if (availableIds.includes(source)) addSection(source);
    else saveLayout([...activeIds.filter((item) => item !== source), source], availableIds, `${DASHBOARD_DEFINITION_BY_ID.get(source)?.label} moved to the end.`, rowStarts.filter((id) => id !== source));
    finishDrag();
  };
  const dropToAvailable = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    const source = sourceFromDrop(event);
    if (source && activeIds.includes(source)) hideSection(source);
    finishDrag();
  };

  return <Card data-settings-search="Dashboard layout" padding="none" className={`${styles.preferenceCard} ${styles.dashboardEditor}`}>
    <div className={`${styles.subsectionHead} ${styles.dashboardEditorHead}`}><div><h3>Dashboard canvas</h3><p>Drag widgets inline, then choose the width that fits each one. Preview values are placeholders; the structure matches the live dashboard.</p></div><button type="button" className={styles.restoreDashboardButton} onClick={restoreDashboard}><RotateCcw size={15} aria-hidden /> Restore dashboard</button></div>
    <div className={styles.editorCanvas}>
      <div className={styles.layoutCanvas}>
        <div className={styles.editorColumnHead}><h4>On your dashboard</h4><span>{activeIds.length} shown</span></div>
        <ol className={styles.dashboardSectionList} aria-label="Visible dashboard sections" data-drag-active={Boolean(draggedId) || undefined} onDragOver={dragOverCanvas} onDrop={dropOnCanvas}>
          {activeIds.map((id, index) => {
            const definition = DASHBOARD_DEFINITION_BY_ID.get(id)!;
            const width = settings.workspace.dashboardWidths[id] ?? definition.defaultWidth;
            return <li key={id} draggable onDragStart={(event) => startDrag(event, id)} onDragEnd={finishDrag} data-dragging={draggedId === id || undefined} data-editor-section={id} data-editor-width={width} data-editor-row-start={rowStarts.includes(id) || undefined} style={{ "--editor-section-span": width } as React.CSSProperties}>
              <div className={styles.widgetToolbar}>
                <span className={styles.dragHandle} aria-hidden title={`Drag ${definition.label}`}><GripVertical size={17} /></span>
                <span className={styles.widgetToolbarTitle}><strong>{definition.label}</strong><SettingsDescription>{definition.source} · layout preview</SettingsDescription></span>
                <span className={styles.widthOptions} role="group" aria-label={`Width for ${definition.label}`}>{definition.allowedWidths.map((option) => <button type="button" key={option} aria-pressed={width === option} aria-label={`Set ${definition.label} to ${DASHBOARD_WIDTH_NAMES[option]}`} title={DASHBOARD_WIDTH_NAMES[option]} onClick={() => resizeSection(id, option)}>{DASHBOARD_WIDTH_LABELS[option]}</button>)}</span>
                <span className={styles.sectionCardActions}>
                  <button type="button" disabled={index === 0} onClick={() => moveSection(id, -1)} aria-label={`Move ${definition.label} up`}><ArrowUp size={15} aria-hidden /></button>
                  <button type="button" disabled={index === activeIds.length - 1} onClick={() => moveSection(id, 1)} aria-label={`Move ${definition.label} down`}><ArrowDown size={15} aria-hidden /></button>
                  <button type="button" onClick={() => hideSection(id)} aria-label={`Hide ${definition.label}`}><EyeOff size={15} aria-hidden /></button>
                </span>
              </div>
              <DashboardWidgetPreview id={id} />
              {id === "forecast" && studyPacePlannerAccessible ? <ToggleRow setting="pace" label="Plan your pace" description="Show the pace planner inside Review forecast." checked={settings.workspace.studyPacePlannerEnabled} onChange={(value) => onChange((settings) => ({ ...settings, workspace: { ...settings.workspace, studyPacePlannerEnabled: value } }))} /> : null}
            </li>;
          })}
          {draggedId && canvasDropTarget ? <li className={styles.dashboardDropIndicator} data-drop-kind={canvasDropTarget.kind} aria-hidden style={{ left: canvasDropTarget.indicator.left, top: canvasDropTarget.indicator.top, width: canvasDropTarget.indicator.width, height: canvasDropTarget.indicator.height }} /> : null}
        </ol>
        <div className={styles.endDropZone} data-drop-target={dropTargetId === "end" || undefined} onDragOver={(event) => { event.preventDefault(); setCanvasDropTarget(null); setDropTargetId("end"); }} onDrop={dropAtEnd}>Drop here to place a widget last</div>
      </div>
      <div className={styles.availableTray} data-available-drop={dropTargetId === "available" || undefined} onDragOver={(event) => { event.preventDefault(); setCanvasDropTarget(null); if (draggedId && activeIds.includes(draggedId)) setDropTargetId("available"); }} onDrop={dropToAvailable}>
        <div className={styles.editorColumnHead}><div><h4>Available widgets</h4><p>Drag one into the canvas or add it at the end.</p></div><span>{availableIds.length} hidden</span></div>
        {availableIds.length ? <ul className={styles.availableSectionList}>{availableIds.map((id) => {
          const definition = DASHBOARD_DEFINITION_BY_ID.get(id)!;
          return <li key={id} draggable onDragStart={(event) => startDrag(event, id)} onDragEnd={finishDrag} data-available-section={id} data-dragging={draggedId === id || undefined}>
            <div className={styles.widgetToolbar}><span className={styles.dragHandle} aria-hidden title={`Drag ${definition.label}`}><GripVertical size={17} /></span><span className={styles.widgetToolbarTitle}><strong>{definition.label}</strong><SettingsDescription>{definition.source}</SettingsDescription></span><button type="button" className={styles.addSectionButton} onClick={() => addSection(id)} aria-label={`Add ${definition.label}`}><Plus size={15} aria-hidden /> Add</button></div>
            <DashboardWidgetPreview id={id} density="catalog" />
            <p className={styles.availableDescription}>{definition.description}</p>
          </li>;
        })}</ul> : <p className={styles.allSectionsShown}>Every available widget is on your dashboard. Drag a visible widget here to hide it.</p>}
      </div>
    </div>
    <span className="sr-only" role="status" aria-live="polite">{announcement}</span>
  </Card>;
}

export function JapaneseVoiceDownloadSetting() {
  const voice = useJapaneseVoice();
  if (voice.downloaded) return null;

  const checking = !voice.checked;
  const downloading = voice.activity === "downloading";
  const unavailable = voice.checked && !voice.supported;
  const buttonLabel = checking
    ? "Checking…"
    : unavailable
      ? "Unavailable"
      : downloading
        ? "Cancel download"
        : voice.error
          ? "Retry download"
          : `Download voice · ${JAPANESE_VOICE_DOWNLOAD_LABEL}`;

  return <section data-settings-category="voice" data-settings-search="" id="japanese-voice" className={`${styles.settingsSection} ${styles.settingsAnchor}`} aria-labelledby="japanese-voice-heading">
    <div className={styles.sectionIntro}><Volume2 size={19} aria-hidden /><div><h2 id="japanese-voice-heading">Japanese voice</h2><SettingsDescription>Optional local speech for context sentences and JLPT listening practice.</SettingsDescription></div></div>
    <Card padding="none" className={styles.preferenceCard}>
      <div className={styles.downloadRow}>
        <span className={styles.preferenceLabel}><SettingsRowIcon setting="offline-audio" /><span>
          <strong>Japanese context voice</strong>
          {voice.error
            ? <small className={styles.inlineError} role="alert">{voice.error}</small>
            : <SettingsDescription>{checking
              ? "Checking whether this browser can save and run the voice…"
              : unavailable
                ? "This browser cannot save or run the optional voice. Context sentences remain readable."
                : downloading && voice.message
                  ? voice.message
                  : `Download ${JAPANESE_VOICE_NAME} once and keep it in this browser (${JAPANESE_VOICE_DOWNLOAD_LABEL}).`}</SettingsDescription>}
        </span></span>
        <Button type="button" size="small" disabled={checking || unavailable} interactiveWhileLoading={downloading} state={downloading ? "loading" : voice.error ? "error" : "idle"} onClick={() => downloading ? voice.cancelDownload() : void voice.download()}>
          {!checking && !unavailable && !downloading && !voice.error ? <Download size={15} aria-hidden /> : null}
          {buttonLabel}
        </Button>
      </div>
    </Card>
  </section>;
}
