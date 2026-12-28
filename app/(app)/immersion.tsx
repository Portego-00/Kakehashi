import React from "react";
import { useLocalSearchParams } from "expo-router";
import { Home, Credits } from "../../src/features/immersion/Home";
import {
  Episodes,
  Parts,
  Deck,
  Ranks,
} from "../../src/features/immersion/Episodes";
import {
  WordSearch,
  Kanji,
  Scenes,
} from "../../src/features/immersion/Reference";
import {
  Patterns,
  Shelf,
  Practice,
} from "../../src/features/immersion/Practice";
import { Library } from "../../src/features/immersion/Library";
import { str } from "../../src/features/immersion/study";

export default function Immersion() {
  const params = useLocalSearchParams<{
    panel?: string;
    q?: string;
    kind?: string;
  }>();
  const q = str(params.q).slice(0, 100),
    kind = str(params.kind);
  switch (params.panel) {
    case "episode":
      if (/^deck-[1-9]\d{0,8}$/.test(kind))
        return <Deck key={kind} id={Number(kind.slice(5))} title={q} />;
      if (/^[1-9]\d{0,8}$/.test(kind))
        return <Parts key={kind} show={{ id: Number(kind), title: q }} />;
      return <Episodes />;
    case "ranks":
      return <Ranks />;
    case "word":
      return <WordSearch key={q} initial={q} />;
    case "kanji":
      return <Kanji key={q} initial={q} />;
    case "scenes":
      return <Scenes key={q} initial={q} />;
    case "grammar":
      return <Patterns key={q} initial={q} />;
    case "practice":
      return <Practice key={kind} sounds={kind === "sounds"} />;
    case "shelf":
      return <Shelf />;
    case "library":
      return <Library key={q} initial={q} />;
    case "credits":
      return <Credits />;
    default:
      return <Home />;
  }
}
