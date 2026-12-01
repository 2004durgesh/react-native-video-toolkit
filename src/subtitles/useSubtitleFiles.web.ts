/// <reference lib="dom" />
import { useEffect, useMemo, useState } from 'react';
import type { VideoPlayerSource } from '../types/video';
import { srtToVtt } from './srtToVtt';
import type { SubtitleFile } from '../tracks/types';

const isSrt = (file: SubtitleFile) => file.type === 'srt' || /\.srt([?#]|$)/i.test(file.uri);

/** How long the video waits for its SRT files: one that takes longer is left out. */
const LOAD_TIMEOUT_MS = 5000;

/**
 * Loads a SubRip file and keeps it as a WebVTT `blob:` URL, or `null` if it can't be loaded in time.
 */
const loadAsVtt = async (uri: string, signal: AbortSignal): Promise<string | null> => {
  try {
    const response = await fetch(uri, { signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return URL.createObjectURL(new Blob([srtToVtt(await response.text())], { type: 'text/vtt' }));
  } catch (error) {
    // Stopped because the files changed or the player went: nothing to report
    if (__DEV__ && signal.reason !== 'replaced') {
      console.warn(`[react-native-video-toolkit] Subtitles: couldn't load ${uri}:`, error);
    }
    return null;
  }
};

/**
 * The source as the browser's player gets it. Its `<track>` plays only WebVTT, so each SRT file in
 * `externalSubtitles` (by `type`, or a `.srt` uri) is fetched and converted first, and passed as a
 * `blob:` URL. Until then the player waits, for 5 seconds at most; a file that fails to load in time
 * is left out. The downloads stop and the URLs are revoked when the files change and on unmount.
 *
 * @param {VideoPlayerSource} source - The source `VideoPlayer` was given.
 * @returns An object with the following properties:
 * - `source`: The source for the player.
 * - `ready`: Whether the player can be created with it.
 * @internal
 */
export const useSubtitleFiles = (source: VideoPlayerSource): { source: VideoPlayerSource; ready: boolean } => {
  const files = typeof source === 'object' ? (source.externalSubtitles ?? []) : [];
  const key = files
    .filter(isSrt)
    .map((file) => file.uri)
    .join('\n');
  const [converted, setConverted] = useState<{ key: string; urls: Map<string, string | null> } | null>(null);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const created: string[] = [];
    // Stops the downloads when the files change or the player unmounts, and any that hang
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort('timeout'), LOAD_TIMEOUT_MS);
    Promise.all(
      key.split('\n').map(async (uri) => {
        const url = await loadAsVtt(uri, controller.signal);
        if (url && cancelled) URL.revokeObjectURL(url);
        else if (url) created.push(url);
        return [uri, url] as const;
      })
    ).then((entries) => {
      clearTimeout(timeout);
      if (!cancelled) setConverted({ key, urls: new Map(entries) });
    });
    return () => {
      cancelled = true;
      clearTimeout(timeout);
      controller.abort('replaced');
      created.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [key]);

  const ready = !key || converted?.key === key;
  const playerSource = useMemo<VideoPlayerSource>(() => {
    if (!key || !ready || typeof source !== 'object' || !converted) return source;
    const externalSubtitles = (source.externalSubtitles ?? []).flatMap((file): SubtitleFile[] => {
      if (!isSrt(file)) return [file];
      const url = converted.urls.get(file.uri);
      return url ? [{ ...file, uri: url, type: 'vtt' }] : [];
    });
    return { ...source, externalSubtitles };
  }, [source, key, ready, converted]);

  return { source: playerSource, ready };
};
