import { useMemo } from 'react';
import type { AudioTrack, VideoTrack } from 'react-native-video';
import { useTrackSettingsContext } from '../providers/SettingsProvider';
import type { CustomAudioTrack, CustomVideoTrack } from '../types';
import type { SubtitleTrack } from './types';

/**
 * `useSettings()`'s tracks and setters without the menu's open state, for the video's own track
 * handling: it then re-renders as the tracks change, not as the settings menu opens and closes.
 *
 * @returns The tracks, the selections and their setters.
 * @internal
 */
export const useTrackSettings = () => {
  const { state, dispatch } = useTrackSettingsContext();
  const setters = useMemo(
    () => ({
      setVideoTrack: (track: CustomVideoTrack | VideoTrack | null) =>
        dispatch({ type: 'SET_VIDEO_TRACK', payload: track }),
      setAudioTrack: (track: AudioTrack | CustomAudioTrack | null) =>
        dispatch({ type: 'SET_AUDIO_TRACK', payload: track }),
      setAvailableAudioTracks: (tracks: (AudioTrack | CustomAudioTrack)[]) =>
        dispatch({ type: 'SET_AVAILABLE_AUDIO_TRACKS', payload: tracks }),
      setTextTrack: (track: SubtitleTrack | null) => dispatch({ type: 'SET_TEXT_TRACK', payload: track }),
      setAvailableTextTracks: (tracks: SubtitleTrack[]) =>
        dispatch({ type: 'SET_AVAILABLE_TEXT_TRACKS', payload: tracks }),
    }),
    [dispatch]
  );
  return { ...state, ...setters, dispatch };
};
