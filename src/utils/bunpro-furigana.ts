import * as wanakana from "wanakana";

export type FuriganaRun =
  | {
      kind: "text";
      text: string;
    }
  | {
      kind: "ruby";
      base: string;
      reading: string;
    };

const leadingKanaRunPattern = /^[\u3040-\u309F\u30A0-\u30FFー]+/;
const kanjiLikeCharacterPattern = /[\u3400-\u4DBF\u4E00-\u9FFF々〆ヵヶ]/;

function normalizeKanaForRuby(value: string): string {
  return wanakana
    .toHiragana(value, { IMEMode: false })
    .replace(/\s+/g, "");
}

function findLastKanjiLikeEndIndex(value: string): number {
  for (let index = value.length - 1; index >= 0; index -= 1) {
    if (kanjiLikeCharacterPattern.test(value[index] ?? "")) {
      return index + 1;
    }
  }
  return -1;
}

function splitFuriganaBase(
  base: string,
  reading: string
): { prefix: string; rubyBase: string; suffix: string } | null {
  const firstKanjiIndex = base.search(kanjiLikeCharacterPattern);
  const lastKanjiEndIndex = findLastKanjiLikeEndIndex(base);

  if (firstKanjiIndex < 0 || lastKanjiEndIndex <= firstKanjiIndex) {
    return null;
  }

  const normalizedReading = normalizeKanaForRuby(reading);
  const leadingText = base.slice(0, firstKanjiIndex);
  const leadingKana = leadingText.match(/[おごオゴ]$/)?.[0] ??
    leadingText.match(/[\u3040-\u309F\u30A0-\u30FFー]+$/)?.[0] ?? "";
  const leadingKanaStart = leadingText.length - leadingKana.length;
  const shouldKeepLeadingKana =
    // A particle between two annotated words can sound like the start of
    // the next reading (明日(あした)は早(はや)く). Preserve prefixes
    // such as お in お金(おかね).
    leadingKana.length > 0 &&
    !/^[はがをにへとのもでやか]$/.test(leadingKana) &&
    normalizedReading.length > leadingKana.length &&
    normalizedReading.startsWith(normalizeKanaForRuby(leadingKana));
  const rubyStart = shouldKeepLeadingKana ? leadingKanaStart : firstKanjiIndex;

  const trailingText = base.slice(lastKanjiEndIndex);
  const trailingKana = trailingText.match(leadingKanaRunPattern)?.[0] ?? "";
  const shouldKeepTrailingKana =
    trailingKana.length > 0 &&
    normalizedReading.endsWith(normalizeKanaForRuby(trailingKana));
  const rubyEnd = shouldKeepTrailingKana
    ? lastKanjiEndIndex + trailingKana.length
    : lastKanjiEndIndex;

  return {
    prefix: base.slice(0, rubyStart),
    rubyBase: base.slice(rubyStart, rubyEnd),
    suffix: base.slice(rubyEnd),
  };
}

function appendFuriganaTextRun(runs: FuriganaRun[], text: string) {
  if (!text) {
    return;
  }

  const previousRun = runs[runs.length - 1];
  if (previousRun?.kind === "text") {
    previousRun.text += text;
    return;
  }

  runs.push({ kind: "text", text });
}

export function parseFuriganaRuns(raw: string): FuriganaRun[] {
  if (!raw) {
    return [];
  }

  const source = raw.replace(/\s+/g, " ");
  const runs: FuriganaRun[] = [];
  const furiganaPattern = /([^\s（）()]+)(?:（([^）]+)）|\(([^)]+)\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = furiganaPattern.exec(source)) !== null) {
    const [full, base, fullWidthReading, asciiReading] = match;
    const reading = (fullWidthReading || asciiReading || "").trim();
    const prefix = source.slice(lastIndex, match.index);

    if (prefix.length > 0) {
      appendFuriganaTextRun(runs, prefix);
    }

    const splitBase = base && reading ? splitFuriganaBase(base, reading) : null;
    if (splitBase) {
      appendFuriganaTextRun(runs, splitBase.prefix);
      runs.push({
        kind: "ruby",
        base: splitBase.rubyBase,
        reading,
      });
      appendFuriganaTextRun(runs, splitBase.suffix);
    } else {
      appendFuriganaTextRun(runs, full);
    }

    lastIndex = match.index + full.length;
  }

  const tail = source.slice(lastIndex);
  if (tail.length > 0) {
    appendFuriganaTextRun(runs, tail);
  }

  return runs;
}
