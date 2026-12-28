import React, { useState } from "react";
import { Text, View } from "react-native";
import {
  particles,
  homophones,
  grammar,
  findGrammar,
  type Grammar,
} from "./study";
import { lookup } from "./providers";
import { VerbExamples } from "./Reference";
import {
  Screen,
  Card,
  Action,
  Caption,
  Chip,
  Group,
  Row,
  Heading,
  go,
  useColors,
  useLoad,
  visit,
  styles as s,
} from "./ui";

const samples: Record<Grammar[1], [string, string]> = {
  nagara: [
    "音楽を聞きながら、夕食を作る。",
    "I make dinner while listening to music.",
  ],
  "te-shimau": [
    "電車に傘を忘れてしまった。",
    "I accidentally left my umbrella on the train.",
  ],
  tai: ["週末は海に行きたい。", "I want to go to the beach this weekend."],
  "te-miru": ["この靴を履いてみます。", "I’ll try these shoes on."],
  "ta-koto-ga-aru": ["京都に住んだことがある。", "I’ve lived in Kyoto before."],
  sugiru: ["今日は歩きすぎた。", "I walked too much today."],
  tara: ["駅に着いたら、電話してね。", "Call me when you get to the station."],
  noni: [
    "晴れているのに、雨が降っている。",
    "It’s raining even though it’s sunny.",
  ],
  kamoshirenai: ["明日は雪かもしれない。", "It might snow tomorrow."],
  "hazu-da": ["鍵はここにあるはずだ。", "The key should be here."],
  "you-ni-naru": [
    "新聞が読めるようになった。",
    "I can read the newspaper now.",
  ],
  rashii: ["あの店は安いらしい。", "Apparently that shop is cheap."],
  "te-mo-ii": ["ここに座ってもいいですか。", "May I sit here?"],
  "te-kudasai": ["名前を書いてください。", "Please write your name."],
  "nakereba-naranai": ["もう帰らなければならない。", "I have to go home now."],
  toki: ["眠いときは、少し休みます。", "When I’m sleepy, I rest a little."],
  dake: ["今日は水だけ飲んだ。", "I only drank water today."],
  "shika-nai": [
    "バスがないから、歩くしかない。",
    "There’s no bus, so we have to walk.",
  ],
};
export function Patterns({ initial }: { initial: string }) {
  const c = useColors(),
    [current, set] = useState<Grammar>(findGrammar(initial) ?? grammar[0]);
  const [jp, slug, meaning] = current,
    [example, english] = samples[slug];
  return (
    <Screen title="Grammar in context" scrollKey={slug}>
      <Card tint>
        <Text style={[s.big, { color: c.ink }]}>{jp}</Text>
        <Text style={[s.strong, { color: c.textColor }]}>{meaning}</Text>
        <Text
          selectable
          style={[s.body, { color: c.textColor, fontSize: 19, lineHeight: 30 }]}
        >
          {example}
        </Text>
        <Caption>{english}</Caption>
        <Action
          icon="open-outline"
          onPress={() =>
            visit("https://nadeshiko.co/en/search?grammar=" + slug)
          }
        >
          Find scenes on Nadeshiko
        </Action>
      </Card>
      <Caption>
        Opens the grammar search in your browser. Nadeshiko’s sign-in and search
        limits apply.
      </Caption>
      <Heading>More patterns</Heading>
      <Group>
        {grammar
          .filter((v) => v !== current)
          .map((v) => (
            <Row key={v[1]} title={v[0]} detail={v[2]} onPress={() => set(v)} />
          ))}
      </Group>
    </Screen>
  );
}

