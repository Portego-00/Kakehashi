import type { Assignment, Subject } from "../../types/wanikani";

export type Medium = "anime" | "drama" | "games";
export function medium(value: unknown): Medium {
  return value === "drama" || value === "games" ? value : "anime";
}

export interface Word {
  word: string;
  reading: string;
  meaning: string;
  id?: number;
  stage?: number;
  occurrences?: number;
}
type RecordLike = Record<string, unknown>;
export function record(value: unknown): RecordLike {
  return typeof value === "object" && value !== null
    ? (value as RecordLike)
    : {};
}
export function list(value: unknown): RecordLike[] {
  return Array.isArray(value) ? value.map(record) : [];
}
export function str(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export function subjectIndex(
  subjects: Subject[],
  assignments: { data: Pick<Assignment, "subject_id" | "srs_stage"> }[],
) {
  const stages = new Map(
    assignments.map((a) => [a.data.subject_id, a.data.srs_stage]),
  );
  const words = new Map<string, Word>();
  for (const { id, object, data } of subjects) {
    if (
      (object !== "vocabulary" && object !== "kana_vocabulary") ||
      !data.characters ||
      ("hidden_at" in data && data.hidden_at)
    )
      continue;
    const word = data.characters;
    const meaning =
      data.meanings?.find((x) => x.primary)?.meaning ??
      data.meanings?.[0]?.meaning ??
      "";
    const readings =
      object === "kana_vocabulary"
        ? [word]
        : (data.readings ?? [])
            .filter((r) => r.accepted_answer !== false)
            .map((r) => r.reading);
    for (const reading of readings)
      words.set(word + "/" + reading, {
        word,
        reading,
        meaning,
        id,
        stage: stages.get(id) ?? 0,
      });
  }
  return words;
}

export function deckWords(payload: unknown, index: Map<string, Word>): Word[] {
  const result: Word[] = [];
  const seen = new Set<string>();
  for (const row of list(record(record(payload).data).words)) {
    const ruby = str(record(row.mainReading).text);
    const word = ruby.replace(/\[[^\]]+\]/gu, "").replace(/\s/g, "");
    const reading = ruby
      .replace(/[一-鿿々ヶヵ〆]+\[([^\]]+)\]/gu, "$1")
      .replace(/\s/g, "");
    if (
      !word ||
      !reading ||
      /[\[\]]/.test(reading) ||
      seen.has(word + "/" + reading)
    )
      continue;
    const matched = index.get(word + "/" + reading);
    const sense = list(row.definitions)[0]?.meanings;
    const meaning = Array.isArray(sense)
      ? sense.map(str).filter(Boolean).slice(0, 3).join(", ")
      : "";
    if (!matched && (!meaning || !/[一-鿿]/.test(word))) continue;
    seen.add(word + "/" + reading);
    result.push({
      ...matched,
      word,
      reading,
      meaning: matched?.meaning || meaning,
      occurrences: Number(row.occurrences) || 0,
    });
  }
  return result;
}

export function prioritize(words: Word[], scope: "review" | "new" | "all") {
  const eligible = words.filter(
    (w) =>
      scope === "all" ||
      (scope === "review" ? !!w.stage && w.stage < 9 : !w.stage),
  );
  // Give frequently repeated words in early stages a second encounter.
  const score = (w: Word) =>
    (w.occurrences || 0) * (w.stage && w.stage <= 4 ? 2 : 1);
  return eligible.sort((a, b) => score(b) - score(a));
}

export function sentencePairs(payload: unknown, term: string) {
  return list(record(payload).data).flatMap((s) => {
    const translation = list(s.translations).find(
      (t) =>
        t.lang === "eng" &&
        t.is_direct === true &&
        t.is_unapproved === false &&
        str(t.text),
    );
    if (
      !translation ||
      s.lang !== "jpn" ||
      s.is_unapproved !== false ||
      !Number.isSafeInteger(s.id) ||
      !str(s.text).includes(term)
    )
      return [];
    return [
      {
        id: Number(s.id),
        sentence: str(s.text),
        english: str(translation.text),
        jaOwner: str(s.owner),
        enOwner: str(translation.owner),
        license: [
          ...new Set(
            [str(s.license), str(translation.license)].filter(Boolean),
          ),
        ].join(" · "),
      },
    ];
  });
}

