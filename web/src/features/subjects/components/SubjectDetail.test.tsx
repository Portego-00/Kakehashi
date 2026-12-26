import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { immersionKitSearch } from "@/features/study/immersion-kit";
import { createListRepository } from "@/features/subjects/lists";
import { useJapaneseVoice } from "@/features/speech/use-japanese-voice";
import type { StudyMaterial, Subject } from "@/types/wanikani";
import { EmbeddedSubjectHeader } from "./EmbeddedSubjectHeader";
import { AnimeSentence, ContextSentences, StudyMaterialEditor, SubjectDetail, SubjectDetailPanels, SubjectStickyHeader } from "./SubjectDetail";

const { wkCollectionMock, wkRequestMock } = vi.hoisted(() => ({ wkCollectionMock: vi.fn(), wkRequestMock: vi.fn() }));
const contextSession = vi.hoisted(() => ({ user: null as { data: { username: string } } | null, isDemo: false }));
const voiceMock = vi.hoisted(() => ({
  checked: true,
  supported: true,
  downloaded: true,
  activity: "idle" as "idle" | "downloading" | "synthesizing" | "playing",
  activeSentence: null as string | null,
  progress: null as number | null,
  message: null as string | null,
  error: null as string | null,
  download: vi.fn(),
  play: vi.fn(),
  stop: vi.fn(),
}));

afterEach(() => {
  contextSession.user = null;
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

vi.mock("@/lib/wanikani/client", () => ({
  wkCollection: wkCollectionMock,
  wkRequest: wkRequestMock,
}));

vi.mock("@/lib/session", () => ({
  useSession: () => contextSession,
}));

vi.mock("@/lib/theme", () => ({ useTheme: () => ({ resolvedTheme: "light" }) }));

vi.mock("@/features/settings/use-workspace-preferences", () => ({
  useWebSettings: () => ({
    subjectDetails: {
      showContextSentences: false,
      showImmersionExamples: false,
      showPitchAccent: false,
      showKanjiReadingExamples: false,
      showStrokeOrder: false,
      showPatternsOfUse: false,
    },
    study: { immersionKitAnimeSources: [] },
  }),
}));

vi.mock("@/features/speech/use-japanese-voice", () => ({
  useJapaneseVoice: vi.fn(() => voiceMock),
}));

const material: StudyMaterial = {
  id: 42,
  object: "study_material",
  url: "https://api.wanikani.com/v2/study_materials/42",
  data_updated_at: "2026-08-25T10:00:00.000Z",
  data: {
    subject_id: 7,
    subject_type: "vocabulary",
    meaning_synonyms: ["daily"],
    meaning_note: "Keep this compact.",
    reading_note: "Remember the long vowel.",
    hidden: false,
    created_at: "2026-08-25T09:00:00.000Z",
  },
};

function renderEditor(field: "meaning_synonyms" | "meaning_note" | "reading_note" = "meaning_synonyms", existing = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><StudyMaterialEditor field={field} subjectId={7} material={existing ? material : undefined} queryKey={["study-material", 7]} loading={false} /></QueryClientProvider>);
}

const contextSentences = [
  { ja: "これは普通の例文です。", en: "This is a normal example sentence." },
  { ja: "毎朝、電車で本を読みます。", en: "I read a book on the train every morning." },
];

const audioSubject: Subject = {
  id: 88,
  object: "vocabulary",
  url: "https://api.wanikani.com/v2/subjects/88",
  data_updated_at: "2026-08-27T00:00:00.000Z",
  data: {
    level: 5,
    created_at: "2026-08-27T00:00:00.000Z",
    slug: "熱心",
    document_url: "https://www.wanikani.com/vocabulary/熱心",
    hidden_at: null,
    characters: "熱心",
    meanings: [{ meaning: "Enthusiasm", primary: true, accepted_answer: true }],
    auxiliary_meanings: [],
    readings: [{ reading: "ねっしん", primary: true, accepted_answer: true }],
    pronunciation_audios: [
      { url: "https://example.com/kyoko.mp3", content_type: "audio/mpeg", metadata: { gender: "female", source_id: 1, pronunciation: "ねっしん", voice_actor_id: 1, voice_actor_name: "Kyoko", voice_description: "Tokyo accent" } },
      { url: "https://example.com/kenichi.mp3", content_type: "audio/mpeg", metadata: { gender: "male", source_id: 2, pronunciation: "ねっしん", voice_actor_id: 2, voice_actor_name: "Kenichi", voice_description: "Tokyo accent" } },
    ],
  },
};

const kanaVocabularySubject = {
  ...audioSubject,
  id: 89,
  object: "kana_vocabulary",
  data: {
    ...audioSubject.data,
    slug: "おはよう",
    characters: "おはよう",
    meanings: [{ meaning: "Good Morning", primary: true, accepted_answer: true }],
    readings: [{ reading: "おはよう", primary: true, accepted_answer: true }],
    meaning_mnemonic: "From <reading>Ohio</reading>, you shout <vocabulary>good morning</vocabulary>.",
    reading_mnemonic: "This internal reading note should not create a separate tab.",
    context_sentences: [{ ja: "おはよう、よく眠れた？", en: "Good morning, did you sleep well?" }],
    pronunciation_audios: [],
  },
} as Subject;

const imageRadical = {
  id: 876,
  object: "radical",
  url: "https://api.wanikani.com/v2/subjects/876",
  data_updated_at: "2026-08-27T00:00:00.000Z",
  data: {
    level: 4,
    created_at: "2026-08-27T00:00:00.000Z",
    slug: "rib-cage",
    document_url: "https://www.wanikani.com/radicals/rib-cage",
    hidden_at: null,
    characters: null,
    meanings: [{ meaning: "Rib Cage", primary: true, accepted_answer: true }],
    auxiliary_meanings: [],
    character_images: [
      { url: "https://files.wanikani.com/rib-cage-256.png", content_type: "image/png", metadata: { dimensions: "256x256" } },
      { url: "https://files.wanikani.com/rib-cage.svg", content_type: "image/svg+xml" },
    ],
  },
} as Subject;

const oneSubject = {
  id: 1,
  object: "kanji",
  data: {
    level: 1,
    slug: "一",
    characters: "一",
    meanings: [{ meaning: "One", primary: true }],
  },
} as Subject;

function renderAudioSubject() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><SubjectDetailPanels
    record={audioSubject}
    materialLoading={false}
    materialsKey={["study-material", audioSubject.id]}
    relatedSubjects={[]}
    pitchAccents={[]}
    usagePatterns={[]}
    immersionExamples={[
      ...immersionKitSearch("熱心", []).buildExamples([{ title: "test_anime", sentence: "熱心な人です", sentence_with_furigana: "熱心[ねっしん]な 人[ひと]です", translation: "A devoted person." }], {}),
      { title: "Re:Zero", sentence: "そんな熱心に見つめられると", translation: "It is embarrassing when you stare so intently.", audio: "https://example.com/re-zero.mp3" },
      { title: "KonoSuba", sentence: "熱心な信者です", translation: "A devoted believer." },
    ]}
    immersionLoading={false}
    immersionFailed={false}
    settings={{ showContextSentences: false, showImmersionExamples: true, showPitchAccent: false, showKanjiReadingExamples: false, showStrokeOrder: false, showPatternsOfUse: false }}
    returnTo="/subjects"
    initialTab="reading"
  /></QueryClientProvider>);
}

