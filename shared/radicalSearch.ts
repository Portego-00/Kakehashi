interface RadicalSearchSubject {
  id: number;
  object: string;
  data: {
    characters: string | null;
    meanings: { meaning: string; primary?: boolean | null }[];
    character_images?: { url: string; content_type?: string }[] | null;
    image_url?: string | null;
    component_subject_ids?: number[] | null;
    hidden_at?: string | null;
  };
}

export interface RadicalMatchInfo<T extends RadicalSearchSubject = RadicalSearchSubject> {
  radical: T;
  label: string;
}

function normalize(value: string) {
  return value.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
}

// Resolve names against the whole catalog, even when filters exclude radicals.
// Only expand complete names or glyphs so typing a prefix doesn't flood results.
export function findRadicalMatches<T extends RadicalSearchSubject>(
  catalog: readonly T[],
  query: string,
  candidates: readonly RadicalSearchSubject[] = catalog,
): Map<number, RadicalMatchInfo<T>> {
  const matches = new Map<number, RadicalMatchInfo<T>>();
  const needle = normalize(query);
  if (!needle) return matches;

  const radicals = new Map<number, RadicalMatchInfo<T>>();
  for (const radical of catalog) {
    const { id, object, data } = radical;
    if (object !== "radical" || data.hidden_at) continue;
    const meaning = data.meanings.find((item) => normalize(item.meaning) === needle);
    if (!meaning && normalize(data.characters ?? "") !== needle) continue;
    const name = meaning ?? data.meanings.find((item) => item.primary) ?? data.meanings[0];
    const label = [data.characters, name?.meaning, "radical"].filter(Boolean).join(" ");
    radicals.set(id, { radical, label });
  }
  if (!radicals.size) return matches;

  for (const { id, object, data } of candidates) {
    if (object !== "kanji" || data.hidden_at) continue;
    for (const component of data.component_subject_ids ?? []) {
      const match = radicals.get(component);
      if (match) {
        matches.set(id, match);
        break;
      }
    }
  }
  return matches;
}

// A common radical can have more kanji than an entire short-query page.
// Keep those matches without displacing the existing direct results.
export function limitSearchResults<T extends { radicalMatch?: unknown }>(
  results: T[],
  limit: number,
): T[] {
  if (results.length <= limit) return results;
  let otherResults = 0;
  return results.filter((result) => {
    if (result.radicalMatch) return true;
    otherResults += 1;
    return otherResults <= limit;
  });
}
