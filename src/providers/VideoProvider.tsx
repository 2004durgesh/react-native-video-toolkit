import React, { createContext, useContext, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import type {
  VideoPlayerConfig,
  VideoState,
  ThemeOverrides,
  VideoComponents,
  ResolvedConfig,
  ResolvedTheme,
} from '../types';
import { defaultTheme } from '../themes';
import { type LayoutRectangle, type ScaledSize, Dimensions } from 'react-native';
import { SettingsProvider } from './SettingsProvider';
import { ComponentsProvider } from './ComponentsProvider';
import { createProgressStore, ProgressStoreContext } from './ProgressStore';
import { ControlsControllerContext, createControlsController } from './ControlsController';
import { PlayerCommandsContext, createPlayerCommands } from './PlayerCommands';
import { PortalHost } from '@rn-primitives/portal';
import type { VideoPlayer } from 'react-native-video';
import { isPlainObject, keepUnchanged } from '../utils/sameData';

const defaultConfig: ResolvedConfig = {
  autoHideControls: true,
  autoHideDelay: 5000,
  autoPlay: true,
  backExitsFullscreen: true,
  enableDoubleTapGestures: true,
  enablePanGestures: true,
  enableFullscreen: true,
  enablePictureInPicture: false,
  enableScreenRotation: true,
  fullscreenMode: 'toolkit',
  playbackRates: [0.5, 1, 1.25, 1.5, 2],
  progressUpdateInterval: 250,
};

/** @internal */
interface VideoProviderState extends VideoState {
  /**
   * The configuration for the video player, with the defaults filled in.
   */
  config: ResolvedConfig;
  /**
   * The theme for the video player, with the defaults filled in.
   */
  theme: ResolvedTheme;
  /**
   * The react-native-video player of the mounted `VideoPlayer`, or `null` before it mounts. A new
   * source gets a new player.
   */
  player: VideoPlayer | null;
  /**
   * The players of every mounted `VideoPlayer`, the one driving the store last. One unmounting gives
   * the store back to the one mounted before it.
   */
  mountedPlayers: readonly VideoPlayer[];
  /**
   * Whether the controls are visible.
   */
  controlsVisible: boolean;
  /**
   * The layout of the video component.
   */
  videoLayout: LayoutRectangle;
  /**
   * The window's size, kept up to date as it changes (on rotation, for example).
   */
  dimensions: { width: number; height: number };
  /**
   * The portal host the settings sheet opens in: the provider's `portalHost` prop, or else the name
   * of the host the provider renders itself.
   */
  portalHostName: string;
}

/** @internal */
type Action =
  | { type: 'INITIALIZE'; payload: { theme?: ThemeOverrides; config?: Partial<VideoPlayerConfig> } }
  /** A `VideoPlayer` mounted, or got a new player for a new source (`replaces`): it drives the store. */
  | { type: 'SET_PLAYER'; payload: VideoPlayer; replaces?: VideoPlayer | null }
  /** A `VideoPlayer` unmounted: the one mounted before it, if any, drives the store again. */
  | { type: 'CLEAR_PLAYER'; payload: VideoPlayer }
  | { type: 'SET_CONTROLS_VISIBLE'; payload: boolean }
  | { type: 'SET_VOLUME'; payload: number }
  | { type: 'SET_MUTED'; payload: boolean }
  | { type: 'SET_FULLSCREEN'; payload: boolean }
  | { type: 'SET_PICTURE_IN_PICTURE'; payload: boolean }
  | { type: 'SET_PLAYING'; payload: boolean }
  | { type: 'SET_ENDED'; payload: boolean }
  | { type: 'SET_DURATION'; payload: number }
  | { type: 'SET_BUFFERING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'SET_VIDEO_LAYOUT'; payload: LayoutRectangle }
  /** A new source starts: not ended, no duration or error yet. */
  | { type: 'START_SOURCE' }
  /** The source loaded, with its duration (0 while unknown). */
  | { type: 'LOADED'; payload: { duration: number } }
  | { type: 'SET_DIMENSIONS'; payload: { width: number; height: number } }
  | { type: 'SET_PLAYBACK_RATE'; payload: number }
  | { type: 'SET_PORTAL_HOST_NAME'; payload: string };

const initialState: Omit<VideoProviderState, 'dimensions' | 'portalHostName'> = {
  isPlaying: false,
  ended: false,
  duration: 0,
  buffering: false,
  muted: false,
  volume: 1,
  playbackRate: 1,
  fullscreen: false,
  pictureInPicture: false,
  error: null,
  config: defaultConfig,
  theme: defaultTheme,
  player: null,
  mountedPlayers: [],
  controlsVisible: true,
  videoLayout: { x: 0, y: 0, width: 0, height: 0 },
};

/**
 * `value` over `defaults`. Each nested group of the defaults (`colors`, `subtitles`...) merges one
 * level down, so a partial group keeps the rest of its defaults. An `undefined` value
 * (`config={{ autoHideDelay: props.delay }}` without a delay) keeps the default.
 */
function withDefaults<T extends object>(defaults: T, value: object | undefined): T {
  const merged: Record<string, unknown> = { ...(defaults as Record<string, unknown>) };
  for (const [key, next] of Object.entries(value ?? {})) {
    if (next === undefined) continue;
    const fallback = merged[key];
    merged[key] = isPlainObject(fallback) && isPlainObject(next) ? withDefaults(fallback, next) : next;
  }
  return merged as T;
}

const isSameRect = (a: LayoutRectangle, b: LayoutRectangle) =>
  a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

/**
 * Every action returns the current state when it changes nothing. Each new state re-renders every
 * `useVideo()` consumer, so a repeated value must not produce one.
 * @internal
 */
function videoReducer(state: VideoProviderState, action: Action): VideoProviderState {
  const set = <K extends keyof VideoProviderState>(key: K, value: VideoProviderState[K]): VideoProviderState =>
    Object.is(state[key], value) ? state : { ...state, [key]: value };
  // Several fields in one new state, so subscribers hear of the change once
  const merge = (values: Partial<VideoProviderState>): VideoProviderState =>
    (Object.keys(values) as (keyof VideoProviderState)[]).every((key) => Object.is(state[key], values[key]))
      ? state
      : { ...state, ...values };

  switch (action.type) {
    case 'INITIALIZE': {
      const theme = keepUnchanged(state.theme, withDefaults(defaultTheme, action.payload.theme));
      const config = keepUnchanged(state.config, withDefaults(defaultConfig, action.payload.config));
      if (theme === state.theme && config === state.config) return state;
      return { ...state, theme, config };
    }
    case 'SET_CONTROLS_VISIBLE':
      return set('controlsVisible', action.payload);
    case 'SET_PLAYER': {
      const { payload, replaces } = action;
      const mountedPlayers = [
        ...state.mountedPlayers.filter((mounted) => mounted !== payload && mounted !== replaces),
        payload,
      ];
      const same =
        state.player === payload &&
        mountedPlayers.length === state.mountedPlayers.length &&
        mountedPlayers.every((mounted, i) => mounted === state.mountedPlayers[i]);
      if (same) return state;
      // A new source keeps playing; a `VideoPlayer` mounting over another starts as `autoPlay` says
      if (replaces) return { ...state, player: payload, mountedPlayers };
      return { ...state, player: payload, mountedPlayers, isPlaying: state.config.autoPlay, buffering: false };
    }
    case 'CLEAR_PLAYER': {
      if (!state.mountedPlayers.includes(action.payload)) return state;
      const mountedPlayers = state.mountedPlayers.filter((mounted) => mounted !== action.payload);
      const player = mountedPlayers[mountedPlayers.length - 1] ?? null;
      // The last one gone: the next player under this provider starts as `autoPlay` says, not as
      // this one was left
      if (!player) {
        return { ...state, player, mountedPlayers, isPlaying: state.config.autoPlay, buffering: false };
      }
      return { ...state, player, mountedPlayers };
    }
    case 'SET_PLAYING':
      if (action.payload && state.ended) return { ...state, isPlaying: true, ended: false };
      return set('isPlaying', action.payload);
    case 'SET_ENDED':
      return set('ended', action.payload);
    case 'SET_DURATION':
      return set('duration', action.payload);
    case 'SET_BUFFERING':
      return set('buffering', action.payload);
    case 'SET_ERROR':
      return set('error', action.payload);
    case 'SET_VOLUME':
      return set('volume', Math.max(0, Math.min(1, action.payload)));
    case 'SET_MUTED':
      return set('muted', action.payload);
    case 'SET_FULLSCREEN':
      return set('fullscreen', action.payload);
    case 'SET_PICTURE_IN_PICTURE':
      return set('pictureInPicture', action.payload);
    case 'SET_VIDEO_LAYOUT':
      return isSameRect(state.videoLayout, action.payload) ? state : { ...state, videoLayout: action.payload };
    case 'START_SOURCE':
      return merge({ ended: false, duration: 0, error: null });
    case 'LOADED':
      // Playing state outlives a source: the previous one ending pauses it, so a new source would start paused
      return merge({ duration: action.payload.duration, buffering: false, ended: false });
    case 'SET_DIMENSIONS':
      return state.dimensions.width === action.payload.width && state.dimensions.height === action.payload.height
        ? state
        : { ...state, dimensions: action.payload };
    case 'SET_PLAYBACK_RATE':
      return set('playbackRate', action.payload);
    case 'SET_PORTAL_HOST_NAME':
      return set('portalHostName', action.payload);

    default:
      return state;
  }
}

/**
 * Holds a provider's player state outside React. Components subscribe to the part they use
 * (`useVideoSelector`), so a change re-renders only the components whose part changed;
 * `useVideo()` subscribes to all of it.
 * @internal
 */
export interface VideoStore {
  getState: () => VideoProviderState;
  dispatch: React.Dispatch<Action>;
  subscribe: (listener: () => void) => () => void;
}

function createVideoStore(initial: VideoProviderState): VideoStore {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    dispatch: (action) => {
      const next = videoReducer(state, action);
      if (next === state) return;
      state = next;
      // A copy, since a listener can dispatch again, and components subscribe and unsubscribe as they render
      for (const listener of [...listeners]) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/**
 * The provider's store. Its value never changes, so providing it re-renders nothing.
 * @internal
 */
export const VideoStoreContext = createContext<VideoStore | undefined>(undefined);

/**
 * Holds one player's state, config and theme. Players, layouts and hooks below it read from it, so
 * every `VideoPlayer` needs one above it; one at the app root can serve every screen.
 */
export const VideoProvider: React.FC<{
  children: React.ReactNode;
  /**
   * Options for the player. Anything left out keeps its default, and changes apply while the player
   * runs.
   */
  config?: Partial<VideoPlayerConfig>;
  /**
   * Colors and sizes for the player's controls and subtitles, over `defaultTheme`. Anything left out
   * keeps its default, and changes apply while the player runs.
   */
  theme?: ThemeOverrides;
  /**
   * Replacements for the components the toolkit renders internally (the menu `Sheet`, the
   * `Slider`, the buffering `Spinner` and the buttons' `PressFeedback`). Anything left out uses the
   * toolkit's default.
   */
  components?: Partial<VideoComponents>;
  /**
   * Name of a `VideoPortalHost` you render yourself, usually at the app root above your navigator.
   * The settings sheet then opens there, so it can cover tab bars and headers. When left out, the
   * provider renders its own host after its children.
   */
  portalHost?: string;
}> = ({ children, config, theme, components, portalHost }) => {
  const [portalId] = React.useState(() => `video-portal-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`);
  const portalHostName = portalHost ?? portalId;
  // The first render already has the consumer's config and theme, so it doesn't render with the
  // defaults first. That includes `autoPlay: false`, which would otherwise start playing.
  const [store] = React.useState(() => {
    const { width, height } = Dimensions.get('window');
    const initialized = videoReducer(
      { ...initialState, config: defaultConfig, dimensions: { width, height }, portalHostName },
      { type: 'INITIALIZE', payload: { config, theme } }
    );
    return createVideoStore({ ...initialized, isPlaying: initialized.config.autoPlay });
  });

  // Later prop changes, applied before paint. The reducer ignores equal values, such as inline
  // objects recreated on every render. Not during render: that would re-render subscribers while
  // the provider renders.
  useLayoutEffect(() => {
    store.dispatch({ type: 'SET_PORTAL_HOST_NAME', payload: portalHostName });
    store.dispatch({ type: 'INITIALIZE', payload: { config, theme } });
  }, [store, portalHostName, config, theme]);

  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }: { window: ScaledSize }) =>
      store.dispatch({ type: 'SET_DIMENSIONS', payload: { width: window.width, height: window.height } })
    );
    return () => subscription.remove();
  }, [store]);

  // One auto-hide timer per provider, shared by every `useControlsVisibility()` caller
  const [controls] = React.useState(() =>
    createControlsController({
      getState: store.getState,
      subscribe: store.subscribe,
      setVisible: (visible) => store.dispatch({ type: 'SET_CONTROLS_VISIBLE', payload: visible }),
    })
  );
  useEffect(() => controls.start(), [controls]);

  // The playback position lives in its own store, so progress events don't re-render the video store's subscribers
  const [progressStore] = React.useState(createProgressStore);
  const [commands] = React.useState(() =>
    createPlayerCommands({ getState: store.getState, dispatch: store.dispatch, progress: progressStore, controls })
  );

  return (
    <VideoStoreContext.Provider value={store}>
      <ProgressStoreContext.Provider value={progressStore}>
        <ControlsControllerContext.Provider value={controls}>
          <PlayerCommandsContext.Provider value={commands}>
            <SettingsProvider>
              <ComponentsProvider components={components}>
                {children}
                {portalHost ? null : <PortalHost name={portalHostName} />}
              </ComponentsProvider>
            </SettingsProvider>
          </PlayerCommandsContext.Provider>
        </ControlsControllerContext.Provider>
      </ProgressStoreContext.Provider>
    </VideoStoreContext.Provider>
  );
};