describe("normal vocabulary context speech", () => {
  beforeEach(() => {
    Object.assign(voiceMock, {
      checked: true,
      supported: true,
      downloaded: true,
      activity: "idle",
      activeSentence: null,
      progress: null,
      message: null,
      error: null,
    });
    voiceMock.download.mockReset();
    vi.mocked(useJapaneseVoice).mockClear();
    voiceMock.play.mockReset();
    voiceMock.stop.mockReset();
  });

  it("plays only the selected Japanese context sentence", () => {
    const { container } = render(<ContextSentences sentences={contextSentences} />);

    const first = screen.getByRole("button", { name: "Play Japanese context sentence 1: これは普通の例文です。" });
    expect(screen.getByRole("button", { name: "Play Japanese context sentence 2: 毎朝、電車で本を読みます。" })).toBeEnabled();
    expect(screen.queryByText("Saved in this browser")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Play Japanese context sentence/u })).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Add sentence to Anki" })).not.toBeInTheDocument();
    expect(container.querySelector("audio")).not.toBeInTheDocument();

    fireEvent.click(first);
    expect(voiceMock.play).toHaveBeenCalledWith("これは普通の例文です。");
    expect(voiceMock.play).not.toHaveBeenCalledWith(contextSentences[0].en);
  });

  it("prepares a downloaded voice as soon as context sentences appear", () => {
    render(<ContextSentences sentences={contextSentences} />);
    expect(useJapaneseVoice).toHaveBeenCalledWith({ prepare: true });
  });

  it("requires an explicit voice download before enabling sentence playback", () => {
    Object.assign(voiceMock, { downloaded: false });
    render(<ContextSentences sentences={contextSentences} />);

    const download = screen.getByRole("button", { name: "Download voice · about 400 MB" });
    expect(screen.getByRole("button", { name: /Play Japanese context sentence 1/u })).toBeDisabled();
    fireEvent.click(download);
    expect(voiceMock.download).toHaveBeenCalledOnce();
  });

  it("offers stop on the active sentence without enabling the others", () => {
    Object.assign(voiceMock, { activity: "playing", activeSentence: contextSentences[0].ja, message: "Playing Japanese sentence…" });
    render(<ContextSentences sentences={contextSentences} />);

    const stop = screen.getByRole("button", { name: "Stop Japanese context sentence 1" });
    expect(screen.queryByText("Playing Japanese sentence…")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Play Japanese context sentence 2/u })).toBeDisabled();
    fireEvent.click(stop);
    expect(voiceMock.stop).toHaveBeenCalledOnce();
  });
});

