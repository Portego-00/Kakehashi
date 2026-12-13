import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DASHBOARD_SECTIONS, DEFAULT_WEB_SETTINGS, settingsStorageKey } from "../settings";
import { JapaneseVoiceDownloadSetting, SettingsWorkspace } from "./SettingsWorkspace";

const voiceMock = vi.hoisted(() => ({
  checked: true,
  supported: true,
  downloaded: true,
  activity: "idle" as "idle" | "downloading" | "synthesizing" | "playing",
  progress: null as number | null,
  message: null as string | null,
  error: null as string | null,
  download: vi.fn(),
  cancelDownload: vi.fn(),
}));
const sessionMock = vi.hoisted(() => ({
  status: "authenticated",
  user: { data: { username: "Tester" } },
  isDemo: false,
  signOut: vi.fn<() => Promise<void>>(),
}));
const routerMock = vi.hoisted(() => ({
  replace: vi.fn<(href: string) => void>(),
}));

// Persistence tests isolate the navigation/disclosure layer; its accessible flows are tested separately.
vi.mock("./SettingsSearch", () => ({ SettingsSearch: ({children,actions}: {children:React.ReactNode;actions:React.ReactNode}) => <>{actions}{children}</> }));
vi.mock("./settings-disclosure", () => ({ SettingsDisclosure: ({children,title}: {children:React.ReactNode;title:string}) => <div><h3>{title}</h3>{children}</div> }));

vi.mock("@/lib/session", () => ({
  useSession: () => sessionMock,
}));

vi.mock("next/navigation", () => ({ useRouter: () => routerMock }));

vi.mock("@/lib/theme", () => ({
  useTheme: () => ({ theme: "light", resolvedTheme: "light", setTheme: vi.fn() }),
}));

vi.mock("@/features/bunpro/BunproSettings", () => ({ BunproSettings: () => null }));
vi.mock("@/features/anime/AnimePicker", () => ({ AnimePicker: () => null }));
vi.mock("@/features/dashboard/DashboardWidgetPreview", () => ({ DashboardWidgetPreview: ({ id }: { id: string }) => <div data-widget-preview={id} /> }));
vi.mock("@/features/speech/use-japanese-voice", () => ({ useJapaneseVoice: () => voiceMock }));

beforeEach(() => {
  sessionMock.status = "authenticated";
  sessionMock.user.data.username = "Tester";
  sessionMock.isDemo = false;
  Object.assign(voiceMock, {
    checked: true,
    supported: true,
    downloaded: true,
    activity: "idle",
    progress: null,
    message: null,
    error: null,
  });
  voiceMock.download.mockReset();
  voiceMock.cancelDownload.mockReset();
  sessionMock.signOut.mockReset().mockResolvedValue(undefined);
  routerMock.replace.mockReset();
});

it("offers default-off YouGlish Context only to Portego and persists the choice", async () => {
  localStorage.clear();
  expect(DEFAULT_WEB_SETTINGS.subjectDetails.showYouGlishContext).toBe(false);
  const view = render(<SettingsWorkspace />);
  expect(screen.queryByRole("checkbox", { name: /YouGlish Context/ })).toBeNull();
  sessionMock.user.data.username = "Portego";
  view.rerender(<SettingsWorkspace />);
  const toggle = await screen.findByRole("checkbox", { name: /YouGlish Context/ });
  expect(toggle).not.toBeChecked();
  fireEvent.click(toggle);
  await waitFor(() => expect(JSON.parse(localStorage.getItem(settingsStorageKey("Portego"))!).subjectDetails.showYouGlishContext).toBe(true));
  view.unmount();
  render(<SettingsWorkspace />);
  expect(await screen.findByRole("checkbox", { name: /YouGlish Context/ })).toBeChecked();
});

it("includes JPDB tools in the demo without showing a personal credential field", async () => {
  window.localStorage.clear();
  sessionMock.isDemo = true;
  render(<SettingsWorkspace />);
  expect(screen.getByText("JPDB included in the demo")).toBeInTheDocument();
  expect(screen.queryByPlaceholderText("Paste JPDB key")).not.toBeInTheDocument();
  expect(screen.getByRole("checkbox", { name: /English lyric translations/ })).toBeEnabled();
});

it("saves the Multiple Choice setting from Reviews with its Anki explanation", async () => {
  localStorage.clear();
  render(<SettingsWorkspace />);
  const toggle = await screen.findByRole("radio", { name: "Multiple choice" });
  expect(toggle).toHaveAttribute("aria-checked", "false");
  fireEvent.click(toggle);
  await waitFor(() => expect(JSON.parse(localStorage.getItem(settingsStorageKey("Tester"))!).study.reviewMultipleChoiceEnabled).toBe(true));
  expect(toggle).toHaveAttribute("aria-checked", "true");
});

