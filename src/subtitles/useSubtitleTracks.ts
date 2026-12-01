import { useEffect, useRef, useState } from 'react';
import type { TextTrack, VideoPlayer } from 'react-native-video';
import { useTrackSettings } from '../tracks/useTrackSettings';
import { dedupeLanguageTracks } from '../tracks/dedupe';
import { OFF_TEXT_TRACK, isOffTrack, pickTextTrack } from '../tracks/selection';
import type { SubtitleFile, SubtitleTrack } from '../tracks/types';
import type { VideoPlayerSource } from '../types/video';

/**
 * Where the source's subtitle files start in the list's indexes, clear of the player's other
 * tracks (0, 1...). Indexes set the list's order (Off, the player's tracks, the files) and go in
 * test IDs (`video-settings-subtitles-1000`).
 */
const FILE_TRACK_INDEX = 1000;

/**
 * The toolkit's list entries for the player's text tracks. A track that is one of the source's
 * subtitle files, matched by label as react-native-video itself does, gets the file's index and
 * `uri`; the others are numbered from 0.
 */
const toSubtitleTracks = (tracks: TextTrack[], files: SubtitleFile[]): SubtitleTrack[] => {
  const taken = new Set<number>();
  let next = 0;
  return tracks.map((track) => {
    const label = track.label.toLowerCase();
    const file = files.findIndex(
      (candidate, i) => !taken.has(i) && !!candidate.label && label.includes(candidate.label.toLowerCase())
    );
    if (file < 0) return { ...track, index: next++, source: 'native' };
    taken.add(file);
    return { ...track, index: FILE_TRACK_INDEX + file, source: 'file', uri: files[file]!.uri };
  });
};

const isSameList = (a: readonly SubtitleTrack[], b: readonly SubtitleTrack[]) =>
  a.length === b.length &&
  a.every((track, i) => {
    const other = b[i]!;
    return (
      track.id === other.id &&
      track.index === other.index &&
      track.label === other.label &&
      track.language === other.language
    );
  });

/**
 * The subtitle side of a source, for `VideoSurface`. The player loads and draws every subtitle
 * track (the source's `externalSubtitles`, HLS renditions, tracks inside the file); this lists
 * them from `getAvailableTextTracks()` on load and on each `onTrackChange`, picks one for each new
 * source with the rules in `selection.ts`, and selects it with `selectTextTrack` (`null` is Off).
 * @internal
 */
export const useSubtitleTracks = (player: VideoPlayer, source: VideoPlayerSource) => {
  const { textTrack, textTracks, setAvailableTextTracks, setTextTrack } = useTrackSettings();
  // Selecting a track throws until the player has loaded its source. The state re-runs the
  // selection then; the ref is current before that render.
  const [loadedPlayer, setLoadedPlayer] = useState<VideoPlayer | null>(null);
  const loaded = useRef<VideoPlayer | null>(null);

  const files = typeof source === 'object' ? (source.externalSubtitles ?? []) : [];
  const latest = useRef({ files, textTracks, textTrack });
  // The viewer's last choice, which the next source's pick follows. A source without subtitles
  // shows none selected but keeps it.
  const preference = useRef<SubtitleTrack | null>(textTrack);
  const playerTracks = useRef<TextTrack[]>([]);
  const picked = useRef(false);
  const pushed = useRef<{ player: VideoPlayer; id: string | null } | null>(null);
  useEffect(() => {
    latest.current = { files, textTracks, textTrack };
    if (textTrack) preference.current = textTrack;
  });

  const list = () => {
    playerTracks.current = player.getAvailableTextTracks();
    const current = latest.current;
    const listed = [
      ...toSubtitleTracks(dedupeLanguageTracks(playerTracks.current), current.files),
      OFF_TEXT_TRACK,
    ].sort((a, b) => a.index - b.index);
    const shown = isSameList(listed, current.textTracks) ? current.textTracks : listed;
    if (shown !== current.textTracks) {
      current.textTracks = shown;
      setAvailableTextTracks(shown);
    }
    const known = shown.filter((track) => !isOffTrack(track));
    const selected = current.textTrack;
    let next: SubtitleTrack | null;
    if (known.length === 0) {
      next = preference.current && isOffTrack(preference.current) ? OFF_TEXT_TRACK : null;
    } else if (!picked.current) {
      next = pickTextTrack(known, preference.current);
      picked.current = true;
    } else {
      next =
        !selected || isOffTrack(selected)
          ? selected
          : (known.find((track) => track.id === selected.id) ?? pickTextTrack(known, selected));
    }
    if (next) preference.current = next;
    if (next !== selected) {
      current.textTrack = next;
      setTextTrack(next);
    }
  };

  useEffect(() => {
    if (loadedPlayer !== player) return;
    // Until this source's tracks are listed, the selection is the previous source's
    if (textTrack && !isOffTrack(textTrack) && !textTracks.includes(textTrack)) return;
    const target =
      textTrack && !isOffTrack(textTrack)
        ? (playerTracks.current.find((track) => track.id === textTrack.id) ?? null)
        : null;
    const id = target?.id ?? null;
    const last = pushed.current;
    if (last && last.player === player && last.id === id) return;
    pushed.current = { player, id };
    player.selectTextTrack(target);
  }, [player, loadedPlayer, textTrack, textTracks]);

  return {
    /**
     * A new source: the previous one's tracks no longer apply. The selection stays until the new
     * tracks are listed, so it can keep the viewer's language.
     */
    startSource: () => {
      playerTracks.current = [];
      picked.current = false;
      if (latest.current.textTracks.length > 0) {
        latest.current.textTracks = [];
        setAvailableTextTracks([]);
      }
    },
    /** The player has loaded the source and knows its tracks. */
    onLoad: () => {
      loaded.current = player;
      setLoadedPlayer(player);
      list();
    },
    /** The player's text track changed: its list may have too, such as HLS renditions arriving. */
    onTrackChange: () => {
      if (loaded.current === player) list();
    },
  };
};
