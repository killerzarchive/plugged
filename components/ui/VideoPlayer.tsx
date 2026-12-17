import { useVideoPlayer, VideoSource, VideoView } from "expo-video";
import React from "react";
import { StyleProp, ViewStyle } from "react-native";

export interface VideoPlayerProps {
  source: VideoSource;
  style?: StyleProp<ViewStyle>;
  contentFit?: "cover" | "contain" | "fill";
  shouldPlay?: boolean;
  isLooping?: boolean;
  isMuted?: boolean;
  nativeControls?: boolean;
}

/** expo-av's <Video> replacement — Expo Go on newer SDKs no longer bundles
 * the native module expo-av depends on, so every video in the app goes
 * through expo-video via this wrapper instead. */
export function VideoPlayer({
  source,
  style,
  contentFit = "cover",
  shouldPlay = true,
  isLooping = true,
  isMuted = true,
  nativeControls = false,
}: VideoPlayerProps) {
  const player = useVideoPlayer(source, (p) => {
    p.loop = isLooping;
    p.muted = isMuted;
    if (shouldPlay) p.play();
  });

  React.useEffect(() => {
    player.loop = isLooping;
  }, [isLooping, player]);

  React.useEffect(() => {
    player.muted = isMuted;
  }, [isMuted, player]);

  React.useEffect(() => {
    if (shouldPlay) player.play();
    else player.pause();
  }, [shouldPlay, player]);

  return (
    <VideoView
      player={player}
      style={style}
      contentFit={contentFit}
      nativeControls={nativeControls}
    />
  );
}
