import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import type { AudioTrack, VideoPlayer, VideoTrack } from 'react-native-video';
import { useTrackSettings } from './useTrackSettings';
import type { CustomAudioTrack, CustomVideoTrack } from '../types';
import { dedupeLanguageTracks, dedupeVideoTracks } from './dedupe';
import { languageCode } from './language';
import { pickAudioTrack, pickVideoTrack } from './selection';

type ListedTrack = { id?: string; label?: string; language?: string; width?: number; height?: number };

/**
 * Whether the player can pick a quality. The browser's `videoTracks` (Safari only) are the file's
 * own tracks, with no heights, and selecting none of them, which react-native-video does for
 * automatic quality, turns the picture off: the browser picks the rendition itself.
 */
const selectsQuality = () => Platform.OS !== 'web';

const signature = (track: ListedTrack) => `${track.id}|${track.label}|${track.language}|${track.width}x${track.height}`;

/** Whether two lists hold the same tracks, so relisting them would change nothing. */
const isSameList = <T extends ListedTrack>(a: readonly T[], b: readonly T[]) =>
  a.length === b.length && a.every((track, i) => track === b[i] || signature(track) === signature(b[i]!));

/** The listed track that is `selected` within one source: itself, or the one with its id. */
const findListed = <T extends ListedTrack>(tracks: readonly T[], selected: ListedTrack | null) =>
  selected
    ? tracks.find((track) => track === selected || (track.id !== undefined && track.id === selected.id))
    : undefined;

/**
 * The player's audio track for a listed one: the same id, else the first in its language, else the
 * one with its label. A custom track picks the player's this way.
 *
 * @param {CustomAudioTrack} track - The listed track.
 * @param {AudioTrack[]} playerTracks - The player's tracks for the current source.
 * @returns {string | undefined} The id to select, or undefined if the player has no such track.
 * @internal
 */
export const resolveAudioTrackId = (track: CustomAudioTrack, playerTracks: AudioTrack[]): string | undefined => {
  const language = languageCode(track.language);
  return (
    playerTracks.find((candidate) => track.id !== undefined && candidate.id === track.id) ??
    playerTracks.find((candidate) => !!language && languageCode(candidate.language) === language) ??
    playerTracks.find((candidate) => !!track.label && candidate.label === track.label)
  )?.id;
};

/**
 * The player's rendition for a listed video track: itself, or for a custom track the rendition of
 * its height.
 *
 * @param {CustomVideoTrack} track - The listed track.
 * @param {VideoTrack[]} playerTracks - The player's renditions for the current source.
 * @returns {string | undefined} The id to select, or undefined for automatic quality.
 * @internal
 */
export const resolveVideoTrackId = (track: CustomVideoTrack, playerTracks: VideoTrack[]): string | undefined =>
  (
    playerTracks.find((candidate) => track.id !== undefined && candidate.id === track.id) ??
    playerTracks.find((candidate) => track.height !== undefined && candidate.height === track.height)
  )?.id;

interface SourceTracks {
  /** The player whose tracks are listed, so a selection never goes to the next source's player. */
  audioFor: VideoPlayer | null;
  videoFor: VideoPlayer | null;
  playerAudio: AudioTrack[];
  playerVideo: VideoTrack[];
  /** Whether this source's first pick is made: until then, the selection is the previous source's. */
  audioPicked: boolean;
  videoPicked: boolean;
  loaded: boolean;
  naturalHeight?: number;
}

const emptySource = (): SourceTracks => ({
  audioFor: null,
  videoFor: null,
  playerAudio: [],
  playerVideo: [],
  audioPicked: false,
  videoPicked: false,
  loaded: false,
});

/**
 * The audio and video side of a source, for `VideoSurface`. It lists the player's tracks (or the
 * app's own) as they arrive with `onAudioTrackChange`, `onVideoTrackChange` and `onLoad`, picks
 * one for each new source with the rules in `selection.ts` (the viewer's language and height carry
 * over, never an id), and passes the selection to the player.
 * @internal
 */
