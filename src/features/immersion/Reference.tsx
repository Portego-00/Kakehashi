import React, { useState } from "react";
import { router } from "expo-router";
import { Text, View } from "react-native";
import { lookup, scenes, sentences } from "./providers";
import { type Medium } from "./study";
import {
  Action,
  Caption,
  Card,
  Chip,
  Heading,
  Group,
  Row,
  Search,
  Screen,
  WithAudio,
  Play,
  go,
  visit,
  styles as s,
  useColors,
  useLoad,
} from "./ui";

type Results = Awaited<ReturnType<typeof lookup>>;
function Highlight({ text, term }: { text: string; term: string }) {
  const c = useColors();
  const parts = text.split(term);
  return (
    <Text
      selectable
      style={{ fontSize: 19, lineHeight: 30, color: c.textColor }}
    >
      {parts.map((p, i) => (
        <React.Fragment key={i}>
          {i > 0 && (
            <Text
              style={{
                color: c.ink,
                backgroundColor: c.wash,
                fontWeight: "700",
              }}
            >
              {term}
            </Text>
          )}
          {p}
        </React.Fragment>
      ))}
    </Text>
  );
}

function Pairs({ q }: { q: string }) {
  const { data, status } = useLoad((signal) => sentences(q, signal), q);
  return (
    <>
      {status}
      {data?.length === 0 && (
        <Caption>
          No direct translations containing this spelling were found.
        </Caption>
      )}
      {data?.map((x) => (
        <Card key={x.id}>
          <Highlight text={x.sentence} term={q} />
          <Caption>{x.english}</Caption>
          <Caption>
            {x.jaOwner || "Unowned"} (JA) · {x.enOwner || "Unowned"} (EN) ·{" "}
            {x.license || "See Tatoeba for terms"}
          </Caption>
          <Action
            icon="open-outline"
            outline
            onPress={() =>
              visit("https://tatoeba.org/en/sentences/show/" + x.id)
            }
          >
            View on Tatoeba
          </Action>
        </Card>
      ))}
    </>
  );
}
export function VerbExamples({ data }: { data: Results }) {
  const c = useColors();
  const [reading, set] = useState(false);
  const cases = data.usage
    .filter((v, i, rows) => rows.findIndex((o) => o.phrase === v.phrase) === i)
    .slice(0, 4);
  if (!cases.length && !data.examples.length) return null;
  return (
    <>
      {!!cases.length && (
        <>
          <Heading>Case particles · NINJAL</Heading>
          <Card>
            {cases.map((x) => (
              <View key={x.phrase} style={{ gap: 3 }}>
                <Text style={{ fontWeight: "600", color: c.ink }}>
                  {x.phrase} · {x.role}
                </Text>
                <Highlight text={x.sentence} term={x.phrase} />
              </View>
            ))}
          </Card>
        </>
      )}
      {!!data.examples.length && (
        <>
          <Heading>Basic verbs · NINJAL</Heading>
          <Card>
            {data.examples.map((e, i) => (
              <Text selectable key={i} style={[s.body, { color: c.textColor }]}>
                {reading
                  ? e.ruby.replace(/〓([^〔]+)〔([^〕]+)〕/g, "$2")
                  : e.sentence}
              </Text>
            ))}
            <Action outline onPress={() => set((v) => !v)}>
              {reading ? "Show kanji" : "Show readings"}
            </Action>
          </Card>
        </>
      )}
    </>
  );
}

export function WordSearch({ initial }: { initial: string }) {
  const [q, set] = useState(initial || "学校"),
    [examples, show] = useState(false);
  const c = useColors(),
    { data, status } = useLoad(() => lookup(q), q);
  const entries =
    data?.entries.filter(
      (v) => v.word === q || v.reading.split("、").includes(q),
    ) ?? [];
  const others = data?.entries.filter((e) => !entries.includes(e)) ?? [];
  function search(value: string) {
    show(false);
    set(value);
  }
  const chars = [
    ...new Set(Array.from(q).filter((x) => /[一-鿿]/.test(x))),
  ].slice(0, 6);
  return (
    <Screen title="Offline dictionary" scrollKey={q}>
      <Search
        value={q}
        placeholder="Japanese word or reading"
        submit={search}
      />
      <View style={s.wrap}>
        {["学校", "食べる", "京都", "あつい"].map((x) => (
          <Chip key={x} active={x === q} onPress={() => search(x)}>
            {x}
          </Chip>
        ))}
      </View>
      {status}
      {data && (
        <>
          {entries.slice(0, 6).map((e) => (
            <Card key={e.entry}>
              <View style={s.row}>
                <Text
                  selectable
                  style={[s.flex, s.big, { color: c.textColor }]}
                >
                  {e.word}
                </Text>
                <Caption>
                  {e.kind === "Place" ? "Place · JMnedict" : "JMdict"}
                </Caption>
              </View>
              <Text selectable style={[s.strong, { color: c.ink }]}>
                {e.reading}
              </Text>
              <Text selectable style={[s.body, { color: c.textColor }]}>
                {e.meaning}
              </Text>
            </Card>
          ))}
          {!entries.length && (
            <Caption>
              No exact entry in this compact dictionary. Try the dictionary form
              or a shorter spelling.
            </Caption>
          )}
          {!!chars.length && (
            <View style={s.wrap}>
              {chars.map((k) => (
                <Chip key={k} onPress={() => go("kanji", k)}>
                  {k} · Sounds
                </Chip>
              ))}
            </View>
          )}
          {!!data.sounds.length && (
            <>
              <Heading>Same reading</Heading>
              <View style={s.wrap}>
                {data.sounds.map((x) => (
                  <Chip
                    key={x.reading + x.word}
                    active={x.word === q}
                    onPress={() => search(x.word)}
                  >
                    {x.word} {x.reading}
                  </Chip>
                ))}
              </View>
            </>
          )}
          <VerbExamples key={q} data={data} />
        </>
      )}
      <Heading>Find in context</Heading>
      <Group>
        <Row
          title="My library"
          detail="Search locally on this device"
          icon="library-outline"
          onPress={() => go("library", q)}
        />
        <Row
          title="Real dialogue"
          detail={"Search ImmersionKit for " + q}
          icon="headset-outline"
          onPress={() => go("scenes", q)}
        />
        <Row
          title="Bilingual examples"
          detail={examples ? "Hide Tatoeba results" : "Search Tatoeba for " + q}
          icon="chatbubbles-outline"
          onPress={() => show((v) => !v)}
        />
      </Group>
      {examples && <Pairs q={q} />}
      {!!others.length && (
        <>
          <Heading>Starts with {q}</Heading>
          <Group>
            {others.map((e) => (
              <Row
                key={e.entry}
                title={e.word + "   " + e.reading}
                detail={e.meaning}
                onPress={() => search(e.word)}
              />
            ))}
          </Group>
        </>
      )}
      <Caption>
        JMdict and JMnedict © EDRDG · CC BY-SA 4.0 · Selected entries via
        Shirabe
      </Caption>
    </Screen>
  );
}

