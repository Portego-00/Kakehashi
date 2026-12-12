import type { Subject } from "./api";

export type GlyphKind = "kanji" | "radical";

// A shared character is a navigation aid, not a component or prerequisite.
export function findMatchingGlyph(
  catalog: readonly Subject[],
  kind: GlyphKind,
  characters?: string | null,
) {
  const glyph = characters?.trim();
  if (!glyph) return;
  const target = kind === "kanji" ? "radical" : "kanji";
  let found: Subject | undefined;
  for (const candidate of catalog) {
    if (
      candidate.object !== target ||
      candidate.data.hidden_at ||
      candidate.data.characters?.trim() !== glyph
    )
      continue;
    if (found) return;
    found = candidate;
  }
  return found;
}
