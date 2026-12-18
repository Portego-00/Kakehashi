import decks from "./immersion-kit-decks.json";

const MEDIA_BASE = "https://immersionkit.s3.bhs.io.cloud.ovh.net/media/";
const LEGACY_MEDIA_BASE = "https://us-southeast-1.linodeobjects.com/immersionkit/media/";

// Folder names from ImmersionKit's public /index_meta response, used if the live index is unavailable.
export const immersionKitDecks: Readonly<Record<string, { title: string; category: string }>> = decks;

export function createImmersionKitSearch(query: string, exactMatch = true) {
  // WaniKani marks prefixes and suffixes with tildes that aren't in the subtitles.
  const term = query.trim().replace(/^[〜～~]+|[〜～~]+$/gu, "");
  return {
    term,
    // The response uses exactMatch, but the request only accepts exact_match.
    params: `q=${encodeURIComponent(term)}&exact_match=${exactMatch}`,
    matches: (sentence: string) => !exactMatch || sentence.includes(term),
  };
}

export function immersionKitSingleDeckQuery(sources: readonly string[] | null | undefined) {
  const source = sources?.length === 1 ? sources[0] : undefined;
  return source && Object.hasOwn(immersionKitDecks, source) ? `&index=${encodeURIComponent(source)}` : "";
}

export function immersionKitMediaUrl(category: string, folder: string, filename?: string) {
  if (!filename) return undefined;
  return `${MEDIA_BASE}${category}/${encodeURIComponent(folder)}/media/${encodeURIComponent(filename)}`;
}

export function retryImmersionKitMediaUrl(url: string) {
  const currentUrl = migrateImmersionKitMediaUrl(url) ?? url;
  if (!currentUrl.startsWith(MEDIA_BASE)) return currentUrl;
  const separator = currentUrl.includes("?") ? "&" : "?";
  return `${currentUrl}${separator}retry=${Date.now()}`;
}

export function migrateImmersionKitMediaUrl(url?: string) {
  return typeof url === "string" && url.startsWith(LEGACY_MEDIA_BASE)
    ? MEDIA_BASE + url.slice(LEGACY_MEDIA_BASE.length)
    : url;
}