function dataTransfer() {
  const values = new Map<string, string>();
  return {
    effectAllowed: "none",
    getData: (type: string) => values.get(type) ?? "",
    setData: (type: string, value: string) => { values.set(type, value); },
  } as unknown as DataTransfer;
}

it("saves vocabulary unlock counts from advanced lesson preferences", async () => {
  localStorage.clear();
  render(<SettingsWorkspace />);
  const advanced = screen.getByRole("heading", { name: "Advanced lesson preferences" }).parentElement!;
  const toggle = within(advanced).getByRole("checkbox", { name: /Vocabulary unlock counts/ });
  expect(toggle).not.toBeChecked();
  fireEvent.click(toggle);
  await waitFor(() => expect(JSON.parse(localStorage.getItem(settingsStorageKey("Tester"))!).study.showLessonVocabularyUnlockCounts).toBe(true));
  expect(toggle).toBeChecked();
});

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return { left, top, right: left + width, bottom: top + height, width, height, x: left, y: top, toJSON: () => ({}) } as DOMRect;
}

function fireDrag(element: HTMLElement, type: "dragover" | "drop", clientX: number, clientY: number, transfer: DataTransfer) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(event, { clientX: { value: clientX }, clientY: { value: clientY }, dataTransfer: { value: transfer } });
  fireEvent(element, event);
}

describe("project support links", () => {
  beforeEach(() => window.localStorage.clear());

  it("links to the GitHub project and Patreon from settings", () => {
    render(<SettingsWorkspace />);

    expect(screen.getAllByRole("heading", { level: 2 }).slice(0, 2).map((heading) => heading.textContent)).toEqual(["Profile", "Support Kakehashi"]);

    const github = screen.getByRole("link", { name: /Star Kakehashi on GitHub/ });
    expect(github).toHaveAttribute("href", "https://github.com/Portego-00/Kakehashi");
    expect(github).toHaveAttribute("target", "_blank");
    expect(github).toHaveAttribute("rel", "noopener noreferrer");
    expect(github).toHaveTextContent("Free");
    expect(github.querySelector("svg")).toBeInTheDocument();

    const patreon = screen.getByRole("link", { name: /Support Kakehashi on Patreon/ });
    expect(patreon).toHaveAttribute("href", "https://www.patreon.com/15731284/join");
    expect(patreon).toHaveAttribute("target", "_blank");
    expect(patreon).toHaveAttribute("rel", "noopener noreferrer");
    expect(patreon).toHaveTextContent("Paid");
  });
});

describe("account sign out", () => {
  beforeEach(() => window.localStorage.clear());

  it("places sign out at the bottom of settings and returns to login", async () => {
    render(<SettingsWorkspace />);

    const accountHeading = screen.getByRole("heading", { level: 2, name: "Account" });
    const accountSection = accountHeading.closest("section");
    expect(accountSection).toBe(document.querySelector("main section:last-child"));

    fireEvent.click(within(accountSection!).getByRole("button", { name: "Sign out" }));

    expect(sessionMock.signOut).toHaveBeenCalledOnce();
    await waitFor(() => expect(routerMock.replace).toHaveBeenCalledWith("/login"));
  });

  it("keeps the action available and explains when sign out fails", async () => {
    sessionMock.signOut.mockRejectedValueOnce(new Error("Sign out is temporarily unavailable."));
    render(<SettingsWorkspace />);

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Sign out is temporarily unavailable.");
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
    expect(routerMock.replace).not.toHaveBeenCalled();
  });
});

describe("listening preferences", () => {
  beforeEach(() => window.localStorage.clear());

  it("persists whether listening translations are shown", () => {
    render(<SettingsWorkspace />);

    const toggle = screen.getByRole("checkbox", { name: /Show listening translation control/ });
    expect(toggle).toBeChecked();
    fireEvent.click(toggle);

    expect(toggle).not.toBeChecked();
    expect(JSON.parse(window.localStorage.getItem(settingsStorageKey("Tester")) ?? "{}").study.showListeningTranslation).toBe(false);
  });
});

