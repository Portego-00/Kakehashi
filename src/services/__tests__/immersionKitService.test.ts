import { searchImmersionKit } from "../immersionKitService";
import { fetchExampleForVocab } from "../listeningPracticeService";
import type { ListeningPracticeConfig } from "../../types/listening";
import type { Subject } from "../../types/wanikani";

jest.mock("../../utils/api", () => ({}));
jest.mock("../../utils/cache", () => ({}));
jest.mock("../../utils/extraStudySubjectLists", () => ({}));

jest.mock("../myAnimeListService", () => ({
  getWatchedAnimeNormalizedTitles: async () => new Set(["another anime"]),
  normalizeTitle: (value: string) => value,
}));
jest.mock("../../utils/subjectColors", () => ({}));

const source = "frieren_beyond_journey_s_end";
const mediaBase = "https://immersionkit.s3.bhs.io.cloud.ovh.net/media/anime/Frieren%20Beyond%20Journey's%20End/media/";

afterEach(() => {
  jest.clearAllMocks();
  jest.restoreAllMocks();
});

it("uses the bundled deck during an index outage and retries a transient search failure", async () => {
  const fetchMock = jest.spyOn(global, "fetch")
    .mockResolvedValueOnce({ ok: false, status: 503 } as Response)
    .mockRejectedValueOnce(new TypeError("Network request failed"))
    .mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ examples: [{
        id: "anime_1", title: source, sentence: "十分すぎるか", translation: "There's more than enough.",
        image: "frame.jpg", sound: "clip.mp3",
      }] }),
    } as Response);
  jest.spyOn(console, "warn").mockImplementation(() => {});

  const { results } = await searchImmersionKit("十分", { category: "anime", selectedAnimes: [source] });
  expect(results).toEqual([expect.objectContaining({ imageUrl: `${mediaBase}frame.jpg`, audio: `${mediaBase}clip.mp3` })]);
  const search = new URL(String(fetchMock.mock.calls[2][0]));
  expect(search.searchParams.get("category")).toBe("anime");
  expect(search.searchParams.get("index")).toBe(source);
  expect(fetchMock).toHaveBeenCalledTimes(3);
});

it("keeps usable scenes before truncating, including old deck names and IDs without a category prefix", async () => {
  const fetchMock = jest.spyOn(global, "fetch")
    .mockResolvedValueOnce({ ok: true, json: async () => ({ data: {
      [source]: { title: "Frieren Beyond Journey's End", category: "anime" },
    } }) } as Response)
    .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ examples: [
      { id: "1", title: source, sentence: "十分" },
      { id: "2", title: "another", sentence: "十分", audio: "https://example.com/audio" },
      { id: "3", title: source, sentence: "もう十分です。", sound: "scene.mp3", image: "scene.jpg" },
    ] }) } as Response);
  const { results } = await searchImmersionKit("〜十分", {
    category: "anime", selectedAnimes: ["Frieren Beyond Journey's End"], limit: 1,
  });
  expect(results[0]).toMatchObject({ audio: mediaBase + "scene.mp3", imageUrl: mediaBase + "scene.jpg" });
  expect(new URL(String(fetchMock.mock.calls[1][0])).searchParams.get("index")).toBe(source);
});

function mockSearch(examples: { sentence: string; sound?: string; image?: string; word_list?: string[] }[]) {
  return jest.spyOn(global, "fetch").mockImplementation(async (input) => ({
    ok: true, status: 200,
    json: async () => String(input).endsWith("/index_meta")
      ? { data: { [source]: { title: "Frieren Beyond Journey's End", category: "anime" } } }
      : { examples: examples.map((example, i) => ({ id: `anime_${i}`, title: source, ...example })) },
  } as Response));
}

it("excludes ひっく from exact media examples for 九 before ranking and truncating", async () => {
  const fetchMock = mockSearch([
    { sentence: "ひっく", word_list: ["ひっ", "く"], sound: "clip.mp3", image: "frame.jpg" },
    { sentence: "もう九時です。" },
  ]);
  const { results } = await searchImmersionKit("九", { exactMatch: true, category: "anime", limit: 1 });
  expect(results.map(({ sentence }) => sentence)).toEqual(["もう九時です。"]);
  const search = new URL(String(fetchMock.mock.calls.at(-1)?.[0]));
  expect(search.searchParams.get("q")).toBe("九");
  expect(search.searchParams.get("exact_match")).toBe("true");
});

it("keeps the written target requirement when falling back outside the watch list", async () => {
  const fetchMock = mockSearch([{ sentence: "ひっく" }]);
  const { results } = await searchImmersionKit("九", { myAnimeListUsername: "test" });
  expect(results).toEqual([]);
  const searches = fetchMock.mock.calls.map(([url]) => new URL(String(url))).filter(url => url.pathname === "/search");
  expect(searches.map(url => url.searchParams.get("exact_match"))).toEqual(["true", "true"]);
});

it("keeps conjugated listening clips while excluding unrelated readings", async () => {
  const fetchMock = mockSearch([
    { sentence: "食べました。", sound: "clip.mp3" },
    { sentence: "たべる。", sound: "other.mp3", image: "other.jpg" },
  ]);
  const example = await fetchExampleForVocab(
    { data: { characters: "食べる" } } as Subject,
    { sessionAnimes: null } as ListeningPracticeConfig,
    5,
  );
  expect(example?.sentence).toBe("食べました。");
  expect(new URL(String(fetchMock.mock.calls.at(-1)?.[0])).searchParams.get("exact_match")).toBe("false");
});