describe("radical mnemonic illustrations", () => {
  const radical: Subject = {
    ...audioSubject,
    object: "radical",
    data: {
      ...audioSubject.data,
      slug: "soul",
      document_url: "https://www.wanikani.com/radicals/soul",
      characters: "忄",
      meanings: [{ meaning: "Soul", primary: true, accepted_answer: true }],
      readings: [],
      pronunciation_audios: [],
      meaning_mnemonic: "A friendly little soul on its way to a new body.",
    },
  };

  function renderRadical(embedded: boolean, compact: boolean) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    return render(<QueryClientProvider client={client}><SubjectDetailPanels
      record={radical}
      materialLoading={false}
      materialsKey={["study-material", radical.id]}
      relatedSubjects={[]}
      pitchAccents={[]}
      usagePatterns={[]}
      immersionExamples={[]}
      immersionLoading={false}
      immersionFailed={false}
      settings={{ showContextSentences: false, showImmersionExamples: false, showPitchAccent: false, showKanjiReadingExamples: false, showStrokeOrder: false, showPatternsOfUse: false }}
      returnTo="/subjects"
      embedded={embedded}
      compact={compact}
    /></QueryClientProvider>);
  }

  it.each([
    { surface: "subject and lesson pages", embedded: false, compact: false },
    { surface: "expanded review details", embedded: true, compact: false },
    { surface: "compact review details", embedded: true, compact: true },
  ])("automatically shows one illustration beside the mnemonic in $surface", ({ embedded, compact }) => {
    renderRadical(embedded, compact);
    const image = screen.getByRole("img", { name: "Mnemonic illustration for Soul" });
    expect(image).toHaveAttribute("src", expect.stringContaining(`/api/wanikani/mnemonic-image?documentUrl=${encodeURIComponent(radical.data.document_url)}`));
    const mnemonic = screen.getByRole("heading", { name: "Mnemonic" }).closest("section")!;
    expect(mnemonic).toContainElement(image);
    if (compact) {
      fireEvent.click(screen.getByRole("button", { name: "Show more" }));
      expect(screen.getAllByRole("img", { name: "Mnemonic illustration for Soul" })).toHaveLength(1);
    }
  });

  it("removes unavailable artwork while keeping the mnemonic readable", () => {
    renderRadical(true, true);
    fireEvent.error(screen.getByRole("img", { name: "Mnemonic illustration for Soul" }));
    expect(screen.queryByRole("img", { name: "Mnemonic illustration for Soul" })).not.toBeInTheDocument();
    expect(screen.getByText(radical.data.meaning_mnemonic!)).toBeVisible();
  });
});

