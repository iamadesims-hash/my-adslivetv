/// <reference types="vite/client" />
import React from 'react';
import '@videojs/react/video/skin.css';
import { VideoPlayer, VideoSkin } from '@videojs/react/video';
import { MuxVideo } from '@videojs/react/media/mux-video';
import { MuxData } from '@videojs/react/extensions/mux-data';

const DEFAULT_PLAYBACK_ID =
  import.meta.env.VITE_MUX_PLAYBACK_ID || 'a4nOgmxGWg6gULfcBbAa00gXyfcwPnAFldF8RdsNyk8M';
const MUX_DATA_ENV_KEY =
  import.meta.env.VITE_MUX_DATA_ENV_KEY || '2n2i0u7j8vb5hma5qnesdjo1a';

interface MuxVideoPlayerProps {
  src?: string;
  playbackId?: string;
  title?: string;
}

function extractPlaybackId(src?: string, playbackId?: string): string {
  if (playbackId && playbackId.trim()) return playbackId.trim();
  if (src) {
    const match = src.match(/stream\.mux\.com\/([^.?/]+)/);
    if (match?.[1]) return match[1];
  }
  return DEFAULT_PLAYBACK_ID;
}

export function MuxVideoPlayer({
  src,
  playbackId,
  title = 'AdSLiveTV Live Broadcast',
}: MuxVideoPlayerProps) {
  const resolvedPlaybackId = extractPlaybackId(src, playbackId);

  return (
    <VideoPlayer>
      <VideoSkin
        style={
          {
            width: '100%',
            aspectRatio: '16 / 9',
            '--media-accent-color': '#3b82f6',
          } as React.CSSProperties
        }
      >
        <MuxVideo
          source={{ playbackId: resolvedPlaybackId }}
          playsInline
          crossOrigin="anonymous"
        />
        <MuxData envKey={MUX_DATA_ENV_KEY} metadata={{ videoTitle: title }} />
      </VideoSkin>
    </VideoPlayer>
  );
}