/** @internal */
export const useVideoStore = (): VideoStore => {
  const store = useContext(VideoStoreContext);
  if (store === undefined) throw new Error('This hook must be used within a VideoProvider');
  return store;
};

/**
 * Returns the nearest `VideoProvider`'s whole state, and `dispatch` to change it.
 *
 * The component re-renders on every state change. To re-render only when the part you use
 * changes, use {@link useVideoSelector}.
 */
export const useVideo = () => {
  const store = useVideoStore();
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  return { state, dispatch: store.dispatch };
};

/**
 * Subscribes to part of the video state: the component re-renders only when `selector` returns
 * something new, compared with `isEqual` (`Object.is` by default). Return a primitive or an object
 * already in the state, or pass `isEqual` for a selector that builds a new object.
 *
 * @example
 * const fullscreen = useVideoSelector((state) => state.fullscreen);
 */
export function useVideoSelector<T>(
  selector: (state: VideoProviderState) => T,
  isEqual: (a: T, b: T) => boolean = Object.is
): T {
  const store = useVideoStore();
  // The last selection, so an equal result keeps its identity and doesn't re-render
  const cache = useRef<{ state: VideoProviderState; selector: typeof selector; value: T } | null>(null);
  const getSnapshot = (): T => {
    const state = store.getState();
    const cached = cache.current;
    if (cached && cached.state === state && cached.selector === selector) return cached.value;
    const value = selector(state);
    if (cached && isEqual(cached.value, value)) {
      cache.current = { state, selector, value: cached.value };
      return cached.value;
    }
    cache.current = { state, selector, value };
    return value;
  };
  return useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot);
}