describe("subject detail media buttons", () => {
  it.each([
    { surface: "subject and lesson pages", embedded: false, compact: false },
    { surface: "expanded review and extra study details", embedded: true, compact: false },
    { surface: "compact review details", embedded: true, compact: true },
  ])("keeps pitch accents and audio in one readings card in $surface", ({ embedded, compact }) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    render(<QueryClientProvider client={client}><SubjectDetailPanels
      record={{ ...audioSubject, data: { ...audioSubject.data, reading_mnemonic: "A long reading mnemonic should follow the listening controls." } }}
      material={material}
      materialLoading={false}
      materialsKey={["study-material", audioSubject.id]}
      relatedSubjects={[]}
      pitchAccents={[{ r: "ねっしん", p: [0, 1] }]}
      usagePatterns={[]}
      immersionExamples={[]}
      immersionLoading={false}
      immersionFailed={false}
      settings={{ showContextSentences: false, showImmersionExamples: false, showPitchAccent: true, showKanjiReadingExamples: false, showStrokeOrder: false, showPatternsOfUse: false }}
      returnTo="/subjects"
      initialTab="reading"
      embedded={embedded}
      compact={compact}
    /></QueryClientProvider>);

    const readingPanel = within(screen.getByRole("tabpanel", { name: "Reading" }));
    const readings = readingPanel.getByRole("heading", { name: "Readings" }).closest("section")!;
    const readingsCard = readings.lastElementChild;
    if (!(readingsCard instanceof HTMLElement)) throw new Error("Readings card is missing");
    const graphs = readingPanel.getAllByRole("img", { name: /ねっしん, .* pitch accent/u });
    expect(graphs).toHaveLength(2);
    for (const graph of graphs) expect(readingsCard).toContainElement(graph);
    expect(within(readingsCard).getByRole("heading", { name: "Audio", level: 3 })).toBeInTheDocument();
    expect(within(readingsCard).getByRole("button", { name: "Play Kyoko pronunciation" })).toBeEnabled();
    expect(within(readingsCard).getByRole("button", { name: "Play Kenichi pronunciation" })).toBeEnabled();
    expect(readingPanel.queryByRole("heading", { name: "Pronunciation" })).not.toBeInTheDocument();
    expect(readings.nextElementSibling).toContainElement(readingPanel.getByRole("heading", { name: "Reading mnemonic" }));
  });

  it("uses compact custom controls for pronunciation and anime context", () => {
    const { container } = renderAudioSubject();

    expect(screen.getByRole("button", { name: "Play Kyoko pronunciation" })).toHaveTextContent("Kyoko (female)");
    expect(screen.getByRole("button", { name: "Play Kenichi pronunciation" })).toHaveTextContent("Kenichi (male)");
    expect(screen.getAllByText("Tokyo accent · ねっしん")).toHaveLength(2);

    fireEvent.click(screen.getByRole("tab", { name: "Context" }));
    const reZero = screen.getByText("Re:Zero").closest("figure");
    const konosuba = screen.getByText("KonoSuba").closest("figure");
    expect(reZero).not.toBeNull();
    expect(konosuba).not.toBeNull();
    expect(within(reZero!).getByRole("button", { name: "Play anime clip from Re:Zero" })).toBeEnabled();
    expect(within(konosuba!).getByRole("button", { name: "Audio unavailable for anime clip from KonoSuba" })).toBeDisabled();
    expect(container.querySelector("audio[controls]")).not.toBeInTheDocument();
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
  });

  it("keeps kana vocabulary to Meaning and Context even when reading data exists", () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    render(<QueryClientProvider client={client}><SubjectDetailPanels
      record={{ ...kanaVocabularySubject, data: { ...kanaVocabularySubject.data, pronunciation_audios: audioSubject.data.pronunciation_audios } }}
      materialLoading={false}
      materialsKey={["study-material", kanaVocabularySubject.id]}
      relatedSubjects={[]}
      pitchAccents={[]}
      usagePatterns={[]}
      immersionExamples={[]}
      immersionLoading={false}
      immersionFailed={false}
      settings={{ showContextSentences: true, showImmersionExamples: false, showPitchAccent: false, showKanjiReadingExamples: false, showStrokeOrder: false, showPatternsOfUse: false }}
      returnTo="/subjects"
      initialTab="reading"
    /></QueryClientProvider>);

    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Meaning", "Context"]);
    expect(screen.getByRole("tab", { name: "Meaning" })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByRole("tab", { name: "Reading" })).not.toBeInTheDocument();
    expect(within(screen.getByRole("tabpanel", { name: "Meaning" })).getByRole("heading", { name: "Pronunciation" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play Kyoko pronunciation" })).toBeInTheDocument();
  });

  it.each(["", "My kana meaning note"])("allows editing kana meaning notes in detail and lesson panels: %j", (meaningNote) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    render(<QueryClientProvider client={client}><SubjectDetailPanels
      record={kanaVocabularySubject}
      material={{ ...material, data: { ...material.data, subject_id: kanaVocabularySubject.id, subject_type: "kana_vocabulary", meaning_note: meaningNote } }}
      materialLoading={false}
      materialsKey={["study-material", kanaVocabularySubject.id]}
      relatedSubjects={[]}
      pitchAccents={[]}
      usagePatterns={[]}
      immersionExamples={[]}
      immersionLoading={false}
      immersionFailed={false}
      settings={{ showContextSentences: true, showImmersionExamples: false, showPitchAccent: false, showKanjiReadingExamples: false, showStrokeOrder: false, showPatternsOfUse: false }}
      returnTo="/lessons"
    /></QueryClientProvider>);

    const meaning = within(screen.getByRole("tabpanel", { name: "Meaning" }));
    expect(meaning.getByRole("heading", { name: "Meaning note" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Reading note" })).not.toBeInTheDocument();
    if (meaningNote) expect(meaning.getByText(meaningNote)).toBeInTheDocument();
    fireEvent.click(meaning.getByRole("button", { name: "Edit meaning note" }));
    expect(meaning.getByRole("textbox", { name: "Meaning note" })).toHaveValue(meaningNote);
  });

  it("renders WaniKani mnemonic tags and numeric entities on ordinary subject pages", () => {
    const taggedSubject = {
      ...audioSubject,
      data: {
        ...audioSubject.data,
        meaning_mnemonic: "&#x41;&#x20;<radical>sun</radical> enters the <kanji>heart</kanji> and creates <vocabulary>enthusiasm</vocabulary>. It is <em>intense</em> &amp; has <meaning>purpose</meaning>.\n\n<ja>熱心</ja> appears in <a href=\"https://www.wanikani.com/vocabulary/熱心\" onclick=\"ignored()\">ordinary use</a>; <a href=\"javascript:ignored()\">unsafe links stay text</a>, as does <future-tag>future markup</future-tag>.",
        meaning_hint: "Now a stone. <kanji>Certain</kanji>. &amp; <em>remember</em>.",
        reading_hint: "Listen for <reading>しん</reading>. &amp; <i>repeat</i>.",
        reading_mnemonic: "A <ja><reading>NET—SHIN</reading></ja> catches the <i>feeling</i>.",
      },
    } as Subject;
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    const { container } = render(<QueryClientProvider client={client}><SubjectDetailPanels
      record={taggedSubject}
      materialLoading={false}
      materialsKey={["study-material", taggedSubject.id]}
      relatedSubjects={[]}
      pitchAccents={[]}
      usagePatterns={[]}
      immersionExamples={[]}
      immersionLoading={false}
      immersionFailed={false}
      settings={{ showContextSentences: false, showImmersionExamples: false, showPitchAccent: false, showKanjiReadingExamples: false, showStrokeOrder: false, showPatternsOfUse: false }}
      returnTo="/subjects"
    /></QueryClientProvider>);

    const mnemonic = screen.getByRole("heading", { name: "Mnemonic" }).closest("section")!;
    expect(mnemonic).toHaveTextContent("A sun enters the heart and creates enthusiasm. It is intense & has purpose.");
    expect(mnemonic.querySelector('[data-mnemonic-kind="radical"]')).toHaveTextContent("sun");
    expect(mnemonic.querySelector('[data-mnemonic-kind="kanji"]')).toHaveTextContent("heart");
    expect(mnemonic.querySelector('[data-mnemonic-kind="vocabulary"]')).toHaveTextContent("enthusiasm");
    expect(mnemonic.querySelector('[data-mnemonic-kind="meaning"]')).toHaveTextContent("purpose");
    expect(within(mnemonic).getByText("intense", { selector: "em" })).toBeInTheDocument();
    expect(within(mnemonic).getByText("熱心")).toHaveAttribute("lang", "ja");
    expect(within(mnemonic).getByRole("link", { name: "ordinary use" })).toHaveAttribute("rel", "noopener noreferrer");
    expect(within(mnemonic).queryByRole("link", { name: "unsafe links stay text" })).not.toBeInTheDocument();
    expect(mnemonic).toHaveTextContent("unsafe links stay text");
    expect(mnemonic).toHaveTextContent("future markup");
    expect(within(mnemonic).getByText("Certain", { selector: "mark" })).toHaveAttribute("data-mnemonic-kind", "kanji");
    expect(within(mnemonic).getByText("remember", { selector: "em" })).toBeInTheDocument();
    expect(mnemonic).toHaveTextContent("Now a stone. Certain. & remember.");
    expect(mnemonic).not.toHaveTextContent("<kanji>");

    fireEvent.click(screen.getByRole("tab", { name: "Reading" }));
    expect(container.querySelector('[data-mnemonic-kind="reading"]')).toHaveTextContent("NET—SHIN");
    expect(within(screen.getByRole("heading", { name: "Reading mnemonic" }).closest("section")!).getByText("NET—SHIN").closest("span")).toHaveAttribute("lang", "ja");
    expect(screen.getByText("feeling", { selector: "em" })).toBeInTheDocument();
    expect(screen.getByText("しん", { selector: "mark" })).toHaveAttribute("data-mnemonic-kind", "reading");
    expect(screen.getByText("repeat", { selector: "em" })).toBeInTheDocument();
  });
});

describe("subject detail vocabulary frequency", () => {
  it("shows the formatted frequency rank in the vocabulary Name section when enabled", async () => {
    window.localStorage.clear();
    vi.stubGlobal("fetch", vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ result: {
      provider: "jiten",
      frequencyRank: 1_500,
      wordId: 1390020,
      readingIndex: 0,
      matchedText: "熱心",
      matchedReading: "ねっしん",
      sourceUrl: "https://jiten.moe/search?query=%E7%86%B1%E5%BF%83",
    } }), { status: 200 })));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });

    render(<QueryClientProvider client={client}><SubjectDetailPanels
      record={audioSubject}
      materialLoading={false}
      materialsKey={["study-material", audioSubject.id]}
      relatedSubjects={[]}
      pitchAccents={[]}
      usagePatterns={[]}
      immersionExamples={[]}
      immersionLoading={false}
      immersionFailed={false}
      settings={{ showContextSentences: false, showImmersionExamples: false, showPitchAccent: false, showKanjiReadingExamples: false, showStrokeOrder: false, showPatternsOfUse: false }}
      showVocabularyFrequency
      returnTo="/subjects"
    /></QueryClientProvider>);

    expect(screen.getByText("Frequency")).toBeInTheDocument();
    expect(await screen.findByLabelText("Vocabulary frequency #1,500")).toHaveTextContent("#1,500");
  });
});

