import React, { useState, type ReactNode } from "react";
import { Image, type ImageProps } from "react-native";
import { migrateImmersionKitMediaUrl, retryImmersionKitMediaUrl } from "../../shared/immersion-kit-media";

type SceneImageProps = Pick<ImageProps, "style" | "resizeMode" | "accessibilityLabel"> & {
  uri: string;
  fallback?: ReactNode;
};

export function ImmersionKitSceneImage(props: SceneImageProps) {
  const uri = migrateImmersionKitMediaUrl(props.uri) ?? props.uri;
  return <SceneImage key={uri} {...props} uri={uri} />;
}

function SceneImage({ uri, fallback, ...props }: SceneImageProps) {
  const [source, setSource] = useState<string | null>(uri);
  if (!source) return fallback ?? null;

  return (
    <Image
      {...props}
      key={source}
      source={{ uri: source }}
      onError={() => {
        const retry = source === uri ? retryImmersionKitMediaUrl(uri) : null;
        const next = retry === source ? null : retry;
        setSource((current) => current === source ? next : current);
      }}
    />
  );
}
