/** Use the shorter edge so rotating an unfolded device keeps the same type size. */
export function bunproStudyScales(availableWidth: number, height: number) {
  const shortEdge = Math.min(availableWidth, height);
  const promptScale = Math.max(1, Math.min(1.4, shortEdge / 540));
  return { promptScale, bodyScale: Math.min(1.2, promptScale) };
}

export function scaleBunproText<T extends { fontSize: number; lineHeight?: number }>(
  style: T,
  scale: number,
) {
  if (scale === 1) return style;
  return {
    ...style,
    fontSize: Math.round(style.fontSize * scale),
    ...(style.lineHeight && { lineHeight: Math.round(style.lineHeight * scale) }),
  };
}