describe("image-only radical identity", () => {
  beforeEach(() => {
    wkCollectionMock.mockReset();
    wkRequestMock.mockReset();
  });

  it("uses the WaniKani artwork in the hero and sticky header", async () => {
    wkRequestMock.mockResolvedValue(imageRadical);
    wkCollectionMock.mockResolvedValue([]);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });

    const { container } = render(<QueryClientProvider client={client}><SubjectDetail id={imageRadical.id} /></QueryClientProvider>);

    expect(await screen.findByRole("heading", { name: "Rib Cage" })).toBeInTheDocument();
    const images = container.querySelectorAll<HTMLImageElement>('img[alt="Rib Cage radical"]');
    const tintFilters = container.querySelectorAll("filter[data-subject-image-tint]");
    expect(images).toHaveLength(2);
    expect(tintFilters).toHaveLength(2);
    expect([...images].map((image) => image.getAttribute("src"))).toEqual([
      "https://files.wanikani.com/rib-cage.svg",
      "https://files.wanikani.com/rib-cage.svg",
    ]);
    expect([...images].every((image) => /^url\("#[^"]+"\)$/.test(image.style.filter))).toBe(true);
  });

  it.each([true, false])("uses artwork and appropriate navigation in relationship cards (embedded=%s)", (embedded) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    const record = {
      ...oneSubject,
      data: { ...oneSubject.data, component_subject_ids: [imageRadical.id] },
    } as Subject;

    render(<QueryClientProvider client={client}><SubjectDetailPanels
      record={record}
      embedded={embedded}
      materialLoading={false}
      materialsKey={["study-material", record.id]}
      relatedSubjects={[imageRadical]}
      pitchAccents={[]}
      usagePatterns={[]}
      immersionExamples={[]}
      immersionLoading={false}
      immersionFailed={false}
      settings={{ showContextSentences: false, showImmersionExamples: false, showPitchAccent: false, showKanjiReadingExamples: false, showStrokeOrder: false, showPatternsOfUse: false }}
      returnTo="/subjects"
    /></QueryClientProvider>);

    const link = screen.getByRole("link", { name: /Rib Cage/ });
    if (embedded) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    } else expect(link).not.toHaveAttribute("target");
    expect(screen.getByRole("img", { name: "Rib Cage radical" })).toHaveAttribute("src", "https://files.wanikani.com/rib-cage.svg");
  });
});