export function Kanji({ initial }: { initial: string }) {
  const c = useColors(),
    [q, set] = useState(initial || "青");
  const { data, status } = useLoad(() => lookup(q), q);
  return (
    <Screen title="Kanji sounds" scrollKey={q}>
      <Search value={q} submit={set} placeholder="Kanji or compound" />
      <View style={s.wrap}>
        {["青", "学", "時", "生", "晴"].map((x) => (
          <Chip key={x} active={x === q} onPress={() => set(x)}>
            {x}
          </Chip>
        ))}
      </View>
      {status}
      {data?.families.map((f) => (
        <Card tint key={f.component + f.reading}>
          <View style={s.row}>
            <Text style={[s.big, { color: c.ink }]}>{f.component}</Text>
            <Text style={[s.strong, { color: c.textColor }]}>
              {f.reading} sound family
            </Text>
          </View>
          <View style={s.wrap}>
            {Array.from(f.members).map((x) => (
              <Chip key={x} active={x === q} onPress={() => set(x)}>
                {x}
              </Chip>
            ))}
          </View>
        </Card>
      ))}
      {data && (
        <>
          <Heading>Compounds · Kanji alive</Heading>
          {!data.compounds.length && (
            <Caption>No recordings here. Try a single common kanji.</Caption>
          )}
          <WithAudio key={q}>
            <Group>
              {data.compounds.map((x, i) => (
                <View
                  key={i}
                  style={[
                    s.row,
                    {
                      padding: 15,
                      borderBottomWidth: 0.5,
                      borderColor: c.border,
                    },
                  ]}
                >
                  <Play
                    label={x.word}
                    url={
                      "https://media.kanjialive.com/examples_audio/audio-mp3/" +
                      encodeURIComponent(x.recording) +
                      ".mp3"
                    }
                  />
                  <View style={[s.flex, { gap: 4 }]}>
                    <Text selectable style={[s.strong, { color: c.textColor }]}>
                      {x.word}{" "}
                      <Text style={{ color: c.ink, fontSize: 15 }}>
                        {x.reading}
                      </Text>
                    </Text>
                    <Caption>{x.meaning}</Caption>
                  </View>
                  <Chip onPress={() => go("word", x.word)}>Look up</Chip>
                </View>
              ))}
            </Group>
          </WithAudio>
          <Caption>
            Sound families from Kanji Database. A shared component suggests a
            possible reading. Tap the speaker to stream a recording from Kanji
            alive.
          </Caption>
        </>
      )}
      <Action outline onPress={() => go("practice", "", "sounds")}>
        Practice homophones
      </Action>
    </Screen>
  );
}

export function Scenes({ initial }: { initial: string }) {
  const c = useColors(),
    [q, set] = useState(initial || "学校"),
    [category, choose] = useState<Medium>("anime"),
    [shown, reveal] = useState(false);
  const { data, status } = useLoad(() => scenes(q, category), category + q);
  return (
    <Screen title="Real dialogue" scrollKey={q + category}>
      <Search value={q} submit={set} placeholder="Search ImmersionKit" />
      <View style={s.wrap}>
        {(["anime", "drama", "games"] as const).map((x) => (
          <Chip key={x} active={category === x} onPress={() => choose(x)}>
            {{ anime: "Anime", drama: "Drama", games: "Games" }[x]}
          </Chip>
        ))}
      </View>
      <View style={s.row}>
        <View style={s.flex}>
          <Caption>ImmersionKit</Caption>
        </View>
        <Chip active={shown} onPress={() => reveal((v) => !v)}>
          {shown ? "Hide English" : "Show English"}
        </Chip>
      </View>
      {status}
      {data?.length === 0 && (
        <Caption>No audio found. Try another spelling or source.</Caption>
      )}
      <WithAudio key={q + category}>
        {data?.map((x) => (
          <Card key={x.id}>
            <View style={s.row}>
              <Play label={x.sentence} url={x.audio!} />
              <View style={s.flex}>
                <Highlight text={x.sentence} term={q} />
              </View>
            </View>
            {shown && (
              <Text style={[s.body, { color: c.textColor }]}>
                {x.translation}
              </Text>
            )}
            <Caption>{x.title.replace(/_/g, " ")}</Caption>
          </Card>
        ))}
      </WithAudio>
      <Action outline onPress={() => router.push("/listening-practice-config")}>
        Set up listening practice
      </Action>
    </Screen>
  );
}
