import { createContext, useContext } from 'react';
import type { VideoPlayer, VideoViewRef } from 'react-native-video';
import { enterPlatformFullscreen, exitPlatformFullscreen } from '../fullscreen/platform';
import { restoreAfterFullscreen, rotateForFullscreen } from '../fullscreen/orientation';
import type { ProgressStore } from './ProgressStore';
import type { ControlsController } from './ControlsController';

interface CommandState {
  isPlaying: boolean;
  muted: boolean;
  duration: number;
  fullscreen: boolean;
  player: VideoPlayer | null;
  config: {
    enableScreenRotation: boolean;
    fullscreenMode: 'toolkit' | 'native';
    onEnterFullscreen?: () => void;
    onExitFullscreen?: () => void;
  };
}

type CommandAction =
  | { type: 'SET_PLAYING'; payload: boolean }
  | { type: 'SET_VOLUME'; payload: number }
  | { type: 'SET_MUTED'; payload: boolean }
  | { type: 'SET_PLAYBACK_RATE'; payload: number }
  | { type: 'SET_FULLSCREEN'; payload: boolean };

/** @internal */
interface PlayerCommandsOptions {
  getState: () => CommandState;
  dispatch: (action: CommandAction) => void;
  progress: ProgressStore;
  controls: ControlsController;
}

/** The parts of the video view's handle the commands use. @internal */
export type PlayerView = Pick<
  VideoViewRef,
  'enterPictureInPicture' | 'exitPictureInPicture' | 'enterFullscreen' | 'exitFullscreen'
>;

/**
 * Creates a provider's player commands: everything that acts on playback. Hooks, gestures, the TV
 * remote and the fullscreen exits all go through these, so each action has one implementation.
 * Playing, the volume and the rate go to the store, which `VideoSurface` mirrors into the player;
 * a seek goes to the player. Showing the controls is part of a command where the viewer expects
 * them (mute, fullscreen); the controls controller already shows them when playback starts or stops.
 * @internal
 */
export const createPlayerCommands = ({ getState, dispatch, progress, controls }: PlayerCommandsOptions) => {
  let view: PlayerView | null = null;

  /** Calls the video view, which throws before its native view exists or after it unmounts. */
  const onView = (call: (current: PlayerView) => void) => {
    if (!view) return;
    try {
      call(view);
    } catch (error) {
      if (__DEV__) console.warn('[react-native-video-toolkit] The video view could not do that:', error);
    }
  };

  /** An unknown duration (0) doesn't clamp, or every early seek would go to 0. */
  const clampTime = (time: number) => {
    const { duration } = getState();
    return Math.max(0, duration > 0 ? Math.min(time, duration) : time);
  };

  /** Seeks the video and publishes the position. Returns whether there was a video to seek. */
  const seek = (time: number): boolean => {
    const { player } = getState();
    if (!player) return false;
    const target = clampTime(time);
    player.seekTo(target);
    progress.update({ currentTime: target });
    return true;
  };

  const setPlaying = (playing: boolean) => dispatch({ type: 'SET_PLAYING', payload: playing });
  const setMuted = (muted: boolean) => dispatch({ type: 'SET_MUTED', payload: muted });

  const isNative = () => getState().config.fullscreenMode === 'native';

  // In native fullscreen the view reports the change (`syncNativeFullscreen`), so these only ask it
  const enterFullscreen = async () => {
    const state = getState();
    if (state.fullscreen) return;
    if (isNative()) return onView((current) => current.enterFullscreen());
    dispatch({ type: 'SET_FULLSCREEN', payload: true });
    controls.show();
    if (state.config.enableScreenRotation) rotateForFullscreen();
    enterPlatformFullscreen(state.player);
    state.config.onEnterFullscreen?.();
  };

  const exitFullscreen = async () => {
    const state = getState();
    if (!state.fullscreen) return;
    if (isNative()) return onView((current) => current.exitFullscreen());
    dispatch({ type: 'SET_FULLSCREEN', payload: false });
    if (state.config.enableScreenRotation) restoreAfterFullscreen();
    exitPlatformFullscreen();
    state.config.onExitFullscreen?.();
    controls.show();
  };

  /**
   * The video view entered or left its native fullscreen, by a command or by the viewer (Back, a
   * swipe, Esc): the one place that updates the store for it. Only `VideoSurface` calls this.
   */
  const syncNativeFullscreen = (fullscreen: boolean) => {
    const { fullscreen: current, config } = getState();
    if (current === fullscreen) return;
    dispatch({ type: 'SET_FULLSCREEN', payload: fullscreen });
    if (fullscreen) config.onEnterFullscreen?.();
    else config.onExitFullscreen?.();
    controls.show();
  };

  return {
    clampTime,
    seek,
    /** Seeks by `seconds` from the published position, so quick repeats add up. */
    seekBy: (seconds: number) => seek(progress.getSnapshot().currentTime + seconds),
    setPlaying,
    togglePlay: () => setPlaying(!getState().isPlaying),
    setVolume: (volume: number) => dispatch({ type: 'SET_VOLUME', payload: volume }),
    setMuted,
    toggleMute: () => {
      setMuted(!getState().muted);
      controls.show();
    },
    setRate: (rate: number) => dispatch({ type: 'SET_PLAYBACK_RATE', payload: rate }),
    enterFullscreen,
    exitFullscreen,
    toggleFullscreen: () => (getState().fullscreen ? exitFullscreen() : enterFullscreen()),
    /**
     * The video view entered or left its native fullscreen, by a command or by the viewer (Back, a
     * swipe, Esc). Only `VideoSurface` calls this, with `fullscreenMode: 'native'`.
     */
    syncNativeFullscreen,
    /** Asks for picture-in-picture; the view's `onPictureInPictureChange` reports when it starts. */
    enterPictureInPicture: () => onView((current) => current.enterPictureInPicture()),
    exitPictureInPicture: () => onView((current) => current.exitPictureInPicture()),
    /** The video view of the player driving the store, for picture-in-picture and native fullscreen. Only `VideoSurface` calls this. */
    attachView: (next: PlayerView) => {
      view = next;
    },
    /** A video view went away: forgotten if it's the attached one, not another player's. */
    detachView: (gone: PlayerView) => {
      if (view === gone) view = null;
    },
  };
};

/** @internal */
export type PlayerCommands = ReturnType<typeof createPlayerCommands>;

/** @internal */
export const PlayerCommandsContext = createContext<PlayerCommands | undefined>(undefined);

/** @internal */
export const usePlayerCommands = (): PlayerCommands => {
  const commands = useContext(PlayerCommandsContext);
  if (commands === undefined) throw new Error('This hook must be used within a VideoProvider');
  return commands;
};
