import type { Assignment, Subject } from "./api";

/**
 * Extracts unique kanji characters from a given text.
 * Filters out hiragana, katakana, punctuation, and other non-kanji characters.
 * 
 * @param text The text to scan for kanji
 * @returns An array of unique kanji characters found in the text
 */
export function extractKanji(text: string): string[] {
  // Regex to match kanji (ranges from basic to extensions)
  // Common Kanji range: \u4e00-\u9faf
  const kanjiRegex = /[\u4e00-\u9faf]/g;
  const matches = text.match(kanjiRegex);
  
  if (!matches) return [];
  
  // Return unique kanji
  return [...new Set(matches)];
}

/**
 * Calculates the percentage of known kanji in a text based on a set of passed kanji.
 * 
 * @param text The text to evaluate
 * @param passedKanji A Set containing the characters of kanji the user has passed (Guru+)
 * @returns A number between 0 and 100 representing the percentage
 */
export function calculateKnownKanjiPercentage(text: string, passedKanji: Set<string>): number {
  if (!text) return 0;
  
  const uniqueKanji = extractKanji(text);
  
  if (uniqueKanji.length === 0) return 100; // No kanji to know, so technically 100% readable regarding kanji
  
  const knownCount = uniqueKanji.filter(char => passedKanji.has(char)).length;
  
  return Math.round((knownCount / uniqueKanji.length) * 100);
}
/** Use cached characters when the current assignment has no local subject details. */
export function getKnownKanjiBySubjectId(
  assignments: readonly Assignment[] | null,
  subjects: readonly Subject[],
  cachedCharacters: Readonly<Record<number, string>> = {}
): Record<number, string> {
  if (!assignments) return { ...cachedCharacters };

  const charactersById = new Map<number, string>();
  for (const subject of subjects) {
    if (subject.object === "kanji" && subject.data.characters) {
      charactersById.set(subject.id, subject.data.characters);
    }
  }

  const knownKanji: Record<number, string> = {};
  for (const { data } of assignments) {
    if (data.subject_type !== "kanji" || (data.srs_stage < 5 && !data.passed_at)) continue;
    const character = charactersById.get(data.subject_id) ?? cachedCharacters[data.subject_id];
    if (character) knownKanji[data.subject_id] = character;
  }
  return knownKanji;
}
