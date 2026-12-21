import { useVideoPlayer, VideoView } from "expo-video";
import React, { useEffect } from "react";
import { Image, StyleSheet, View, ViewStyle } from "react-native";

export interface ProofVideoProps {
  uri: string;
  /** Still frame shown until the video starts (and while it's paused off-screen). */
  poster?: string | null;
  /** Plays while true (on screen), pauses otherwise. */
  active: boolean;
  muted?: boolean;
  style?: ViewStyle;
}

/**
 * A looping proof video that fills its parent. It plays only while `active`,
 * so a scrolling feed never runs more than one video at a time.
 *
 * @example <ProofVideo uri={post.media} poster={post.poster} active={isOnScreen} muted />
 */
export function ProofVideo({ uri, poster, active, muted = true, style }: ProofVideoProps) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = true;
  });

  // The player is a native object: expo-video's documented way to mute it is
  // assigning `muted`, which the React compiler rule can't tell from state.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability
    player.muted = muted;
  }, [player, muted]);

  useEffect(() => {
    if (active) player.play();
    else player.pause();
  }, [player, active]);

  return (
    <View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      {poster ? <Image source={{ uri: poster }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />
    </View>
  );
}
