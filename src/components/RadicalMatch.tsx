import React from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { SvgXml } from "react-native-svg";
import type { RadicalMatchInfo } from "../../shared/radicalSearch";
import { pickBestImage, pickBestPng } from "../utils/radicalImage";
import { useRemoteSvg } from "../utils/radicalSvg";
import { getSubjectTypeColor } from "../utils/subjectColors";

function RadicalGlyph({ radical, size }: { radical: RadicalMatchInfo["radical"]; size: number }) {
  const { characters, character_images: images, image_url } = radical.data;
  const image = characters ? null : pickBestImage(images);
  const svg = useRemoteSvg(image?.type === "svg" ? image.url : null, "#ffffff");
  if (svg) return <SvgXml xml={svg} width={size} height={size} />;
  const png = image?.type === "png" ? image.url : pickBestPng(images)?.url ?? image_url;
  if (!characters && png) {
    return <Image source={{ uri: png.replace(/^@/, "") }} resizeMode="contain" style={{ width: size, height: size, tintColor: "#fff" }} />;
  }
  return (
    <Text allowFontScaling={false} style={[styles.glyph, { fontSize: size - 1 }]}>
      {characters || radical.data.meanings[0]?.meaning.charAt(0)}
    </Text>
  );
}

export function RadicalMatch({ match, compact, alignLeft }: {
  match?: RadicalMatchInfo;
  compact?: boolean;
  alignLeft?: boolean;
}) {
  if (!match) return null;
  return (
    <View
      accessible
      accessibilityLabel={match.label}
      pointerEvents="none"
      style={[
        styles.badge,
        { backgroundColor: getSubjectTypeColor("radical") },
        compact && styles.compact,
        alignLeft && { right: undefined, left: -4 },
      ]}
    >
      <RadicalGlyph key={match.radical.id} radical={match.radical} size={compact ? 13 : 16} />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: "absolute",
    top: -4,
    right: 0,
    width: 22,
    height: 22,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  compact: { width: 17, height: 17, right: -4, borderRadius: 4 },
  glyph: { color: "#fff", fontWeight: "600", includeFontPadding: false },
});
