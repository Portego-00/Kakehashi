import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, {
  Defs,
  Stop,
  LinearGradient,
  Rect,
  Circle,
  Path,
  G,
} from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import {
  Screen,
  Heading,
  Group,
  Row,
  go,
  visit,
  Caption,
  styles as s,
} from "./ui";

// Original illustration. The train and mountain stay anchored to the trailing edge.
function Landscape() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 370 184"
        preserveAspectRatio="xMaxYMid slice"
      >
        <Defs>
          <LinearGradient id="sky" x1="0%" y1="0%" x2="25%" y2="100%">
            <Stop offset="0" stopColor="#26367A" />
            <Stop offset={0.54} stopColor="#606BB8" />
            <Stop offset={0.78} stopColor="#FB9A99" />
            <Stop offset="1" stopColor="#FFCF9E" />
          </LinearGradient>
          <LinearGradient id="fade" x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0" stopColor="#23316F" />
            <Stop offset={0.45} stopColor="#29387A" stopOpacity={0.84} />
            <Stop offset={0.8} stopColor="#29387A" stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Rect width="370" height="184" fill="url(#sky)" />
        <Circle cx="310" cy="50" r="32" fill="#FFCF97" opacity=".17" />
        <Circle cx="310" cy="50" r="24" fill="#FFE5B7" />
        <Path
          d="M288 63h54m-97-15h24m68-7h30m-25 5h31M227 95h42"
          stroke="#FFDBBE"
          strokeWidth="2"
          opacity=".65"
          strokeLinecap="round"
        />
        <Path
          d="M137 135L217 98L255 72L269 72L301 98L370 123V143H137"
          fill="#5B5C9F"
        />
        <Path
          d="M223 94L255 72H269L301 98L274 86L279 95L259 82L242 97L246 87Z"
          fill="#FFE2C9"
        />
        <Path
          d="M124 144L204 114L232 120L277 110L308 114L354 92L370 91V154Z"
          fill="#404988"
        />
        <Path
          d="M0 137L90 106L141 124L209 130L252 125L281 130L340 110L370 104V160H0Z"
          fill="#29386C"
        />
        <Rect y="144" width="370" height="40" fill="#515E9A" />
        <Path
          d="M292 160h39m-47 7h30m-8 9h30m-80-4h10m77-10h26m-156-6h38"
          stroke="#FFBCAB"
          opacity=".75"
          strokeLinecap="round"
          strokeWidth="2"
        />
        <G fill="#172953">
          <Rect y="137" width="370" height="7" />
          {[188, 240, 292, 344].map((x) => (
            <Path key={x} d={"M" + x + " 143h22l-7 6v35h-8v-35Z"} />
          ))}
        </G>
        {[228, 275, 322].map((x) => (
          <G key={x} x={x} y={119}>
            <Rect width="46" height="18" rx="3" fill="#F8B77E" />
            <Rect y="12" height="3" width="46" fill="#BD5164" />
            {[3, 11, 19, 27, 35].map((a) => (
              <Rect
                key={a}
                x={a}
                y="4"
                width="6"
                height="6"
                rx="1"
                fill="#FFF2C6"
              />
            ))}
            <Rect x="7" y="-2" width="24" height="2" fill="#233165" />
          </G>
        ))}
        <Path
          d="M202 135V86H230M350 137V84H370M205 89Q278 106 350 86L370 90"
          fill="none"
          stroke="#172953"
          strokeWidth="1.5"
        />
        <Rect width="370" height="184" fill="url(#fade)" />
      </Svg>
    </View>
  );
}
export function Home() {
  return (
    <Screen title="Immersion">
      <Pressable
        onPress={() => go("episode")}
        accessibilityRole="button"
        style={({ pressed }) => [
          {
            borderRadius: 22,
            overflow: "hidden",
            backgroundColor: "#23316F",
            padding: 20,
            minHeight: 182,
            justifyContent: "center",
            gap: 12,
          },
          pressed && s.pressed,
        ]}
      >
        <Landscape />
        <Text
          style={{
            fontWeight: "700",
            color: "#CDD8FF",
            fontSize: 12,
            letterSpacing: 1.6,
          }}
        >
          ANIME STUDY
        </Text>
        <Text
          style={{
            color: "white",
            fontSize: 25,
            lineHeight: 30,
            fontWeight: "700",
            letterSpacing: -0.6,
          }}
        >
          Five words{"\n"}before you watch
        </Text>
        <View
          style={[
            s.row,
            {
              backgroundColor: "white",
              borderRadius: 24,
              alignSelf: "flex-start",
              paddingHorizontal: 15,
              paddingVertical: 10,
            },
          ]}
        >
          <Text style={{ color: "#253673", fontWeight: "700", fontSize: 14 }}>
            Pick a series
          </Text>
          <Ionicons name="arrow-forward" size={16} color="#253673" />
        </View>
      </Pressable>
      <Heading>Explore</Heading>
      <Group>
        <Row
          title="Offline dictionary"
          detail="Words, places and bilingual examples"
          icon="book-outline"
          onPress={() => go("word")}
        />
        <Row
          title="Real dialogue"
          detail="Listen to anime, drama and games"
          icon="headset-outline"
          accent="#8A49BE"
          onPress={() => go("scenes")}
        />
        <Row
          title="Grammar in context"
          detail="Find a pattern in a scene"
          icon="chatbubbles-outline"
          accent="#047A72"
          onPress={() => go("grammar")}
        />
        <Row
          title="Kanji sounds"
          detail="Sound families and native recordings"
          mark="音"
          accent="#B9572C"
          onPress={() => go("kanji")}
        />
      </Group>
      <Heading>Practice</Heading>
      <Group>
        <Row
          title="Case particles"
          detail="Choose the particle that fits the verb"
          mark="を"
          accent="#047A72"
          onPress={() => go("practice")}
        />
        <Row
          title="Homophones"
          detail="One reading, different meanings"
          mark="同"
          accent="#B9572C"
          onPress={() => go("practice", "", "sounds")}
        />
        <Row
          title="Frequency lists"
          detail="Find common words in your subjects"
          icon="bar-chart-outline"
          onPress={() => go("ranks")}
        />
      </Group>
      <Heading>Read</Heading>
      <Group>
        <Row
          title="My library"
          detail="Search EPUBs, subtitles and Mokuro"
          icon="library-outline"
          onPress={() => go("library")}
        />
        <Row
          title="Guided reading"
          detail="Free stories and everyday conversations"
          icon="leaf-outline"
          accent="#047A72"
          onPress={() => go("shelf")}
        />
      </Group>
    </Screen>
  );
}