function Evidence({ term, sounds }: { term: string; sounds: boolean }) {
  const { data, status } = useLoad(() => lookup(term), term);
  return (
    <>
      {status}
      {data && !sounds && <VerbExamples data={data} />}
      {data && sounds && !!data.sounds.length && (
        <>
          <Heading>Same reading · {term}</Heading>
          <View style={s.wrap}>
            {data.sounds.map((x) => (
              <Chip key={x.word} onPress={() => go("word", x.word)}>
                {x.word}
              </Chip>
            ))}
          </View>
        </>
      )}
      <Action outline onPress={() => go("word", term)}>
        {"Look up " + term}
      </Action>
    </>
  );
}
export function Practice({ sounds }: { sounds: boolean }) {
  const c = useColors(),
    questions = sounds ? homophones : particles;
  const [i, set] = useState(0),
    [choice, answer] = useState(""),
    [score, mark] = useState(0);
  const title = sounds ? "Homophones" : "Case particles";
  if (i >= questions.length)
    return (
      <Screen title={title}>
        <Card tint>
          <Text style={[s.big, { color: c.ink }]}>
            {score} / {questions.length} correct
          </Text>
          <Caption>Complete. Your review schedule stays the same.</Caption>
          <Action
            onPress={() => {
              set(0);
              mark(0);
            }}
          >
            Try again
          </Action>
        </Card>
      </Screen>
    );
  const [prompt, correct, options, why, term] = questions[i];
  return (
    <Screen title={title} scrollKey={String(i)}>
      <View style={s.row}>
        <Text style={[s.flex, s.strong, { color: c.textColor }]}>
          {i + 1} of {questions.length}
        </Text>
        <Caption>{score} correct</Caption>
      </View>
      <View style={{ backgroundColor: c.wash, height: 6, borderRadius: 6 }}>
        <View
          style={{
            width: (((i + (choice ? 1 : 0)) / questions.length) * 100 +
              "%") as `${number}%`,
            backgroundColor: c.ink,
            height: 6,
            borderRadius: 6,
          }}
        />
      </View>
      <Card>
        <Caption>
          {sounds ? "Choose the spelling for " + term : "Which particle fits?"}
        </Caption>
        <Text
          selectable
          style={[
            s.center,
            {
              color: c.textColor,
              fontSize: 25,
              lineHeight: 40,
              fontWeight: "600",
              paddingVertical: 16,
            },
          ]}
        >
          {prompt.replace("＿", choice ? correct : "＿")}
        </Text>
        <View style={[s.wrap, { justifyContent: "center" }]}>
          {options.map((x) => (
            <Chip
              key={x}
              active={x === choice}
              onPress={() => {
                if (!choice) {
                  answer(x);
                  if (x === correct) mark(score + 1);
                }
              }}
            >
              {x}
            </Chip>
          ))}
        </View>
      </Card>
      {choice ? (
        <>
          <Card tint>
            <Text
              accessibilityLiveRegion="polite"
              style={[
                s.heading,
                { color: choice === correct ? c.good : c.ink },
              ]}
            >
              {choice === correct
                ? "Correct · " + correct
                : "Answer · " + correct}
            </Text>
            <Text style={[s.body, { color: c.textColor }]}>{why}</Text>
            <Action
              onPress={() => {
                answer("");
                set(i + 1);
              }}
            >
              {i === questions.length - 1 ? "See results" : "Next question"}
            </Action>
          </Card>
          <Evidence term={term} sounds={sounds} />
        </>
      ) : (
        <Caption>
          {sounds
            ? "Compare words with the same reading in different situations."
            : "After you answer, compare examples from NINJAL’s Basic Verb Bank where available."}
        </Caption>
      )}
    </Screen>
  );
}

export function Shelf() {
  return (
    <Screen title="Guided reading">
      <Heading>First stories</Heading>
      <Group>
        <Row
          title="すみません"
          detail="Start with a short illustrated story and audio."
          icon="book-outline"
          external
          onPress={() => visit("https://tadoku.org/japanese/book/5509/")}
        />
        <Row
          title="Browse free books"
          detail="Choose a level and read at your own pace."
          icon="library-outline"
          external
          onPress={() => visit("https://tadoku.org/japanese/en/free-books-en/")}
        />
      </Group>
      <Caption>Tadoku · NPO多言語多読</Caption>
      <Heading>Everyday Japanese</Heading>
      <Group>
        <Row
          title="Starter · A1"
          detail="Greetings, introductions and daily routines"
          icon="chatbubble-outline"
          external
          onPress={() =>
            visit("https://www.irodori.jpf.go.jp/en/starter/pdf.html")
          }
        />
        <Row
          title="Elementary 1 · A2"
          detail="Work, travel and shopping with lesson audio"
          icon="headset-outline"
          external
          onPress={() =>
            visit("https://www.irodori.jpf.go.jp/en/elementary01/pdf.html")
          }
        />
      </Group>
      <Caption>Irodori · The Japan Foundation</Caption>
      <Card tint>
        <Caption>
          These links open the publishers’ sites. Come back here to look up
          words as you read.
        </Caption>
        <Action onPress={() => go("word")}>Open dictionary</Action>
      </Card>
    </Screen>
  );
}