describe("navbar tab preferences", () => {
  beforeEach(() => window.localStorage.clear());

  it("exposes notebooks to any signed-in account and persists any number of selected tabs", () => {
    render(<SettingsWorkspace />);

    const heading = screen.getByRole("heading", { level: 3, name: "Desktop navbar tabs" });
    const card = heading.parentElement?.parentElement;
    expect(card).not.toBeNull();
    const navbar = within(card!);
    const moreHeading = navbar.getByRole("heading", { level: 3, name: "More menu" });
    const navbarCheckboxes: HTMLInputElement[] = [];
    let row = heading.parentElement?.nextElementSibling;
    while (row && row !== moreHeading.parentElement) {
      const checkbox = row.querySelector<HTMLInputElement>('input[type="checkbox"]');
      if (checkbox) navbarCheckboxes.push(checkbox);
      row = row.nextElementSibling;
    }
    expect(navbarCheckboxes).toHaveLength(10);
    const [home, level, items, analytics, news, books, video, manga, songs, notebooks] = navbarCheckboxes;
    for (const [checkbox, name] of navbarCheckboxes.map((checkbox, index) => [checkbox, ["Home", "Level", "Items", "Analytics", "News", "Books", "Video", "Manga", "Songs", "Notebooks"][index]] as const)) {
      expect(checkbox).toHaveAccessibleName(new RegExp(`^${name}`));
    }
    for (const required of [home, level]) {
      expect(required).toBeChecked();
      expect(required).toBeDisabled();
    }
    for (const selected of [news, video, manga, songs]) expect(selected).toBeChecked();
    for (const optional of [items, analytics, books, notebooks]) {
      expect(optional).not.toBeChecked();
      expect(optional).toBeEnabled();
      fireEvent.click(optional);
      expect(optional).toBeChecked();
    }
    expect(JSON.parse(window.localStorage.getItem(settingsStorageKey("Tester")) ?? "{}").workspace.navbarTabs).toEqual([
      "home", "level", "items", "analytics", "news", "epubs", "video", "manga", "music", "notebooks",
    ]);
  });

  it.each([
    { username: "Tester", isDemo: true, status: "authenticated" },
    { username: "Portego", isDemo: true, status: "authenticated" },
    { username: "Tester", isDemo: false, status: "anonymous" },
  ])("hides notebooks settings for $status / $username with demo=$isDemo without erasing saved tabs", async ({ username, isDemo, status }) => {
    sessionMock.status = status;
    sessionMock.user.data.username = username;
    sessionMock.isDemo = isDemo;
    const key = settingsStorageKey(username);
    const saved = JSON.stringify({ ...DEFAULT_WEB_SETTINGS, workspace: { ...DEFAULT_WEB_SETTINGS.workspace, navbarTabs: ["home", "level", "notebooks"] } });
    window.localStorage.setItem(key, saved);
    render(<SettingsWorkspace />);
    expect(screen.queryByRole("checkbox", { name: /^Notebooks/ })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/^2 shown\./)).toBeInTheDocument());
    expect(window.localStorage.getItem(key)).toBe(saved);
  });

  it("refreshes the controls when another browser tab changes the saved navbar", async () => {
    render(<SettingsWorkspace />);
    const key = settingsStorageKey("Tester");
    const navigation = screen.getByRole("heading", { name: "Desktop navbar tabs" }).parentElement!.parentElement!;
    const items = within(navigation).getAllByRole("checkbox", { name: "Items" })[0];
    const news = within(navigation).getAllByRole("checkbox", { name: "News" })[0];

    window.localStorage.setItem(key, JSON.stringify({
      ...DEFAULT_WEB_SETTINGS,
      workspace: { ...DEFAULT_WEB_SETTINGS.workspace, navbarTabs: ["home", "level", "items"] },
    }));
    fireEvent(window, new StorageEvent("storage", { key }));

    await waitFor(() => expect(items).toBeChecked());
    expect(news).not.toBeChecked();
  });
});

