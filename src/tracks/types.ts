import type { TextTrack, VideoConfig } from 'react-native-video';

/** The parts of an audio or text track that say what language it's in. @internal */
export interface LanguageTrack {
  language?: string;
  label?: string;
  /** The player's own pick, such as an HLS rendition marked `DEFAULT=YES`. */
  selected?: boolean;
}

/**
 * A subtitle track in the toolkit's list (`useSettings().textTracks`): one of the player's text
 * tracks, or the "Off" entry.
 */
export interface SubtitleTrack extends TextTrack {
  /**
   * The track's place in the list, which also goes in its test ID (`video-settings-subtitles-1000`):
   * the source's subtitle files from 1000 in their order, the player's other tracks (HLS
   * renditions, tracks inside the file) from 0, and -1 for "Off".
   */
  index: number;
  /**
   * `'file'`: a subtitle file from the source's `externalSubtitles`. `'native'` (or unset): any
   * other track of the player, such as an HLS rendition or a track inside an MP4.
   */
  source?: 'native' | 'file';
  /** The subtitle file, for a `'file'` track. */
  uri?: string;
}

/**
 * An entry of the source's `externalSubtitles`: a subtitle file the player loads with the stream's
 * `headers`. iOS loads only WebVTT files.
 */
export type SubtitleFile = NonNullable<VideoConfig['externalSubtitles']>[number];
