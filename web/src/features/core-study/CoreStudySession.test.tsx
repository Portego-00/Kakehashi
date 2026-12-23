import { DEFAULT_STUDY_SHORTCUTS } from "@/features/settings/study-shortcuts";
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider, QueryObserver } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { wkCollection, wkRequest } from "@/lib/wanikani/client";
import { playAnswerFeedback } from "@/features/study/feedback-audio";
import { CoreStudySession, fetchCoreStudyCollectionByIds } from "./CoreStudySession";
import { reviewOutboxKey } from "./review-outbox";
import { PHONE_STUDY_MEDIA_QUERY } from "./use-phone-study-input";

const fixtures = vi.hoisted(() => {
  const user = {
    id: 1,
    object: "user",
    url: "https://api.wanikani.com/v2/user",
    data_updated_at: "2026-08-17T00:00:00.000Z",
    data: { username: "study-test", level: 4, profile_url: "https://www.wanikani.com/users/study-test", started_at: "2026-01-01T00:00:00.000Z", current_vacation_started_at: null, preferences: {}, subscription: {} },
  };
  const subject = {
    id: 200,
    object: "vocabulary",
    url: "https://api.wanikani.com/v2/subjects/200",
    data_updated_at: "2026-08-17T00:00:00.000Z",
    data: {
      level: 4,
      created_at: "2026-01-01T00:00:00.000Z",
      slug: "川",
      document_url: "https://www.wanikani.com/vocabulary/川",
      hidden_at: null,
      characters: "川",
      meanings: [{ meaning: "River", primary: true, accepted_answer: true }],
      auxiliary_meanings: [],
      readings: [{ reading: "かわ", primary: true, accepted_answer: true }],
      meaning_mnemonic: "Picture a river cutting through the valley.",
      reading_mnemonic: "A friendly cow stands beside the river.",
      component_subject_ids: [201],
      context_sentences: [
        { ja: "川を渡ります。", en: "I cross the river." },
        { ja: "川で泳ぎます。", en: "I swim in the river." },
        { ja: "川は静かです。", en: "The river is quiet." },
      ],
      pronunciation_audios: [{ url: "https://example.com/kawa.mp3", content_type: "audio/mpeg", metadata: { gender: "female", source_id: 1, pronunciation: "かわ", voice_actor_id: 1, voice_actor_name: "Kyoko", voice_description: "Tokyo accent" } }],
    },
  };
  const componentKanji = {
    ...subject,
    id: 201,
    object: "kanji",
    data: {
      ...subject.data,
      document_url: "https://www.wanikani.com/kanji/川",
      readings: [
        { reading: "せん", primary: true, accepted_answer: true, type: "onyomi" },
        { reading: "かわ", primary: false, accepted_answer: true, type: "kunyomi" },
      ],
      component_subject_ids: [],
    },
  };
  const secondSubject = {
    ...componentKanji,
    id: 202,
    data: {
      ...componentKanji.data,
      slug: "火",
      document_url: "https://www.wanikani.com/kanji/火",
      characters: "火",
      meanings: [{ meaning: "Fire", primary: true, accepted_answer: true }],
      readings: [{ reading: "か", primary: true, accepted_answer: true, type: "onyomi" }],
      meaning_mnemonic: "Picture a bright fire.",
      reading_mnemonic: "A car drives past the fire.",
      context_sentences: [],
      pronunciation_audios: [],
    },
  };
  const reviewAssignment = {
    id: 100,
    object: "assignment",
    url: "https://api.wanikani.com/v2/assignments/100",
    data_updated_at: "2026-08-17T00:00:00.000Z",
    data: { subject_id: 200, subject_type: "vocabulary", srs_stage: 3, available_at: "2026-08-16T00:00:00.000Z", started_at: "2026-01-02T00:00:00.000Z", unlocked_at: "2026-01-01T00:00:00.000Z", passed_at: null, burned_at: null, resurrected_at: null, hidden: false, created_at: "2026-01-01T00:00:00.000Z" },
  };
  const lessonAssignment = {
    ...reviewAssignment,
    id: 101,
    data: { ...reviewAssignment.data, srs_stage: 0, available_at: null, started_at: null },
  };
  const secondLessonAssignment = {
    ...lessonAssignment,
    id: 103,
    data: { ...lessonAssignment.data, subject_id: 202, subject_type: "kanji" },
  };
  const reviewResponse = {
    id: 500,
    object: "review",
    url: "https://api.wanikani.com/v2/reviews/500",
    data_updated_at: "2026-08-17T00:00:00.000Z",
    data: { assignment_id: 100, subject_id: 200, starting_srs_stage: 3, ending_srs_stage: 4, incorrect_meaning_answers: 0, incorrect_reading_answers: 0, created_at: "2026-08-17T00:00:00.000Z" },
    resources_updated: { assignment: { ...reviewAssignment, data: { ...reviewAssignment.data, srs_stage: 4, available_at: "2026-08-28T00:00:00.000Z" } } },
  };
  const settings = {
    subjectDetails: {
      showContextSentences: true,
      showImmersionExamples: false,
      showPitchAccent: false,
      showKanjiReadingExamples: true,
      showStrokeOrder: true,
      showPatternsOfUse: false,
    },
    study: {
      autoplayAudio: false,
      answerFeedbackSoundEnabled: true,
      showSrsIndicator: true,
      showReviewItemLevelAndSrsStage: false,
      hideReviewItemLevelAndSrsStageText: false,
      showVocabularyFrequency: false,
      showLessonVocabularyUnlockCounts: false,
      showVocabContextSentencesInReviews: false,
      allowSkippingReviews: false,
      reviewSearchButtonEnabled: false,
      reviewCharacterFontScale: 1,
      pauseOnWrong: true,
      pauseOnClose: false,
      pauseOnCorrect: false,
      srsProgressionCardDisplayMode: "normal",
      acceptUserSynonymsAsAnswers: false,
      showAddSynonymButton: true,
      keyboardShortcuts: true,
      shuffleSubjects: false,
      lessonsBatchSize: 5,
      answerOrder: "mixed",
      dailyLessonLimit: 0,
      lessonOrder: "ascendingSubjectId",
      excludeKanaVocabularyFromLessons: false,
      reviewOrder: "oldestAvailableFirst",
      customReviewOrder: "random",
      reviewTypeOrderEnabled: false,
      reviewTypeOrder: ["radical", "kanji", "vocabulary"],
      prioritizeCriticalItems: false,
      reviewBatchSizeEnabled: true,
      reviewBatchSize: 10,
      reviewWrapUpSize: 5,
      lessonQuestionOrder: "meaning-first",
      reviewQuestionOrderEnabled: true,
      reviewQuestionOrder: "meaning-first",
      backToBackQuestions: false,
      backToBackImmediateRetryIncorrect: false,
      reviewAnimatePreviousQuestion: true,
      answerStopBehavior: "always",
      showAnswerStopSubjectDetails: false,
      showDetailsOnWrongAnswer: false,
      showListeningTranslation: true,
      vocabularyAudioVoice: "female",
      ankiMode: "off",
      requireTypingBeforeBurn: false,
      reviewMultipleChoiceEnabled: false,
      studyShortcuts: undefined as typeof DEFAULT_STUDY_SHORTCUTS | undefined,
      ankiGroupQuestions: false,
      ankiCombinedDetailsTab: "meaning",
      ankiShowOtherAcceptedAnswersAndUserSynonyms: false,
      ankiShowWaniKaniGrammarTags: false,
      ankiShowPitchAccentNumbers: false,
      ankiShowPitchAccentGraph: false,
      ankiButtonlessMode: false,
      ankiShowReplayAudioButton: false,
      acceptAnyKanjiOnyomiReading: false,
      voiceAnswers: false,
      jitaiEnabled: false,
      jitaiSelectedFontIds: [],
      jitaiCustomFonts: [],
      immersionKitAnimeSources: [],
      epubDailyGoalMinutes: 5,
    },
  };
  const studyMaterial = {
    id: 300,
    object: "study_material",
    url: "https://api.wanikani.com/v2/study_materials/300",
    data_updated_at: "2026-08-17T00:00:00.000Z",
    data: { subject_id: 200, subject_type: "vocabulary", meaning_synonyms: ["watercourse"], meaning_note: null, reading_note: null, hidden: false, created_at: "2026-01-01T00:00:00.000Z" },
  };
  return { choiceCatalogError: false, choiceCatalogRequest: null as Promise<typeof subject[]> | null, choiceCatalog: [] as typeof subject[], startedAssignmentsResponse: [] as typeof reviewAssignment[], componentKanji, lessonAssignment, lessonAssignmentsResponse: [lessonAssignment], reviewAssignment, reviewAssignmentsResponse: [reviewAssignment], reviewResponse, secondLessonAssignment, secondSubject, settings, studyMaterial, studyMaterialsRequest: null as Promise<typeof studyMaterial[]> | null, subject, user };
});

const asr = vi.hoisted(() => ({ active: false }));
vi.mock("@/features/speech/ReviewAsrAnswer", () => ({ ReviewAsrAnswer: ({ language, blocked, onStart, onTranscript, onAnswer }: { language: string; blocked: boolean; onStart: () => void; onTranscript: (text: string) => void; onAnswer: (text: string) => void }) => asr.active ? <button disabled={blocked} onClick={() => { onStart(); onTranscript(language === "en" ? "forest" : "もり"); onAnswer(language === "en" ? "forest" : "もり"); }}>Record {language}</button> : null }));
vi.mock("@/lib/session", () => ({ useSession: () => ({ user: fixtures.user, status: "authenticated", isDemo: false }) }));
vi.mock("@/lib/theme", () => ({ useTheme: () => ({ theme: "system", setTheme: vi.fn() }) }));

vi.mock("@/features/settings/use-workspace-preferences", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/features/settings/use-workspace-preferences")>(),
  useWebSettings: () => fixtures.settings,
}));

vi.mock("@/features/settings/jitai", () => ({ installCustomJitaiFonts: vi.fn().mockResolvedValue(undefined), resolveJitaiFontFamily: () => undefined }));

vi.mock("./review-subject-font", () => ({ reviewSubjectFont: { className: "review-subject-font", style: { fontFamily: "Noto Sans JP" } } }));

vi.mock("@/features/study/feedback-audio", () => ({ playAnswerFeedback: vi.fn() }));

vi.mock("@/lib/wanikani/client", () => ({
  WaniKaniApiError: class extends Error {},
  wkRequest: vi.fn(async (endpoint: string) => endpoint === "user" ? fixtures.user : endpoint === "reviews" ? fixtures.reviewResponse : endpoint.startsWith("study_materials") ? fixtures.studyMaterial : endpoint.startsWith(`assignments/${fixtures.lessonAssignment.id}`) ? fixtures.lessonAssignment : endpoint.startsWith(`assignments/${fixtures.secondLessonAssignment.id}`) ? fixtures.secondLessonAssignment : fixtures.reviewAssignment),
  wkCollection: vi.fn(async (endpoint: string) => {
    if (endpoint === "subjects") {
      if (fixtures.choiceCatalogError) throw new Error("Choice catalog unavailable");
      return fixtures.choiceCatalogRequest ?? fixtures.choiceCatalog;
    }
    if (endpoint === "assignments?started=true") return fixtures.choiceCatalog.map((subject) => ({ ...fixtures.reviewAssignment, data: { ...fixtures.reviewAssignment.data, subject_id: subject.id } }));
    if (endpoint.includes("started=true")) return fixtures.startedAssignmentsResponse;
    if (endpoint.includes("immediately_available_for_lessons")) return fixtures.lessonAssignmentsResponse;
    if (endpoint.includes("immediately_available_for_review")) return fixtures.reviewAssignmentsResponse;
    if (endpoint.startsWith("assignments?subject_ids=")) {
      const ids = endpoint.split("=")[1].split(",").map(Number);
      return [fixtures.lessonAssignment, fixtures.secondLessonAssignment].filter((assignment) => ids.includes(assignment.data.subject_id));
    }
    if (endpoint.startsWith("subjects?ids=")) {
      const ids = endpoint.split("=")[1].split(",").map(Number);
      return [fixtures.subject, fixtures.componentKanji, fixtures.secondSubject].filter((subject) => ids.includes(subject.id));
    }
    if (endpoint.startsWith("subjects?types=vocabulary&levels=")) return [fixtures.subject];
    if (endpoint.startsWith("study_materials?")) return fixtures.studyMaterialsRequest || [];
    return [];
  }),
}));

function renderSession(mode: "lessons" | "reviews", pickLessons = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  return Object.assign(render(<QueryClientProvider client={client}><CoreStudySession mode={mode} pickLessons={pickLessons} /></QueryClientProvider>), { client });
}

async function submitAnswer(value: string, kind: "meaning" | "reading") {
  const input = await screen.findByRole("textbox", { name: "Your answer" });
  expect(screen.getByRole("heading", { name: kind })).toBeInTheDocument();
  fireEvent.change(input, { target: { value } });
  fireEvent.submit(input.closest("form")!);
}

