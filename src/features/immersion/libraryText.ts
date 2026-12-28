import {
  parseSrtCues,
  formatTimestamp,
} from "../../utils/animeTranscriptDevHelpers";
import { record, list, str } from "./study";

export type Part = {
  label: string;
  text: string;
  seconds?: number;
  section?: number;
};
export type DocumentText = { title: string; parts: Part[] };
export function importText(filename: string, raw: string): DocumentText {
  const title = filename.replace(/\.(srt|mokuro)$/i, "");
  let parts: Part[] = [];
  if (/\.srt$/i.test(filename)) {
    parts = parseSrtCues(raw).map((c) => ({
      label: formatTimestamp(c.startTime),
      text: c.text,
    }));
  } else if (/\.mokuro$/i.test(filename)) {
    const pages = list(record(JSON.parse(raw.replace(/^\uFEFF/, ""))).pages);
    parts = pages
      .map((page, i) => {
        const lines = list(page.blocks).flatMap((b) =>
          Array.isArray(b.lines) ? [b.lines.map(str).join("")] : [],
        );
        return { label: "Page " + (i + 1), text: lines.join("\n").trim() };
      })
      .filter((x) => x.text);
  } else throw new Error("Choose an .srt or .mokuro file.");
  if (!parts.length) throw new Error("No readable text in this file.");
  return { title, parts };
}
export function bookText(html: string): Part[] {
  const parts = html.split(/<section\b[^>]*data-wk-index="(\d+)"[^>]*>/i);
  const result: Part[] = [];
  for (let i = parts.length === 1 ? 0 : 2; i < parts.length; i += 2) {
    const section = i ? Number(parts[i - 1]) : undefined;
    const text = parts[i]
      .replace(/<(script|style|rt|rp)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
      .replace(/<\/(?:p|div|section|h\d)>|<br\s*\/?>/gi, "\n")
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/\s+/g, " ")
      .trim();
    if (text)
      result.push({
        section,
        label: section ? "Section " + section : "Book",
        text,
      });
  }
  return result;
}
export function snippets(parts: Part[], term: string, limit = 20) {
  const found: Part[] = [];
  for (const p of parts) {
    const i = p.text.indexOf(term);
    if (i < 0) continue;
    const start = Math.max(0, i - 42),
      end = i + term.length + 62;
    found.push({
      ...p,
      text:
        (start ? "…" : "") +
        p.text.slice(start, end) +
        (p.text.length > end ? "…" : ""),
    });
    if (found.length >= limit) break;
  }
  return found;
}
export const sample = importText(
  "朝の電車.mokuro",
  JSON.stringify({
    pages: [
      {
        blocks: [
          { lines: ["朝八時、駅に着いた。"] },
          { lines: ["学校まで電車で", "十五分。"] },
        ],
      },
      { blocks: [{ lines: ["青い傘を持った友達が", "手を振っている。"] }] },
      { blocks: [{ lines: ["今日は学校の帰りに、", "二人で本屋に行こう。"] }] },
    ],
  }),
);
