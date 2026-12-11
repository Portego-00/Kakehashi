import { limitSearchResults } from "../../../shared/radicalSearch";
import { rankSubjectsByQuery, type SearchableSubjectLike } from "../subjectSearch";

const dokidoki: SearchableSubjectLike = {
  id: 9232,
  object: "kana_vocabulary",
  data: {
    level: 21,
    characters: "ドキドキ",
    meanings: [{ meaning: "Pounding Heart", primary: true }],
  },
};

describe("kana subject search", () => {
  it.each(["Dokidoki", "dokidoki", "DOKIDOKI", "どきどき", "ドキドキ", "doki", "どき", "ドキ"])(
    "finds ドキドキ without a readings field when searching %s",
    (query) => {
      expect(rankSubjectsByQuery([dokidoki], query).map(({ subject }) => subject.id)).toEqual([9232]);
    },
  );

  it.each(["fuwafuwa", "FUWAFUWA", "ふわふわ", "フワフワ"])(
    "still finds hiragana characters when searching %s",
    (query) => {
      const fluffy = { ...dokidoki, data: { ...dokidoki.data, characters: "ふわふわ" } };
      expect(rankSubjectsByQuery([fluffy], query).map(({ subject }) => subject.id)).toEqual([fluffy.id]);
    },
  );

  it.each(["amerika", "あめりか", "アメリカ"])(
    "matches katakana readings when searching %s",
    (query) => {
      const america = {
        ...dokidoki,
        object: "vocabulary",
        data: {
          ...dokidoki.data,
          characters: "亜米利加",
          readings: [{ reading: "アメリカ", primary: true }],
        },
      };
      expect(rankSubjectsByQuery([america], query).map(({ subject }) => subject.id)).toEqual([america.id]);
    },
  );

  it("ranks exact kana matches before longer words", () => {
    const longer = { ...dokidoki, id: 1, data: { ...dokidoki.data, characters: "ドキドキする" } };
    expect(rankSubjectsByQuery([longer, dokidoki], "dokidoki").map(({ subject }) => subject.id)).toEqual([9232, 1]);
  });

  it("still matches the English meaning", () => {
    expect(rankSubjectsByQuery([dokidoki], "pounding heart").map(({ subject }) => subject.id)).toEqual([9232]);
  });

  it("does not turn an incomplete English conversion into a kana match", () => {
    const bag = {
      ...dokidoki,
      data: { ...dokidoki.data, characters: "カバン", meanings: [{ meaning: "Bag", primary: true }] },
    };
    expect(rankSubjectsByQuery([bag], "cat")).toEqual([]);
  });
});

describe("kanji by radical", () => {
  const tree = { id: 12, object: "radical", data: {
    level: 1, characters: "木", meanings: [{ meaning: "Tree", primary: true }, { meaning: "Wood" }],
  } };
  const rest = { id: 500, object: "kanji", data: {
    level: 4, characters: "休", meanings: [{ meaning: "Rest" }], component_subject_ids: [1, tree.id],
  } };
  const vocabulary = { ...rest, id: 501, object: "vocabulary" };

  it.each(["  TrEe ", "木", "wood"])("expands the complete radical %s only to kanji", (query) => {
    const results = rankSubjectsByQuery([rest, vocabulary, tree], query);
    expect(results.map(({ subject }) => subject.id)).toEqual([tree.id, rest.id]);
    expect(results[1].radicalMatch?.label).toMatch(/^木 (Tree|Wood) radical$/);
  });

  it("does not expand prefixes, missing components or hidden radicals", () => {
    expect(rankSubjectsByQuery([tree, rest], "tre").map(({ subject }) => subject.id)).toEqual([tree.id]);
    expect(rankSubjectsByQuery([rest], "木")).toEqual([]);
    const retired = { ...tree, data: { ...tree.data, hidden_at: "2026-01-01" } };
    expect(rankSubjectsByQuery([retired, rest], "木").some(({ subject }) => subject === rest)).toBe(false);
  });

  it("supports image-only radicals and normalizes spaces", () => {
    const image = { ...tree, data: { ...tree.data, characters: null, meanings: [{ meaning: "Gun Powder" }] } };
    const results = rankSubjectsByQuery([image, rest], "gun   powder");
    expect(results.find(({ subject }) => subject === rest)?.radicalMatch?.label).toBe("Gun Powder radical");
  });
});

it("keeps all component hits without consuming the direct result limit", () => {
  const component = { radicalMatch: { label: "木 Tree radical" } };
  const direct = { radicalMatch: undefined };
  expect(limitSearchResults([component, direct, component, direct], 1)).toEqual([component, direct, component]);
});
