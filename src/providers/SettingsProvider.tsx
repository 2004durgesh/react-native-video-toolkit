import React, { createContext, useReducer, useContext, useMemo, type Dispatch, type ReactNode, type FC } from 'react';
import type { AudioTrack, VideoTrack } from 'react-native-video';
import type { SubtitleTrack } from '../tracks/types';
import type { CustomAudioTrack, CustomVideoTrack } from '../types';

interface SettingsProviderState {
  /**
   * Whether the settings menu is visible.
   */
  isSettingsMenuVisible: boolean;
  /**
   * The selected video track.
   */
  videoTrack: CustomVideoTrack | VideoTrack | null;
  /**
   * The video tracks to choose from.
   */
  videoTracks: (CustomVideoTrack | VideoTrack)[];
  /**
   * Whether `videoTracks` is the app's own list (`customVideoTracks`), which brings its own "Auto"
   * entry if it wants one, rather than the player's.
   * @internal
   */
  isCustomVideoList: boolean;
  /**
   * The current audio track setting.
   */
  audioTrack: AudioTrack | CustomAudioTrack | null;
  /**
   * The list of available audio tracks.
   */
  audioTracks: (AudioTrack | CustomAudioTrack)[];
  /**
   * The current subtitle track setting.
   */
  textTrack: SubtitleTrack | null;
  /**
   * The list of available subtitle tracks.
   */
  textTracks: SubtitleTrack[];
}

type SettingsAction =
  | { type: 'SET_VIDEO_TRACK'; payload: CustomVideoTrack | VideoTrack | null }
  /** `custom` says whether the list is the app's own; left out, that stays as it was. */
  | { type: 'SET_AVAILABLE_VIDEO_TRACKS'; payload: (CustomVideoTrack | VideoTrack)[]; custom?: boolean }
  | { type: 'SET_AUDIO_TRACK'; payload: AudioTrack | CustomAudioTrack | null }
  | { type: 'SET_AVAILABLE_AUDIO_TRACKS'; payload: (AudioTrack | CustomAudioTrack)[] }
  | { type: 'SET_TEXT_TRACK'; payload: SubtitleTrack | null }
  | { type: 'SET_AVAILABLE_TEXT_TRACKS'; payload: SubtitleTrack[] }
  | { type: 'OPEN_SETTINGS_SHEET' }
  | { type: 'CLOSE_SETTINGS_SHEET' };

const initialSettingsState: SettingsProviderState = {
  isSettingsMenuVisible: false,
  videoTrack: null,
  videoTracks: [],
  isCustomVideoList: false,
  audioTrack: null,
  audioTracks: [],
  textTrack: null,
  textTracks: [],
};

/**
 * The same list: the same array, or both empty. Lists aren't compared by content, as a selected
 * track is found in its list by identity.
 */
const sameList = (a: readonly unknown[], b: readonly unknown[]) => a === b || (a.length === 0 && b.length === 0);

/** Every action returns the current state when it changes nothing, so no consumer re-renders. */
function settingsReducer(state: SettingsProviderState, action: SettingsAction): SettingsProviderState {
  const set = <K extends keyof SettingsProviderState>(
    key: K,
    value: SettingsProviderState[K]
  ): SettingsProviderState => (Object.is(state[key], value) ? state : { ...state, [key]: value });
  switch (action.type) {
    case 'SET_VIDEO_TRACK':
      return set('videoTrack', action.payload);
    case 'SET_AVAILABLE_VIDEO_TRACKS': {
      const isCustomVideoList = action.custom ?? state.isCustomVideoList;
      if (sameList(action.payload, state.videoTracks) && isCustomVideoList === state.isCustomVideoList) return state;
      return { ...state, videoTracks: action.payload, isCustomVideoList };
    }
    case 'SET_AUDIO_TRACK':
      return set('audioTrack', action.payload);
    case 'SET_AVAILABLE_AUDIO_TRACKS':
      return sameList(action.payload, state.audioTracks) ? state : { ...state, audioTracks: action.payload };
    case 'SET_TEXT_TRACK':
      return set('textTrack', action.payload);
    case 'SET_AVAILABLE_TEXT_TRACKS':
      return sameList(action.payload, state.textTracks) ? state : { ...state, textTracks: action.payload };
    case 'OPEN_SETTINGS_SHEET':
      return set('isSettingsMenuVisible', true);
    case 'CLOSE_SETTINGS_SHEET':
      return set('isSettingsMenuVisible', false);
    default:
      return state;
  }
}

/** @internal */
export const SettingsContext = createContext<
  | {
      state: SettingsProviderState;
      dispatch: Dispatch<SettingsAction>;
    }
  | undefined
>(undefined);

/** The settings without the menu's open state: the tracks, and what's selected. @internal */
export type TrackSettingsState = Omit<SettingsProviderState, 'isSettingsMenuVisible'>;

/**
 * The tracks part of the settings. Its value changes only as the tracks or the selections do, not as
 * the menu opens and closes, so the video's own track handling doesn't re-render then.
 * @internal
 */
export const TrackSettingsContext = createContext<
  { state: TrackSettingsState; dispatch: Dispatch<SettingsAction> } | undefined
>(undefined);

/** @internal */
export const useTrackSettingsContext = () => {
  const context = useContext(TrackSettingsContext);
  if (context === undefined) {
    throw new Error('This hook must be used within a VideoProvider');
  }
  return context;
};

/** @internal */
interface MenuOpenState {
  open: boolean;
  setOpen: (open: boolean) => void;
}

/**
 * The open state of the menu around a component: the nearest `Menu.Root`'s, which provides it. Inside
 * a menu, the settings-menu functions of `useSettings()` act on it, so the settings button
 * (`Menu.Trigger`) opens the menu it's in; elsewhere they act on the settings menu.
 * @internal
 */
export const MenuOpenStateContext = createContext<MenuOpenState | null>(null);

/**
 * Holds the player's audio, video and text tracks, and whether the settings menu is open.
 * Rendered by `VideoProvider`; you don't need to render it.
 */
export const SettingsProvider: FC<{
  children: ReactNode;
}> = ({ children }) => {
  const [state, dispatch] = useReducer(settingsReducer, initialSettingsState);
  // Memoized, so a VideoProvider render with no settings change doesn't re-render every consumer
  const value = useMemo(() => ({ state, dispatch }), [state]);
  const { videoTrack, videoTracks, isCustomVideoList, audioTrack, audioTracks, textTrack, textTracks } = state;
  const tracks = useMemo(
    () => ({
      state: { videoTrack, videoTracks, isCustomVideoList, audioTrack, audioTracks, textTrack, textTracks },
      dispatch,
    }),
    [videoTrack, videoTracks, isCustomVideoList, audioTrack, audioTracks, textTrack, textTracks]
  );

  return (
    <SettingsContext.Provider value={value}>
      <TrackSettingsContext.Provider value={tracks}>{children}</TrackSettingsContext.Provider>
    </SettingsContext.Provider>
  );
};

/**
 * Returns the nearest `VideoProvider`'s settings state, and `dispatch` to change it.
 */
export const useSettingsContext = () => {
  const context = useContext(SettingsContext);
  if (context === undefined) {
    throw new Error('This hook must be used within a VideoProvider');
  }
  return context;
};
