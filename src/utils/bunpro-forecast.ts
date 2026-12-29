import type {
  BunproDueResponse,
  BunproForecastDailyResponse,
  BunproForecastHourlyResponse,
} from "../types/bunpro";
import type { DayForecast } from "../types/wanikani";

export type BunproForecastData = {
  hourly: BunproForecastHourlyResponse;
  daily: BunproForecastDailyResponse;
  due: BunproDueResponse;
  loadedAt: number;
};

export type ForecastRow = { label: string; wanikani: number; grammar: number; vocab: number };
export type ForecastTrack = "all" | "grammar" | "vocab";

const hour = 3600000;
const dateKey = (date: Date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");
const count = (value?: number) => (value && Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0);

export function studyForecast(
  data: BunproForecastData,
  wk: DayForecast[],
  wkDue: number,
  track: ForecastTrack,
) {
  const now = new Date(data.loadedAt);
  const start = data.loadedAt - now.getMinutes() * 60000 - now.getSeconds() * 1000 - now.getMilliseconds();
  const due: ForecastRow = {
    label: "Now",
    wanikani: wkDue,
    grammar: track === "vocab" ? 0 : data.due.total_due_grammar,
    vocab: track === "grammar" ? 0 : data.due.total_due_vocab,
  };
  const dates = Array.from(
    { length: 7 },
    (_, index) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + index),
  );
  const keys = dates.map(dateKey);
  // buildReviewForecast omits empty days. Align by calendar date, not array index.
  const wkDays = dates.map((date, index) => {
    const name = ["Today", "Tomorrow"][index] ?? date.toLocaleDateString("en-US", { weekday: "long" });
    const displayDate = `${date.getMonth() + 1}/${date.getDate()}`;
    return wk.find((day) => (day.displayDate ? day.displayDate === displayDate : day.day === name));
  });
  const daily: ForecastRow[] = dates.map((date, index) => ({
    label: ["Today", "Tomorrow"][index] ?? date.toLocaleDateString(undefined, { weekday: "short" }),
    wanikani: count(wkDays[index]?.totalCount),
    grammar: 0,
    vocab: 0,
  }));
  // WaniKani's current-hour assignments are included only in the cumulative count.
  daily[0].wanikani = Math.max(daily[0].wanikani, count(wkDays[0]?.cumulativeCount));
  const hourly: ForecastRow[] = Array.from({ length: 24 }, (_, index) => {
    const end = new Date(start + (index + 1) * hour);
    const day = keys.indexOf(dateKey(end));
    return {
      label: end.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }),
      wanikani: count(wkDays[day]?.hours?.find((row) => row.hour === end.getHours())?.count),
      grammar: 0,
      vocab: 0,
    };
  });
  for (const kind of ["grammar", "vocab"] as const) {
    if (track !== "all" && track !== kind) continue;
    // The rolling hourly response wraps at midnight. A key names the start of
    // a bucket. The chart labels its end, while the day owns the original bucket.
    for (const [key, value] of Object.entries(data.hourly[kind])) {
      const time = Date.parse(key);
      if (!Number.isFinite(time)) continue;
      const offset = Math.floor((time - start) / hour);
      if (offset >= 24) continue;
      const slot = ((offset % 24) + 24) % 24;
      hourly[slot][kind] += count(value);
      daily[keys.indexOf(dateKey(new Date(start + slot * hour)))][kind] += count(value);
    }
    // Calendar totals overlap hourly data and may use relative keys.
    // Take the larger coverage for each track, never sum the two feeds.
    keys.forEach((key, index) => {
      const series = data.daily[kind];
      const relative = index === 0 ? series.later : index === 1 ? series.tomorrow : undefined;
      daily[index][kind] = Math.max(daily[index][kind], count(series[key] ?? relative));
    });
  }
  return { due, hourly, daily };
}