describe("review question preferences", () => {
  beforeEach(() => window.localStorage.clear());

  it("offers mobile lesson settings and saves their values", async () => {
    render(<SettingsWorkspace />);
    const batch = screen.getByRole("combobox", { name: "Lesson batch size" });
    expect(within(batch).getAllByRole("option").map((option) => option.textContent)).toEqual(["2", "3", "4", "5", "6", "7", "8", "9", "10"]);
    const order = screen.getByRole("combobox", { name: "Lesson order" });
    expect(order).toHaveValue("random");
    expect(within(order).getByRole("option", { name: "Current level first" })).toBeInTheDocument();
    expect(within(order).getByRole("option", { name: "Newest unlocked first" })).toBeInTheDocument();
    fireEvent.change(batch, { target: { value: "4" } });
    fireEvent.change(order, { target: { value: "currentLevelFirst" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /Hide kana vocabulary/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Prioritize critical lesson items/ }));
    expect(screen.getByRole("checkbox", { name: /^Prioritize critical items/ })).toBeChecked();
    fireEvent.change(screen.getByRole("spinbutton", { name: "Apprentice lesson threshold" }), { target: { value: "100" } });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Guru lesson threshold" }), { target: { value: "250" } });
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem(settingsStorageKey("Tester"))!).study).toMatchObject({
      lessonsBatchSize: 4, lessonOrder: "currentLevelFirst", excludeKanaVocabularyFromLessons: true,
      prioritizeCriticalItems: true, apprenticeLessonThreshold: 100, guruLessonThreshold: 250,
    }));
  });

  it("persists interleaving and keeps it mutually exclusive with fixed type ordering", () => {
    const { unmount } = render(<SettingsWorkspace />);
    const order = screen.getByRole("combobox", { name: "Lesson order" });
    const toggle = screen.getByRole("checkbox", { name: "Interleave item types" });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    fireEvent.change(order, { target: { value: "lowestLevelFirst" } });
    expect(toggle).toBeChecked();
    fireEvent.change(order, { target: { value: "subject-type" } });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(order).toHaveValue("ascendingSubjectId");
    unmount();
    render(<SettingsWorkspace />);
    expect(screen.getByRole("checkbox", { name: "Interleave item types" })).toBeChecked();
    expect(screen.getByRole("combobox", { name: "Lesson order" })).toHaveValue("ascendingSubjectId");
  });

  it("saves the lesson batch minimum toggle", async () => {
    const { unmount } = render(<SettingsWorkspace />);
    const toggle = screen.getByRole("checkbox", { name: /Minimum radicals and kanji/ });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(toggle).toBeChecked();
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem(settingsStorageKey("Tester"))!).study.minimumRadicalKanjiPerBatchEnabled).toBe(true));
    unmount();
    render(<SettingsWorkspace />);
    await waitFor(() => expect(screen.getByRole("checkbox", { name: /Minimum radicals and kanji/ })).toBeChecked());
  });

  it("organizes lesson and review settings like the mobile app", () => {
    render(<SettingsWorkspace />);

    const lessonsHeading = screen.getByRole("heading", { level: 2, name: "Lessons" });
    const reviewsHeading = screen.getByRole("heading", { level: 2, name: "Reviews" });
    const lessonsSection = lessonsHeading.closest("section");
    const reviewsSection = reviewsHeading.closest("section");

    expect(lessonsSection).not.toBeNull();
    expect(reviewsSection).not.toBeNull();
    expect(within(lessonsSection!).getByRole("combobox", { name: "Lesson batch size" })).toBeInTheDocument();
    expect(within(lessonsSection!).getByRole("combobox", { name: "Lesson question order" })).toBeInTheDocument();
    expect(within(reviewsSection!).getByRole("heading", { level: 3, name: "Review order" })).toBeInTheDocument();
    expect(within(reviewsSection!).getByRole("radio", { name: "Anki cards" })).toBeInTheDocument();
    expect(within(reviewsSection!).getByText("Used by custom reviews.")).toBeInTheDocument();
    expect(within(reviewsSection!).queryByText(/custom lesson quizzes/i)).not.toBeInTheDocument();

    const studyHeadings = screen
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent)
      .filter((heading) => heading === "Lessons" || heading === "Reviews");
    expect(studyHeadings).toEqual(["Lessons", "Reviews"]);
  });

  it("distinguishes subject ordering from meaning and reading question ordering", () => {
    render(<SettingsWorkspace />);

    const reviewsSection = screen.getByRole("heading", { level: 2, name: "Reviews" }).closest("section");
    expect(reviewsSection).not.toBeNull();
    const reviews = within(reviewsSection!);

    const subjectOrder = reviews.getByRole("combobox", { name: "Review subject order" });
    expect(reviews.queryByRole("combobox", { name: "Review question order" })).not.toBeInTheDocument();
    fireEvent.click(reviews.getByRole("checkbox", { name: /Force meaning\/reading order/i }));
    const questionOrder = reviews.getByRole("combobox", { name: "Review question order" });
    expect(within(subjectOrder).getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Random",
      "Lower SRS first",
      "Higher SRS first",
      "Current level first",
      "Lowest level first",
      "Newest available first",
      "Oldest available first",
      "Most overdue first",
    ]);
    const questionOptions = within(questionOrder).getAllByRole("option").map((option) => option.textContent);
    expect(questionOptions).toEqual(expect.arrayContaining(["Meaning first", "Reading first"]));
    expect(questionOptions).not.toEqual(expect.arrayContaining(["All meanings first", "All readings first"]));
    expect(screen.queryByRole("combobox", { name: "Review order" })).not.toBeInTheDocument();
  });

  it("uses the familiar Anki mode name everywhere", () => {
    render(<SettingsWorkspace />);

    expect(screen.queryByRole("heading", { name: "Anki mode" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Anki cards" }));
    expect(screen.getByRole("heading", { name: "Anki mode" })).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "Answer mode" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Anki cards" })).toBeInTheDocument();
    expect(screen.queryByText(/Self-assessment cards/i)).not.toBeInTheDocument();
  });

  it("keeps wrong-answer details opt-in and saves the choice from Reviews settings", async () => {
    render(<SettingsWorkspace />);
    const toggle = await screen.findByRole("checkbox", { name: /^Show details on wrong answer/ });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(toggle).toBeChecked();
    const study = JSON.parse(window.localStorage.getItem(settingsStorageKey("Tester")) ?? "{}").study;
    expect(study.showDetailsOnWrongAnswer).toBe(true);
    expect(study.showAnswerStopSubjectDetails).toBe(false);
    fireEvent.click(toggle);
    expect(JSON.parse(window.localStorage.getItem(settingsStorageKey("Tester")) ?? "{}").study.showDetailsOnWrongAnswer).toBe(false);
  });

  it("groups the mobile-parity review controls and persists their choices", async () => {
    render(<SettingsWorkspace />);

    expect(await screen.findByRole("heading", { level: 2, name: "Reviews" })).toBeInTheDocument();

    const hideMetadataText = screen.getByRole("checkbox", { name: "Hide level & SRS text" });
    expect(hideMetadataText).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: /Show item level & SRS stage/i }));
    expect(hideMetadataText).toBeEnabled();
    fireEvent.click(hideMetadataText);
    fireEvent.click(screen.getByRole("checkbox", { name: /Show vocabulary frequency/i }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Vocabulary context sentence hints/i }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Answer feedback sounds/i }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Allow skipping reviews/i }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Accept user synonyms/i }));
    fireEvent.change(screen.getByRole("combobox", { name: /SRS progression/i }), { target: { value: "compact" } });
    fireEvent.click(screen.getByRole("radio", { name: "Anki cards" }));
    const requireTyping = screen.getByRole("checkbox", { name: /Require typing before burn/i });
    expect(requireTyping).not.toBeChecked();
    fireEvent.click(requireTyping);
    fireEvent.click(screen.getByRole("checkbox", { name: /Group meaning and reading/i }));
    fireEvent.change(screen.getByRole("combobox", { name: "Combined Anki details tab" }), { target: { value: "reading" } });
    fireEvent.change(screen.getByRole("combobox", { name: /Review character size/i }), { target: { value: "0.3" } });
    expect(screen.queryByRole("combobox", { name: /Review answer size/i })).not.toBeInTheDocument();

    const study = JSON.parse(window.localStorage.getItem(settingsStorageKey("Tester")) ?? "{}").study;
    expect(study).toMatchObject({
      showReviewItemLevelAndSrsStage: true,
      hideReviewItemLevelAndSrsStageText: true,
      showVocabularyFrequency: true,
      showVocabContextSentencesInReviews: true,
      answerFeedbackSoundEnabled: false,
      allowSkippingReviews: true,
      acceptUserSynonymsAsAnswers: !DEFAULT_WEB_SETTINGS.study.acceptUserSynonymsAsAnswers,
      srsProgressionCardDisplayMode: "compact",
      ankiMode: "both",
      requireTypingBeforeBurn: true,
      ankiGroupQuestions: true,
      ankiCombinedDetailsTab: "reading",
      reviewCharacterFontScale: 0.3,
    });
  }, 10_000);

  it("clears grouped grading when Anki mode no longer applies to both question types", async () => {
    render(<SettingsWorkspace />);
    fireEvent.click(await screen.findByRole("radio", { name: "Anki cards" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Group meaning and reading/i }));
    fireEvent.click(screen.getByRole("radio", { name: "Meanings" }));

    const study = JSON.parse(window.localStorage.getItem(settingsStorageKey("Tester")) ?? "{}").study;
    expect(study).toMatchObject({ ankiMode: "meaning", ankiGroupQuestions: false });
    expect(screen.getByText('Choose Both above to group meanings and readings.')).toBeInTheDocument();
  });
});

