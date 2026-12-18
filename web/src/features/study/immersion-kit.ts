import { createImmersionKitSearch, immersionKitDecks, immersionKitMediaUrl, immersionKitSingleDeckQuery } from "../../../../shared/immersion-kit-media";

export const IMMERSION_KIT_API_BASE = "https://apiv2.immersionkit.com";

export interface ImmersionExample {
  sentence: string;
  sentenceWithFurigana?: string;
  translation: string;
  title: string;
  audio?: string;
  imageUrl?: string;
}

export type ImmersionKitIndexMeta = Record<string, { title?: string; category?: string }>;

export interface ImmersionKitSearchPayload {
  examples?: unknown[];
}

export function immersionKitSearch(query: string, sources: readonly string[]) {
  const search = createImmersionKitSearch(query);
  return {
    term: search.term,
    url: `${IMMERSION_KIT_API_BASE}/search?${search.params}&limit=50&offset=0${immersionKitSingleDeckQuery(sources)}`,
    buildExamples: (raw: unknown, index: ImmersionKitIndexMeta) =>
      buildImmersionExamples(raw, index, sources, search.matches),
  };
}

function buildImmersionExamples(
  rawExamples: unknown,
  indexMeta: ImmersionKitIndexMeta,
  sourceValues: readonly string[],
  matches: (sentence: string) => boolean,
): ImmersionExample[] {
  if (!Array.isArray(rawExamples)) return [];
  const sources = sourceValues.includes("*") ? new Set<string>() : new Set(sourceValues.filter((value) => value !== "!"));
  const seen = new Set<string>();
  const examples: ImmersionExample[] = [];

  for (const raw of rawExamples) {
    if (!raw || typeof raw !== "object") continue;
    const candidate = raw as Record<string, unknown>;
    const sentence = typeof candidate.sentence === "string" ? candidate.sentence : "";
    const translation = typeof candidate.translation === "string" ? candidate.translation : "";
    const sourceTitle = typeof candidate.title === "string" ? candidate.title : "";
    const sound = typeof candidate.sound === "string" ? candidate.sound : undefined;
    const image = typeof candidate.image === "string" ? candidate.image : undefined;
    const id = typeof candidate.id === "string" ? candidate.id : undefined;
    if (!sentence || !matches(sentence) || !translation || !sourceTitle || (sources.size && !sources.has(sourceTitle))) continue;

    const dedupeKey = `${sourceTitle}\u0000${sentence}\u0000${sound ?? ""}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const fallback = immersionKitDecks[sourceTitle];
    const meta = indexMeta[sourceTitle];
    const category = meta?.category ?? fallback?.category ?? id?.match(/^(anime|drama|games|literature|news)_/)?.[1] ?? "anime";
    if (category !== "anime") continue;
    const folder = meta?.title || fallback?.title;
    examples.push({
      sentence,
      ...(typeof candidate.sentence_with_furigana === "string" ? { sentenceWithFurigana: candidate.sentence_with_furigana } : {}),
      translation,
      title: folder || sourceTitle,
      audio: folder ? immersionKitMediaUrl(category, folder, sound) : undefined,
      imageUrl: folder ? immersionKitMediaUrl(category, folder, image) : undefined,
    });
  }

  return examples.sort((left, right) => left.sentence.length - right.sentence.length).slice(0, 50);
}
