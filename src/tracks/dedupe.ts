import type { AudioTrack, TextTrack, VideoTrack } from 'react-native-video';

/**
 * Deduplicates video tracks:
 * - Groups by width and height.
 * - Keeps the highest bitrate in each group.
 *
 * @param {VideoTrack[]} [tracks] - The player's video tracks, best first.
 * @returns {VideoTrack[]} One track per resolution, in the same order.
 */
export function dedupeVideoTracks<T extends Pick<VideoTrack, 'width' | 'height' | 'bitrate'>>(tracks?: T[]): T[] {
  const map = new Map<string, T>();

  for (const track of tracks ?? []) {
    const signature = `${track.width}|${track.height}`;
    const existing = map.get(signature);

    if (!existing || (track.bitrate ?? 0) > (existing.bitrate ?? 0)) {
      map.set(signature, track);
    }
  }

  return Array.from(map.values());
}

/**
 * Deduplicates audio and text tracks: keeps the first track for each language and label. Tracks
 * without a language stay, as subtitle files and untagged audio often have none.
 *
 * @param {(AudioTrack | TextTrack)[]} [tracks] - The player's tracks.
 * @returns {(AudioTrack | TextTrack)[]} The tracks without repeats, in the same order.
 */
export function dedupeLanguageTracks<T extends Pick<AudioTrack | TextTrack, 'language' | 'label'>>(tracks?: T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];

  for (const track of tracks ?? []) {
    const signature = `${track.language ?? ''}|${track.label ?? ''}`;
    if (!seen.has(signature)) {
      seen.add(signature);
      result.push(track);
    }
  }

  return result;
}