describe("Japanese context voice download", () => {
  it("keeps the missing voice in its own discoverable settings section", () => {
    Object.assign(voiceMock, { downloaded: false });
    render(<SettingsWorkspace />);

    const section = document.getElementById("japanese-voice");
    expect(section).toHaveAccessibleName("Japanese voice");
    expect(section).toContainElement(screen.getByRole("button", { name: "Download voice · about 400 MB" }));
  });

  it("downloads from settings when the voice is missing", () => {
    Object.assign(voiceMock, { downloaded: false });
    render(<SettingsWorkspace />);

    const download = screen.getByRole("button", { name: "Download voice · about 400 MB" });
    expect(document.getElementById("japanese-voice")).toContainElement(download);
    fireEvent.click(download);
    expect(voiceMock.download).toHaveBeenCalledOnce();
  });

  it("removes the entire download row once the voice is saved", () => {
    Object.assign(voiceMock, { downloaded: false });
    const { rerender } = render(<JapaneseVoiceDownloadSetting />);
    expect(screen.getByText("Japanese context voice")).toBeInTheDocument();

    Object.assign(voiceMock, { downloaded: true });
    rerender(<JapaneseVoiceDownloadSetting />);
    expect(screen.queryByText("Japanese context voice")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Download voice/u })).not.toBeInTheDocument();
  });

  it("keeps an in-progress download cancelable and failures retryable", () => {
    Object.assign(voiceMock, { downloaded: false, activity: "downloading", progress: 42, message: "Downloading voice model…" });
    const { rerender } = render(<JapaneseVoiceDownloadSetting />);
    const cancel = screen.getByRole("button", { name: "Cancel download" });
    expect(cancel).toBeEnabled();
    fireEvent.click(cancel);
    expect(voiceMock.cancelDownload).toHaveBeenCalledOnce();

    Object.assign(voiceMock, { activity: "idle", progress: null, message: null, error: "The download failed." });
    rerender(<JapaneseVoiceDownloadSetting />);
    expect(screen.getByRole("alert")).toHaveTextContent("The download failed.");
    fireEvent.click(screen.getByRole("button", { name: "Retry download" }));
    expect(voiceMock.download).toHaveBeenCalledOnce();
  });

  it("keeps a clear status visible while checking or when the browser is unsupported", () => {
    Object.assign(voiceMock, { downloaded: false, checked: false });
    const { rerender } = render(<JapaneseVoiceDownloadSetting />);
    expect(screen.getByRole("heading", { name: "Japanese voice" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Checking…" })).toBeDisabled();

    Object.assign(voiceMock, { checked: true, supported: false });
    rerender(<JapaneseVoiceDownloadSetting />);
    expect(screen.getByText(/This browser cannot save or run the optional voice/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Unavailable" })).toBeDisabled();
  });
});

describe("reader integrations", () => {
  beforeEach(() => window.localStorage.clear());

  it("switches screen previews without changing recognition, and supports keyboard selection", () => {
    render(<SettingsWorkspace />);
    const radios = screen.getByRole("radiogroup", { name: "Text recognition" });
    const before = window.localStorage.getItem(settingsStorageKey("Tester"));
    fireEvent.click(screen.getByRole("button", { name: "Song lyrics" }));
    expect(radios.querySelector('[data-screen-preview="lyrics-wk"]')).toBeInTheDocument();
    expect(radios.querySelector('[data-screen-preview="lyrics-full"]')).toBeInTheDocument();
    expect(window.localStorage.getItem(settingsStorageKey("Tester"))).toBe(before);
    fireEvent.keyDown(within(radios).getByRole("radio", { name: "WaniKani + JPDB" }), { key: "Home" });
    expect(within(radios).getByRole("radio", { name: "WaniKani only" })).toHaveAttribute("aria-checked", "true");
    expect(JSON.parse(window.localStorage.getItem(settingsStorageKey("Tester")) ?? "{}").reader.recognitionMode).toBe("wk");
  });

  it("persists shared reader interaction and recognition preferences", () => {
    render(<SettingsWorkspace />);

    expect(screen.getByText("JPDB API key").closest("label")).toHaveAttribute("id", "jpdb-api-key");
    fireEvent.change(screen.getByRole("combobox", { name: /Word details/ }), { target: { value: "hover" } });
    fireEvent.click(screen.getByRole("radio", { name: "WaniKani only" }));

    expect(JSON.parse(window.localStorage.getItem(settingsStorageKey("Tester")) ?? "{}").reader).toEqual({
      detailsInteraction: "hover",
      recognitionMode: "wk",
    });
  });

  it("requires a saved JPDB key before opting into English lyric translations", () => {
    render(<SettingsWorkspace />);

    const jpdbSetting = screen.getByText("JPDB API key").closest("label");
    const translationToggle = screen.getByRole("checkbox", { name: /English lyric translations/i });
    expect(jpdbSetting).toHaveTextContent(/song lyrics/i);
    expect(translationToggle).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText("Paste JPDB key"), { target: { value: "  jpdb-key  " } });
    expect(translationToggle).toBeEnabled();

    fireEvent.click(translationToggle);
    expect(translationToggle).toBeChecked();
    expect(JSON.parse(window.localStorage.getItem(settingsStorageKey("Tester")) ?? "{}").study.songsLyricsLineTranslationsEnabled).toBe(true);
  });
});

describe("custom vocabulary dashboard access", () => {
  beforeEach(() => window.localStorage.clear());

  it("lets Portego manage the custom vocabulary widget in both dashboard lists", () => {
    sessionMock.user.data.username = "Portego";
    const { container } = render(<SettingsWorkspace />);

    expect(container.querySelector('[data-editor-section="custom-vocabulary"]')).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hide Custom Vocabulary" }));
    expect(container.querySelector('[data-editor-section="custom-vocabulary"]')).not.toBeInTheDocument();
    expect(container.querySelector('[data-available-section="custom-vocabulary"]')).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Add Custom Vocabulary" }));
    expect(container.querySelector('[data-editor-section="custom-vocabulary"]')).toBeInTheDocument();
  });

  it.each([
    { username: "Tester", isDemo: false, hidden: false },
    { username: "Tester", isDemo: false, hidden: true },
    { username: "Portego", isDemo: true, hidden: false },
    { username: "Portego", isDemo: true, hidden: true },
  ])("hides the widget and preserves saved preferences for $username (demo: $isDemo, hidden: $hidden)", async ({ username, isDemo, hidden }) => {
    sessionMock.user.data.username = username;
    sessionMock.isDemo = isDemo;
    const dashboardOrder = ["srs", "custom-vocabulary", ...DASHBOARD_SECTIONS.filter((id) => id !== "srs" && id !== "custom-vocabulary")];
    const key = settingsStorageKey(username);
    window.localStorage.setItem(key, JSON.stringify({
      ...DEFAULT_WEB_SETTINGS,
      workspace: {
        ...DEFAULT_WEB_SETTINGS.workspace,
        dashboardOrder,
        hiddenDashboard: hidden ? ["custom-vocabulary"] : [],
        dashboardWidths: { ...DEFAULT_WEB_SETTINGS.workspace.dashboardWidths, "custom-vocabulary": 8 },
        dashboardRowStarts: hidden ? [] : ["custom-vocabulary"],
      },
    }));
    const { container } = render(<SettingsWorkspace />);
    const list = screen.getByRole("list", { name: "Visible dashboard sections" });
    await waitFor(() => expect(list.firstElementChild).toHaveAttribute("data-editor-section", "srs"));

    expect(screen.queryByText("Custom Vocabulary")).not.toBeInTheDocument();
    expect(container.querySelector('[data-widget-preview="custom-vocabulary"]')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hide Active Item Spread" }));

    const saved = JSON.parse(window.localStorage.getItem(key) ?? "{}").workspace;
    expect(saved.dashboardOrder.indexOf("custom-vocabulary")).toBe(1);
    expect(saved.hiddenDashboard.includes("custom-vocabulary")).toBe(hidden);
    expect(saved.dashboardWidths["custom-vocabulary"]).toBe(8);
    expect(saved.dashboardRowStarts.includes("custom-vocabulary")).toBe(!hidden);
    expect(saved.hiddenDashboard).toContain("srs");
    expect(screen.queryByText("Custom Vocabulary")).not.toBeInTheDocument();
  });
});

describe("dashboard layout drag targets", () => {
  beforeEach(() => {
    window.localStorage.clear();
    const visibleDashboard = ["daily-study", "srs", "level", "extra-study", "forecast", "study-pulse"];
    const hiddenDashboard = DASHBOARD_SECTIONS.filter((id) => !visibleDashboard.includes(id));
    window.localStorage.setItem(settingsStorageKey("Tester"), JSON.stringify({
      ...DEFAULT_WEB_SETTINGS,
      workspace: {
        ...DEFAULT_WEB_SETTINGS.workspace,
        dashboardOrder: [...visibleDashboard, ...hiddenDashboard],
        hiddenDashboard,
        dashboardWidths: { ...DEFAULT_WEB_SETTINGS.workspace.dashboardWidths, level: 8, forecast: 8, "study-pulse": 4 },
      },
    }));
  });

  async function renderLayout() {
    const { container } = render(<SettingsWorkspace />);
    const list = await screen.findByRole("list", { name: "Visible dashboard sections" });
    await waitFor(() => expect(list.querySelectorAll(":scope > li")).toHaveLength(6));

    vi.spyOn(list, "getBoundingClientRect").mockReturnValue(rect(0, 0, 1200, 600));
    const positions: Record<string, DOMRect> = {
      "daily-study": rect(0, 0, 1200, 90),
      srs: rect(0, 110, 790, 90),
      level: rect(0, 220, 790, 90),
      "extra-study": rect(0, 330, 1200, 90),
      forecast: rect(0, 440, 790, 90),
      "study-pulse": rect(810, 440, 390, 90),
    };
    Object.entries(positions).forEach(([id, bounds]) => {
      vi.spyOn(container.querySelector<HTMLElement>(`[data-editor-section="${id}"]`)!, "getBoundingClientRect").mockReturnValue(bounds);
    });
    return { container, list };
  }

  it("drops a widget into the open grid space beside another widget", async () => {
    const { container, list } = await renderLayout();
    const transfer = dataTransfer();
    const source = container.querySelector<HTMLElement>('[data-editor-section="study-pulse"]')!;
    fireEvent.dragStart(source, { dataTransfer: transfer });
    fireDrag(list, "dragover", 1000, 155, transfer);
    fireDrag(list, "drop", 1000, 155, transfer);

    expect([...list.querySelectorAll<HTMLElement>(":scope > li")].map((item) => item.dataset.editorSection)).toEqual([
      "daily-study",
      "srs",
      "study-pulse",
      "level",
      "extra-study",
      "forecast",
    ]);
    expect(container.querySelector('[data-editor-section="study-pulse"]')).not.toHaveAttribute("data-editor-row-start");
  });

  it("starts a new row when dropped in the gap between two rows", async () => {
    const { container, list } = await renderLayout();
    const transfer = dataTransfer();
    const source = container.querySelector<HTMLElement>('[data-editor-section="study-pulse"]')!;

    fireEvent.dragStart(source, { dataTransfer: transfer });
    fireDrag(list, "dragover", 600, 210, transfer);
    fireDrag(list, "drop", 600, 210, transfer);

    expect([...list.querySelectorAll<HTMLElement>(":scope > li")].map((item) => item.dataset.editorSection)).toEqual([
      "daily-study",
      "srs",
      "study-pulse",
      "level",
      "extra-study",
      "forecast",
    ]);
    expect(container.querySelector('[data-editor-section="study-pulse"]')).toHaveAttribute("data-editor-row-start", "true");
  });

  it("ignores drag payloads for the restricted custom vocabulary widget", async () => {
    const { container, list } = await renderLayout();
    const transfer = dataTransfer();
    transfer.setData("text/plain", "custom-vocabulary");
    const key = settingsStorageKey("Tester");
    const savedBefore = window.localStorage.getItem(key);

    fireDrag(list, "drop", 1000, 155, transfer);
    fireEvent.drop(screen.getByText("Drop here to place a widget last"), { dataTransfer: transfer });

    expect(container.querySelector('[data-editor-section="custom-vocabulary"]')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(key)).toBe(savedBefore);
  });

  it("restores the full dashboard layout as the default", async () => {
    render(<SettingsWorkspace />);
    const list = await screen.findByRole("list", { name: "Visible dashboard sections" });
    await waitFor(() => expect(list.querySelectorAll(":scope > li")).toHaveLength(6));

    fireEvent.click(screen.getByRole("button", { name: "Restore dashboard" }));

    await waitFor(() => expect(list.querySelectorAll(":scope > li")).toHaveLength(17));
    expect(list.querySelector('[data-editor-section="custom-vocabulary"]')).not.toBeInTheDocument();
    const savedWorkspace = JSON.parse(window.localStorage.getItem(settingsStorageKey("Tester")) ?? "{}").workspace;
    expect(savedWorkspace).toMatchObject(DEFAULT_WEB_SETTINGS.workspace);
  });
});

it("saves custom daily lesson limits and the restored hide-answer setting", () => {
  window.localStorage.clear();
  render(<SettingsWorkspace />);
  fireEvent.change(screen.getByRole("spinbutton", { name: "Daily lesson limit" }), { target: { value: "7" } });
  fireEvent.click(screen.getByRole("radio", { name: "Anki cards" }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Hide answer completely/ }));
  const saved = JSON.parse(window.localStorage.getItem(settingsStorageKey("Tester"))!);
  expect(saved.study.dailyLessonLimit).toBe(7);
  expect(saved.study.ankiHideAnswerCompletely).toBe(true);
});

describe("pace planner Home customization", () => {
  beforeEach(() => window.localStorage.clear());
  it("offers Portego an off-by-default toggle and saves both choices", () => {
    sessionMock.user.data.username = "Portego";
    render(<SettingsWorkspace />);
    const toggle = screen.getByRole("checkbox", { name: /Plan your pace/ });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(JSON.parse(window.localStorage.getItem(settingsStorageKey("Portego"))!).workspace.studyPacePlannerEnabled).toBe(true);
    fireEvent.click(toggle);
    expect(JSON.parse(window.localStorage.getItem(settingsStorageKey("Portego"))!).workspace.studyPacePlannerEnabled).toBe(false);
  });
  it("offers the off-by-default toggle to other accounts", () => {
    render(<SettingsWorkspace />);
    expect(screen.getByRole("checkbox", { name: /Plan your pace/ })).not.toBeChecked();
  });
});
