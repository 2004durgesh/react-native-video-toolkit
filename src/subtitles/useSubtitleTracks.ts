import { useEffect, useRef, useState } from 'react';
import type { TextTrack, VideoPlayer } from 'react-native-video';
import { useTrackSettings } from '../tracks/useTrackSettings';
import { dedupeLanguageTracks } from '../tracks/dedupe';
import { languageCode } from '../tracks/language';
import { OFF_TEXT_TRACK, isOffTrack, pickTextTrack } from '../tracks/selection';
import type { SubtitleFile, SubtitleTrack } from '../tracks/types';
import type { VideoPlayerSource } from '../types/video';

/**
 * Where the source's subtitle files start in the list's indexes, clear of the player's other
 * tracks (0, 1...). Indexes set the list's order (Off, the player's tracks, the files) and go in
 * test IDs (`video-settings-subtitles-1000`).
 */
const FILE_TRACK_INDEX = 1000;

/** Whether react-native-video marked a track as one of the source's `externalSubtitles`. */
const isFileTrack = (track: TextTrack) => track.id.startsWith('external-');

/**
 * The toolkit's list entries for the player's text tracks. A track that is one of the source's
 * subtitle files gets the file's index, label and `uri`; the others are numbered from 0.
 *
 * A file is found for a track by its label, as react-native-video marks its files. iOS reports an
 * HLS source's files by their language's name in the device's language (`Arabic` for a file
 * labelled `العربية`, `Anglais` for `English` on a French device), so a track marked as a file
 * whose label matches none is matched by language, in order.
 */
const toSubtitleTracks = (tracks: TextTrack[], files: SubtitleFile[]): SubtitleTrack[] => {
  const fileOf = new Map<TextTrack, number>();
  const taken = new Set<number>();
  const claim = (track: TextTrack, matches: (file: SubtitleFile) => boolean) => {
    if (fileOf.has(track)) return;
    const file = files.findIndex((candidate, i) => !taken.has(i) && matches(candidate));
    if (file < 0) return;
    taken.add(file);
    fileOf.set(track, file);
  };
  const label = (text?: string) => text?.trim().toLowerCase() ?? '';
  // Android and iOS mark every file `external-`, so only those can be files there, or a stream's own
  // track labelled like a file would take it. The web player marks none: any track can be one.
  const marked = tracks.filter(isFileTrack);
  const candidates = marked.length > 0 ? marked : tracks;
  // The same label first, so a later track's own file isn't taken by an earlier track's looser match
  for (const track of candidates) claim(track, (file) => !!file.label && label(file.label) === label(track.label));
  for (const track of marked) {
    const code = languageCode(track.language);
    claim(track, (file) => !!code && languageCode(file.language) === code);
  }
  for (const track of candidates)
    claim(track, (file) => !!file.label && label(track.label).includes(label(file.label)));

  let next = 0;
  return tracks.map((track) => {
    const file = fileOf.get(track);
    if (file === undefined) return { ...track, index: next++, source: 'native' };
    const { label: fileLabel, uri } = files[file]!;
    return { ...track, label: fileLabel || track.label, index: FILE_TRACK_INDEX + file, source: 'file', uri };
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
      // The player's own tracks are deduped by language and label, but never a file: iOS labels an
      // HLS file by its language, the same as the stream's own track in that language
      ...toSubtitleTracks(
        [
          ...dedupeLanguageTracks(playerTracks.current.filter((track) => !isFileTrack(track))),
          ...playerTracks.current.filter(isFileTrack),
        ],
        current.files
      ),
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
    /**
     * The platform's own controls (native fullscreen) handed back: the viewer may have picked other
     * subtitles there, or none, which the settings then show.
     */
    takeFromPlayer: () => {
      if (loaded.current !== player) return;
      const current = latest.current;
      const chosen = player.selectedTrack;
      let next: SubtitleTrack | undefined;
      if (chosen) next = current.textTracks.find((track) => !isOffTrack(track) && track.id === chosen.id);
      else if (current.textTrack && !isOffTrack(current.textTrack)) next = OFF_TEXT_TRACK;
      if (!next || next === current.textTrack) return;
      // Already the player's selection: nothing to send back
      pushed.current = { player, id: chosen?.id ?? null };
      preference.current = next;
      current.textTrack = next;
      setTextTrack(next);
    },
  };
};
