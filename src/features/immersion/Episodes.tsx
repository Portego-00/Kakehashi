import React, { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { useDashboardData } from "../../hooks/useDashboardData";
import AddToSubjectListsModal from "../../components/AddToSubjectListsModal";
import { prioritize, subjectIndex, type Word } from "./study";
import { episodes, shows, episodeWords } from "./providers";
import {
  Screen,
  Group,
  Row,
  Search,
  Heading,
  Caption,
  Chip,
  Card,
  Action,
  go,
  useColors,
  useLoad,
  styles as s,
} from "./ui";

const picks = [
  { id: 40963, title: "Frieren", japanese: "葬送のフリーレン" },
  { id: 10382, title: "Polar Bear Café", japanese: "しろくまカフェ" },
  { id: 8766, title: "SPY × FAMILY", japanese: "スパイファミリー" },
];
type Show = (typeof picks)[number];
type Scope = Parameters<typeof prioritize>[1];
function useIndex() {
  const {
    dashboardData: { subjects, assignments },
  } = useDashboardData();
  return useMemo(
    () => subjectIndex(subjects ?? [], assignments ?? []),
    [subjects, assignments],
  );
}
function Filter({
  value,
  choose,
}: {
  value: Scope;
  choose: (v: Scope) => void;
}) {
  return (
    <View style={s.wrap}>
      {(["all", "review", "new"] as const).map((x) => (
        <Chip key={x} active={x === value} onPress={() => choose(x)}>
          {{ all: "All", review: "Learning", new: "New" }[x]}
        </Chip>
      ))}
    </View>
  );
}
function Save({ words }: { words: Word[] }) {
  const [visible, show] = useState(false);
  const ids = useMemo(
    () => [...new Set(words.flatMap((w) => (w.id ? [w.id] : [])))],
    [words],
  );
  if (!ids.length)
    return <Caption>No exact WaniKani matches to save in this set.</Caption>;
  return (
    <>
      <Action outline icon="add-circle-outline" onPress={() => show(true)}>
        {"Add " + ids.length + " to a subject list"}
      </Action>
      <AddToSubjectListsModal
        visible={visible}
        appendOnly
        subjectIds={ids}
        onClose={() => show(false)}
      />
    </>
  );
}
function Recall({ words }: { words: Word[] }) {
  const c = useColors(),
    [n, set] = useState(0),
    [shown, reveal] = useState(false);
  const w = words[n];
  if (!words.length)
    return (
      <Card>
        <Caption>No words here. Try a different filter or episode.</Caption>
      </Card>
    );
  return (
    <>
      {w ? (
        <Card>
          <View style={s.row}>
            <Text style={[s.flex, s.strong, { color: c.ink }]}>
              {n + 1} of {words.length}
            </Text>
            <Caption>{w.occurrences}× in this episode</Caption>
          </View>
          <View
            style={[s.stack, { alignItems: "center", paddingVertical: 16 }]}
          >
            <Text
              selectable
              style={[
                s.center,
                { color: c.textColor, fontSize: 46, fontWeight: "600" },
              ]}
            >
              {w.word}
            </Text>
            {shown ? (
              <>
                <Text style={[s.heading, { color: c.ink }]}>{w.reading}</Text>
                <Text style={[s.body, s.center, { color: c.textColor }]}>
                  {w.meaning}
                </Text>
              </>
            ) : (
              <Caption>Can you recall the reading and meaning?</Caption>
            )}
          </View>
          <Action
            onPress={() => {
              if (shown) {
                reveal(false);
                set(n + 1);
              } else reveal(true);
            }}
          >
            {!shown
              ? "Reveal answer"
              : n + 1 === words.length
                ? "Finish"
                : "Next word"}
          </Action>
          {shown && (
            <Action outline onPress={() => go("word", w.word)}>
              Explore examples
            </Action>
          )}
        </Card>
      ) : (
        <Card tint>
          <Text style={[s.heading, { color: c.ink }]}>Ready to watch</Text>
          <Caption>
            You’ve seen all {words.length} words. Listen for them in the
            episode.
          </Caption>
          <Action onPress={() => set(0)}>Practice again</Action>
        </Card>
      )}
      <Save words={words} />
      <Heading>In this set</Heading>
      <Group>
        {words.map((v, i) => (
          <Row
            key={i}
            title={v.word}
            detail={
              (v.stage === 9
                ? "Burned"
                : v.stage
                  ? "SRS " + v.stage
                  : v.id
                    ? "New on WaniKani"
                    : "Outside your subjects") +
              "  ·  " +
              v.occurrences +
              "×"
            }
            onPress={() => go("word", v.word)}
          />
        ))}
      </Group>
    </>
  );
}
export function Deck({ id, title }: { id: number; title: string }) {
  const index = useIndex(),
    [scope, choose] = useState<Scope>("all");
  const { data, status } = useLoad(
    (signal) => episodeWords(id, index, signal),
    String(id),
  );
  // Reconcile after dashboard hydration, without another network request.
  const words = useMemo(
    () =>
      prioritize(
        (data ?? []).map((w) => ({
          ...w,
          ...index.get(w.word + "/" + w.reading),
        })),
        scope,
      ).slice(0, 5),
    [data, index, scope],
  );
  return (
    <Screen title="Before you watch">
      <Heading>{title}</Heading>
      <Filter value={scope} choose={choose} />
      {status}
      {data && <Recall words={words} key={scope} />}
      <Caption>
        Jiten · Up to five frequent words from the first 200 results. Early SRS
        stages get extra weight. New includes words outside WaniKani. Practice
        doesn’t change your SRS.
      </Caption>
    </Screen>
  );
}
export function Parts({ show }: { show: Pick<Show, "id" | "title"> }) {
  const [offset, setOffset] = useState(0);
  const { data, status } = useLoad(
    (signal) => episodes(show.id, offset, signal),
    String(offset),
  );
  const select = (part: { id: number; title: string }) =>
    go("episode", show.title + " · " + part.title, "deck-" + part.id);
  return (
    <Screen title={show.title} scrollKey={String(offset)}>
      <Heading>Choose an episode</Heading>
      {status}
      {data &&
        (!data.parts.length ? (
          <Action onPress={() => select({ id: show.id, title: "Full title" })}>
            Study this title
          </Action>
        ) : (
          <>
            <Group>
              {data.parts.map((p) => (
                <Row
                  key={p.id}
                  icon="play-outline"
                  title={p.title}
                  detail={p.words.toLocaleString() + " unique words"}
                  onPress={() => select(p)}
                />
              ))}
            </Group>
            {!!offset && (
              <Action
                outline
                onPress={() => setOffset(Math.max(0, offset - data.size))}
              >
                Previous episodes
              </Action>
            )}
            {offset + data.parts.length < data.total && (
              <Action onPress={() => setOffset(offset + data.parts.length)}>
                More episodes
              </Action>
            )}
          </>
        ))}
      <Caption>Episode vocabulary from Jiten</Caption>
    </Screen>
  );
}
export function Episodes() {
  const [q, search] = useState("");
  const { data, status } = useLoad((signal) => shows(q, signal), q, !!q);
  return (
    <Screen title="Anime study">
      <Search placeholder="Search anime on Jiten" value={q} submit={search} />
      <Heading>{q ? "Search results" : "Try a series"}</Heading>
      {status}
      {data?.length === 0 ? (
        <Caption>No matches. Try the Japanese or romanized title.</Caption>
      ) : (
        <Group>
          {(q ? (data ?? []) : picks).map((v) => (
            <Row
              key={v.id}
              title={v.title}
              detail={v.japanese}
              icon="film-outline"
              onPress={() => go("episode", v.title, String(v.id))}
            />
          ))}
        </Group>
      )}
      {!!q && (
        <Action outline onPress={() => search("")}>
          Show suggested series
        </Action>
      )}
      <Caption>
        Pick a title, then an episode. Only the search or deck ID goes to Jiten.
        Matching with your WaniKani progress happens here.
      </Caption>
    </Screen>
  );
}

export function Ranks() {
  const index = useIndex(),
    c = useColors();
  const [mode, choose] = useState(1),
    [scope, filter] = useState<Scope>("all"),
    [limit, setLimit] = useState(1000),
    [page, set] = useState(0);
  const words = useMemo(() => {
    const ranks: Record<
      string,
      (number | null)[]
    > = require("../../../assets/immersion/ranks.json");
    const list = Array.from(index)
      .flatMap(([key, w]) => {
        const rank = ranks[key]?.[mode];
        return rank && rank <= limit ? [{ ...w, rank }] : [];
      })
      .sort((a, b) => a.rank - b.rank);
    const used = new Set<number>();
    return list.filter((w) => {
      if (!w.id || used.has(w.id)) return false;
      used.add(w.id);
      return (
        scope === "all" ||
        (scope === "new" ? !w.stage : !!w.stage && w.stage < 9)
      );
    });
  }, [mode, index, scope, limit]);
  const rows = words.slice(page * 15, page * 15 + 15);
  return (
    <Screen title="Frequency lists" scrollKey={String(page)}>
      <View style={s.wrap}>
        {["All media", "Anime"].map((x, i) => (
          <Chip
            key={x}
            active={i === mode}
            onPress={() => {
              choose(i);
              set(0);
            }}
          >
            {x}
          </Chip>
        ))}
      </View>
      <View style={s.wrap}>
        {[500, 1000, 5000].map((x) => (
          <Chip
            key={x}
            active={limit === x}
            onPress={() => {
              setLimit(x);
              set(0);
            }}
          >
            Top {x}
          </Chip>
        ))}
      </View>
      <Filter
        value={scope}
        choose={(v) => {
          filter(v);
          set(0);
        }}
      />
      <Card tint>
        <Text style={[s.heading, { color: c.ink }]}>
          {words.length} matching subjects
        </Text>
        <Caption>
          Jiten · Offline ranks by spelling and reading. Learning includes SRS
          stages 1–8.
        </Caption>
      </Card>
      {!!rows.length && (
        <>
          <Save words={rows} />
          <Group>
            {rows.map((w) => (
              <Row
                key={w.id}
                title={"#" + w.rank + "   " + w.word}
                detail={w.reading + "  ·  " + w.meaning}
                onPress={() => go("word", w.word)}
              />
            ))}
          </Group>
        </>
      )}
      {!!page && (
        <Action outline onPress={() => set(page - 1)}>
          Previous
        </Action>
      )}
      {words.length > (page + 1) * 15 && (
        <Action onPress={() => set(page + 1)}>Next 15</Action>
      )}
    </Screen>
  );
}