export const grammar = [
  ["ながら", "nagara", "while doing"],
  ["てしまう", "te-shimau", "finish doing, or do by mistake"],
  ["たい", "tai", "want to do"],
  ["てみる", "te-miru", "try doing"],
  ["たことがある", "ta-koto-ga-aru", "have done before"],
  ["すぎる", "sugiru", "too much"],
  ["たら", "tara", "if or when"],
  ["のに", "noni", "even though"],
  ["かもしれない", "kamoshirenai", "might"],
  ["はずだ", "hazu-da", "should be the case"],
  ["ようになる", "you-ni-naru", "come to do"],
  ["らしい", "rashii", "apparently"],
  ["てもいい", "te-mo-ii", "may do"],
  ["てください", "te-kudasai", "please do"],
  ["なければならない", "nakereba-naranai", "must do"],
  ["とき", "toki", "when"],
  ["だけ", "dake", "only"],
  ["しかない", "shika-nai", "have no choice but to"],
] as const;
export type Grammar = (typeof grammar)[number];
export function findGrammar(s: string) {
  const clean = s.replace(/[〜～\s・]/gu, "");
  return grammar.find(([jp, slug]) => jp === clean || slug === clean);
}

export type Drill = readonly [
  prompt: string,
  answer: string,
  options: readonly string[],
  explanation: string,
  lookup: string,
];
export const particles: Drill[] = [
  [
    "授業＿始まる。",
    "が",
    ["が", "を", "で"],
    "Class begins. 始まる describes what starts on its own. が marks the subject.",
    "始まる",
  ],
  [
    "先生が授業＿始める。",
    "を",
    ["に", "が", "を"],
    "The teacher starts class. 始める takes an object, the thing being started.",
    "始める",
  ],
  [
    "図書館＿本を読む。",
    "で",
    ["に", "で", "を"],
    "I read a book at the library. で marks where an activity takes place.",
    "読む",
  ],
  [
    "部屋＿机がある。",
    "に",
    ["を", "が", "に"],
    "There is a desk in the room. に marks the location of something that exists.",
    "ある",
  ],
  [
    "母が窓＿開けた。",
    "を",
    ["を", "が", "と"],
    "My mother opened the window. 窓 is the object of 開ける.",
    "開ける",
  ],
  [
    "強い風で窓＿開いた。",
    "が",
    ["を", "が", "に"],
    "The window opened in the strong wind. The window is the subject of 開く.",
    "開く",
  ],
  [
    "バス＿学校に行く。",
    "で",
    ["を", "に", "で"],
    "I go to school by bus. で marks the means of travel.",
    "行く",
  ],
  [
    "机の上に本＿置いた。",
    "を",
    ["を", "と", "に"],
    "I put a book on the desk. 本 is the object being placed.",
    "置く",
  ],
  [
    "弟が魚＿食べる。",
    "を",
    ["で", "を", "に"],
    "My brother eats fish. を marks what he eats.",
    "食べる",
  ],
  [
    "子どもが猫＿なでた。",
    "を",
    ["が", "で", "を"],
    "A child stroked the cat. The cat receives the action.",
    "なでる",
  ],
  [
    "毎朝、駅まで自転車＿行く。",
    "で",
    ["で", "が", "を"],
    "I cycle to the station every morning. で marks the means of getting there.",
    "行く",
  ],
  [
    "花瓶＿割れた。",
    "が",
    ["を", "が", "で"],
    "The vase broke. 割れる describes a change to the subject.",
    "割れる",
  ],
];
export const homophones: Drill[] = [
  [
    "今日はとても＿。",
    "暑い",
    ["厚い", "暑い", "熱い"],
    "It’s very hot today. 暑い is about the weather or air temperature.",
    "あつい",
  ],
  [
    "＿お茶を飲む。",
    "熱い",
    ["熱い", "厚い", "暑い"],
    "I drink hot tea. 熱い describes the temperature of the tea.",
    "あつい",
  ],
  [
    "辞書はとても＿。",
    "厚い",
    ["熱い", "暑い", "厚い"],
    "The dictionary is very thick. 厚い describes thickness.",
    "あつい",
  ],
  [
    "駅で友達に＿。",
    "会う",
    ["遭う", "会う", "合う"],
    "I meet a friend at the station. 会う is used for meeting people.",
    "あう",
  ],
  [
    "この靴は足に＿。",
    "合う",
    ["会う", "遭う", "合う"],
    "These shoes fit my feet. 合う means to fit or suit.",
    "あう",
  ],
  [
    "帰り道で大雨に＿。",
    "遭う",
    ["遭う", "合う", "会う"],
    "I get caught in heavy rain on the way home. 遭う suggests an unwelcome encounter.",
    "あう",
  ],
  [
    "日曜日＿は働きます。",
    "以外",
    ["意外", "以外"],
    "I work every day except Sunday. 以外 excludes something.",
    "いがい",
  ],
  [
    "それは＿な答えだった。",
    "意外",
    ["意外", "以外"],
    "That was an unexpected answer. 意外 describes a surprise.",
    "いがい",
  ],
];