describe("core study prompt layout", () => {
  it.each([false, true])("loads same-level vocabulary for picker badges only when enabled: %s", async (enabled) => {
    fixtures.settings.study.showLessonVocabularyUnlockCounts = enabled;
    fixtures.lessonAssignmentsResponse = [
      { ...fixtures.lessonAssignment, data: { ...fixtures.lessonAssignment.data, subject_id: 201, subject_type: "kanji" } },
      fixtures.secondLessonAssignment,
    ];
    renderSession("lessons", true);
    await screen.findByRole("heading", { name: "Pick lessons" });
    if (enabled) {
      expect(await screen.findByText("1 vocab")).toBeInTheDocument();
      expect(screen.getByText("0 vocab")).toBeInTheDocument();
    } else {
      expect(screen.queryByText(/vocab$/)).not.toBeInTheDocument();
    }
    expect(vi.mocked(wkCollection).mock.calls.some(([endpoint]) => endpoint === "subjects?types=vocabulary&levels=4&hidden=false")).toBe(enabled);
  });

  function enableChoices() {
    fixtures.settings.study.reviewMultipleChoiceEnabled = true;
    fixtures.settings.study.pauseOnCorrect = true;
    fixtures.choiceCatalog = [fixtures.subject, ...["Water", "Lake", "Sea", "Forest"].map((meaning, index) => ({
      ...fixtures.subject, id: 500 + index, data: { ...fixtures.subject.data, characters: `水${index}`, meanings: [{ meaning, primary: true, accepted_answer: true }] },
    }))];
  }

  it("keeps ordinary typing and skips the choice catalog when the setting is off", async () => {
    renderSession("reviews");
    expect(await screen.findByRole("textbox", { name: "Your answer" })).toBeVisible();
    expect(screen.queryByRole("group", { name: "Answer choices" })).not.toBeInTheDocument();
    expect(vi.mocked(wkCollection).mock.calls.some(([endpoint]) => endpoint === "subjects" || endpoint === "assignments?started=true")).toBe(false);
  });

  it("selects from a focused choice with number keys before configurable actions", async () => {
    enableChoices();
    fixtures.settings.study.studyShortcuts = { ...DEFAULT_STUDY_SHORTCUTS, progress: "1" };
    renderSession("reviews");
    const group = await screen.findByRole("group", { name: "Answer choices" });
    const choices = within(group).getAllByRole("button");
    expect(choices).toHaveLength(4);
    expect(screen.queryByRole("textbox", { name: "Your answer" })).not.toBeInTheDocument();
    act(() => choices[2].focus());
    fireEvent.keyDown(choices[2], { key: "1" });
    expect(choices[0]).toHaveAttribute("aria-pressed", "true");
    expect(choices.every((choice) => choice.hasAttribute("disabled"))).toBe(true);
    expect(within(group).getByRole("button", { name: /River.*Correct answer/ })).toBeInTheDocument();
  });

  it("counts a wrong choice once, resets the next choices, retries, and saves the SRS result", async () => {
    enableChoices();
    renderSession("reviews");
    const group = await screen.findByRole("group", { name: "Answer choices" });
    const wrong = within(group).getAllByRole("button").find((button) => !button.textContent?.includes("River"))!;
    act(() => { fireEvent.click(wrong); fireEvent.click(wrong); });
    expect(screen.getByText("Incorrect", { exact: true })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "4" });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByRole("heading", { name: "reading" });
    const readingGroup = screen.getByRole("group", { name: "Answer choices" });
    expect(within(readingGroup).getAllByRole("button").every((button) => button.getAttribute("aria-pressed") === "false")).toBe(true);
    fireEvent.click(within(readingGroup).getByRole("button", { name: /^\d\. かわ$/ }));
    fireEvent.keyDown(window, { key: "Enter" });
    await screen.findByRole("heading", { name: "meaning" });
    fireEvent.click(within(screen.getByRole("group", { name: "Answer choices" })).getByRole("button", { name: /^\d\. River$/ }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(vi.mocked(wkRequest).mock.calls.find(([endpoint]) => endpoint === "reviews")?.[1]).toMatchObject({ body: { review: { assignment_id: 100, incorrect_meaning_answers: 1, incorrect_reading_answers: 0 } } }));
  });

  it.each([false, true])("honors stop on correct %s for multiple choice", async (pause) => {
    enableChoices();
    fixtures.settings.study.pauseOnCorrect = pause;
    renderSession("reviews");
    const group = await screen.findByRole("group", { name: "Answer choices" });
    fireEvent.click(within(group).getByRole("button", { name: /^\d\. River$/ }));
    if (pause) {
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 650)); });
      expect(screen.getByRole("heading", { name: "meaning" })).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
    }
    await screen.findByRole("heading", { name: "reading" }, { timeout: 2000 });
  });

  it.each(["unknown", "corrected"])("saves one mistake for a %s choice using the configured answer pauses", async (action) => {
    enableChoices();
    fixtures.settings.study.pauseOnCorrect = action === "corrected";
    fixtures.settings.study.pauseOnWrong = false;
    renderSession("reviews");
    const group = await screen.findByRole("group", { name: "Answer choices" });
    if (action === "unknown") {
      const unknown = screen.getByRole("button", { name: "I don't know" });
      act(() => { fireEvent.click(unknown); fireEvent.click(unknown); });
      expect(screen.queryByRole("button", { name: "Add as synonym" })).not.toBeInTheDocument();
    } else {
      fireEvent.click(within(group).getByRole("button", { name: /^\d\. River$/ }));
    }
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 650)); });
    expect(screen.getByRole("heading", { name: "meaning" })).toBeInTheDocument();
    expect(wkRequest).not.toHaveBeenCalledWith("reviews", expect.anything());
    fireEvent.click(screen.getByRole("button", { name: "Mark Incorrect" }));
    await screen.findByRole("heading", { name: "reading" });
    fireEvent.click(within(screen.getByRole("group", { name: "Answer choices" })).getByRole("button", { name: /^\d\. かわ$/ }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByRole("heading", { name: "meaning" });
    fireEvent.click(within(screen.getByRole("group", { name: "Answer choices" })).getByRole("button", { name: /^\d\. River$/ }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(vi.mocked(wkRequest).mock.calls.find(([endpoint]) => endpoint === "reviews")?.[1]).toMatchObject({ body: { review: { incorrect_meaning_answers: 1, incorrect_reading_answers: 0 } } }));
  });

  it("does not offer user synonyms as incorrect choices", async () => {
    enableChoices();
    fixtures.studyMaterialsRequest = Promise.resolve([{ ...fixtures.studyMaterial, data: { ...fixtures.studyMaterial.data, meaning_synonyms: ["Water"] } }]);
    renderSession("reviews");
    const group = await screen.findByRole("group", { name: "Answer choices" });
    expect(within(group).queryByRole("button", { name: /Water/ })).not.toBeInTheDocument();
    expect(within(group).getAllByRole("button")).toHaveLength(4);
  });

  it("keeps the displayed choices in place when adding the selected answer as a synonym", async () => {
    enableChoices();
    renderSession("reviews");
    const group = await screen.findByRole("group", { name: "Answer choices" });
    const labels = within(group).getAllByRole("button").map((button) => button.textContent);
    fireEvent.click(within(group).getByRole("button", { name: /^\d\. Water$/ }));
    vi.mocked(wkRequest).mockResolvedValueOnce({ ...fixtures.studyMaterial, data: { ...fixtures.studyMaterial.data, meaning_synonyms: ["Water"] } });
    fireEvent.click(screen.getByRole("button", { name: "Add as synonym" }));
    await screen.findByText(/Added.*as a synonym and marked the answer correct/);
    expect(within(group).getAllByRole("button").map((button) => button.textContent)).toEqual(labels);
    expect(within(group).getByRole("button", { name: /Water/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("suspends number keys behind settings and still allows click answers with shortcuts off", async () => {
    enableChoices();
    fixtures.settings.study.keyboardShortcuts = false;
    const view = renderSession("reviews");
    const group = await screen.findByRole("group", { name: "Answer choices" });
    fireEvent.keyDown(window, { key: "1" });
    expect(screen.queryByText("Incorrect", { exact: true })).not.toBeInTheDocument();
    const tree = () => <QueryClientProvider client={view.client}><CoreStudySession mode="reviews" /></QueryClientProvider>;
    fixtures.settings.study.keyboardShortcuts = true;
    view.rerender(tree());
    fireEvent.click(screen.getByRole("button", { name: "Review settings" }));
    fireEvent.keyDown(window, { key: "1" });
    expect(within(group).getAllByRole("button").every((button) => button.getAttribute("aria-pressed") === "false")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    fixtures.settings.study.keyboardShortcuts = false;
    view.rerender(tree());
    fireEvent.click(within(group).getByRole("button", { name: /^\d\. River$/ }));
    expect(screen.getByText("Correct", { exact: true })).toBeInTheDocument();
  });

  it.each(["both", "meaning"])("keeps Anki %s in charge of meaning questions", async (ankiMode) => {
    enableChoices();
    fixtures.settings.study.ankiMode = ankiMode;
    renderSession("reviews");
    expect(await screen.findByRole("button", { name: "Reveal answer" })).toBeVisible();
    expect(screen.queryByRole("group", { name: "Answer choices" })).not.toBeInTheDocument();
    expect(fixtures.settings.study.reviewMultipleChoiceEnabled).toBe(true);
  });

  it("uses choices for meanings outside the Anki reading scope", async () => {
    enableChoices();
    fixtures.settings.study.ankiMode = "reading";
    renderSession("reviews");
    expect(await screen.findByRole("group", { name: "Answer choices" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Reveal answer" })).not.toBeInTheDocument();
  });

  it("keeps four selectable choices when the catalog has too few distinct answers", async () => {
    fixtures.settings.study.reviewMultipleChoiceEnabled = true;
    fixtures.settings.study.pauseOnCorrect = true;
    renderSession("reviews");
    const group = await screen.findByRole("group", { name: "Answer choices" });
    expect(within(group).getAllByRole("button")).toHaveLength(4);
    expect(screen.queryByText(/Not enough distinct choices/)).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Your answer" })).not.toBeInTheDocument();
    fireEvent.click(within(group).getByRole("button", { name: /^\d\. River$/ }));
    expect(screen.getByText("Correct", { exact: true })).toBeInTheDocument();
  });

  it("loads choices only when a lesson reaches its quiz", async () => {
    enableChoices();
    renderSession("lessons");
    const start = await screen.findByRole("button", { name: "Start lesson review" });
    expect(vi.mocked(wkCollection).mock.calls.some(([endpoint]) => endpoint === "subjects")).toBe(false);
    fireEvent.click(start);
    const group = await screen.findByRole("group", { name: "Answer choices" });
    fireEvent.click(within(group).getByRole("button", { name: /^\d\. River$/ }));
    expect(screen.getByText("Correct", { exact: true })).toBeInTheDocument();
  });

  it("waits for the choice catalog without accepting keys or exposing a typing field", async () => {
    enableChoices();
    let resolveCatalog!: (subjects: typeof fixtures.choiceCatalog) => void;
    fixtures.choiceCatalogRequest = new Promise((resolve) => { resolveCatalog = resolve; });
    renderSession("reviews");
    expect(await screen.findByText("Loading answer choices…")).toBeVisible();
    expect(screen.queryByRole("textbox", { name: "Your answer" })).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: "1" });
    expect(screen.queryByText("Incorrect", { exact: true })).not.toBeInTheDocument();
    await act(async () => { resolveCatalog(fixtures.choiceCatalog); });
    expect(await screen.findByRole("group", { name: "Answer choices" })).toBeVisible();
  });

  it("keeps multiple choice available when the choice catalog cannot be loaded", async () => {
    fixtures.settings.study.reviewMultipleChoiceEnabled = true;
    fixtures.choiceCatalogError = true;
    renderSession("reviews");
    const group = await screen.findByRole("group", { name: "Answer choices" }, { timeout: 3000 });
    expect(within(group).getAllByRole("button")).toHaveLength(4);
    expect(screen.queryByRole("textbox", { name: "Your answer" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Not enough distinct choices/)).not.toBeInTheDocument();
  });

  it("keeps an active review available when a background Vacation Mode check fails", async () => {
    const { client } = renderSession("reviews");
    await submitAnswer("River", "meaning");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    const input = await screen.findByRole("textbox", { name: "Your answer" });
    expect(screen.getByRole("heading", { name: "reading" })).toBeVisible();
    fireEvent.change(input, { target: { value: "かわ" } });

    vi.mocked(wkRequest).mockRejectedValueOnce(new Error("Temporary user lookup failure"));
    await act(async () => {
      await client.refetchQueries({ queryKey: ["wanikani", "user"], exact: true });
    });
    await waitFor(() => expect(client.getQueryState(["wanikani", "user"])?.status).toBe("error"));
    expect(screen.queryByText("Study availability could not be checked")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Your answer" })).toBe(input);
    expect(input).toHaveValue("かわ");
    fireEvent.submit(input.closest("form")!);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(wkRequest).toHaveBeenCalledWith("reviews", expect.anything()));
  });

  it("blocks study when the first Vacation Mode check fails", async () => {
    vi.mocked(wkRequest).mockRejectedValueOnce(new Error("User lookup unavailable"));
    renderSession("reviews");
    expect(await screen.findByText("Study availability could not be checked")).toBeVisible();
    expect(screen.queryByRole("textbox", { name: "Your answer" })).not.toBeInTheDocument();
    expect(wkCollection).not.toHaveBeenCalledWith("assignments?immediately_available_for_review=true");
  });

  it("keeps mixed reviews available after a background Vacation Mode check fails", async () => {
    const reportError = vi.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    render(<QueryClientProvider client={client}><CoreStudySession mode="reviews" mixed={{ active: true, report: vi.fn(), reportError }} /></QueryClientProvider>);
    await screen.findByRole("textbox", { name: "Your answer" });
    vi.mocked(wkRequest).mockRejectedValueOnce(new Error("Temporary user lookup failure"));
    await act(async () => {
      await client.refetchQueries({ queryKey: ["wanikani", "user"], exact: true });
    });
    await waitFor(() => expect(client.getQueryState(["wanikani", "user"])?.status).toBe("error"));
    expect(reportError).not.toHaveBeenCalledWith(true);
    expect(screen.getByRole("textbox", { name: "Your answer" })).toBeVisible();
  });

  it("pauses an active review when a refresh confirms Vacation Mode is enabled", async () => {
    const { client } = renderSession("reviews");
    await screen.findByRole("textbox", { name: "Your answer" });
    vi.mocked(wkRequest).mockResolvedValueOnce({ ...fixtures.user, data: { ...fixtures.user.data, current_vacation_started_at: "2026-09-20T00:00:00Z" } });
    await act(async () => {
      await client.refetchQueries({ queryKey: ["wanikani", "user"], exact: true });
    });
    expect(await screen.findByRole("heading", { name: "Vacation Mode" })).toBeVisible();
    expect(screen.queryByRole("textbox", { name: "Your answer" })).not.toBeInTheDocument();
  });

  it("discards a saved review session and never writes a review resume snapshot", async () => {
    const key = `kakehashi-core-session:${fixtures.user.data.username}:reviews`;
    localStorage.setItem(key, JSON.stringify({ savedAt: new Date().toISOString(), questionIds: [`${fixtures.reviewAssignment.id}:reading`], completed: { [fixtures.reviewAssignment.id]: ["meaning"] }, errors: {}, submittedIds: [] }));
    renderSession("reviews");
    expect(await screen.findByRole("heading", { name: "meaning" })).toBeVisible();
    expect(screen.queryByText("Continue Session")).not.toBeInTheDocument();
    await submitAnswer("wrong", "meaning");
    expect(localStorage.getItem(key)).toBeNull();
  });

  it("opens details with D from the answered input but leaves active typing alone", async () => {
    fixtures.settings.study.pauseOnCorrect = true;
    renderSession("reviews");
    const input = await screen.findByRole("textbox", { name: "Your answer" });
    fireEvent.keyDown(input, { key: "d" });
    expect(screen.queryByRole("heading", { name: "Subject details" })).not.toBeInTheDocument();
    await submitAnswer("River", "meaning");
    vi.mocked(window.HTMLElement.prototype.scrollIntoView).mockClear();
    fireEvent.keyDown(input, { key: "d" });
    await waitFor(() => expect(screen.getByRole("heading", { name: "Subject details" })).toBeVisible());
    expect(window.HTMLElement.prototype.scrollIntoView).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "D" });
    await waitFor(() => expect(screen.getByRole("button", { name: /Show subject details/ })).toHaveAttribute("aria-expanded", "false"));
  });

  it("corrects a result in either direction without erasing earlier mistakes", async () => {
    fixtures.settings.study.pauseOnCorrect = true;
    renderSession("reviews");
    await submitAnswer("River", "meaning");
    fireEvent.click(screen.getByRole("button", { name: "Mark Incorrect" }));
    await screen.findByRole("heading", { name: "reading" });
    await submitAnswer("かわ", "reading");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByRole("heading", { name: "meaning" });
    await submitAnswer("wrong again", "meaning");
    expect(screen.queryByText(/^\d+ mistakes?$/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Mark Correct" }));
    expect(screen.queryByText(/^\d+ mistakes?$/)).not.toBeInTheDocument();
    await waitFor(() => expect(wkRequest).toHaveBeenCalledWith("reviews", expect.objectContaining({ body: expect.objectContaining({ review: expect.objectContaining({ incorrect_meaning_answers: 1, incorrect_reading_answers: 0 }) }) })));
  });

  it("shows results and optimistic SRS while the final upload is still pending", async () => {
    fixtures.settings.study.ankiMode = "both";
    fixtures.settings.study.ankiGroupQuestions = true;
    fixtures.settings.study.pauseOnCorrect = true;
    const original = vi.mocked(wkRequest).getMockImplementation()!;
    vi.mocked(wkRequest).mockImplementation((endpoint, options) => endpoint === "reviews" ? new Promise(() => {}) : original(endpoint, options));
    try {
      renderSession("reviews");
      fireEvent.click(await screen.findByRole("button", { name: /Reveal answer/i }));
      fireEvent.click(screen.getByRole("button", { name: /Correct/i }));
      expect(await screen.findByRole("heading", { name: "Reviews Complete" }, { timeout: 300 })).toBeInTheDocument();
      expect(screen.getByLabelText("SRS progression")).toHaveTextContent("Apprentice IV");
      expect(JSON.parse(window.localStorage.getItem(reviewOutboxKey(fixtures.user.data.username)) || "[]")).toHaveLength(1);
    } finally { vi.mocked(wkRequest).mockImplementation(original); }
  });

  it.each(["かわ", "やま"])("submits an edited warning answer %s on the next Enter", async (value) => {
    fixtures.settings.study.reviewQuestionOrder = "reading-first";
    fixtures.settings.study.pauseOnCorrect = true;
    renderSession("reviews");
    await submitAnswer("sen", "reading");
    expect(await screen.findByText("Try another answer")).toBeInTheDocument();
    const input = screen.getByRole("textbox", { name: "Your answer" });
    fireEvent.change(input, { target: { value } });
    fireEvent.submit(input.closest("form")!);
    expect(await screen.findByText(value === "かわ" ? "Correct" : "Incorrect")).toBeInTheDocument();
    expect(input).toHaveValue(value);
  });

  it.each([
    { control: "toggle", detailsKey: "d" },
    { control: "tab", detailsKey: "d" },
    { control: "link", detailsKey: "d" },
    { control: "tab", detailsKey: "i" },
  ])("toggles Anki details with $detailsKey from a focused $control and resumes keyboard grading", async ({ control, detailsKey }) => {
    fixtures.settings.study.ankiMode = "both";
    fixtures.settings.study.ankiGroupQuestions = true;
    fixtures.settings.study.studyShortcuts = { ...DEFAULT_STUDY_SHORTCUTS, details: detailsKey };
    renderSession("reviews");
    await screen.findByRole("button", { name: "Reveal answer" });
    fireEvent.keyDown(document.body, { key: "Enter" });
    fireEvent.keyDown(document.body, { key: detailsKey });
    expect(await screen.findByRole("heading", { name: "Subject details" })).toBeVisible();
    const focusedControl = control === "toggle" ? screen.getByRole("button", { name: "Hide subject details" })
      : control === "tab" ? screen.getByRole("tab", { name: "Meaning" })
      : screen.getByRole("link", { name: /Open full subject/ });
    focusedControl.focus();
    fireEvent.keyDown(document.activeElement!, { key: detailsKey.toUpperCase() });
    await waitFor(() => expect(screen.getByRole("button", { name: "Show subject details" })).toHaveAttribute("aria-expanded", "false"));
    expect(screen.getByRole("region", { name: "meaning" })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: detailsKey });
    expect(await screen.findByRole("heading", { name: "Subject details" })).toBeVisible();
    fireEvent.keyDown(document.activeElement!, { key: detailsKey });
    await waitFor(() => expect(screen.getByRole("button", { name: "Show subject details" })).toHaveAttribute("aria-expanded", "false"));
    fireEvent.keyDown(document.activeElement!, { key: DEFAULT_STUDY_SHORTCUTS.markCorrect });
    expect(await screen.findByRole("heading", { name: "Reviews Complete" })).toBeVisible();
  });

  it.each([
    [true, true, "やま", true],
    [true, false, "やま", false],
    [false, true, "かわ", false],
    [true, true, "せん", false],
  ] as const)("matches mobile pronunciation playback enabled=%s pauseWrong=%s answer=%s", async (enabled, pauseWrong, answer, shouldPlay) => {
    fixtures.settings.study.autoplayAudio = enabled;
    fixtures.settings.study.pauseOnWrong = pauseWrong;
    fixtures.settings.study.pauseOnCorrect = true;
    fixtures.settings.study.reviewQuestionOrder = "reading-first";
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    try {
      renderSession("reviews");
      await submitAnswer(answer, "reading");
      expect(play).toHaveBeenCalledTimes(shouldPlay ? 1 : 0);
    } finally { play.mockRestore(); fixtures.settings.study.autoplayAudio = false; }
  });

  it("loads the session Japanese glyphs before showing the first question", async () => {
    let resolveFont!: (fonts: FontFace[]) => void;
    const load = vi.fn(() => new Promise<FontFace[]>((resolve) => { resolveFont = resolve; }));
    const original = Object.getOwnPropertyDescriptor(document, "fonts");
    Object.defineProperty(document, "fonts", { configurable: true, value: { load } });
    try {
      renderSession("reviews");
      await waitFor(() => expect(load).toHaveBeenCalledWith(expect.stringContaining("350"), expect.stringContaining("川")));
      expect(screen.queryByRole("textbox", { name: "Your answer" })).not.toBeInTheDocument();
      await act(async () => resolveFont([]));
      expect(await screen.findByRole("textbox", { name: "Your answer" })).toBeInTheDocument();
    } finally {
      if (original) Object.defineProperty(document, "fonts", original);
      else Reflect.deleteProperty(document, "fonts");
    }
  });


  beforeAll(() => {
    Object.defineProperty(window, "matchMedia", { writable: true, value: vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) });
    Object.defineProperty(window.HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
  });

  beforeEach(() => {
    window.localStorage.clear();
    fixtures.choiceCatalog = [];
    fixtures.choiceCatalogRequest = null;
    fixtures.choiceCatalogError = false;
    window.sessionStorage.clear();
    vi.clearAllMocks();
    vi.mocked(window.matchMedia).mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as MediaQueryList);
    fixtures.settings.study.dailyLessonLimit = 0;
    fixtures.startedAssignmentsResponse = [];
    fixtures.studyMaterialsRequest = null;
    fixtures.lessonAssignmentsResponse = [fixtures.lessonAssignment];
    fixtures.reviewAssignmentsResponse = [fixtures.reviewAssignment];
  });
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.unstubAllGlobals();
    Object.assign(fixtures.settings.study, {
      reviewOrder: "oldestAvailableFirst",
      customReviewOrder: "random",
      reviewTypeOrderEnabled: false,
      reviewTypeOrder: ["radical", "kanji", "vocabulary"],
      prioritizeCriticalItems: false,
      reviewBatchSizeEnabled: true,
      reviewBatchSize: 10,
      reviewQuestionOrderEnabled: true,
      reviewQuestionOrder: "meaning-first",
      backToBackQuestions: false,
      backToBackImmediateRetryIncorrect: false,
      reviewAnimatePreviousQuestion: true,
      showReviewItemLevelAndSrsStage: false,
      hideReviewItemLevelAndSrsStageText: false,
      showVocabularyFrequency: false,
      showLessonVocabularyUnlockCounts: false,
      showVocabContextSentencesInReviews: false,
      allowSkippingReviews: false,
      reviewSearchButtonEnabled: false,
      reviewCharacterFontScale: 1,
      answerFeedbackSoundEnabled: true,
      pauseOnWrong: true,
      pauseOnClose: false,
      pauseOnCorrect: false,
      srsProgressionCardDisplayMode: "normal",
      acceptUserSynonymsAsAnswers: false,
      showAddSynonymButton: true,
      keyboardShortcuts: true,
      showAnswerStopSubjectDetails: false,
      showDetailsOnWrongAnswer: false,
      shuffleSubjects: false,
      lessonOrder: "ascendingSubjectId",
      excludeKanaVocabularyFromLessons: false,
      vocabularyAudioVoice: "female",
      ankiMode: "off",
      requireTypingBeforeBurn: false,
      voiceAnswers: false,
      reviewMultipleChoiceEnabled: false,
      studyShortcuts: { ...DEFAULT_STUDY_SHORTCUTS },
      ankiGroupQuestions: false,
      ankiCombinedDetailsTab: "meaning",
      ankiShowOtherAcceptedAnswersAndUserSynonyms: false,
      ankiShowWaniKaniGrammarTags: false,
      ankiShowPitchAccentNumbers: false,
      ankiShowPitchAccentGraph: false,
      ankiButtonlessMode: false,
      ankiShowReplayAudioButton: false,
    });
  });

  it("adds the current review to a new custom list without advancing or submitting", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ lists: [] }) }));
    renderSession("reviews");
    const bookmark = await screen.findByRole("button", { name: "Add to saved lists" });
    fireEvent.click(bookmark);
    expect(screen.getByRole("dialog", { name: "Add to Lists" })).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "New list" }), { target: { value: "Practice later" } });
    fireEvent.submit(screen.getByRole("textbox", { name: "New list" }).closest("form")!);
    fireEvent.keyDown(window, { key: "Enter" });
    expect(screen.getByRole("heading", { name: "meaning" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(bookmark).toHaveAttribute("aria-pressed", "true");
    expect(JSON.parse(window.localStorage.getItem("kakehashi-web:subject-lists:study-test:v1")!).lists[0]).toMatchObject({ name: "Practice later", subjectIds: [200] });
    expect(vi.mocked(wkRequest).mock.calls.filter(([path]) => path === "reviews")).toHaveLength(0);
    fireEvent.click(bookmark);
    expect(screen.getByRole("checkbox")).toBeChecked();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(bookmark).toHaveAttribute("aria-pressed", "true");
  });

  it("chunks large answer-context and study-material ID collections", async () => {
    const ids = Array.from({ length: 1_001 }, (_, index) => index + 1);
    vi.mocked(wkCollection).mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([]);

    await fetchCoreStudyCollectionByIds("subjects", "ids", ids);

    expect(vi.mocked(wkCollection).mock.calls.map(([endpoint]) => endpoint)).toEqual([
      `subjects?ids=${ids.slice(0, 500).join(",")}`,
      `subjects?ids=${ids.slice(500, 1_000).join(",")}`,
      "subjects?ids=1001",
    ]);

    vi.mocked(wkCollection).mockClear();
    vi.mocked(wkCollection).mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([]);

    await fetchCoreStudyCollectionByIds("study_materials", "subject_ids", ids);

    expect(vi.mocked(wkCollection).mock.calls.map(([endpoint]) => endpoint)).toEqual([
      `study_materials?subject_ids=${ids.slice(0, 500).join(",")}`,
      `study_materials?subject_ids=${ids.slice(500, 1_000).join(",")}`,
      "study_materials?subject_ids=1001",
    ]);
  });

  it("keeps review level and SRS metadata opt-in as one mobile-parity setting", async () => {
    renderSession("reviews");
    expect(await screen.findByRole("heading", { name: "meaning" })).toBeInTheDocument();
    expect(screen.queryByText("Level 4")).not.toBeInTheDocument();
    expect(screen.queryByText("Apprentice III")).not.toBeInTheDocument();

    cleanup();
    window.localStorage.clear();
    fixtures.settings.study.showReviewItemLevelAndSrsStage = true;
    renderSession("reviews");
    expect(await screen.findByText("Level 4")).toBeInTheDocument();
    expect(screen.getByText("Apprentice III")).toBeInTheDocument();
  });

  it("keeps the level and SRS icon while hiding English metadata text", async () => {
    fixtures.settings.study.showReviewItemLevelAndSrsStage = true;
    fixtures.settings.study.hideReviewItemLevelAndSrsStageText = true;
    renderSession("reviews");
    const metadata = await screen.findByLabelText("Question status");
    expect(within(metadata).getByText("4", { exact: true })).toBeInTheDocument();
    expect(within(metadata).getByText("Level")).toHaveClass("sr-only");
    expect(within(metadata).getByText("Apprentice III")).toHaveClass("sr-only");
    expect(metadata.querySelector("svg use")).toHaveAttribute("href", "/srs/srs-icons.svg#apprentice-3");
    expect(screen.getByRole("textbox", { name: "Your answer" })).toBeInTheDocument();
  });

  it("shows up to three Japanese context hints while keeping translations gated", async () => {
    fixtures.settings.study.showVocabContextSentencesInReviews = true;
    renderSession("reviews");

    expect(await screen.findByText("• 川を渡ります。")).toBeInTheDocument();
    expect(screen.getByText("• 川で泳ぎます。")).toBeInTheDocument();
    expect(screen.getByText("• 川は静かです。")).toBeInTheDocument();
    expect(screen.queryByText("I cross the river.")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show translations" }));
    expect(screen.getByText("• I cross the river.")).toBeInTheDocument();
    expect(screen.getByText("• I swim in the river.")).toBeInTheDocument();
    expect(screen.getByText("• The river is quiet.")).toBeInTheDocument();
  });

  it("looks up and formats vocabulary frequency only when enabled", async () => {
    const frequencyFetch = vi.fn().mockImplementation(async (url: string) => new Response(JSON.stringify(url.includes("/api/subjects/lists") ? { lists: [] } : {
      result: {
        provider: "jiten",
        frequencyRank: 1500,
        wordId: 25,
        readingIndex: 0,
        matchedText: "川",
        matchedReading: "かわ",
        sourceUrl: "https://jiten.moe/search?query=%E5%B7%9D",
      },
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", frequencyFetch);

    renderSession("reviews");
    expect(await screen.findByRole("heading", { name: "meaning" })).toBeInTheDocument();
    expect(screen.queryByLabelText(/Vocabulary frequency/)).not.toBeInTheDocument();
    expect(frequencyFetch.mock.calls.filter(([url]) => String(url).includes("vocabulary-frequency"))).toHaveLength(0);

    cleanup();
    window.localStorage.clear();
    fixtures.settings.study.showVocabularyFrequency = true;
    renderSession("reviews");
    expect(await screen.findByLabelText("Vocabulary frequency #1,500")).toHaveTextContent("#1,500");
    expect(frequencyFetch.mock.calls.filter(([url]) => String(url).includes("vocabulary-frequency"))).toHaveLength(1);
  });

  it("always offers skip while keeping search opt-in", async () => {
    renderSession("reviews");
    expect(await screen.findByRole("heading", { name: "meaning" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Skip review" })).toBeDisabled();
    expect(screen.queryByRole("link", { name: "Search this item" })).not.toBeInTheDocument();

    cleanup();
    window.localStorage.clear();
    fixtures.settings.study.allowSkippingReviews = true;
    fixtures.settings.study.reviewSearchButtonEnabled = true;
    renderSession("reviews");
    expect(await screen.findByRole("button", { name: "Skip review" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Search this item" })).toHaveAttribute("href", "/search?q=%E5%B7%9D");
  });

  it.each([
    { stage: 7, enabled: true },
    { stage: 8, enabled: false },
  ])("keeps grouped Anki at stage $stage with typing before burn set to $enabled", async ({ stage, enabled }) => {
    fixtures.settings.study.requireTypingBeforeBurn = enabled;
    fixtures.settings.study.ankiMode = "both";
    fixtures.settings.study.ankiGroupQuestions = true;
    fixtures.reviewAssignmentsResponse = [
      { ...fixtures.reviewAssignment, data: { ...fixtures.reviewAssignment.data, srs_stage: stage } },
    ];
    renderSession("reviews");
    await screen.findByRole("region", { name: "Anki answer" });
    fireEvent.keyDown(document.body, { key: DEFAULT_STUDY_SHORTCUTS.progress });
    expect(screen.getByTestId("anki-answer-content")).toHaveTextContent("River");
    expect(screen.getByTestId("anki-answer-content")).toHaveTextContent("かわ");
  });

  it("requires both typed answers before burn even with grouped Anki, shortcuts and choices", async () => {
    enableChoices();
    fixtures.settings.study.requireTypingBeforeBurn = true;
    fixtures.settings.study.ankiMode = "both";
    fixtures.settings.study.ankiGroupQuestions = true;
    fixtures.settings.study.voiceAnswers = true;
    fixtures.reviewAssignmentsResponse = [
      { ...fixtures.reviewAssignment, data: { ...fixtures.reviewAssignment.data, srs_stage: 8 } },
    ];
    renderSession("reviews");
    await screen.findByRole("heading", { name: "meaning" });
    expect(screen.queryByRole("region", { name: "Anki answer" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Answer choices" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /voice answer/i })).not.toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: DEFAULT_STUDY_SHORTCUTS.progress });
    fireEvent.keyDown(document.body, { key: DEFAULT_STUDY_SHORTCUTS.markCorrect });
    await submitAnswer("river", "meaning");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByRole("heading", { name: "reading" });
    expect(wkRequest).not.toHaveBeenCalledWith("reviews", expect.anything());
    await submitAnswer("かわ", "reading");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(vi.mocked(wkRequest).mock.calls.filter(([path]) => path === "reviews")).toHaveLength(1));
  });

  it.each([false, true])("groups Anki questions with custom keys %s", async (customKeys) => {
    const studyShortcuts = { ...DEFAULT_STUDY_SHORTCUTS, ...(customKeys ? { progress: " ", markCorrect: "j" } : {}) };
    fixtures.settings.study.studyShortcuts = studyShortcuts;
    fixtures.settings.study.ankiMode = "both";
    fixtures.settings.study.ankiGroupQuestions = true;
    renderSession("reviews");

    expect(await screen.findByRole("region", { name: "Anki answer" })).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Your answer" })).not.toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: studyShortcuts.progress });
    const revealedAnswer = screen.getByTestId("anki-answer-content");
    expect(revealedAnswer).toHaveTextContent("River");
    expect(revealedAnswer).toHaveTextContent("かわ");
    fireEvent.keyDown(document.body, { key: studyShortcuts.markCorrect });
    expect(await screen.findByRole("heading", { name: "Reviews Complete" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Next" })).not.toBeInTheDocument();
  });

  it.each([
    { preferred: "meaning", selected: "Meaning" },
    { preferred: "reading", selected: "Reading" },
    { preferred: "stroke", selected: "Meaning" },
  ])("opens combined Anki details in $selected for preference $preferred", async ({ preferred, selected }) => {
    fixtures.settings.study.ankiMode = "both";
    fixtures.settings.study.ankiGroupQuestions = true;
    fixtures.settings.study.ankiCombinedDetailsTab = preferred;
    renderSession("reviews");
    fireEvent.click(await screen.findByRole("button", { name: "Reveal answer" }));
    fireEvent.keyDown(document.body, { key: "d" });
    expect(await screen.findByRole("tab", { name: selected, selected: true })).toBeVisible();
  });

  it.each(["off", "both"] as const)("opens wrong-answer details and waits for Next with Anki mode %s", async (ankiMode) => {
    fixtures.settings.study.showDetailsOnWrongAnswer = true;
    fixtures.settings.study.pauseOnWrong = false;
    fixtures.settings.study.ankiMode = ankiMode;
    renderSession("reviews");
    if (ankiMode === "both") {
      fireEvent.click(await screen.findByRole("button", { name: "Reveal answer" }));
      expect(screen.queryByRole("heading", { name: "Subject details" })).not.toBeInTheDocument();
      const info = screen.getByRole("button", { name: /subject details/i });
      fireEvent.click(info);
      expect(await screen.findByRole("heading", { name: "Subject details" })).toBeVisible();
      fireEvent.click(info);
      await waitFor(() => expect(info).toHaveAttribute("aria-expanded", "false"));
      fireEvent.click(screen.getByRole("button", { name: "Wrong" }));
    } else await submitAnswer("mountain", "meaning");
    expect(await screen.findByRole("heading", { name: "Subject details" })).toBeVisible();
    const info = screen.getByRole("button", { name: /subject details/i });
    fireEvent.click(info);
    await waitFor(() => expect(info).toHaveAttribute("aria-expanded", "false"));
    expect(screen.getByRole("button", { name: /^(Next|Next Question)$/ })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: /^(Next|Next Question)$/ }));
    await waitFor(() => expect(screen.queryByRole("button", { name: /^(Next|Next Question)$/ })).not.toBeInTheDocument());
    expect(screen.queryByRole("heading", { name: "Subject details" })).not.toBeInTheDocument();
  });

  it.each(["River", "Rivr", ""])('keeps automatic wrong-answer details closed for "%s"', async (answer) => {
    fixtures.settings.study.showDetailsOnWrongAnswer = true;
    fixtures.settings.study.pauseOnCorrect = true;
    fixtures.settings.study.pauseOnClose = true;
    renderSession("reviews");
    await submitAnswer(answer, "meaning");
    expect(screen.queryByRole("heading", { name: "Subject details" })).not.toBeInTheDocument();
  });

  it("immediately requeues wrong Anki answers despite pause-on-wrong", async () => {
    fixtures.settings.study.ankiMode = "both";
    fixtures.settings.study.ankiGroupQuestions = true;
    fixtures.settings.study.pauseOnWrong = true;
    renderSession("reviews");
    fireEvent.click(await screen.findByRole("button", { name: "Reveal answer" }));
    fireEvent.click(screen.getByRole("button", { name: "Wrong" }));
    expect(await screen.findByRole("button", { name: "Reveal answer" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Next" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Accuracy: 0%, 0 of 2 answers correct on the first attempt")).toBeVisible();
  });

  it("does not refetch the full assignment history after each completed review", async () => {
    fixtures.settings.study.ankiMode = "both";
    fixtures.settings.study.ankiGroupQuestions = true;
    const { client } = renderSession("reviews");
    const key = ["wanikani", "assignments", ""];
    client.setQueryData(key, [fixtures.reviewAssignment]);
    const refetch = vi.fn(async () => [fixtures.reviewAssignment]);
    const observer = new QueryObserver(client, { queryKey: key, queryFn: refetch, staleTime: Infinity });
    const unsubscribe = observer.subscribe(() => {});
    try {
      fireEvent.click(await screen.findByRole("button", { name: "Reveal answer" }));
      fireEvent.click(screen.getByRole("button", { name: "Correct" }));
      await waitFor(() => expect(wkRequest).toHaveBeenCalledWith("reviews", expect.anything()));
      await waitFor(() => expect(JSON.parse(localStorage.getItem(reviewOutboxKey(fixtures.user.data.username)) || "[]")).toHaveLength(0));
      expect(refetch).not.toHaveBeenCalled();
      expect(client.getQueryData(key)).toEqual([fixtures.reviewResponse.resources_updated.assignment]);
    } finally { unsubscribe(); }
  });

  it("waits for the updated queue when returning after completed reviews", async () => {
    fixtures.settings.study.ankiMode = "both";
    fixtures.settings.study.ankiGroupQuestions = true;
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const first = render(<QueryClientProvider client={client}><CoreStudySession mode="reviews" /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "Reveal answer" }));
    fireEvent.click(screen.getByRole("button", { name: "Correct" }));
    expect(await screen.findByRole("heading", { name: "Reviews Complete" })).toBeVisible();
    await waitFor(() => expect(wkRequest).toHaveBeenCalledWith("reviews", expect.anything()));
    first.unmount();

    let resolveQueue!: (rows: never[]) => void;
    const freshQueue = new Promise<never[]>((resolve) => { resolveQueue = resolve; });
    const original = vi.mocked(wkCollection).getMockImplementation()!;
    vi.mocked(wkCollection).mockImplementation((endpoint, ...args) => endpoint.includes("immediately_available_for_review") ? freshQueue : original(endpoint, ...args));
    render(<QueryClientProvider client={client}><CoreStudySession mode="reviews" /></QueryClientProvider>);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 30)); });
    await act(async () => { resolveQueue([]); });
    await waitFor(() => expect(client.getQueryData(["core-study", "reviews", "assignments"])).toEqual([]));
    expect(await screen.findByRole("heading", { name: "No reviews Waiting" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Reveal answer" })).not.toBeInTheDocument();
    vi.mocked(wkCollection).mockImplementation(original);
    client.clear();
  });

  it("shows results immediately while the dashboard refresh is still pending", async () => {
    fixtures.settings.study.ankiMode = "both";
    fixtures.settings.study.ankiGroupQuestions = true;
    fixtures.settings.study.pauseOnCorrect = true;
    const { client } = renderSession("reviews");
    await screen.findByRole("region", { name: "Anki answer" });
    const refresh = vi.spyOn(client, "invalidateQueries").mockImplementation(() => new Promise<void>(() => {}));
    fireEvent.click(screen.getByRole("button", { name: /Reveal answer/i }));
    fireEvent.click(screen.getByRole("button", { name: /Correct/i }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(await screen.findByRole("heading", { name: "Reviews Complete" }, { timeout: 300 })).toBeVisible();
    act(() => { client.setQueryData(["core-study", "reviews", "assignments"], []); });
    expect(screen.getByRole("heading", { name: "Reviews Complete" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "All subjects (1)" })).toBeVisible();
    expect(screen.getByRole("link", { name: /Open.*River.*subject details/ })).toBeVisible();
  });

  it("shows the submitted SRS progression using the selected card size", async () => {
    fixtures.reviewAssignmentsResponse = [
      fixtures.reviewAssignment,
      { ...fixtures.reviewAssignment, id: 102, data: { ...fixtures.reviewAssignment.data } },
    ];
    fixtures.settings.study.ankiMode = "both";
    fixtures.settings.study.ankiGroupQuestions = true;
    fixtures.settings.study.srsProgressionCardDisplayMode = "compact";
    fixtures.settings.study.pauseOnCorrect = true;
    const { container } = renderSession("reviews");

    await screen.findByRole("region", { name: "Anki answer" });
    const reservedSlot = container.querySelector("[data-srs-progression-slot]");
    expect(reservedSlot).toHaveAttribute("data-mode", "compact");
    expect(reservedSlot).toHaveAttribute("data-progression-visible", "false");
    expect(reservedSlot).not.toHaveAttribute("aria-hidden");
    expect(reservedSlot?.closest("[hidden]")).toBeNull();
    expect(screen.queryByLabelText("Question status")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByLabelText("SRS progression")).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /Reveal answer/i }));
    const timeoutSpy = vi.spyOn(window, "setTimeout");
    fireEvent.click(screen.getByRole("button", { name: /Correct/i }));

    try {

      const progression = await screen.findByLabelText("SRS progression");
      expect(progression).toHaveAttribute("data-mode", "compact");
      expect(progression).toHaveTextContent("Apprentice IV");
      expect(progression.querySelector("use")).toHaveAttribute("href", "/srs/srs-icons.svg#apprentice-4");
      expect(progression).toHaveTextContent("Next review");

      const activeSlot = container.querySelector("[data-srs-progression-slot]");
      expect(activeSlot).toHaveAttribute("data-mode", "compact");
      expect(activeSlot).toHaveAttribute("data-progression-visible", "true");
      expect(screen.queryByLabelText("Question status")).not.toBeInTheDocument();

      const dismissProgression = timeoutSpy.mock.calls.find(([, delay]) => delay === 3_000)?.[0];
      expect(dismissProgression).toBeTypeOf("function");
      act(() => {
        if (typeof dismissProgression === "function") dismissProgression();
      });

      await waitFor(() => expect(screen.queryByLabelText("SRS progression")).not.toBeInTheDocument());
      expect(container.querySelector("[data-srs-progression-slot]")).toBe(activeSlot);
      expect(activeSlot).toHaveAttribute("data-progression-visible", "false");
      expect(screen.queryByLabelText("Question status")).not.toBeInTheDocument();
    } finally {
      timeoutSpy.mockRestore();
    }
  });

  it("does not reserve or announce progression when its display mode is hidden", async () => {
    fixtures.settings.study.srsProgressionCardDisplayMode = "hidden";
    const { container } = renderSession("reviews");

    expect(await screen.findByRole("heading", { name: "meaning" })).toBeInTheDocument();
    expect(container.querySelector("[data-srs-progression-slot]")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Question status")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("SRS progression")).not.toBeInTheDocument();
  });

  it.each([
    { answer: "River", result: "Correct", keyboardShortcuts: true },
    { answer: "mountain", result: "Incorrect", keyboardShortcuts: false },
  ])("keeps the mobile answer input editable and focused through $result feedback and keyboard advance", async ({ answer, result, keyboardShortcuts }) => {
    vi.mocked(window.matchMedia).mockImplementation((query) => ({ matches: query === PHONE_STUDY_MEDIA_QUERY, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList);
    fixtures.settings.study.pauseOnCorrect = true;
    fixtures.settings.study.keyboardShortcuts = keyboardShortcuts;
    renderSession("reviews");

    const input = await screen.findByRole("textbox", { name: "Your answer" });
    input.focus();
    fireEvent.change(input, { target: { value: answer } });
    fireEvent.submit(input.closest("form")!);

    expect(await screen.findByText(result)).toBeInTheDocument();
    expect(input).toBeEnabled();
    expect(input).not.toHaveAttribute("readonly");
    expect(input).toHaveFocus();
    fireEvent.change(input, { target: { value: "changed after grading" } });
    expect(input).toHaveValue(answer);

    fireEvent.keyDown(input, { key: "Enter" });

    expect(await screen.findByRole("heading", { name: "reading" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Your answer" })).toBe(input);
    expect(input).toBeEnabled();
    expect(input).toHaveValue("");
    expect(input).toHaveFocus();
  });

  it("does not advance a mobile answer when Enter finishes composition or repeats", async () => {
    vi.mocked(window.matchMedia).mockImplementation((query) => ({ matches: query === PHONE_STUDY_MEDIA_QUERY, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList);
    fixtures.settings.study.pauseOnCorrect = true;
    renderSession("reviews");

    const input = await screen.findByRole("textbox", { name: "Your answer" });
    input.focus();
    fireEvent.change(input, { target: { value: "River" } });
    fireEvent.submit(input.closest("form")!);
    expect(await screen.findByText("Correct")).toBeInTheDocument();

    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    fireEvent.keyDown(input, { key: "Enter", keyCode: 229 });
    fireEvent.keyDown(input, { key: "Enter", repeat: true });
    expect(screen.getByRole("heading", { name: "meaning" })).toBeInTheDocument();
    expect(input).toHaveFocus();

    fireEvent.keyDown(input, { key: "Enter" });
    expect(await screen.findByRole("heading", { name: "reading" })).toBeInTheDocument();
  });

  it("accepts a paused typo with the mobile keyboard while retaining answer focus", async () => {
    vi.mocked(window.matchMedia).mockImplementation((query) => ({ matches: query === PHONE_STUDY_MEDIA_QUERY, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList);
    fixtures.settings.study.pauseOnClose = true;
    renderSession("reviews");

    const input = await screen.findByRole("textbox", { name: "Your answer" });
    input.focus();
    fireEvent.change(input, { target: { value: "rivr" } });
    fireEvent.submit(input.closest("form")!);
    expect(await screen.findByRole("button", { name: "Mark Correct" })).toBeInTheDocument();
    expect(input).toBeEnabled();
    expect(input).toHaveFocus();

    fireEvent.keyDown(input, { key: "Enter" });
    expect(await screen.findByRole("heading", { name: "reading" })).toBeInTheDocument();
    expect(input).toHaveFocus();
    expect(screen.queryByText(/^\d+ mistakes?$/)).not.toBeInTheDocument();
  });

  it("retains mobile answer focus when correct feedback advances automatically", async () => {
    vi.mocked(window.matchMedia).mockImplementation((query) => ({ matches: query === PHONE_STUDY_MEDIA_QUERY, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList);
    renderSession("reviews");

    const input = await screen.findByRole("textbox", { name: "Your answer" });
    input.focus();
    fireEvent.change(input, { target: { value: "River" } });
    fireEvent.submit(input.closest("form")!);
    expect(await screen.findByText("Correct")).toBeInTheDocument();
    expect(input).toBeEnabled();
    expect(input).toHaveFocus();

    expect(await screen.findByRole("heading", { name: "reading" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Your answer" })).toBe(input);
    expect(input).toHaveFocus();
  });

  it("restores the answer when returning to the review tab", async () => {
    vi.mocked(window.matchMedia).mockImplementation((query) => ({ matches: query === "(min-width: 48rem)", addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList);
    renderSession("reviews");
    const input = await screen.findByRole("textbox", { name: "Your answer" });
    input.focus();
    input.blur();
    fireEvent(window, new Event("focus"));
    await waitFor(() => expect(input).toHaveFocus());
    input.blur();
    fireEvent(document, new Event("visibilitychange"));
    await waitFor(() => expect(input).toHaveFocus());
  });

  it("returns pointer-clicked review controls to the answer without stealing keyboard focus", async () => {
    fixtures.settings.study.pauseOnCorrect = true;
    renderSession("reviews");
    const input = await screen.findByRole("textbox", { name: "Your answer" });
    fireEvent.change(input, { target: { value: "River" } });
    fireEvent.submit(input.closest("form")!);
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    const audio = await screen.findByRole("button", { name: "Audio" });
    audio.focus();
    fireEvent.click(audio, { detail: 1 });
    await waitFor(() => expect(input).toHaveFocus());
    audio.focus();
    fireEvent.click(audio, { detail: 0 });
    expect(audio).toHaveFocus();
  });

  it("preserves desktop answer sizing, read-only feedback, and keyboard advance", async () => {
    vi.mocked(window.matchMedia).mockImplementation((query) => ({ matches: query === "(min-width: 48rem)", addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList);
    fixtures.settings.study.pauseOnCorrect = true;
    renderSession("reviews");

    const input = await screen.findByRole("textbox", { name: "Your answer" });
    await waitFor(() => expect(input).toHaveFocus());
    expect(input).toHaveStyle({ fontSize: "1rem" });
    fireEvent.change(input, { target: { value: "River" } });
    fireEvent.submit(input.closest("form")!);
    expect(await screen.findByText("Correct")).toBeInTheDocument();
    expect(input).toHaveAttribute("readonly");

    fireEvent.keyDown(window, { key: "Enter" });
    expect(await screen.findByRole("heading", { name: "reading" })).toBeInTheDocument();
    expect(input).toBeEnabled();
    await waitFor(() => expect(input).toHaveFocus());
  });

  it("keeps answers and item details out of an active review until feedback", async () => {
    fixtures.settings.study.pauseOnCorrect = true;
    renderSession("reviews");

    expect(await screen.findByRole("heading", { name: "meaning" })).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Study progress" })).toBeInTheDocument();
    expect(screen.getByText("1 / 1")).toBeInTheDocument();
    expect(screen.getByText("vocabulary")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /subject details/i })).not.toBeInTheDocument();
    expect(screen.queryByText("River")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Subject details" })).not.toBeInTheDocument();

    fireEvent.change(screen.getByRole("textbox", { name: "Your answer" }), { target: { value: "River" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));

    expect(await screen.findByText("Correct")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Subject details" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /subject details/i })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: /subject details/i }));
    expect(await screen.findByRole("heading", { name: "Subject details" })).toBeInTheDocument();
    expect(screen.getAllByText("River").length).toBeGreaterThan(0);
    expect(screen.getByRole("tab", { name: "Meaning" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { name: "Name" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Mnemonic" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Meaning note" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Your progression" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Reading" }));
    expect(screen.getByRole("heading", { name: "Readings" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Reading mnemonic" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Audio", level: 3 })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Context" }));
    expect(screen.getByRole("heading", { name: "Context sentences" })).toBeInTheDocument();
    expect(screen.getByText("川を渡ります。")).toBeInTheDocument();
  });

  it("collapses open subject details before replacing the answered question", async () => {
    fixtures.settings.study.pauseOnCorrect = true;
    fixtures.settings.study.showAnswerStopSubjectDetails = true;
    renderSession("reviews");

    const answerInput = await screen.findByRole("textbox", { name: "Your answer" });
    fireEvent.change(answerInput, { target: { value: "River" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(await screen.findByRole("heading", { name: "Subject details" })).toBeInTheDocument();
    const details = document.getElementById("study-item-details");
    expect(details).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /^(Next|Next Question)$/ }));

    expect(screen.getByRole("heading", { name: "meaning" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "reading" })).not.toBeInTheDocument();
    expect(details).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Subject details" })).not.toBeInTheDocument();

    expect(await screen.findByRole("heading", { name: "reading" })).toBeInTheDocument();
    expect(document.getElementById("study-item-details")).not.toBeInTheDocument();
  });

  it("keeps automatic details closed for revealed self-assessment answers but still allows manual Info", async () => {
    fixtures.settings.study.ankiMode = "meaning";
    fixtures.settings.study.pauseOnCorrect = true;
    fixtures.settings.study.showAnswerStopSubjectDetails = true;
    renderSession("reviews");

    expect(await screen.findByRole("region", { name: "Anki answer" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Reveal answer/i }));

    const info = screen.getByRole("button", { name: /subject details/i });
    expect(info).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("heading", { name: "Subject details" })).not.toBeInTheDocument();

    fireEvent.click(info);
    expect(await screen.findByRole("heading", { name: "Subject details" })).toBeInTheDocument();
    expect(info).toHaveAttribute("aria-expanded", "true");
  });

  it("uses Info to close and reopen canonical subject details", async () => {
    fixtures.settings.study.pauseOnCorrect = true;
    renderSession("reviews");

    const answerInput = await screen.findByRole("textbox", { name: "Your answer" });
    fireEvent.change(answerInput, { target: { value: "River" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(await screen.findByText("Correct")).toBeInTheDocument();

    const info = screen.getByRole("button", { name: /subject details/i });
    fireEvent.click(info);
    expect(await screen.findByRole("heading", { name: "Subject details" })).toBeInTheDocument();
    expect(info).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(info);
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Subject details" })).not.toBeInTheDocument());
    expect(info).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(info);
    expect(await screen.findByRole("heading", { name: "Subject details" })).toBeInTheDocument();
    expect(info).toHaveAttribute("aria-expanded", "true");
  });

  it("keeps review shortcuts out of the custom pronunciation control", async () => {
    fixtures.settings.study.pauseOnCorrect = true;
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    const { container } = renderSession("reviews");

    try {
      const answerInput = await screen.findByRole("textbox", { name: "Your answer" });
      fireEvent.change(answerInput, { target: { value: "River" } });
      fireEvent.click(screen.getByRole("button", { name: "Check" }));
      expect(await screen.findByText("Correct")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /subject details/i }));
      expect(await screen.findByRole("heading", { name: "Subject details" })).toBeInTheDocument();
      fireEvent.click(screen.getByRole("tab", { name: "Reading" }));

      const pronunciation = screen.getByRole("button", { name: "Play Kyoko pronunciation" });
      expect(container.querySelector("#study-item-details audio[controls]")).not.toBeInTheDocument();
      expect(screen.queryByRole("slider")).not.toBeInTheDocument();
      fireEvent.keyDown(pronunciation, { key: " ", code: "Space" });

      expect(play).not.toHaveBeenCalled();
      expect(screen.getByRole("heading", { name: "Subject details" })).toBeInTheDocument();
      fireEvent.click(pronunciation);
      await waitFor(() => expect(play).toHaveBeenCalledOnce());
      expect(screen.getByRole("button", { name: "Stop Kyoko pronunciation" })).toBeInTheDocument();
    } finally {
      play.mockRestore();
      pause.mockRestore();
    }
  });

  it("does not advance while Enter is handled by the subject details editor", async () => {
    fixtures.settings.study.pauseOnCorrect = true;
    renderSession("reviews");

    const answerInput = await screen.findByRole("textbox", { name: "Your answer" });
    fireEvent.change(answerInput, { target: { value: "River" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(await screen.findByText("Correct")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /subject details/i }));
    expect(await screen.findByRole("heading", { name: "Subject details" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit meaning note" }));
    const meaningNote = screen.getByRole("textbox", { name: "Meaning note" });
    fireEvent.keyDown(meaningNote, { key: "d" });
    expect(screen.getByRole("button", { name: /Hide subject details/ })).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(meaningNote, { key: "Enter" });
    expect(screen.getByRole("heading", { name: "meaning" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Subject details" })).toBeInTheDocument();

    const preventedEnter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    preventedEnter.preventDefault();
    fireEvent(window, preventedEnter);
    expect(screen.getByRole("heading", { name: "meaning" })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Enter" });
    expect(await screen.findByRole("heading", { name: "reading" })).toBeInTheDocument();
  });

  it("leaves English meaning answers unchanged when submitted", async () => {
    renderSession("reviews");
    const input = await screen.findByRole("textbox", { name: "Your answer" });
    fireEvent.change(input, { target: { value: "can" } });
    fireEvent.submit(input.closest("form")!);
    expect(input).toHaveValue("can");
  });

  it.each(["ちあん", "かわ"])("shows finalized kana after submitting a reading with expected answer %s", async expected => {
    const readings = fixtures.subject.data.readings;
    fixtures.subject.data.readings = [{ reading: expected, primary: true, accepted_answer: true }];
    fixtures.settings.study.reviewQuestionOrder = "reading-first";
    fixtures.settings.study.pauseOnCorrect = true;
    try {
      renderSession("reviews");
      const input = await screen.findByRole("textbox", { name: "Your answer" });
      fireEvent.change(input, { target: { value: "chian" } });
      expect(input).toHaveValue("ちあn");
      fireEvent.submit(input.closest("form")!);
      expect(input).toHaveValue("ちあん");
      expect(screen.getByText(expected === "ちあん" ? "Correct" : "Incorrect", { exact: true })).toBeVisible();
    } finally { fixtures.subject.data.readings = readings; }
  });

  it("composes romaji into hiragana while a reading answer is typed", async () => {
    fixtures.settings.study.reviewQuestionOrder = "reading-first";
    renderSession("reviews");

    expect(await screen.findByRole("heading", { name: "reading" })).toBeInTheDocument();
    const input = screen.getByRole("textbox", { name: "Your answer" });
    fireEvent.change(input, { target: { value: "kawa" } });

    expect(input).toHaveValue("かわ");
  });

  it("autoplays the selected vocabulary voice after a correct reading in normal reviews and lessons", async () => {
    const originalAudios = fixtures.subject.data.pronunciation_audios;
    const playedSources: string[] = [];
    fixtures.settings.study.autoplayAudio = true;
    fixtures.settings.study.lessonQuestionOrder = "reading-first";
    fixtures.settings.study.reviewQuestionOrder = "reading-first";
    fixtures.settings.study.vocabularyAudioVoice = "male";
    fixtures.subject.data.pronunciation_audios = [
      originalAudios[0],
      { url: "https://example.com/kawa-kenichi.mp3", content_type: "audio/mpeg", metadata: { gender: "male", source_id: 2, pronunciation: "かわ", voice_actor_id: 2, voice_actor_name: "Kenichi", voice_description: "Tokyo accent" } },
    ];
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function (this: HTMLMediaElement) {
      playedSources.push(this.src);
      return Promise.resolve();
    });

    try {
      for (const mode of ["reviews", "lessons"] as const) {
        renderSession(mode);
        if (mode === "lessons") fireEvent.click(await screen.findByRole("button", { name: "Start lesson review" }));
        expect(await screen.findByRole("heading", { name: "reading" })).toBeInTheDocument();
        fireEvent.change(screen.getByRole("textbox", { name: "Your answer" }), { target: { value: "kawa" } });
        fireEvent.click(screen.getByRole("button", { name: "Check" }));

        expect(await screen.findByText("Correct")).toBeInTheDocument();
        await waitFor(() => expect(playedSources).toHaveLength(mode === "reviews" ? 1 : 2));
        cleanup();
        window.localStorage.clear();
      }
      expect(playedSources).toEqual([
        "https://example.com/kawa-kenichi.mp3",
        "https://example.com/kawa-kenichi.mp3",
      ]);
    } finally {
      play.mockRestore();
      fixtures.subject.data.pronunciation_audios = originalAudios;
      fixtures.settings.study.autoplayAudio = false;
      fixtures.settings.study.lessonQuestionOrder = "meaning-first";
    }
  });

  it("waits for personal meanings before accepting answers, then honors a user synonym", async () => {
    fixtures.settings.study.acceptUserSynonymsAsAnswers = true;
    let resolveMaterials!: (materials: typeof fixtures.studyMaterial[]) => void;
    fixtures.studyMaterialsRequest = new Promise((resolve) => { resolveMaterials = resolve; });
    renderSession("reviews");

    await waitFor(() => expect(vi.mocked(wkCollection).mock.calls.some(([endpoint]) => endpoint.startsWith("study_materials?"))).toBe(true));
    expect(screen.queryByRole("textbox", { name: "Your answer" })).not.toBeInTheDocument();

    await act(async () => resolveMaterials([fixtures.studyMaterial]));
    const input = await screen.findByRole("textbox", { name: "Your answer" });
    fireEvent.change(input, { target: { value: "watercourse" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));

    expect(await screen.findByText("Correct")).toBeInTheDocument();
  });

  it("keeps user synonyms opt-in like the mobile review checker", async () => {
    fixtures.studyMaterialsRequest = Promise.resolve([fixtures.studyMaterial]);
    renderSession("reviews");

    const input = await screen.findByRole("textbox", { name: "Your answer" });
    fireEvent.change(input, { target: { value: "watercourse" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));

    expect(await screen.findByText("Incorrect")).toBeInTheDocument();
  });

  it("adds a paused wrong meaning as a user synonym and marks it correct", async () => {
    fixtures.studyMaterialsRequest = Promise.resolve([fixtures.studyMaterial]);
    renderSession("reviews");

    const input = await screen.findByRole("textbox", { name: "Your answer" });
    fireEvent.change(input, { target: { value: "Waterway" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));

    expect(await screen.findByText("Incorrect")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add as synonym" }));

    await waitFor(() => expect(vi.mocked(wkRequest)).toHaveBeenCalledWith("study_materials/300", {
      method: "PUT",
      body: { study_material: { meaning_synonyms: ["watercourse", "waterway"] } },
    }));
    expect(await screen.findByText("Added “waterway” as a synonym and marked the answer correct.")).toBeInTheDocument();
    expect(screen.queryByText(/^\d+ mistakes?$/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add as synonym" })).not.toBeInTheDocument();
  });

  it("moves the previous review answer into a stable linked corner card", async () => {
    fixtures.reviewAssignmentsResponse = [
      fixtures.reviewAssignment,
      { ...fixtures.reviewAssignment, id: 102, data: { ...fixtures.reviewAssignment.data } },
    ];
    fixtures.settings.study.pauseOnCorrect = true;
    renderSession("reviews");

    const input = await screen.findByRole("textbox", { name: "Your answer" });
    fireEvent.change(input, { target: { value: "River" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));

    fireEvent.click(await screen.findByRole("button", { name: /^(Next|Next Question)$/ }));
    const previous = await screen.findByRole("link", { name: "Previous meaning answer: River, correct" });
    expect(previous).toHaveAttribute("href", "/subjects/200");
    expect(previous).toHaveAttribute("data-animate", "true");
  });

  it("accepts a close meaning answer without recording a mistake", async () => {
    renderSession("reviews");

    const input = await screen.findByRole("textbox", { name: "Your answer" });
    fireEvent.change(input, { target: { value: "rivr" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));

    expect(await screen.findByText("Accepted with a typo")).toBeInTheDocument();
    expect(screen.getByText("Correct, with a small typo.")).toBeInTheDocument();
    expect(screen.queryByText(/^\d+ mistakes?$/)).not.toBeInTheDocument();
  });

  it("requires a paused close answer to be marked incorrect before retrying it", async () => {
    fixtures.settings.study.pauseOnClose = true;
    renderSession("reviews");

    const input = await screen.findByRole("textbox", { name: "Your answer" });
    fireEvent.change(input, { target: { value: "rivr" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));

    expect(await screen.findByRole("button", { name: "Mark Incorrect" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mark Correct" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^(Next|Next Question)$/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Mark Incorrect" }));

    expect(await screen.findByRole("heading", { name: "reading" })).toBeInTheDocument();
    expect(screen.queryByText(/^\d+ mistakes?$/)).not.toBeInTheDocument();
    expect(playAnswerFeedback).toHaveBeenLastCalledWith(false);
  });

  it("requires a paused close answer to be marked correct before accepting it", async () => {
    fixtures.settings.study.pauseOnClose = true;
    renderSession("reviews");

    const input = await screen.findByRole("textbox", { name: "Your answer" });
    fireEvent.change(input, { target: { value: "rivr" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    fireEvent.click(await screen.findByRole("button", { name: "Mark Correct" }));

    expect(await screen.findByRole("heading", { name: "reading" })).toBeInTheDocument();
    expect(screen.queryByText(/^\d+ mistakes?$/)).not.toBeInTheDocument();
    expect(playAnswerFeedback).toHaveBeenLastCalledWith(true);
  });

  it("treats Enter as Mark Correct for a paused close answer", async () => {
    fixtures.settings.study.pauseOnClose = true;
    renderSession("reviews");

    const input = await screen.findByRole("textbox", { name: "Your answer" });
    fireEvent.change(input, { target: { value: "rivr" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(await screen.findByRole("button", { name: "Mark Correct" })).toBeInTheDocument();

    fireEvent.keyDown(input, { key: "Enter" });

    expect(await screen.findByRole("heading", { name: "reading" })).toBeInTheDocument();
    expect(screen.queryByText(/^\d+ mistakes?$/)).not.toBeInTheDocument();
    expect(playAnswerFeedback).toHaveBeenLastCalledWith(true);
  });

  it("uses answer feedback sounds for typed and Anki-mode grades", async () => {
    renderSession("reviews");
    const input = await screen.findByRole("textbox", { name: "Your answer" });
    fireEvent.change(input, { target: { value: "River" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(playAnswerFeedback).toHaveBeenCalledWith(true);

    cleanup();
    window.localStorage.clear();
    vi.mocked(playAnswerFeedback).mockClear();
    fixtures.settings.study.ankiMode = "both";
    fixtures.settings.study.ankiGroupQuestions = true;
    renderSession("reviews");
    fireEvent.click(await screen.findByRole("button", { name: /Reveal answer/i }));
    fireEvent.click(screen.getByRole("button", { name: /Wrong/i }));
    expect(playAnswerFeedback).toHaveBeenCalledWith(false);
  });

  it("keeps core answer feedback sounds disabled when configured", async () => {
    fixtures.settings.study.answerFeedbackSoundEnabled = false;
    renderSession("reviews");

    const input = await screen.findByRole("textbox", { name: "Your answer" });
    fireEvent.change(input, { target: { value: "River" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));

    expect(playAnswerFeedback).not.toHaveBeenCalled();
  });

  it("warns about a reading entered for meaning and clears it for the retry", async () => {
    renderSession("reviews");

    const input = await screen.findByRole("textbox", { name: "Your answer" });
    fireEvent.change(input, { target: { value: "kawa" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));

    expect(await screen.findByText("Try another answer")).toBeInTheDocument();
    expect(screen.getByText("You entered the reading, but we want the meaning.")).toBeInTheDocument();
    expect(screen.queryByText(/^\d+ mistakes?$/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
    expect(input).toHaveValue("");
  });

  it("lets the user retry a kanji reading entered for single-kanji vocabulary", async () => {
    fixtures.settings.study.reviewQuestionOrder = "reading-first";
    renderSession("reviews");

    expect(await screen.findByRole("heading", { name: "reading" })).toBeInTheDocument();
    const input = screen.getByRole("textbox", { name: "Your answer" });
    fireEvent.change(input, { target: { value: "sen" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));

    expect(await screen.findByText("Try another answer")).toBeInTheDocument();
    expect(screen.getByText("This is a reading for the individual kanji, not the vocabulary.")).toBeInTheDocument();
    expect(screen.queryByText(/^\d+ mistakes?$/)).not.toBeInTheDocument();
  });

  it("blocks new lessons after the daily allowance was used on mobile", async () => {
    fixtures.settings.study.dailyLessonLimit = 1;
    fixtures.startedAssignmentsResponse = [{ ...fixtures.reviewAssignment, data: { ...fixtures.reviewAssignment.data, started_at: new Date().toISOString() } }];
    renderSession("lessons");
    expect(await screen.findByRole("heading", { name: "Daily Lesson Limit Reached" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Start lesson review" })).not.toBeInTheDocument();
  });

  it.each([false, true])("omits kana-only vocabulary from lessons with a saved selection: %s", async (picked) => {
    fixtures.settings.study.excludeKanaVocabularyFromLessons = true;
    fixtures.lessonAssignmentsResponse = [
      { ...fixtures.lessonAssignment, data: { ...fixtures.lessonAssignment.data, subject_type: "kana_vocabulary" } },
      fixtures.secondLessonAssignment,
    ];
    if (picked) window.localStorage.setItem("kakehashi:core-study:study-test:picked-lessons", JSON.stringify({ savedAt: Date.now(), subjectIds: [200, 202] }));
    renderSession("lessons");
    expect(await screen.findByRole("heading", { name: "Fire" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Lesson.*River/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lesson 1: Fire" })).toBeInTheDocument();
  });

  it.each([
    // WaniKani's second worked example: https://community.wanikani.com/t/today%E2%80%99s-lessons-lesson-picker/64740/223
    { limit: 9, size: 3, radicals: 5, kanji: 5, vocab: 40, expected: ["kanji", "radical", ...Array(7).fill("vocabulary")] },
    { limit: 0, size: 5, radicals: 1, kanji: 0, vocab: 99, expected: ["radical", ...Array(14).fill("vocabulary")] },
  ])("keeps WaniKani's session proportions across consecutive lesson batches with daily limit $limit", async ({ limit, size, radicals, kanji, vocab, expected }) => {
    const subjects = Array.from({ length: radicals + kanji + vocab }, (_, index) => {
      const object = index < radicals ? "radical" : index < radicals + kanji ? "kanji" : "vocabulary";
      return {
        ...fixtures.subject, id: 1000 + index, object,
        data: {
          ...fixtures.subject.data, lesson_position: index, component_subject_ids: [],
          meanings: [{ meaning: object, primary: true, accepted_answer: true }],
          readings: object === "radical" ? undefined : fixtures.subject.data.readings,
        },
      };
    });
    fixtures.lessonAssignmentsResponse = subjects.map((subject, index) => ({
      ...fixtures.lessonAssignment, id: 3000 + index,
      data: { ...fixtures.lessonAssignment.data, subject_id: subject.id, subject_type: subject.object },
    }));
    const previousSize = fixtures.settings.study.lessonsBatchSize;
    const original = vi.mocked(wkCollection).getMockImplementation()!;
    vi.mocked(wkCollection).mockImplementation((endpoint, ...args) => {
      if (!endpoint.startsWith("subjects?ids=")) return original(endpoint, ...args);
      const ids = new Set(endpoint.split("=")[1].split(",").map(Number));
      return Promise.resolve(subjects.filter((subject) => ids.has(subject.id)));
    });
    Object.assign(fixtures.settings.study, {
      lessonOrder: "wanikaniOrder", lessonsBatchSize: size, dailyLessonLimit: limit,
      ankiMode: "both", ankiGroupQuestions: true,
    });
    try {
      renderSession("lessons");
      const seen: string[] = [];
      for (let batch = 0; batch < 3; batch++) {
        const list = await screen.findByRole("list", { name: "Lessons in this batch" });
        const lessons = within(list).getAllByRole("button");
        expect(lessons).toHaveLength(size);
        seen.push(...lessons.map((lesson) => lesson.title));
        if (batch === 2) break;
        fireEvent.click(lessons[size - 1]);
        fireEvent.click(await screen.findByRole("button", { name: "Start lesson review" }));
        for (let item = 0; item < lessons.length; item++) {
          fireEvent.click(await screen.findByRole("button", { name: /Reveal answer/i }));
          fireEvent.click(await screen.findByRole("button", { name: /Correct/i }));
        }
        fireEvent.click(await screen.findByRole("button", { name: "Next batch" }));
      }
      expect(seen.sort()).toEqual(expected);
    } finally {
      vi.mocked(wkCollection).mockImplementation(original);
      fixtures.settings.study.lessonsBatchSize = previousSize;
    }
  });

  it("prioritizes current-level kanji in the actual lesson batch", async () => {
    fixtures.settings.study.prioritizeCriticalItems = true;
    fixtures.lessonAssignmentsResponse = [fixtures.lessonAssignment, fixtures.secondLessonAssignment];
    renderSession("lessons");
    expect(await screen.findByRole("heading", { name: "Fire" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lesson 1: Fire" })).toBeInTheDocument();
  });

  it("trims a restored lesson batch to the remaining allowance after mobile lessons", async () => {
    fixtures.settings.study.dailyLessonLimit = 2;
    fixtures.startedAssignmentsResponse = [{ ...fixtures.reviewAssignment, data: { ...fixtures.reviewAssignment.data, started_at: new Date().toISOString() } }];
    fixtures.lessonAssignmentsResponse = [fixtures.lessonAssignment, fixtures.secondLessonAssignment];
    localStorage.setItem(`kakehashi:core-study:${fixtures.user.data.username}:lesson-teaching`, JSON.stringify({ savedAt: new Date().toISOString(), subjectIds: [200, 202], index: 0, tab: "meaning" }));
    renderSession("lessons");
    expect(await screen.findByRole("button", { name: "Lesson 1: River" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Lesson 2: Fire" })).not.toBeInTheDocument();
  });

  it("advances through lesson answers and completes the batch while starts are pending", async () => {
    fixtures.settings.study.ankiMode = "both";
    fixtures.settings.study.ankiGroupQuestions = true;
    fixtures.lessonAssignmentsResponse = [fixtures.lessonAssignment, fixtures.secondLessonAssignment];
    const original = vi.mocked(wkRequest).getMockImplementation()!;
    vi.mocked(wkRequest).mockImplementation((endpoint, options) => endpoint.endsWith("/start") ? new Promise(() => {}) : original(endpoint, options));
    try {
      renderSession("lessons");
      fireEvent.click(await screen.findByRole("button", { name: "Lesson 2: Fire" }));
      fireEvent.click(screen.getByRole("button", { name: "Start lesson review" }));
      fireEvent.click(await screen.findByRole("button", { name: /Reveal answer/i }));
      fireEvent.click(screen.getByRole("button", { name: /^Correct/ }));
      expect(screen.getByLabelText("Lesson quiz prompt")).toHaveTextContent("火");
      await waitFor(() => expect(wkRequest).toHaveBeenCalledWith(`assignments/${fixtures.lessonAssignment.id}/start`, expect.objectContaining({ method: "PUT" })));
      fireEvent.click(screen.getByRole("button", { name: /Reveal answer/i }));
      fireEvent.click(screen.getByRole("button", { name: /Wrong/i }));
      expect(screen.getByRole("button", { name: /Reveal answer/i })).toBeEnabled();
      await act(async () => {});
      fireEvent.click(screen.getByRole("button", { name: /Reveal answer/i }));
      fireEvent.click(screen.getByRole("button", { name: /^Correct/ }));
      expect(screen.getByRole("heading", { name: "Lessons Complete!" })).toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent("2 waiting to sync");
      const rows = JSON.parse(window.localStorage.getItem(reviewOutboxKey(fixtures.user.data.username, "lesson")) || "[]");
      expect(rows).toHaveLength(2);
      expect(rows.every((row: { operation: string }) => row.operation === "lesson")).toBe(true);
      expect(vi.mocked(wkRequest).mock.calls.some(([endpoint]) => endpoint === "reviews")).toBe(false);
    } finally { vi.mocked(wkRequest).mockImplementation(original); }
  });

  it("keeps a completed lesson saved and shows background permission failures on results", async () => {
    fixtures.settings.study.ankiMode = "both";
    fixtures.settings.study.ankiGroupQuestions = true;
    const original = vi.mocked(wkRequest).getMockImplementation()!;
    vi.mocked(wkRequest).mockImplementation((endpoint, options) => endpoint.endsWith("/start") ? Promise.reject(Object.assign(new Error("Forbidden"), { status: 403 })) : original(endpoint, options));
    try {
      renderSession("lessons");
      fireEvent.click(await screen.findByRole("button", { name: "Start lesson review" }));
      fireEvent.click(await screen.findByRole("button", { name: /Reveal answer/i }));
      fireEvent.click(screen.getByRole("button", { name: /^Correct/ }));
      expect(screen.getByRole("heading", { name: "Lessons Complete!" })).toBeInTheDocument();
      expect(await screen.findByRole("alert")).toHaveTextContent("assignments:start");
      expect(JSON.parse(window.localStorage.getItem(reviewOutboxKey(fixtures.user.data.username, "lesson")) || "[]")).toEqual([expect.objectContaining({ assignmentId: fixtures.lessonAssignment.id, operation: "lesson", attempts: 1 })]);
    } finally { vi.mocked(wkRequest).mockImplementation(original); }
  });

  it("uses the subject-page grammar for lesson teaching before its review", async () => {
    renderSession("lessons");

    expect(await screen.findByRole("progressbar", { name: "Lesson progress" })).toHaveAttribute("aria-valuenow", "1");
    expect(screen.getByRole("heading", { name: "River" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Meaning" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { name: "Mnemonic" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Explore River constellation" })).toHaveAttribute("href", "/subjects/200/constellation");
    expect(screen.getByRole("navigation", { name: "Lesson navigation" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lesson 1: River" })).toHaveAttribute("aria-current", "step");

    fireEvent.click(screen.getByRole("button", { name: "Start lesson review" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "meaning" })).toBeInTheDocument());
    expect(screen.getByText("1 / 1")).toBeInTheDocument();
    expect(screen.queryByText("River")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /subject details/i })).not.toBeInTheDocument();
  });

  it("uses review details during lessons and finishes with learned items and the next batch", async () => {
    const originalBatchSize = fixtures.settings.study.lessonsBatchSize;
    fixtures.settings.study.lessonsBatchSize = 1;
    fixtures.settings.study.showReviewItemLevelAndSrsStage = true;
    fixtures.settings.study.reviewSearchButtonEnabled = true;
    fixtures.settings.study.ankiMode = "both";
    fixtures.settings.study.ankiGroupQuestions = true;
    fixtures.lessonAssignmentsResponse = [fixtures.lessonAssignment, fixtures.secondLessonAssignment];
    try {
      renderSession("lessons");
      fireEvent.click(await screen.findByRole("button", { name: "Start lesson review" }));
      expect(await screen.findByLabelText("Question status")).toHaveTextContent("Level");
      expect(screen.getByRole("link", { name: "Search this item" })).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /Reveal answer/i }));
      fireEvent.click(screen.getByRole("button", { name: /Correct/i }));
      expect(await screen.findByRole("heading", { name: "Batch Complete!" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Items learned" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Next batch" })).toBeInTheDocument();
      expect(screen.queryByRole("tablist", { name: "Reviewed subjects" })).not.toBeInTheDocument();
      expect(screen.getByRole("link", { name: /River/ })).toHaveAttribute("href", "/subjects/200");
      expect(screen.getByRole("link", { name: /Fire/ })).toHaveAttribute("href", "/subjects/202");
      expect(wkRequest).toHaveBeenCalledWith(`assignments/${fixtures.lessonAssignment.id}/start`, expect.objectContaining({ method: "PUT" }));
      expect(vi.mocked(wkRequest).mock.calls.some(([endpoint]) => endpoint === "reviews")).toBe(false);
      fireEvent.click(screen.getByRole("button", { name: "Next batch" }));
      expect(await screen.findByRole("heading", { name: "Fire" })).toBeInTheDocument();
    } finally { fixtures.settings.study.lessonsBatchSize = originalBatchSize; }
  });

  it("skips a lesson quiz item without grading or starting it", async () => {
    fixtures.lessonAssignmentsResponse = [fixtures.lessonAssignment, fixtures.secondLessonAssignment];
    fixtures.settings.study.allowSkippingReviews = false;
    renderSession("lessons");
    await screen.findByRole("heading", { name: "River" });
    fireEvent.click(screen.getByRole("button", { name: "Lesson 2: Fire" }));
    fireEvent.click(screen.getByRole("button", { name: "Start lesson review" }));
    const prompt = await screen.findByLabelText("Lesson quiz prompt");
    expect(prompt).toHaveTextContent("川");
    fireEvent.click(screen.getByRole("button", { name: "Skip review" }));
    expect(prompt).toHaveTextContent("火");
    expect(vi.mocked(wkRequest).mock.calls.some(([endpoint]) => endpoint.includes("/start") || endpoint === "reviews")).toBe(false);
  });

  it("keeps every lesson in the batch centered between previous and next controls", async () => {
    fixtures.lessonAssignmentsResponse = [fixtures.lessonAssignment, fixtures.secondLessonAssignment];
    renderSession("lessons");

    expect(await screen.findByRole("heading", { name: "River" })).toBeInTheDocument();
    const previous = screen.getByRole("button", { name: "Previous lesson" });
    expect(previous).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next lesson" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lesson 1: River" })).toHaveAttribute("aria-current", "step");
    expect(screen.getByRole("button", { name: "Lesson 2: Fire" })).not.toHaveAttribute("aria-current");

    const fireLesson = screen.getByRole("button", { name: "Lesson 2: Fire" });
    const keepActiveLessonVisible = vi.fn();
    Object.defineProperty(fireLesson, "scrollIntoView", { configurable: true, value: keepActiveLessonVisible });
    fireEvent.click(fireLesson);
    expect(await screen.findByRole("heading", { name: "Fire" })).toBeInTheDocument();
    await waitFor(() => expect(keepActiveLessonVisible).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" }));
    expect(screen.getByRole("button", { name: "Lesson 2: Fire" })).toHaveAttribute("aria-current", "step");
    expect(screen.getByRole("tab", { name: "Meaning" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: "Start lesson review" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Previous lesson" }));
    expect(await screen.findByRole("heading", { name: "River" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Meaning" })).toHaveAttribute("aria-selected", "true");
  });

  it("walks through tabs, subjects, and into lesson review with the arrow keys", async () => {
    fixtures.lessonAssignmentsResponse = [fixtures.lessonAssignment, fixtures.secondLessonAssignment];
    renderSession("lessons");

    expect(await screen.findByRole("heading", { name: "River" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Reading" })).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Context" })).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(window, { key: "ArrowRight" });

    expect(await screen.findByRole("heading", { name: "Fire" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Meaning" })).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(await screen.findByRole("heading", { name: "River" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Meaning" })).toHaveAttribute("aria-selected", "true");

    fireEvent.click(screen.getByRole("button", { name: "Lesson 2: Fire" }));
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Reading" })).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Stroke" })).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(window, { key: "ArrowRight" });

    expect(await screen.findByRole("heading", { name: "meaning" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Lesson navigation" })).not.toBeInTheDocument();
  });

  it("moves focus to the first tab when a tab arrow crosses into another subject", async () => {
    fixtures.lessonAssignmentsResponse = [fixtures.lessonAssignment, fixtures.secondLessonAssignment];
    renderSession("lessons");

    expect(await screen.findByRole("heading", { name: "River" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Context" }));
    const contextTab = screen.getByRole("tab", { name: "Context" });
    contextTab.focus();
    fireEvent.keyDown(contextTab, { key: "ArrowRight" });

    expect(await screen.findByRole("heading", { name: "Fire" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("tab", { name: "Meaning" })).toHaveFocus());
  });

  it("expires an inactive lesson session instead of restoring its old subject", async () => {
    fixtures.lessonAssignmentsResponse = [fixtures.lessonAssignment, fixtures.secondLessonAssignment];
    window.localStorage.setItem("kakehashi:core-study:study-test:lesson-teaching", JSON.stringify({ savedAt: new Date(Date.now() - 2 * 60 * 60_000).toISOString(), subjectIds: [200, 202], index: 1, tab: "reading" }));
    renderSession("lessons");
    expect(await screen.findByRole("heading", { name: "River" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Meaning" })).toHaveAttribute("aria-selected", "true");
  });

  it("restores the teaching subject and tab after a constellation detour", async () => {
    fixtures.lessonAssignmentsResponse = [fixtures.lessonAssignment, fixtures.secondLessonAssignment];
    const firstRender = renderSession("lessons");

    expect(await screen.findByRole("heading", { name: "River" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Lesson 2: Fire" }));
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Reading" })).toHaveAttribute("aria-selected", "true");
    await waitFor(() => expect(window.localStorage.getItem("kakehashi:core-study:study-test:lesson-teaching")).not.toBeNull());

    firstRender.unmount();
    renderSession("lessons");

    expect(await screen.findByRole("heading", { name: "Fire" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Reading" })).toHaveAttribute("aria-selected", "true");
  });

  it("keeps a shuffled lesson batch stable when a new tab restores it", async () => {
    fixtures.settings.study.lessonOrder = "random";
    fixtures.lessonAssignmentsResponse = [fixtures.lessonAssignment, fixtures.secondLessonAssignment];
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    const firstRender = renderSession("lessons");

    expect(await screen.findByRole("heading", { name: "Fire" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Reading" }));
    await waitFor(() => expect(window.localStorage.getItem("kakehashi:core-study:study-test:lesson-teaching")).not.toBeNull());

    firstRender.unmount();
    random.mockReturnValue(0.999);
    renderSession("lessons");

    expect(await screen.findByRole("heading", { name: "Fire" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Reading" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: "Lesson 1: Fire" })).toHaveAttribute("aria-current", "step");
    random.mockRestore();
  });

  it("keeps a fresh lesson review stable when subjects leave the available queue", async () => {
    fixtures.lessonAssignmentsResponse = [fixtures.lessonAssignment, fixtures.secondLessonAssignment];
    const { client } = renderSession("lessons");

    expect(await screen.findByRole("heading", { name: "River" })).toBeInTheDocument();
    await waitFor(() => expect(wkCollection).toHaveBeenCalledWith("assignments?subject_ids=200,202"));
    fireEvent.click(screen.getByRole("button", { name: "Lesson 2: Fire" }));
    fireEvent.click(screen.getByRole("button", { name: "Start lesson review" }));
    expect(await screen.findByRole("heading", { name: "meaning" })).toBeInTheDocument();
    expect(screen.getByText("川")).toBeInTheDocument();

    fixtures.lessonAssignmentsResponse = [fixtures.secondLessonAssignment];
    await act(async () => {
      await client.invalidateQueries({ queryKey: ["core-study", "lessons", "assignments"] });
    });

    expect(screen.getByRole("heading", { name: "meaning" })).toBeInTheDocument();
    expect(screen.getByText("川")).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Lesson navigation" })).not.toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem("kakehashi:core-study:study-test:lesson-teaching") || "null").subjectIds).toEqual([200, 202]);
  });

  it("restores a partial lesson quiz after completed assignments leave the available queue", async () => {
    fixtures.lessonAssignmentsResponse = [fixtures.secondLessonAssignment];
    const savedAt = new Date().toISOString();
    window.localStorage.setItem("kakehashi:core-study:study-test:lesson-teaching", JSON.stringify({ savedAt, subjectIds: [200, 202], index: 1, tab: "meaning" }));
    window.localStorage.setItem("kakehashi-core-session:study-test:lessons", JSON.stringify({
      savedAt,
      startedAt: savedAt,
      questionIds: ["103:meaning", "103:reading"],
      completed: { 101: ["meaning", "reading"] },
      errors: {},
      submittedIds: [101],
    }));

    renderSession("lessons");

    expect(await screen.findByRole("heading", { name: "Resume lessons?" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Continue Session" }));
    expect(await screen.findByRole("heading", { name: "meaning" })).toBeInTheDocument();
    expect(screen.getByText("2 / 2")).toBeInTheDocument();
    expect(screen.getByText("火")).toBeInTheDocument();
  });

  it("starts a partial lesson resume fresh with only currently unstarted assignments", async () => {
    fixtures.lessonAssignmentsResponse = [fixtures.secondLessonAssignment];
    const savedAt = new Date().toISOString();
    window.localStorage.setItem("kakehashi:core-study:study-test:lesson-teaching", JSON.stringify({ savedAt, subjectIds: [200, 202], index: 1, tab: "meaning" }));
    window.localStorage.setItem("kakehashi-core-session:study-test:lessons", JSON.stringify({
      savedAt,
      startedAt: savedAt,
      questionIds: ["103:meaning", "103:reading"],
      completed: { 101: ["meaning", "reading"] },
      errors: {},
      submittedIds: [101],
    }));

    renderSession("lessons");

    expect(await screen.findByRole("heading", { name: "Resume lessons?" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Start Fresh" }));
    expect(await screen.findByRole("heading", { name: "Fire" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lesson 1: Fire" })).toHaveAttribute("aria-current", "step");
    expect(screen.queryByRole("button", { name: "Lesson 2: Fire" })).not.toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem("kakehashi:core-study:study-test:lesson-teaching") || "null").subjectIds).toEqual([202]);
  });

  it("does not steal lesson arrows from subject note fields", async () => {
    renderSession("lessons");

    expect(await screen.findByRole("heading", { name: "River" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit meaning note" }));
    const meaningNote = screen.getByRole("textbox", { name: "Meaning note" });
    fireEvent.keyDown(meaningNote, { key: "ArrowRight" });

    expect(screen.getByRole("tab", { name: "Meaning" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { name: "River" })).toBeInTheDocument();
  });
  it("counts separate WaniKani questions for mixing when back-to-back is disabled", async () => {
    fixtures.settings.study.backToBackQuestions = false;
    const report = vi.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><CoreStudySession mode="reviews" mixed={{ active: true, report }} /></QueryClientProvider>);
    await screen.findByRole("heading", { name: "meaning" });
    expect(report).toHaveBeenLastCalledWith(expect.objectContaining({ remaining: 2 }));
  });

  it("reports mixed-session turns without saving half a WaniKani review", async () => {
    fixtures.settings.study.pauseOnCorrect = true;
    fixtures.settings.study.backToBackQuestions = true;
    const report = vi.fn();
    const onAnswer = vi.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><CoreStudySession mode="reviews" mixed={{ active: true, report, onAnswer, previous: { id: "bp-1", source: "bunpro", title: "だけど", correct: false } }} /></QueryClientProvider>);
    await screen.findByRole("heading", { name: "meaning" });
    expect(report).toHaveBeenLastCalledWith(expect.objectContaining({ remaining: 1 }));
    await submitAnswer("river", "meaning");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByRole("heading", { name: "reading" });
    expect(screen.getByLabelText("Previous Bunpro answer: だけど, incorrect")).toBeVisible();
    expect(screen.queryByRole("link", { name: "Previous meaning answer: River, correct" })).not.toBeInTheDocument();
    expect(onAnswer).toHaveBeenLastCalledWith(expect.objectContaining({ source: "wanikani", title: "River", correct: true }));
    expect(report).toHaveBeenLastCalledWith(expect.objectContaining({ source: "wanikani", keepTurn: true, id: "100:reading", remaining: 1 }));
    expect(vi.mocked(wkRequest).mock.calls.filter(([path]) => path === "reviews")).toHaveLength(0);
    await submitAnswer("かわ", "reading");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(report).toHaveBeenLastCalledWith(null));
    await waitFor(() => expect(vi.mocked(wkRequest).mock.calls.filter(([path]) => path === "reviews")).toHaveLength(1));
  });


it("retries a missed WaniKani question after a random 2–10 question gap", async () => {
  fixtures.settings.study.reviewBatchSizeEnabled = false;
  fixtures.settings.study.pauseOnCorrect = true;
  const assignments = Array.from({ length: 20 }, (_, index) => ({ ...fixtures.reviewAssignment, id: 100 + index, data: { ...fixtures.reviewAssignment.data, subject_id: 200 + index } }));
  const subjects = assignments.map((assignment) => ({ ...fixtures.subject, id: assignment.data.subject_id, object: "kana_vocabulary", data: { ...fixtures.subject.data, readings: [] } }));
  vi.mocked(wkCollection).mockImplementation(async (endpoint) => endpoint.includes("immediately_available_for_review") ? assignments : endpoint.startsWith("subjects?ids=") ? subjects : []);
  const report = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><CoreStudySession mode="reviews" mixed={{ active: true, report }} /></QueryClientProvider>);
  await screen.findByRole("textbox", { name: "Your answer" });
  const missed = report.mock.calls.at(-1)?.[0].id;
  const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
  await submitAnswer("wrong", "meaning");
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  let gap = 0;
  while (report.mock.calls.at(-1)?.[0]?.id !== missed && gap <= 10) {
    await submitAnswer("river", "meaning");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    gap++;
  }
  random.mockRestore();
  expect(gap).toBeGreaterThanOrEqual(2);
  expect(gap).toBeLessThanOrEqual(10);
  expect(report.mock.calls.at(-1)?.[0]?.id).toBe(missed);
});


it.each(["multiple-choice", "anki"])("automatically grades a spoken English meaning in %s mode", async mode => {
  const originalUsername = fixtures.user.data.username;
  const originalMode = fixtures.settings.study.ankiMode;
  const originalChoices = fixtures.settings.study.reviewMultipleChoiceEnabled;
  try {
    asr.active = true; fixtures.user.data.username = "Portego";
    fixtures.settings.study.ankiMode = mode === "anki" ? "both" : "off";
    fixtures.settings.study.reviewMultipleChoiceEnabled = mode === "multiple-choice";
    renderSession("reviews");
    fireEvent.click(await screen.findByRole("button", { name: "Record en" }));
    expect(await screen.findByRole("textbox", { name: "Your answer" })).toHaveValue("forest");
    expect(vi.mocked(wkRequest).mock.calls.filter(([url]) => url === "reviews")).toHaveLength(0);
    expect(await screen.findByText("Incorrect")).toBeVisible();
  } finally { cleanup(); asr.active = false; fixtures.user.data.username = originalUsername; fixtures.settings.study.ankiMode = originalMode; fixtures.settings.study.reviewMultipleChoiceEnabled = originalChoices; }
});

});
