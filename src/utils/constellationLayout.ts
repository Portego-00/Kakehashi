import type { Subject } from "../types/wanikani";
import {
  getUniqueKanjiReadingCandidates,
  groupGalaxyVocabulary,
} from "./kanji-reading-examples";

export interface ConstellationNodePosition {
  id: number;
  x: number;
  y: number;
  type: "center" | "component" | "amalgamation";
  data: Subject;
}

interface ConnectionLine {
  key: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  opacity?: number;
  width?: number;
}

interface ReadingAnchor {
  reading: string;
  x: number;
  y: number;
}

const MAX_AMALGAMATIONS = 12;
const MAX_AMALGAMATIONS_PER_READING = 12;
export const NODE_PULSE_SCALE = 1.1;
const LONG_WORD_SIZE = 70;
const NODE_SPACING = LONG_WORD_SIZE * NODE_PULSE_SCALE + 6;
const RING_GAP = 90;

export function constellationNodeSize(isCenter: boolean, charLength: number) {
  if (isCenter) return charLength > 2 ? 100 : 80;
  return charLength > 2 ? LONG_WORD_SIZE : 60;
}

export function buildConstellationLayout(
  subject: Subject | undefined,
  allSubjects: Subject[],
  centerX: number,
  centerY: number,
  scale: number
) {
  const nodes: ConstellationNodePosition[] = [];
  const connections: ConnectionLine[] = [];
  const readingAnchors: ReadingAnchor[] = [];
  const layout = { nodes, connections, readingAnchors };
  if (!subject) return layout;

  // Keep the geometry in screen points until converting to canvas coordinates.
  function onOrbit(radius: number, angle: number) {
    return {
      x: centerX + scale * radius * Math.cos(angle),
      y: centerY + scale * radius * Math.sin(angle),
    };
  }

  nodes.push({ id: subject.id, x: centerX, y: centerY, type: "center", data: subject });

  function addOrbit(
    subjects: Subject[],
    type: "component" | "amalgamation",
    radius: number,
    offset: number
  ) {
    subjects.forEach((data, index) => {
      const angle = offset + (index / subjects.length) * 2 * Math.PI;
      const { x, y } = onOrbit(radius, angle);
      nodes.push({ id: data.id, x, y, type, data });
      connections.push({
        key: `center-${type}-${data.id}`,
        x1: centerX,
        y1: centerY,
        x2: x,
        y2: y,
      });
    });
  }

  const componentIds = subject.data.component_subject_ids ?? [];
  addOrbit(allSubjects.filter(s => componentIds.includes(s.id)), "component", 100, 0);

  const relatedIds = subject.data.amalgamation_subject_ids ?? [];
  const related = allSubjects.filter(s => relatedIds.includes(s.id));
  const readings = subject.data.readings ?? [];
  const candidates = getUniqueKanjiReadingCandidates(readings);
  if (subject.object !== "kanji" || candidates.length < 2 || !related.length) {
    addOrbit(related.slice(0, MAX_AMALGAMATIONS), "amalgamation", 180, Math.PI / 4);
    return layout;
  }

  const groups = groupGalaxyVocabulary(subject.data.characters ?? "", readings, related);
  const anchors = candidates.map(({ reading, normalizedReading }) => ({
    reading,
    normalizedReading,
  }));
  if (groups.has("unmatched")) {
    anchors.push({ reading: "Irregular", normalizedReading: "unmatched" });
  }

  // Each reading owns a sector on the same concentric rings. Leave half a
  // spacing on either side so neighboring groups stay clear, including at 2π.
  const sector = (2 * Math.PI) / anchors.length;
  const anchorRadius = Math.max(210, NODE_SPACING / (2 * Math.sin(sector / 2)));
  const span = Math.min(sector, Math.PI / 2);
  anchors.forEach(({ reading, normalizedReading }, index) => {
    const angle = index * sector - Math.PI / 2;
    const anchor = { reading, ...onOrbit(anchorRadius, angle) };
    readingAnchors.push(anchor);
    connections.push({
      key: `center-reading-${normalizedReading}-${index}`,
      x1: centerX,
      y1: centerY,
      x2: anchor.x,
      y2: anchor.y,
      opacity: 0.18,
      width: 1.6,
    });

    const group = (groups.get(normalizedReading) ?? []).slice(0, MAX_AMALGAMATIONS_PER_READING);
    let radius = anchorRadius + RING_GAP;
    let placed = 0;
    while (placed < group.length) {
      // The chord between adjacent centers must fit a fully expanded word.
      const step = 2 * Math.asin(NODE_SPACING / (2 * radius));
      const capacity = Math.max(1, Math.floor(span / step));
      const count = Math.min(capacity, group.length - placed);
      for (let i = 0; i < count; i++) {
        const data = group[placed + i];
        const offset = (i - (count - 1) / 2) * step;
        const { x, y } = onOrbit(radius, angle + offset);
        nodes.push({ id: data.id, x, y, type: "amalgamation", data });
        connections.push({
          key: `reading-amalgamation-${normalizedReading}-${data.id}`,
          x1: anchor.x,
          y1: anchor.y,
          x2: x,
          y2: y,
          opacity: 0.16,
          width: 1.4,
        });
      }
      placed += count;
      radius += RING_GAP;
    }
  });
  return layout;
}

// A kanji can have many more examples on one side than the other. Fit the
// occupied rectangle so those examples can use the space on the opposite side.
export function fitReadingClusters(
  layout: ReturnType<typeof buildConstellationLayout>,
  width: number,
  height: number,
  scale: number,
  minZoom: number,
  defaultZoom: number
) {
  const { nodes, readingAnchors } = layout;
  if (!readingAnchors.length) return { zoom: defaultZoom, x: 0, y: 0 };

  const center = nodes[0];
  const points = [...nodes, ...readingAnchors];
  const xs = points.map(point => point.x - center.x);
  const ys = points.map(point => point.y - center.y);
  const padding = (NODE_SPACING / 2 + 4) * scale;
  const left = Math.min(...xs) - padding;
  const right = Math.max(...xs) + padding;
  const top = Math.min(...ys) - padding;
  const bottom = Math.max(...ys) + padding;
  const zoom = Math.max(
    minZoom,
    Math.min(defaultZoom, width / (right - left), height / (bottom - top))
  );

  return { zoom, x: -(left + right) * zoom / 2, y: -(top + bottom) * zoom / 2 };
}