const sources = [
  [
    "EDRDG · JMdict and JMnedict",
    "Selected and shortened English entries via Shirabe. © Electronic Dictionary Research and Development Group. CC BY-SA 4.0.",
    "https://www.edrdg.org/edrdg/licence.html",
  ],
  ["Shirabe", "Dictionary pack 519273dd2d845fd2", "https://shirabe.org/docs"],
  [
    "Jiten",
    "Episode vocabulary and selected frequency ranks matched locally. CC BY-SA 4.0 for the adapted rank data.",
    "https://jiten.moe/guides/using-the-api",
  ],
  [
    "NINJAL · Basic Verbs",
    "Prashant Pardeshi and Yuriko Sunakawa. Selected examples and simplified readings. CC BY 4.0.",
    "https://doi.org/10.15084/0002000614",
  ],
  [
    "NINJAL · Case Particles",
    "Prashant Pardeshi and Hideki Kishimoto. Selected examples and phrases. CC BY 4.0.",
    "https://doi.org/10.15084/0002000644",
  ],
  [
    "Kanji alive",
    "Selected compounds and definitions, streamed pronunciations. Kanji alive team. CC BY 4.0.",
    "https://github.com/kanjialive/kanji-data-media",
  ],
  [
    "Kanji Database · uball",
    "Selected sound families and word groups. Includes KANJIDIC2, JMdict and KRADFILE data from EDRDG, Michael Raine and James Breen, and IDS by Yi Bai. CC BY-SA 4.0. See full credits.",
    "https://github.com/uball/kanji-db-data/blob/a0ca332b153a7538d1f8fd93d515dea4088e87f6/ATTRIBUTION.md",
  ],
  [
    "Tatoeba",
    "Contributor credits on each sentence. Text licenses vary.",
    "https://tatoeba.org/en/downloads",
  ],
  [
    "ImmersionKit",
    "Online lookup and playback. Media belongs to its respective owners.",
    "https://www.immersionkit.com/",
  ],
  ["Nadeshiko", "Links to grammar search", "https://nadeshiko.co/"],
  [
    "Mokuro",
    "Local text import from companion files",
    "https://github.com/kha-white/mokuro",
  ],
  [
    "Tadoku · NPO多言語多読",
    "Links to free books",
    "https://tadoku.org/japanese/en/free-books-en/",
  ],
  [
    "Irodori · The Japan Foundation",
    "Links to Japanese lessons",
    "https://www.irodori.jpf.go.jp/en/",
  ],
  [
    "CC BY-SA 4.0",
    "Attribution-ShareAlike",
    "https://creativecommons.org/licenses/by-sa/4.0/",
  ],
  ["CC BY 4.0", "Attribution", "https://creativecommons.org/licenses/by/4.0/"],
  [
    "CC BY 2.0 FR",
    "Attribution",
    "https://creativecommons.org/licenses/by/2.0/fr/",
  ],
];
export function Credits() {
  return (
    <Screen title="Sources">
      <Caption>
        Dictionary, rank and usage data were selected and reformatted for
        offline study. The original licenses apply to the adapted data.
      </Caption>
      <Group>
        {sources.map(([title, detail, url]) => (
          <Row
            key={title}
            title={title}
            detail={detail}
            external
            onPress={() => visit(url)}
          />
        ))}
      </Group>
    </Screen>
  );
}
