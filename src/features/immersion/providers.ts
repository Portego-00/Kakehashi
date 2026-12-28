import * as SQLite from "expo-sqlite";
import {
  deckWords,
  list,
  record,
  str,
  sentencePairs,
  type Word,
} from "./study";
import { searchImmersionKit } from "../../services/immersionKitService";

let opening: Promise<SQLite.SQLiteDatabase> | undefined;
export function reference() {
  const name = "immersion-20261227.db";
  if (!opening) {
    opening = SQLite.importDatabaseFromAssetAsync(name, {
      assetId: require("../../../assets/immersion/reference.db"),
    })
      .then(() => SQLite.openDatabaseAsync(name))
      .catch((e) => {
        opening = undefined;
        throw e;
      });
  }
  return opening;
}
export interface Entry extends Word {
  kind: string;
  entry: string;
}
export interface Compound extends Word {
  recording: string;
  kanji: string;
}
export interface Usage {
  sentence: string;
  phrase: string;
  particle: string;
  role: string;
}
export interface Family {
  component: string;
  reading: string;
  members: string;
}
export const lookup = async (q: string) => {
  const db = await reference();
  const pattern = q.replace(/[\\%_]/g, "\\$&") + "%";
  const entries = await db.getAllAsync<Entry>(
    "SELECT * FROM words WHERE word LIKE ? ESCAPE '\\' OR reading LIKE ? ESCAPE '\\' OR instr('、'||reading||'、','、'||?||'、')>0 ORDER BY word=? DESC, instr('、'||reading||'、','、'||?||'、')>0 DESC,kind DESC,length(word) LIMIT 24",
    pattern,
    pattern,
    q,
    q,
    q,
  );
  const compounds = await db.getAllAsync<Compound>(
    "SELECT * FROM compounds WHERE kanji=? OR word=? ORDER BY rowid",
    q,
    q,
  );
  const families = await db.getAllAsync<Family>(
    "SELECT component,reading,group_concat(kanji,'') AS members FROM family WHERE component=? OR component IN (SELECT component FROM family WHERE kanji=?) GROUP BY component,reading HAVING count(*)>1 AND (component=? OR instr(group_concat(kanji,''),?)>0)",
    q,
    q,
    q,
    q,
  );
  const sounds = await db.getAllAsync<{ word: string; reading: string }>(
    "SELECT word,reading FROM sounds WHERE reading=? OR reading IN (SELECT reading FROM sounds WHERE word=?) LIMIT 20",
    q,
    q,
  );
  const usage = await db.getAllAsync<Usage>(
    "SELECT sentence,phrase,particle,role FROM cases WHERE verb=? ORDER BY length(sentence) LIMIT 12",
    q,
  );
  const examples = await db.getAllAsync<{ sentence: string; ruby: string }>(
    "SELECT sentence,ruby FROM verbs WHERE verb=? ORDER BY length(sentence) LIMIT 5",
    q,
  );
  return { entries, compounds, families, sounds, usage, examples };
};

async function json(url: string, signal: AbortSignal) {
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    signal,
  });
  if (res.status === 429)
    throw new Error(
      "The provider’s request limit was reached. Please try again later.",
    );
  if (!res.ok)
    throw new Error(
      "The provider is unavailable (" + res.status + "). Please try again.",
    );
  return record(await res.json());
}

const base = "https://api.jiten.moe/api/media-deck/";
export interface Series {
  id: number;
  title: string;
  japanese: string;
  episodes: number;
  year: string;
}
export async function shows(q: string, signal: AbortSignal) {
  const result = await json(
    base + "get-media-decks?mediaType=1&titleFilter=" + encodeURIComponent(q),
    signal,
  );
  return list(result.data)
    .filter(
      (x) =>
        x.mediaType === 1 && Number.isSafeInteger(x.deckId) && !x.parentDeckId,
    )
    .map((x): Series => ({
      id: Number(x.deckId),
      title: str(x.englishTitle) || str(x.romajiTitle) || str(x.originalTitle),
      japanese: str(x.originalTitle),
      year: str(x.releaseDate).slice(0, 4),
      episodes: Number(x.childrenDeckCount) || 0,
    }));
}
export async function episodes(
  id: number,
  offset: number,
  signal: AbortSignal,
) {
  const res = await json(base + id + "/detail?offset=" + offset, signal);
  const data = record(res.data);
  if (record(data.mainDeck).deckId !== id)
    throw new Error("This series is no longer available.");
  const parts = list(data.subDecks)
    .filter((x) => Number.isSafeInteger(x.deckId) && x.parentDeckId === id)
    .map((x) => ({
      id: Number(x.deckId),
      title: str(x.originalTitle),
      words: Number(x.uniqueWordCount) || 0,
    }));
  return {
    parts,
    total: Number(res.totalItems) || parts.length,
    size: Number(res.pageSize) || 25,
  };
}
export async function episodeWords(
  id: number,
  index: Map<string, Word>,
  signal: AbortSignal,
) {
  const res = await json(
    base + id + "/vocabulary?limit=200&sortBy=deckFreq",
    signal,
  );
  if (record(record(res.data).deck).deckId !== id)
    throw new Error("No word list is available for this episode.");
  return deckWords(res, index);
}

export async function sentences(q: string, signal: AbortSignal) {
  const res = await json(
    "https://api.tatoeba.org/v1/sentences?lang=jpn&q=" +
      encodeURIComponent(q) +
      "&trans:lang=eng&trans:is_direct=yes&trans:is_unapproved=no&is_unapproved=no&sort=relevance&limit=10",
    signal,
  );
  return sentencePairs(res, q).slice(0, 6);
}
export async function scenes(q: string, category: "anime" | "drama" | "games") {
  const { results } = await searchImmersionKit(q, {
    category,
    exactMatch: true,
    limit: 80,
    acceptExample: (x) => !!x.audio && !!x.translation,
  });
  // Many top hits are repeated one-word reactions. Prefer short complete lines.
  const unique = Array.from(
    new Map(results.map((x) => [x.sentence.trim(), x])).values(),
  );
  const distance = (s: string) => Math.abs(s.length - (q.length + 10));
  return unique
    .sort((a, b) => distance(a.sentence) - distance(b.sentence))
    .slice(0, 8);
}
