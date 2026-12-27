// Some subtitles repeat a ruby annotation inline, e.g. 干天[かんてん](かんてん)の.
// Keep the original text for alignment with the plain subtitle and highlighting.
export function parseImmersionKitFurigana(source: string) {
  const tokens = source.matchAll(/([^\s[\]]+)\[([^\]\r\n]+)\]|([^\s[\]]+)/gu);
  let previousReading: string | undefined;
  return Array.from(tokens, (match) => {
    const text = match[1] ?? match[3];
    const reading = match[2];
    const previous = previousReading;
    const repeated = previous !== undefined &&
      (text.startsWith(`(${previous})`) || text.startsWith(`（${previous}）`));
    const base = repeated ? text.slice(previous.length + 2) : text;
    previousReading = reading;
    return { text, base, reading };
  });
}
