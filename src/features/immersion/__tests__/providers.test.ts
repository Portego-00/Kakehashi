import fetchMock from "jest-fetch-mock";
import { searchImmersionKit } from "../../../services/immersionKitService";
import { episodeWords, episodes, scenes, sentences, shows } from "../providers";

jest.mock("expo-sqlite", () => ({}));
jest.mock("../../../services/immersionKitService", () => ({
  searchImmersionKit: jest.fn(),
}));

beforeEach(() => fetchMock.resetMocks());
const { signal } = new AbortController();

it("encodes search terms and keeps only anime series in Jiten results", async () => {
  const show = {
    mediaType: 1,
    deckId: 2,
    originalTitle: "題名",
    parentDeckId: null,
  };
  fetchMock.mockResponseOnce(
    JSON.stringify({
      data: [show, { ...show, mediaType: 2 }, { ...show, parentDeckId: 42 }],
    }),
  );
  expect(await shows("A & B", signal)).toEqual([
    expect.objectContaining({ id: 2, title: "題名" }),
  ]);
  expect(fetchMock.mock.calls[0][0]).toContain("titleFilter=A%20%26%20B");
});
it("keeps the correct season and respects the episode offset", async () => {
  const part = {
    deckId: 3,
    originalTitle: "Episode 26",
    parentDeckId: 2,
    uniqueWordCount: 85,
  };
  fetchMock.mockResponseOnce(
    JSON.stringify({
      data: {
        mainDeck: { deckId: 2 },
        subDecks: [part, { ...part, parentDeckId: 1 }],
      },
      totalItems: 26,
      pageSize: 25,
    }),
  );
  expect(await episodes(2, 25, signal)).toEqual({
    parts: [{ id: 3, title: "Episode 26", words: 85 }],
    total: 26,
    size: 25,
  });
  expect(fetchMock.mock.calls[0][0]).toContain("2/detail?offset=25");
});
it("rejects cross-deck responses and keeps learner data off the wire", async () => {
  fetchMock.mockResponseOnce(
    JSON.stringify({ data: { deck: { deckId: 41 }, words: [] } }),
  );
  await expect(
    episodeWords(
      42,
      new Map([
        ["Private", { word: "Private", reading: "A", meaning: "B", stage: 4 }],
      ]),
      signal,
    ),
  ).rejects.toThrow("No word list");
  expect(fetchMock.mock.calls[0][0]).toMatch(
    /\/42\/vocabulary\?limit=200&sortBy=deckFreq$/,
  );
  expect(fetchMock.mock.calls[0][1]?.body).toBeUndefined();
});
it("reports provider throttling without automatic retries", async () => {
  fetchMock.mockResponseOnce("", { status: 429 });
  await expect(sentences("学校", signal)).rejects.toThrow("request limit");
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
it("prefers varied lines over repeated single-word reactions", async () => {
  const line = {
    id: "1",
    sentence: "学校？",
    title: "series",
    translation: "School?",
    audio: "https://example.com/1",
  };
  jest
    .mocked(searchImmersionKit)
    .mockResolvedValueOnce({
      results: [
        line,
        { ...line, id: "2" },
        { ...line, id: "3", sentence: "学校の近くに住んでいる。" },
      ],
      nextOffset: 50,
    });
  expect((await scenes("学校", "drama")).map((x) => x.id)).toEqual(["3", "2"]);
});