export const useMediaTracks = (
  player: VideoPlayer,
  {
    customAudioTracks,
    customVideoTracks,
  }: { customAudioTracks?: CustomAudioTrack[]; customVideoTracks?: CustomVideoTrack[] }
) => {
  const {
    audioTrack,
    audioTracks,
    videoTrack,
    videoTracks,
    setAudioTrack,
    setAvailableAudioTracks,
    setVideoTrack,
    dispatch,
  } = useTrackSettings();

  const source = useRef<SourceTracks>(emptySource());
  // What the settings hold, kept current between renders, since tracks can arrive twice before one
  const shown = useRef({ audioTracks, videoTracks, audioTrack, videoTrack });
  const custom = useRef({ audio: customAudioTracks, video: customVideoTracks });
  useEffect(() => {
    shown.current = { audioTracks, videoTracks, audioTrack, videoTrack };
    custom.current = { audio: customAudioTracks, video: customVideoTracks };
  });

  const listVideoTracks = (tracks: CustomVideoTrack[], isCustom: boolean) => {
    shown.current.videoTracks = tracks;
    dispatch({ type: 'SET_AVAILABLE_VIDEO_TRACKS', payload: tracks, custom: isCustom });
  };

  const listAudio = (playerTracks: AudioTrack[]) => {
    const state = source.current;
    state.playerAudio = playerTracks;
    const listed = custom.current.audio ?? dedupeLanguageTracks(playerTracks);
    const tracks = isSameList(listed, shown.current.audioTracks) ? shown.current.audioTracks : listed;
    if (tracks !== shown.current.audioTracks) {
      shown.current.audioTracks = tracks;
      setAvailableAudioTracks(tracks);
    }
    if (tracks.length === 0) return;
    state.audioFor = player;
    const selected = shown.current.audioTrack;
    const next = (state.audioPicked ? findListed(tracks, selected) : undefined) ?? pickAudioTrack(tracks, selected);
    state.audioPicked = true;
    if (next !== selected) {
      shown.current.audioTrack = next;
      setAudioTrack(next);
    }
  };

  const listVideo = (playerTracks: VideoTrack[]) => {
    const state = source.current;
    state.playerVideo = playerTracks;
    const isCustom = !!custom.current.video;
    if (!selectsQuality()) return;
    // A custom list starts at the video's own height, known once it loads
    if (isCustom && !state.loaded) return;
    const listed: CustomVideoTrack[] = custom.current.video ?? dedupeVideoTracks(playerTracks);
    const tracks = isSameList(listed, shown.current.videoTracks) ? shown.current.videoTracks : listed;
    if (tracks !== shown.current.videoTracks) listVideoTracks(tracks, isCustom);
    if (tracks.length === 0) return;
    state.videoFor = player;
    const selected = shown.current.videoTrack;
    const options = { custom: isCustom, naturalHeight: state.naturalHeight };
    const next = state.videoPicked
      ? selected && (findListed(tracks, selected) ?? pickVideoTrack(tracks, selected, options))
      : pickVideoTrack(tracks, selected, options);
    state.videoPicked = true;
    if (next !== selected) {
      shown.current.videoTrack = next;
      setVideoTrack(next);
    }
  };

  useEffect(() => {
    if (!audioTrack || source.current.audioFor !== player || !audioTracks.includes(audioTrack)) return;
    const id = resolveAudioTrackId(audioTrack, source.current.playerAudio);
    if (id === undefined || id === player.selectedAudioTrackId) return;
    player.selectAudioTrack(id);
  }, [player, audioTrack, audioTracks]);

  useEffect(() => {
    if (!selectsQuality()) return;
    if (source.current.videoFor !== player || (videoTrack && !videoTracks.includes(videoTrack))) return;
    const id = videoTrack ? resolveVideoTrackId(videoTrack, source.current.playerVideo) : undefined;
    if (id === player.selectedVideoTrackId) return;
    player.selectVideoTrack(id);
  }, [player, videoTrack, videoTracks]);

  return {
    /**
     * A new source: its tracks aren't known yet. The selections stay until they are, so the new
     * source can keep the viewer's language and height.
     */
    startSource: () => {
      source.current = emptySource();
      if (shown.current.audioTracks.length > 0) {
        shown.current.audioTracks = [];
        setAvailableAudioTracks([]);
      }
      listVideoTracks([], !!custom.current.video);
    },
    /** The player has loaded the source: list what it has, and a custom list, at the video's height. */
    onLoad: (naturalHeight: number) => {
      source.current.loaded = true;
      source.current.naturalHeight = naturalHeight;
      listAudio(player.getAvailableAudioTracks());
      listVideo(player.getAvailableVideoTracks());
    },
    onAudioTracks: listAudio,
    onVideoTracks: listVideo,
    /**
     * The platform's own controls (native fullscreen) handed back: the viewer may have picked
     * another audio track there, which the settings then show.
     */
    takeFromPlayer: () => {
      const state = source.current;
      if (state.audioFor !== player) return;
      const id = player.selectedAudioTrackId;
      const chosen = state.playerAudio.find((track) => track.id === id);
      if (!chosen) return;
      const language = languageCode(chosen.language);
      const tracks = shown.current.audioTracks;
      const listed =
        tracks.find((track) => resolveAudioTrackId(track, state.playerAudio) === id) ??
        tracks.find((track) => !!language && languageCode(track.language) === language);
      if (!listed || listed === shown.current.audioTrack) return;
      shown.current.audioTrack = listed;
      setAudioTrack(listed);
    },
  };
};
