import type { Subject } from "../api";
import { findMatchingGlyph } from "../matchingGlyph";

const radical = { id: 1, object: "radical", data: { characters: "足", level: 12 } } as Subject;
const kanji = { id: 2, object: "kanji", data: { characters: "足", level: 4 } } as Subject;
const catalog = [radical, kanji];

it("links across levels in either direction without changing component IDs", () => {
  expect(findMatchingGlyph(catalog, "kanji", "足")).toBe(radical);
  expect(findMatchingGlyph(catalog, "radical", "足")).toBe(kanji);
});

it("skips image-only, hidden and ambiguous counterparts", () => {
  expect(findMatchingGlyph(catalog, "radical", null)).toBeUndefined();
  expect(
    findMatchingGlyph([...catalog, { ...radical, id: 3 }], "kanji", "足"),
  ).toBeUndefined();
  const hidden = { ...radical, data: { ...radical.data, hidden_at: "2025-01-01" } };
  expect(findMatchingGlyph([kanji, hidden], "kanji", "足")).toBeUndefined();
});
