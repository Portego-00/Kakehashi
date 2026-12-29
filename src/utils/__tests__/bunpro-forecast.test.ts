import { studyForecast, type BunproForecastData } from "../bunpro-forecast";

const date = new Date(2026, 11, 31, 22, 30);
const next = new Date(2026, 11, 31, 22).toISOString();
const wrapped = new Date(2026, 11, 31, 1).toISOString();
const data: BunproForecastData = {
  loadedAt: date.getTime(),
  hourly: { grammar: { [next]: 3, [wrapped]: 7 }, vocab: { [next]: 1 } },
  daily: { grammar: { later: 3, tomorrow: 10, "2027-01-01": 9 }, vocab: { later: 1, tomorrow: 4 } },
  due: { total_due_grammar: 3, total_due_vocab: 2 },
};
const wk = [
  { day: "Today", totalCount: 6, cumulativeCount: 6, hours: [{ hour: 23, count: 6, cumulativeCount: 6 }] },
];

it("keeps due reviews separate and avoids double-counting daily and wrapped hourly data", () => {
  const { due, hourly, daily } = studyForecast(data, wk, 12, "all");
  expect(due).toMatchObject({ wanikani: 12, grammar: 3, vocab: 2 });
  expect(hourly).toHaveLength(24);
  expect(hourly[0]).toMatchObject({ wanikani: 6, grammar: 3, vocab: 1 });
  expect(hourly[3].grammar).toBe(7);
  expect(daily).toHaveLength(7);
  expect(daily[0]).toMatchObject({ wanikani: 6, grammar: 3, vocab: 1 });
  expect(daily[1]).toMatchObject({ wanikani: 0, grammar: 9, vocab: 4 });
});

it("filters Bunpro independently and can show Bunpro alone", () => {
  const grammar = studyForecast(data, [], 0, "grammar");
  expect(grammar.due).toMatchObject({ wanikani: 0, grammar: 3, vocab: 0 });
  expect(grammar.daily[0]).toMatchObject({ wanikani: 0, grammar: 3, vocab: 0 });
  const vocab = studyForecast(data, wk, 12, "vocab");
  expect(vocab.due).toMatchObject({ wanikani: 12, grammar: 0, vocab: 2 });
  expect(vocab.hourly[0]).toMatchObject({ wanikani: 6, grammar: 0, vocab: 1 });
});

it("preserves relative totals without inventing hourly slots", () => {
  const { daily, hourly } = studyForecast({ ...data, hourly: { grammar: {}, vocab: {} } }, [], 0, "all");
  expect(daily[0].grammar).toBe(3);
  expect(hourly.every((row) => !row.grammar && !row.vocab)).toBe(true);
});

it("leaves an empty WaniKani day in place across New Year", () => {
  const later = { ...wk[0], day: "Saturday", displayDate: "1/2" };
  const { hourly, daily } = studyForecast(data, [...wk, later], 1, "all");
  expect(daily.map((day) => day.wanikani)).toEqual([6, 0, 6, 0, 0, 0, 0]);
  expect(hourly.reduce((n, row) => n + row.wanikani, 0)).toBe(6);
});
