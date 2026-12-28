import {
  medium,
  subjectIndex,
  deckWords,
  prioritize,
  grammar,
  findGrammar,
  particles,
  homophones,
  sentencePairs,
} from "../study";
import { importText, snippets, sample, bookText } from "../libraryText";
import { fetchExampleForVocab } from "../../../services/listeningPracticeService";
import { searchImmersionKit } from "../../../services/immersionKitService";
import type { ListeningPracticeConfig } from "../../../types/listening";
import type { Subject } from "../../../types/wanikani";

jest.mock("../../../services/immersionKitService", () => ({
  searchImmersionKit: jest.fn(),
}));
jest.mock("../../../utils/api", () => ({}));
jest.mock("../../../utils/cache", () => ({}));
jest.mock("../../../utils/extraStudySubjectLists", () => ({}));

const school: Subject = {
  id: 1,
  object: "vocabulary",
  data: {
    characters: "学校",
    readings: [
      { reading: "がっこう" },
      { reading: "がく", accepted_answer: false },
    ],
    meanings: [{ meaning: "School" }],
  },
};
const index = subjectIndex(
  [school],
  [{ data: { subject_id: 1, srs_stage: 3 } }],
);

it("joins only an accepted spelling and reading, using dashboard SRS stages", () => {
  expect(index.get("学校/がっこう")).toMatchObject({ stage: 3, id: 1 });
  expect(index.get("学校/がく")).toBeUndefined();
  const row = (text: string, occurrences: number) => ({
    mainReading: { text },
    occurrences,
    definitions: [{ meanings: ["a gloss"] }],
  });
  const words = deckWords(
    {
      data: {
        words: [
          row("学[がっ] 校[こう]", 4),
          row("学校[がっこう]", 2),
          row("食[た]べる", 7),
          row("学校[がく]", 1),
          {},
          row("は", 25),
        ],
      },
    },
    index,
  );
  expect(words).toHaveLength(3);
  expect(prioritize(words, "review")).toEqual([
    expect.objectContaining({ word: "学校", stage: 3, meaning: "School" }),
  ]);
  expect(prioritize(words, "new").map((w) => w.reading)).toEqual([
    "たべる",
    "がく",
  ]);
  expect(prioritize(words, "all")[0].id).toBe(1);
  expect(prioritize([{ ...words[0], stage: 9 }], "review")).toEqual([]);
});
it("requires literal Japanese matches and approved direct translations with credits", () => {
  const en = {
    lang: "eng",
    is_direct: true,
    is_unapproved: false,
    owner: "B",
    license: "CC BY 2.0 FR",
    text: "School",
  };
  const pair = {
    lang: "jpn",
    is_unapproved: false,
    id: 1,
    text: "学校",
    owner: "A",
    license: en.license,
    translations: [en],
  };
  const data = [
    pair,
    { ...pair, text: "校舎" },
    { ...pair, is_unapproved: true },
    { ...pair, translations: [{ ...en, is_direct: false }] },
    { ...pair, translations: [{ ...en, is_unapproved: true }] },
  ];
  expect(sentencePairs({ data }, "学校")).toEqual([
    {
      id: 1,
      sentence: "学校",
      english: "School",
      jaOwner: "A",
      enOwner: "B",
      license: en.license,
    },
  ]);
});
it("resolves only mapped grammar patterns and checks every quiz answer", () => {
  expect(findGrammar("〜ながら")?.[1]).toBe("nagara");
  expect(findGrammar("unknown")).toBeUndefined();
  for (const entry of grammar) expect(findGrammar(entry[1])).toBe(entry);
  for (const [prompt, correct, options] of [...particles, ...homophones]) {
    expect(prompt.split("＿")).toHaveLength(2);
    expect(options.filter((x) => x === correct)).toHaveLength(1);
  }
});
it("retains page numbers and discards all Mokuro image and path metadata", () => {
  const raw = JSON.stringify({
    pages: [
      {},
      {
        img_path: "outside",
        blocks: [{ lines: ["学", "校"] }, { lines: ["通り"] }],
      },
    ],
  });
  expect(importText("book.mokuro", raw)).toEqual({
    title: "book",
    parts: [{ label: "Page 2", text: "学校\n通り" }],
  });
  expect(snippets(sample.parts, "学校")).toHaveLength(2);
  expect(() => importText("bad.mokuro", "{}")).toThrow();
  expect(() => importText("book.exe", raw)).toThrow();
});
it("reads timed SRT text and ignores EPUB scripts and ruby annotations", () => {
  const srt = importText(
    "movie.srt",
    "1\n00:01:02,300 --> 00:01:04,000\n学校へ行く。\n",
  );
  expect(srt.parts[0].text).toBe("学校へ行く。");
  const text = bookText(
    '<style>hidden</style><section data-wk-index="4"><p><ruby>学<rt>がっ</rt>校</ruby>へ</p><script>hidden</script></section>',
  );
  expect(text).toEqual([{ label: "Section 4", section: 4, text: "学校へ" }]);
});
it.each(["drama", "games", "anime", undefined, "other"])(
  "handles %s without leaking anime filters into other media",
  async (source) => {
    jest
      .mocked(searchImmersionKit)
      .mockResolvedValue({ results: [], nextOffset: 0 });
    await fetchExampleForVocab(
      school,
      { medium: source, sessionAnimes: ["chosen"] } as ListeningPracticeConfig,
      5,
    );
    const category =
      source === "drama" || source === "games" ? source : "anime";
    expect(medium(source)).toBe(category);
    expect(searchImmersionKit).toHaveBeenLastCalledWith(
      "学校",
      expect.objectContaining({
        category,
        selectedAnimes: category === "anime" ? ["chosen"] : null,
      }),
    );
  },
);