describe("subject detail saved-list action", () => {
  beforeEach(() => {
    wkCollectionMock.mockReset().mockResolvedValue([]);
    wkRequestMock.mockReset().mockResolvedValue(imageRadical);
  });

  it("shows existing membership and opens the mobile-style list picker", async () => {
    const repository = createListRepository(window.localStorage, "anonymous");
    const saved = repository.create("Saved subjects");
    repository.addSubject(saved.id, imageRadical.id);
    vi.stubGlobal("fetch", vi.fn<typeof fetch>(async (_input, init) => new Response(JSON.stringify(init?.method === "PUT" ? {} : { lists: [] }), { status: 200 })));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });

    render(<QueryClientProvider client={client}><SubjectDetail id={imageRadical.id} /></QueryClientProvider>);

    const action = await screen.findByRole("button", { name: "Edit saved lists" });
    expect(action).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(action);

    const dialog = screen.getByRole("dialog", { name: "Add to Lists" });
    expect(within(dialog).getByRole("checkbox", { name: /Saved subjects/ })).toBeChecked();
  });
});

describe("subject detail notes", () => {
  beforeEach(() => wkRequestMock.mockReset());

  it.each([[false, 401], [false, 403], [true, 401], [true, 403]])("explains token permissions and retains the draft (existing: %s, status: %s)", async (existing, status) => {
    wkRequestMock.mockRejectedValueOnce(Object.assign(new Error("Unauthorized. Nice try."), { status }));
    renderEditor("meaning_note", Boolean(existing));
    fireEvent.click(screen.getByRole("button", { name: "Edit meaning note" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Meaning note" }), { target: { value: "My unsaved note" } });
    fireEvent.click(screen.getByRole("button", { name: "Save note" }));
    const dialog = await screen.findByRole("dialog", { name: "Enable saving notes" });
    expect(dialog).toHaveTextContent("study_materials:create");
    expect(dialog).toHaveTextContent("study_materials:update");
    expect(within(dialog).getByRole("link", { name: "Open API token settings" })).toHaveAttribute("href", "https://www.wanikani.com/settings/personal_access_tokens");
    expect(screen.queryByText("Notes weren’t saved. Check your connection and try again.")).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(screen.getByRole("textbox", { name: "Meaning note" })).toHaveValue("My unsaved note");
    wkRequestMock.mockResolvedValueOnce({ ...material, data: { ...material.data, meaning_note: "My unsaved note" } });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Edit meaning note" })).toBeInTheDocument());
  });

  it("does not show a permissions popup for a server or connection failure", async () => {
    wkRequestMock.mockRejectedValueOnce(Object.assign(new Error("Server unavailable"), { status: 503 }));
    renderEditor("meaning_note");
    fireEvent.click(screen.getByRole("button", { name: "Edit meaning note" }));
    fireEvent.click(screen.getByRole("button", { name: "Save note" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Check your connection");
    expect(screen.queryByRole("dialog", { name: "Enable saving notes" })).not.toBeInTheDocument();
  });

  it.each(["meaning_note", "reading_note"] as const)("adds an image to %s without changing its text", async (field) => {
    const original = material.data[field] ?? "";
    const value = `${original}\n<img src="https://example.com/bridge.png">`;
    wkRequestMock.mockResolvedValue({ ...material, data: { ...material.data, [field]: value } });
    renderEditor(field);
    fireEvent.click(screen.getByRole("button", { name: "Add image" }));
    fireEvent.change(screen.getByLabelText("Image URL"), { target: { value: "https://example.com/bridge.png" } });
    expect(screen.getByRole("button", { name: "Save note" })).toBeDisabled();
    fireEvent.load(await screen.findByRole("img", { name: "Note image" }));
    fireEvent.click(screen.getByRole("button", { name: "Add to note" }));
    expect(screen.getByRole("textbox", { name: field === "meaning_note" ? "Meaning note" : "Reading note" })).toHaveValue(original);
    fireEvent.click(screen.getByRole("button", { name: "Save note" }));
    await waitFor(() => expect(wkRequestMock).toHaveBeenCalledWith("study_materials/42", { method: "PUT", body: { study_material: { [field]: value } } }));
  });

  it("cancels image additions with the rest of the note draft", async () => {
    renderEditor("meaning_note");
    fireEvent.click(screen.getByRole("button", { name: "Add image" }));
    fireEvent.change(screen.getByLabelText("Image URL"), { target: { value: "https://example.com/a.png" } });
    fireEvent.load(await screen.findByRole("img", { name: "Note image" }));
    fireEvent.click(screen.getByRole("button", { name: "Add to note" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("img", { name: "Note image" })).not.toBeInTheDocument();
    expect(wkRequestMock).not.toHaveBeenCalled();
  });

  it("places synonyms in the meaning card and notes in their matching tabs", () => {
    renderAudioSubject();
    fireEvent.click(screen.getByRole("tab", { name: "Meaning" }));
    const meaning = screen.getByRole("tabpanel", { name: "Meaning" });
    const synonyms = within(meaning).getByText("User synonyms");
    expect(synonyms.closest("dl")).toHaveTextContent("Primary");
    expect(within(meaning).getByRole("button", { name: "Edit user synonyms" })).toBeInTheDocument();
    expect(within(meaning).getByRole("heading", { name: "Meaning note" })).toBeInTheDocument();
    expect(within(meaning).queryByText("Reading note")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Reading" }));
    const reading = screen.getByRole("tabpanel", { name: "Reading" });
    expect(within(reading).getByRole("heading", { name: "Reading note" })).toBeInTheDocument();
    expect(within(reading).queryByText("Meaning note")).not.toBeInTheDocument();
  });

  it("shows compact read-only notes by default", () => {
    renderEditor();

    expect(screen.getByRole("button", { name: "Edit user synonyms" })).toBeInTheDocument();
    expect(screen.getByText("daily")).toBeInTheDocument();
    expect(screen.queryByText("Keep this compact.")).not.toBeInTheDocument();
    expect(screen.queryByText("Remember the long vowel.")).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Meaning note" })).not.toBeInTheDocument();
    expect(screen.queryByText("Notes and synonyms sync back to WaniKani.")).not.toBeInTheDocument();
  });

  it.each(["meaning_note", "reading_note"] as const)("saves only %s from its own editor", async (field) => {
    const label = field === "meaning_note" ? "Meaning note" : "Reading note";
    wkRequestMock.mockResolvedValue({ ...material, data: { ...material.data, [field]: "Updated note." } });
    renderEditor(field);
    fireEvent.click(screen.getByRole("button", { name: "Edit " + label.toLowerCase() }));
    expect(screen.queryByRole("textbox", { name: "Meaning synonyms" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: label }), { target: { value: "Updated note." } });
    fireEvent.click(screen.getByRole("button", { name: "Save note" }));
    await waitFor(() => expect(wkRequestMock).toHaveBeenCalledWith("study_materials/42", {
      method: "PUT", body: { study_material: { [field]: "Updated note." } },
    }));
  });

  it("turns comma-separated synonyms into removable chips and saves the normalized list", async () => {
    const saved: StudyMaterial = {
      ...material,
      data: {
        ...material.data,
        meaning_synonyms: ["daily", "speedy", "quick"],
        meaning_note: "Updated meaning note.",
      },
    };
    wkRequestMock.mockResolvedValue(saved);
    renderEditor();

    fireEvent.click(screen.getByRole("button", { name: "Edit user synonyms" }));
    const synonymInput = screen.getByRole("textbox", { name: "Meaning synonyms" });
    fireEvent.change(synonymInput, { target: { value: "speedy," } });
    expect(screen.getByRole("button", { name: "Remove synonym speedy" })).toBeInTheDocument();
    expect(synonymInput).toHaveValue("");

    fireEvent.change(synonymInput, { target: { value: "quick" } });
    fireEvent.keyDown(synonymInput, { key: "Enter" });
    expect(screen.getByRole("button", { name: "Remove synonym quick" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save synonyms" }));

    await waitFor(() => expect(wkRequestMock).toHaveBeenCalledWith("study_materials/42", {
      method: "PUT",
      body: {
        study_material: {
          meaning_synonyms: ["daily", "speedy", "quick"],
        },
      },
    }));
    expect(await screen.findByRole("button", { name: "Edit user synonyms" })).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Meaning synonyms" })).not.toBeInTheDocument();
  });
});

describe("subject detail sticky header", () => {
  it("reveals after the subject hero clears the navigation and returns to the hero", async () => {
    const hero = document.createElement("header");
    let heroBottom = 120;
    hero.getBoundingClientRect = () => ({ bottom: heroBottom, height: 320, left: 0, right: 1200, top: heroBottom - 320, width: 1200, x: 0, y: heroBottom - 320, toJSON: () => ({}) });
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));

    const { container } = render(<SubjectStickyHeader heroRef={{ current: hero }} subject={oneSubject} meaning="One" reading="いち" level={1} />);
    const button = container.querySelector<HTMLButtonElement>('[aria-label="Back to One"]');
    const stickyHeader = button?.parentElement;

    expect(stickyHeader).toHaveAttribute("aria-hidden", "true");
    expect(button).toHaveAttribute("tabindex", "-1");

    heroBottom = -1;
    fireEvent.scroll(window);
    await waitFor(() => expect(stickyHeader).toHaveAttribute("data-visible", "true"));
    expect(stickyHeader).toHaveAttribute("aria-hidden", "false");
    expect(button).toHaveAttribute("tabindex", "0");

    fireEvent.click(button!);
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
  });
});

describe("subject detail nested tabs", () => {
  it("keeps usage-pattern arrows inside their own tablist during a lesson", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
    const nextLesson = vi.fn();
    render(<QueryClientProvider client={client}><SubjectDetailPanels
      record={audioSubject}
      materialLoading={false}
      materialsKey={["study-material", audioSubject.id]}
      relatedSubjects={[]}
      pitchAccents={[]}
      usagePatterns={[
        { name: "Everyday", examples: [{ ja: "熱心に学ぶ", en: "Study eagerly" }] },
        { name: "Formal", examples: [{ ja: "熱心に取り組む", en: "Work diligently" }] },
      ]}
      immersionExamples={[]}
      immersionLoading={false}
      immersionFailed={false}
      settings={{ showContextSentences: false, showImmersionExamples: false, showPitchAccent: false, showKanjiReadingExamples: false, showStrokeOrder: false, showPatternsOfUse: true }}
      returnTo="/lessons"
      initialTab="context"
      sequentialNavigation={{ next: nextLesson }}
    /></QueryClientProvider>);

    const everyday = screen.getByRole("tab", { name: "Everyday" });
    everyday.focus();
    fireEvent.keyDown(everyday, { key: "ArrowRight" });

    expect(screen.getByRole("tab", { name: "Formal" })).toHaveAttribute("aria-selected", "true");
    await waitFor(() => expect(screen.getByRole("tab", { name: "Formal" })).toHaveFocus());
    expect(nextLesson).not.toHaveBeenCalled();
  });
});

 it("preserves source furigana through the shared anime context panel", () => {
  const { container } = renderAudioSubject();
  fireEvent.click(screen.getByRole("tab", { name: "Context" }));
  expect(container.querySelector("ruby rt")).toHaveTextContent("ねっしん");
  expect(container.querySelector("ruby mark")).toHaveTextContent("熱心");
});

it.each(["(かんてん)", "（かんてん）"])("shows a ruby reading only once when subtitles repeat it as %s", (suffix) => {
  const { container } = render(<AnimeSentence example={{
    sentence: `干天${suffix}の慈雨(じう)（比喩）`,
    sentenceWithFurigana: `干天[かんてん]${suffix}の 慈雨[じう](じう)（比喩）`,
    title: "Example", translation: "A welcome rain.",
  }} query="慈雨" />);
  expect([...container.querySelectorAll("rt")].map((rt) => rt.textContent)).toEqual(["かんてん", "じう"]);
  expect(container.querySelector("mark")).toHaveTextContent("慈雨");
  container.querySelectorAll("rt, rp").forEach((node) => node.remove());
  expect(container.textContent).toBe("干天の慈雨（比喩）");
});

it("highlights a word across ruby boundaries while preserving sentence spacing", () => {
  const { container } = render(<AnimeSentence example={{ sentence: " 食べる 人。 ", sentenceWithFurigana: "食[た]べる 人[ひと]。", title: "Example", translation: "A person eating." }} query="食べる" />);
  expect([...container.querySelectorAll("mark")].map((mark) => mark.textContent).join("")).toBe("食べる");
  expect([...container.querySelectorAll("rt")].map((rt) => rt.textContent)).toEqual(["た", "ひと"]);
  expect(container.textContent).toBe(" 食(た)べる 人(ひと)。 ");
});

it("falls back to the original sentence for mismatched source furigana", () => {
  const { container } = render(<AnimeSentence example={{ sentence: "猫です。", sentenceWithFurigana: "犬[いぬ]です。", title: "Example", translation: "A cat." }} query="猫" />);
  expect(container.textContent).toBe("猫です。");
  expect(container.querySelector("ruby")).toBeNull();
});


describe("embedded subject reference", () => {
  it("follows nested scrolling, updates the subject, and hides with its disclosure", async () => {
    const scroller = document.createElement("div");
    scroller.style.overflowY = "auto";
    const details = document.createElement("div");
    scroller.append(details);
    document.body.append(scroller);
    let detailsTop = 180;
    scroller.getBoundingClientRect = () => new DOMRect(20, 100, 350, 600);
    details.getBoundingClientRect = () => new DOMRect(20, detailsTop, 350, 1000);
    const detailsRef = { current: details };
    const view = render(<EmbeddedSubjectHeader subject={oneSubject} meaning="One" detailsRef={detailsRef} />);
    try {
      expect(screen.queryByRole("button", { name: "Back to One details" })).not.toBeInTheDocument();
      detailsTop = 50;
      fireEvent.scroll(scroller);
      const header = await screen.findByRole("button", { name: "Back to One details" });
      expect(header).toHaveStyle({ top: "100px", left: "20px", width: "350px" });
      expect(document.body).toContainElement(header);
      expect(scroller).not.toContainElement(header);
      const nextSubject = { ...oneSubject, id: 999, data: { ...oneSubject.data, characters: "二" } };
      view.rerender(<EmbeddedSubjectHeader subject={nextSubject} meaning="Two" detailsRef={detailsRef} />);
      expect(await screen.findByRole("button", { name: "Back to Two details" })).toHaveTextContent("二");
      scroller.setAttribute("aria-hidden", "true");
      await waitFor(() => expect(screen.queryByRole("button", { name: "Back to Two details" })).not.toBeInTheDocument());
      scroller.removeAttribute("aria-hidden");
      expect(await screen.findByRole("button", { name: "Back to Two details" })).toBeInTheDocument();
      detailsTop = -1100;
      fireEvent.scroll(scroller);
      await waitFor(() => expect(screen.queryByRole("button", { name: "Back to Two details" })).not.toBeInTheDocument());
    } finally {
      view.unmount();
      scroller.remove();
    }
  });
});

it.each(["Portego", "Other"])("gates a YouGlish-only Context tab for %s", (username) => {
  contextSession.user = { data: { username } };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(<QueryClientProvider client={client}><SubjectDetailPanels
    record={kanaVocabularySubject}
    materialLoading={false}
    materialsKey={[]}
    relatedSubjects={[]}
    pitchAccents={[]}
    usagePatterns={[]}
    immersionExamples={[]}
    immersionLoading={false}
    immersionFailed={false}
    settings={{ showContextSentences: false, showImmersionExamples: false, showYouGlishContext: true, showPitchAccent: false, showKanjiReadingExamples: false, showStrokeOrder: false, showPatternsOfUse: false }}
    returnTo="/subjects"
    allowStudyMaterialEditing={false}
  /></QueryClientProvider>);
  if (username === "Other") {
    expect(screen.queryByRole("tab", { name: "Context" })).toBeNull();
    return;
  }
  const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
  fireEvent.click(screen.getByRole("tab", { name: "Context" }));
  fireEvent.click(screen.getByRole("tab", { name: "YouGlish" }));
  expect(screen.getByTitle(`YouGlish Japanese examples for ${kanaVocabularySubject.data.characters}`)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "Meaning" }));
  expect(screen.queryByTitle(`YouGlish Japanese examples for ${kanaVocabularySubject.data.characters}`)).toBeNull();
  pause.mockRestore();
});
