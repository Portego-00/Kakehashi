import type { Subject } from "../../types/wanikani";
import {
  buildConstellationLayout,
  constellationNodeSize,
  fitReadingClusters,
  NODE_PULSE_SCALE,
  type ConstellationNodePosition,
} from "../constellationLayout";

const readings = ["か", "げ", "した", "さ", "くだ", "お", "しも", "もと"];
// Vocabulary containing 下 in the repository's WaniKani snapshot, in subject ID order.
const words = [
  ["下", "した"], ["下がる", "さがる"], ["下げる", "さげる"],
  ["下さい", "ください"], ["下手", "へた"], ["地下", "ちか"],
  ["地下鉄", "ちかてつ"], ["下着", "したぎ"], ["下町", "したまち"],
  ["年下", "としした"], ["下品", "げひん"], ["下書き", "したがき"],
  ["下巻", "げかん"], ["靴下", "くつした"], ["地下街", "ちかがい"],
  ["廊下", "ろうか"], ["下旬", "げじゅん"], ["却下", "きゃっか"],
  ["零下", "れいか"], ["下唇", "したくちびる"], ["陛下", "へいか"],
  ["下駄", "げた"], ["下痢", "げり"], ["〜以下", "いか"],
  ["ベッドの下", "べっどのした"], ["股下", "またした"], ["下りる", "おりる"],
  ["下る", "くだる"],
];

function layout(entries: string[][], scale: number, candidates = readings) {
  const vocabulary: Subject[] = entries.map(([characters, reading], index) => ({
    id: index + 10,
    object: "vocabulary",
    data: { characters, meanings: [], readings: [{ reading, primary: true }] },
  }));
  const center: Subject = {
    id: 1,
    object: "kanji",
    data: {
      characters: "下",
      meanings: [],
      readings: candidates.map((reading, i) => ({
        reading,
        type: i < 2 ? "onyomi" : "kunyomi",
      })),
      component_subject_ids: [2, 3],
      amalgamation_subject_ids: vocabulary.map(word => word.id),
    },
  };
  const components: Subject[] = ["一", "ト"].map((characters, index) => ({
    id: index + 2,
    object: "radical",
    data: { characters, meanings: [] },
  }));
  return buildConstellationLayout(center, [...components, ...vocabulary], 1200, 1500, scale);
}

function peakRadius(node: ConstellationNodePosition, scale: number) {
  const size = constellationNodeSize(node.type === "center", node.data.data.characters?.length ?? 0);
  return size * scale * NODE_PULSE_SCALE / 2;
}

function expectSeparated(graph: ReturnType<typeof layout>, scale: number) {
  const circles = [
    ...graph.nodes.map(node => ({ ...node, radius: peakRadius(node, scale) })),
    ...graph.readingAnchors.map(anchor => ({ ...anchor, radius: 40 * scale })),
  ];
  for (const [i, a] of circles.entries()) {
    for (const b of circles.slice(i + 1)) {
      const gap = Math.hypot(a.x - b.x, a.y - b.y) - a.radius - b.radius;
      expect(gap).toBeGreaterThan(0);
    }
  }
}

it.each([2, 1])("keeps 下 vocabulary clear at peak pulse (scale %i)", scale => {
  const graph = layout(words, scale);
  expect(graph.nodes).toHaveLength(words.length + 3);
  expect(graph.readingAnchors.map(anchor => anchor.reading)).toEqual([...readings, "Irregular"]);
  expectSeparated(graph, scale);
});

it.each([[390, 844], [810, 1080]])("fits the 下 graph on a %i × %i display", (width, height) => {
  const graph = layout(words, 2);
  const availableHeight = height - 2 * 104;
  const { zoom, x, y } = fitReadingClusters(graph, width, availableHeight, 2, 0.25, 0.5);
  expect(zoom).toBeGreaterThanOrEqual(0.25);
  for (const node of graph.nodes) {
    const radius = peakRadius(node, 2) * zoom;
    expect(Math.abs((node.x - 1200) * zoom + x) + radius).toBeLessThan(width / 2);
    expect(Math.abs((node.y - 1500) * zoom + y) + radius).toBeLessThan(availableHeight / 2);
  }
});

it("separates full neighboring groups, including the last and first sectors", () => {
  const entries = [...readings, "へ"].flatMap(reading =>
    Array.from({ length: 13 }, () => ["下の語", reading + "のご"])
  );
  const graph = layout(entries, 2);
  expect(graph.nodes).toHaveLength(9 * 12 + 3);
  expectSeparated(graph, 2);
});

it("preserves the ungrouped orbit and its global limit for a single reading", () => {
  const graph = layout(words, 2, ["か"]);
  expect(graph.readingAnchors).toHaveLength(0);
  expect(graph.nodes).toHaveLength(12 + 3);
  expect(graph.connections).toHaveLength(12 + 2);
  expect(fitReadingClusters(graph, 390, 636, 2, 0.25, 0.5)).toEqual({ zoom: 0.5, x: 0, y: 0 });
});
