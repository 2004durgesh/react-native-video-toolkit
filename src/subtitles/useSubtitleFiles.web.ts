/// <reference lib="dom" />
import { useEffect, useMemo, useState } from 'react';
import type { VideoPlayerSource } from '../types/video';
import { srtToVtt } from './srtToVtt';
import type { SubtitleFile } from '../tracks/types';

const isSrt = (file: SubtitleFile) => file.type === 'srt' || /\.srt([?#]|$)/i.test(file.uri);

/** Whether a file is on another site than the page (or the page's site isn't known). */
const isCrossOrigin = (uri: string) => {
  const origin = (globalThis as { location?: Location }).location?.origin;
  try {
    const url = new URL(uri, origin);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.origin !== origin;
  } catch {
    return false;
  }
};

/**
 * Whether the browser's `<track>` can't load a file as it is: it plays only WebVTT, and
 * react-native-video's `<video>` has no `crossorigin`, so the browser blocks a file from another
 * site, whatever headers its host sends.
 */
const needsLoading = (file: SubtitleFile) => isSrt(file) || isCrossOrigin(file.uri);

/** How long the video waits for its files: one that takes longer is left out. */
const LOAD_TIMEOUT_MS = 5000;

/**
 * Loads a file and keeps it as a WebVTT `blob:` URL, converted from SubRip if it's one, or `null` if
 * it can't be loaded in time.
 */
const loadAsVtt = async (uri: string, srt: boolean, signal: AbortSignal): Promise<string | null> => {
  try {
    const response = await fetch(uri, { signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text();
    return URL.createObjectURL(new Blob([srt ? srtToVtt(text) : text], { type: 'text/vtt' }));
  } catch (error) {
    // Stopped because the files changed or the player went: nothing to report
    if (__DEV__ && signal.reason !== 'replaced') {
      const hint = isCrossOrigin(uri) ? ' Its host must allow this site to fetch it (CORS).' : '';
      console.warn(`[react-native-video-toolkit] Subtitles: couldn't load ${uri}.${hint}`, error);
    }
    return null;
  }
};

/** A file to load, as one line of the effect's key: whether it's SubRip, then its URI. */
const entryOf = (file: SubtitleFile) => `${isSrt(file) ? 'srt' : 'vtt'} ${file.uri}`;

/**
 * The source as the browser's player gets it. Its `<track>` plays only WebVTT, and only from the
 * page's own site, so each SRT file in `externalSubtitles` (by `type`, or a `.srt` uri) and each file
 * from another site is fetched first (converted to WebVTT if it's SRT) and passed as a `blob:` URL.
 * A file from another site loads only if its host allows the page's site (CORS). Until the files are
 * in, the player waits, for 5 seconds at most; a file that fails to load in time is left out. The
 * downloads stop and the URLs are revoked when the files change and on unmount.
 *
 * @param {VideoPlayerSource} source - The source `VideoPlayer` was given.
 * @returns An object with the following properties:
 * - `source`: The source for the player.
 * - `ready`: Whether the player can be created with it.
 * @internal
 */
export const useSubtitleFiles = (source: VideoPlayerSource): { source: VideoPlayerSource; ready: boolean } => {
  const files = typeof source === 'object' ? (source.externalSubtitles ?? []) : [];
  const key = files.filter(needsLoading).map(entryOf).join('\n');
  const [converted, setConverted] = useState<{ key: string; urls: Map<string, string | null> } | null>(null);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const created: string[] = [];
    // Stops the downloads when the files change or the player unmounts, and any that hang
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort('timeout'), LOAD_TIMEOUT_MS);
    Promise.all(
      key.split('\n').map(async (entry) => {
        const [kind, ...rest] = entry.split(' ');
        const uri = rest.join(' ');
        const url = await loadAsVtt(uri, kind === 'srt', controller.signal);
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
      if (!needsLoading(file)) return [file];
      const url = converted.urls.get(file.uri);
      return url ? [{ ...file, uri: url, type: 'vtt' }] : [];
    });
    return { ...source, externalSubtitles };
  }, [source, key, ready, converted]);

  return { source: playerSource, ready };
};
