import {
  useVideoPlayer,
  VideoView,
  type AllPlayerEvents,
  type OnLoadData,
  type OnProgressData,
  type VideoPlayer,
  type VideoRuntimeError,
  type VideoViewProps,
  type VideoViewRef,
} from 'react-native-video';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FC } from 'react';
import { Platform, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useVideoSelector } from '../../providers';
import { useVideoStore } from '../../providers/VideoProvider';
import { useControlsController } from '../../providers/ControlsController';
import { useProgressStore } from '../../providers/ProgressStore';
import { usePlayerCommands } from '../../providers/PlayerCommands';
import { getFullscreenHeight } from '../../fullscreen/height';
import { isToolkitFullscreen } from '../../fullscreen/mode';
import { useMediaTracks } from '../../tracks/useMediaTracks';
import type { CustomAudioTrack, CustomVideoTrack, VideoPlayerSource } from '../../types';
import { useTestID } from '../../utils/testIDs';
import { useSubtitleTracks } from '../../subtitles/useSubtitleTracks';
import { useSubtitleFiles } from '../../subtitles/useSubtitleFiles';
import { useSameData } from '../../utils/sameData';
import { PlatformUtils } from '../../utils/platform';

/** `VideoView`'s props that `VideoPlayer` passes on: all but `player`. */
export type VideoSurfaceViewProps = Partial<Omit<VideoViewProps, 'player'>>;

/** Player events, each called after the toolkit's own handling of it. */
export type VideoPlayerEventHandlers = Partial<AllPlayerEvents>;

/**
 * Props for the VideoSurface component.
 */
export interface VideoSurfaceProps {
  /**
   * The video to play: a URL, a `require()`d file, or a react-native-video `VideoConfig` (headers,
   * DRM, `externalSubtitles`, buffer settings...). A new source gets a new player.
   */
  source: VideoPlayerSource;
  /** Style for the video view. */
  style?: StyleProp<ViewStyle>;
  /** Props for react-native-video's `VideoView` (`resizeMode`, `poster`, `surfaceType`...). */
  viewProps?: VideoSurfaceViewProps;
  /** Player events (`onLoad`, `onProgress`, `onEnd`...), called after the toolkit's own handling. */
  events?: VideoPlayerEventHandlers;
  /**
   * Sets up each new player, once per source, before it plays: `loop`, `playInBackground`,
   * `mixAudioMode` and so on.
   */
  setup?: (player: VideoPlayer) => void;
  /** Called on layout of the surface's own view. */
  onLayout?: (event: LayoutChangeEvent) => void;
  /**
   * Audio tracks to list instead of the source's own. Passing them turns custom audio tracks on.
   */
  customAudioTracks?: CustomAudioTrack[];
  /**
   * Qualities to list instead of the source's own, each with a `label` to show. Passing them turns
   * custom video tracks on.
   */
  customVideoTracks?: CustomVideoTrack[];
}

// Events the toolkit always listens to; the app's `events` get listeners of their own
const TOOLKIT_EVENTS = [
  'onLoadStart',
  'onLoad',
  'onStatusChange',
  'onProgress',
  'onBuffer',
  'onPlaybackStateChange',
  'onAudioBecomingNoisy',
  'onError',
  'onEnd',
  'onAudioTrackChange',
  'onVideoTrackChange',
  'onTrackChange',
] as const satisfies readonly (keyof AllPlayerEvents)[];

type EventHandler = (...args: unknown[]) => void;

/** The size of the picture as it shows: a portrait video can report its stored, unrotated size. */
const naturalSizeOf = ({ width = 0, height = 0, orientation }: Partial<OnLoadData>) =>
  orientation?.startsWith('portrait') && width > height ? { width: height, height: width } : { width, height };

/** A duration the toolkit can use: react-native-video reports `NaN` while it's unknown. */
const knownDuration = (duration: number) => (Number.isFinite(duration) && duration > 0 ? duration : 0);

/** What `onLoad` would have said, for a player that loaded before its listeners were added. */
const loadDataOf = (player: VideoPlayer): OnLoadData => ({
  currentTime: player.currentTime,
  duration: player.duration,
  width: 0,
  height: 0,
  orientation: 'unknown',
});

type PlayerValues = { volume: number; muted: boolean; rate: number };

/** The values the store owns, as the player has them. */
const valuesOf = ({ volume, muted, rate }: VideoPlayer): PlayerValues => ({ volume, muted, rate });

/** Before iOS 16, `play()` plays at normal speed, so the rate goes to the player again after it. */
const PLAY_RESETS_RATE = Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) < 16;

/**
 * Browsers refuse to play with sound until the viewer has interacted with the page, and
 * react-native-video drops the refusal: the element stays paused. Calls `refused` then.
 */
const onPlayRefused = (player: VideoPlayer, refused: () => void) => {
  if (Platform.OS !== 'web') return;
  // `WebVideoPlayer.nativeHtmlVideoElement`, typed without the DOM, which native builds don't have
  const video = (player as { nativeHtmlVideoElement?: { play?: () => Promise<void> | undefined } })
    .nativeHtmlVideoElement;
  video?.play?.()?.catch((error: unknown) => {
    if ((error as { name?: string } | null)?.name === 'NotAllowedError') refused();
  });
};

let warnedSecondPlayer = false;

const VideoSurfaceContent: FC<VideoSurfaceProps & { playerSource: VideoPlayerSource }> = ({
  source,
  playerSource,
  style,
  viewProps,
  events,
  setup,
  onLayout,
  customAudioTracks,
  customVideoTracks,
}) => {
  const store = useVideoStore();
  const { dispatch } = store;
  const enableScreenRotation = useVideoSelector((state) => state.config.enableScreenRotation);
  const enablePictureInPicture = useVideoSelector((state) => state.config.enablePictureInPicture);
  const isFullscreen = useVideoSelector(isToolkitFullscreen);
  const nativeFullscreen = useVideoSelector((state) => state.config.fullscreenMode === 'native');
  // Android keeps the screen on for as long as the view is mounted, so there it's on only while the
  // video plays (iOS does that by itself)
  const keepScreenAwake = useVideoSelector((state) => Platform.OS !== 'android' || state.isPlaying);
  // The platform's controls while in native fullscreen, where the toolkit's own don't show
  const [nativeControls, setNativeControls] = useState(false);
  // The height alone, and only in fullscreen: the window's size changes on every rotation (and every
  // resize on web), and a new style re-sends every prop to the native view
  const fullscreenHeight = useVideoSelector((state) =>
    isToolkitFullscreen(state) ? getFullscreenHeight(state.dimensions, state.config.enableScreenRotation) : undefined
  );
  const videoLayoutHeight = useVideoSelector((state) => state.videoLayout.height);
  // Writes the position straight to the store: subscribing through `useProgress()` would
  // re-render the video on every progress event
  const progressStore = useProgressStore();
  // The controller directly: `useControlsVisibility()` would re-render the video on every toggle
  const { show: showControls } = useControlsController();
  const commands = usePlayerCommands();

  /**
   * The app's `setup` can set what the store otherwise owns (the volume, mute and rate): the store
   * takes those, so the controls show them and the toolkit doesn't put its own back.
   */
  const takeSetupValues = (created: VideoPlayer, before: PlayerValues, after: PlayerValues) => {
    // Out of the render: `setup` runs as the player is created when it doesn't load on creation
    queueMicrotask(() => {
      // Android mutes by setting the volume to 0
      if (after.volume !== before.volume && !(after.muted && after.volume === 0)) commands.setVolume(after.volume);
      if (after.muted !== before.muted) commands.setMuted(after.muted);
      if (after.rate !== before.rate && after.rate > 0) {
        commands.setRate(after.rate);
        // iOS starts playing as its rate is set
        if (!store.getState().isPlaying) created.pause();
      }
    });
  };

  // react-native-video makes a new player whenever the source changes
  const player = useVideoPlayer(playerSource, (created) => {
    // Plays sound with the iOS silent switch on, as a video app does
    if (Platform.OS === 'ios') created.ignoreSilentSwitchMode = 'ignore';
    if (!setup) return;
    const before = valuesOf(created);
    setup(created);
    takeSetupValues(created, before, valuesOf(created));
  });

  const tracks = useMediaTracks(player, { customAudioTracks, customVideoTracks });
  const subtitleTracks = useSubtitleTracks(player, source);
  const subtitleStyle = useVideoSelector((state) => state.theme.subtitles);

  // The player drives the store: the last mounted one, when several `VideoPlayer`s share a provider
  const mountedPlayer = useRef<VideoPlayer | null>(null);
  useLayoutEffect(() => {
    if (__DEV__ && !mountedPlayer.current && store.getState().player && !warnedSecondPlayer) {
      warnedSecondPlayer = true;
      console.warn(
        '[react-native-video-toolkit] Another VideoPlayer is mounted under the same VideoProvider. A provider ' +
          'drives one player at a time, the last one mounted: the others wait, paused, until it unmounts. ' +
          'Give each player its own VideoProvider to show them together.'
      );
    }
    dispatch({ type: 'SET_PLAYER', payload: player, replaces: mountedPlayer.current });
    mountedPlayer.current = player;
  }, [store, dispatch, player]);
  useLayoutEffect(() => {
    const mounted = mountedPlayer;
    return () => {
      if (mounted.current) dispatch({ type: 'CLEAR_PLAYER', payload: mounted.current });
    };
  }, [dispatch]);

  // A player mounting under an existing provider (one at the app root, say) starts with its
  // controls up; the provider shows them again when playback starts or stops
  useEffect(() => {
    showControls();
  }, [showControls]);

  // Whether this source has loaded: until then the player's reports of pausing are the load's own
  const loaded = useRef(false);
  // What the player did by itself (the platform's controls, a call, the lock screen, a background
  // pause), which the store takes without telling the player back: that would cancel its resume
  const following = useRef<boolean | null>(null);

  const follow = (playing: boolean) => {
    if (store.getState().isPlaying === playing) return;
    following.current = playing;
    try {
      commands.setPlaying(playing);
    } finally {
      following.current = null;
    }
  };

  const play = () => {
    player.play();
    onPlayRefused(player, () => {
      if (store.getState().player === player) follow(false);
    });
  };

  /**
   * Resets what belongs to the previous source, in one place: for each new player, and on
   * `onLoadStart`. Selections stay, so the next video keeps the viewer's languages; the tracks are
   * listed as the player reports them.
   */
  const startSource = () => {
    loaded.current = false;
    dispatch({ type: 'START_SOURCE' });
    progressStore.update({ currentTime: 0, playableDuration: 0 });
    tracks.startSource();
    subtitleTracks.startSource();
  };

  /**
   * The source loaded. `resumed`: the player drives the store again, as another `VideoPlayer` under
   * the provider unmounted, and the store takes its state rather than playing it.
   */
  const handleLoad = (data: OnLoadData, resumed = false) => {
    const first = !loaded.current;
    loaded.current = true;
    dispatch({ type: 'LOADED', payload: { duration: knownDuration(data.duration) } });
    // Where it starts (`startPosition`), or where it was left
    if (first && Number.isFinite(data.currentTime) && data.currentTime > 0) {
      progressStore.report({ currentTime: data.currentTime });
    }
    if (resumed) follow(player.isPlaying);
    else if (first && store.getState().config.autoPlay) commands.setPlaying(true);
    // A play() from before the media was ready doesn't stick on every platform
    if (!resumed && store.getState().isPlaying) play();
    tracks.onLoad(naturalSizeOf(data).height);
    subtitleTracks.onLoad();
  };

  // The player whose load the app's `onLoad` has had. One that loaded before the listeners were added sent its
  // `onLoad` to nobody, so the app gets the load the toolkit takes from the player's state, once.
  const appLoadedFor = useRef<VideoPlayer | null>(null);
  const loadApp = (data: OnLoadData) => {
    if (appLoadedFor.current === player) return;
    appLoadedFor.current = player;
    (latest.current.events?.onLoad as EventHandler | undefined)?.(data);
  };

  /** A new player, or one that drives the store again: handled from its own state if it has loaded. */
  const catchUp = (resumed: boolean) => {
    startSource();
    if (player.status !== 'readyToPlay') return;
    const data = loadDataOf(player);
    handleLoad(data, resumed);
    loadApp(data);
  };

  /**
   * The platform's controls play, pause, pick tracks and change the speed while they're in charge
   * (native fullscreen, picture-in-picture), past the store, so as they hand back the toolkit takes
   * what they left. Not the playing state while buffering, when Android reports a video that's about
   * to play as paused; not iOS's rate while paused, which it reports as 0.
   */
  const takeStateFromPlayer = () => {
    const state = store.getState();
    if (state.player !== player) return;
    if (!state.buffering) follow(player.isPlaying);
    const rate = player.rate;
    if (player.isPlaying && rate > 0 && rate !== state.playbackRate) commands.setRate(rate);
    tracks.takeFromPlayer();
    subtitleTracks.takeFromPlayer();
  };

  const handlers: Partial<AllPlayerEvents> = {
    onLoadStart: () => {
      appLoadedFor.current = null;
      startSource();
    },
    onLoad: (data) => handleLoad(data),
    // iOS and the browser send `onLoad` before they report `readyToPlay`, so a player whose `onLoad`
    // came before the listeners is handled once it's ready. Android reports `readyToPlay` just
    // before its `onLoad`, which would then be handled without the video's size.
    onStatusChange: (status) => {
      if (status !== 'readyToPlay' || loaded.current || Platform.OS === 'android') return;
      const data = loadDataOf(player);
      handleLoad(data);
      loadApp(data);
    },
    onProgress: (data: OnProgressData) => {
      // `bufferDuration` is how far past the playhead the player has buffered
      progressStore.report({ currentTime: data.currentTime, playableDuration: data.currentTime + data.bufferDuration });
    },
    onBuffer: (buffering) => dispatch({ type: 'SET_BUFFERING', payload: buffering }),
    // The player paused or played by itself: an interruption, a call, another app taking the audio,
    // the lock screen or headset buttons, the app going to the background, the browser's media keys
    onPlaybackStateChange: ({ isPlaying, isBuffering }) => {
      if (!loaded.current || isPlaying === store.getState().isPlaying) return;
      // Android and iOS report a video that's about to play as paused while it buffers; the browser
      // reports the element's own `paused`
      if (!isPlaying && isBuffering && Platform.OS !== 'web') return;
      // The report can trail the toolkit's own play() or pause(): only one the player still agrees
      // with is the platform's doing
      if (player.isPlaying !== isPlaying) return;
      follow(isPlaying);
    },
    // Headphones unplugged: Android plays on through the speaker unless told otherwise (iOS pauses)
    onAudioBecomingNoisy: () => commands.setPlaying(false),
    onError: (error: VideoRuntimeError) => {
      // A failed call (a track picked before the source loaded, say) plays on: only a failed player
      // is an error the viewer sees
      if (player.status !== 'error') {
        if (__DEV__) console.warn('[react-native-video-toolkit] The player reported:', error?.message);
        return;
      }
      dispatch({ type: 'SET_ERROR', payload: error?.message || 'An unknown error occurred' });
      // A failed player buffers no more, whatever it reported last
      dispatch({ type: 'SET_BUFFERING', payload: false });
    },
    onEnd: () => {
      // iOS reports each pass of a looping video as an end
      if (player.loop) return;
      commands.setPlaying(false);
      dispatch({ type: 'SET_ENDED', payload: true });
      commands.seek(0);
      showControls();
    },
    onAudioTrackChange: (data) => tracks.onAudioTracks(data.availableTracks),
    onVideoTrackChange: (data) => tracks.onVideoTracks(data.availableTracks),
    onTrackChange: () => subtitleTracks.onTrackChange(),
  };
  // The rate isn't read back from the player: iOS reports 0 while paused, and the toolkit sets it anyway

  // The video view of this player, attached to the commands while the player drives the store
  const view = useRef<VideoViewRef | null>(null);

  // The latest handlers, so each player gets its listeners once
  const latest = useRef({ handlers, events, catchUp, play, attach: () => {} });
  useEffect(() => {
    latest.current = {
      handlers,
      events,
      catchUp,
      play,
      attach: () => {
        if (view.current) commands.attachView(view.current);
      },
    };
  });

  // The toolkit's own listeners, once per player. Another `VideoPlayer` driving the store gets the
  // events of its own player only.
  useEffect(() => {
    const subscriptions = TOOLKIT_EVENTS.map((name) =>
      player.addEventListener(name, ((...args: unknown[]) => {
        if (store.getState().player !== player) return;
        (latest.current.handlers[name] as EventHandler | undefined)?.(...args);
      }) as AllPlayerEvents[typeof name])
    );
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, [store, player]);

  // The app's events, after the toolkit's, added again only when the set of their names changes
  const appEventNames = Object.keys(events ?? {})
    .sort()
    .join(',');
  useEffect(() => {
    if (!appEventNames) return;
    const subscriptions = (appEventNames.split(',') as (keyof AllPlayerEvents)[]).flatMap((name) => {
      try {
        return [
          player.addEventListener(name, ((...args: unknown[]) => {
            if (name === 'onLoad') {
              if (appLoadedFor.current === player) return;
              appLoadedFor.current = player;
            }
            (latest.current.events?.[name] as EventHandler | undefined)?.(...args);
          }) as AllPlayerEvents[typeof name]),
        ];
      } catch (error) {
        if (__DEV__) console.warn(`[react-native-video-toolkit] No player event is called ${name}:`, error);
        return [];
      }
    });
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, [player, appEventNames]);

  // A new player is a new source. One that loaded before its listeners were added (a small local
  // file) sent its `onLoad` to nobody, so it's handled from the player's own state.
  useEffect(() => {
    latest.current.catchUp(false);
  }, [player]);

  // The toolkit's store is the source of truth: playing, the volume and the rate go from it to the
  // player. Through a subscription, so a change doesn't re-render the video.
  useEffect(() => {
    // What the player was last given, or `null` while another player drives the store
    let applied: { isPlaying?: boolean; volume?: number; muted?: boolean; rate?: number; interval?: number } | null =
      null;
    let drove = false;

    const sync = () => {
      const state = store.getState();
      if (state.player !== player) {
        // Another `VideoPlayer` under the provider drives the store now: this one waits, paused
        if (applied?.isPlaying) player.pause();
        applied = null;
        return;
      }
      if (!applied) {
        applied = drove ? { isPlaying: player.isPlaying } : {};
        if (drove) {
          // The other one unmounted: the store takes this player's state back
          latest.current.attach();
          latest.current.catchUp(true);
        }
        drove = true;
      }
      const { isPlaying, volume, muted, playbackRate, config } = store.getState();
      const last = applied;
      const told = following.current !== isPlaying;
      const starts = isPlaying && last.isPlaying !== true;
      // Only while playing, and ahead of play(): iOS starts playing as its rate is set, and its clock
      // can stall if the rate changes in the first moments of playback
      if (isPlaying && playbackRate > 0 && (starts || playbackRate !== last.rate) && player.rate !== playbackRate) {
        player.rate = playbackRate;
      }
      if (isPlaying !== last.isPlaying && told) {
        if (isPlaying) {
          latest.current.play();
          if (PLAY_RESETS_RATE && playbackRate !== 1) player.rate = playbackRate;
        } else {
          player.pause();
        }
      }
      if (muted !== last.muted) player.muted = muted;
      // Android mutes by setting the volume to 0, so a volume set while muted would unmute: it waits
      if (!muted && (volume !== last.volume || muted !== last.muted)) player.volume = volume;
      if (config.progressUpdateInterval !== last.interval) {
        player.progressUpdateInterval = config.progressUpdateInterval;
      }
      applied = { isPlaying, volume, muted, rate: playbackRate, interval: config.progressUpdateInterval };
    };

    // A change made while syncing (the store taking a player's state back) syncs again after it
    let syncing = false;
    let again = false;
    const run = () => {
      if (syncing) {
        again = true;
        return;
      }
      syncing = true;
      try {
        do {
          again = false;
          sync();
        } while (again);
      } finally {
        syncing = false;
      }
    };
    run();
    return store.subscribe(run);
  }, [store, player]);

  const attachView = useCallback(
    (next: VideoViewRef | null) => {
      if (next) commands.attachView(next);
      else if (view.current) commands.detachView(view.current);
      view.current = next;
    },
    [commands]
  );

  const viewHandlers = {
    onPictureInPictureChange: (isActive: boolean) => {
      dispatch({ type: 'SET_PICTURE_IN_PICTURE', payload: isActive });
      if (!isActive) takeStateFromPlayer();
      if (isActive) {
        store.getState().config.onEnterPictureInPicture?.();
      } else {
        store.getState().config.onExitPictureInPicture?.();
      }
      viewProps?.onPictureInPictureChange?.(isActive);
    },
    // Ahead of the change, so the platform's controls are there as fullscreen opens
    willEnterFullscreen: () => {
      if (nativeFullscreen) setNativeControls(true);
      viewProps?.willEnterFullscreen?.();
    },
    willExitFullscreen: () => viewProps?.willExitFullscreen?.(),
    onFullscreenChange: (isActive: boolean) => {
      if (nativeFullscreen) {
        setNativeControls(isActive);
        commands.syncNativeFullscreen(isActive);
        if (!isActive) takeStateFromPlayer();
      }
      viewProps?.onFullscreenChange?.(isActive);
    },
    onLayout: (event: LayoutChangeEvent) => {
      dispatch({ type: 'SET_VIDEO_LAYOUT', payload: event.nativeEvent.layout });
      viewProps?.onLayout?.(event);
    },
  };
  // The view adds its listeners again whenever a handler changes, so it gets stable ones
  const latestView = useRef(viewHandlers);
  useEffect(() => {
    latestView.current = viewHandlers;
  });
  const viewEvents = useMemo(
    () => ({
      onPictureInPictureChange: (isActive: boolean) => latestView.current.onPictureInPictureChange(isActive),
      willEnterFullscreen: () => latestView.current.willEnterFullscreen(),
      willExitFullscreen: () => latestView.current.willExitFullscreen(),
      onFullscreenChange: (isActive: boolean) => latestView.current.onFullscreenChange(isActive),
      onLayout: (event: LayoutChangeEvent) => latestView.current.onLayout(event),
    }),
    []
  );

  const resizeMode = viewProps?.resizeMode ?? 'contain';
  const protectedOrTV = PlatformUtils.isTV() || (typeof source === 'object' && !!source.drm);

  const surfaceTestID = useTestID('surface', viewProps?.testID);
  // By content, as apps often pass these inline: a new object re-sends every prop to the native view
  const sameViewProps = useSameData(viewProps);
  const viewStyle = sameViewProps?.style;
  const surfaceStyle = useSameData(style);
  const videoStyle = useMemo<ViewStyle>(
    () =>
      StyleSheet.flatten([
        {
          height: fullscreenHeight,
          aspectRatio: isFullscreen ? undefined : 16 / 9,
          backgroundColor: 'black',
          position: 'absolute' as const,
          top: 0,
          left: 0,
          right: 0,
        },
        viewStyle,
        surfaceStyle,
      ]) ?? {},
    [isFullscreen, fullscreenHeight, viewStyle, surfaceStyle]
  );

  return (
    <View
      onLayout={onLayout}
      // On the wrapper, as react-native-video's web player drops `testID`
      testID={surfaceTestID}
      style={{
        height: videoLayoutHeight || 'auto',
        ...(Platform.OS === 'web' && { height: '100vh' as unknown as number }),
      }}>
      <VideoView
        ref={attachView}
        player={player}
        resizeMode={resizeMode}
        controls={nativeFullscreen && nativeControls}
        pictureInPicture={enablePictureInPicture}
        fullscreenOrientation={enableScreenRotation ? 'landscape' : 'all'}
        fullscreenAutorotate
        keepScreenAwake={keepScreenAwake}
        // A TextureView on Android, so the video composes with the toolkit's overlays and animations,
        // but not for DRM, which a TextureView can't show, nor on TV, where it caps 4K and HDR
        surfaceType={protectedOrTV ? 'surface' : 'texture'}
        // ExoPlayer's own view took the D-pad's focus on Android TV, under the toolkit's controls,
        // and kept it: they're the ones to focus
        focusable={false}
        subtitleStyle={subtitleStyle}
        {...sameViewProps}
        style={videoStyle}
        {...viewEvents}
        // The wrapper has the ID, so a test finds the surface once
        testID={undefined}
      />
    </View>
  );
};

/**
 * Plays the source with react-native-video's `VideoPlayer` and `VideoView`, and keeps the toolkit's
 * stores in step with it: its events go into them, and their playing state, volume and rate go to
 * the player. `VideoPlayer` renders it.
 *
 * On web, react-native-video can't create a player while rendering on the server (Next.js
 * prerendering, for one), so the player is created once the component mounts in the browser, and
 * once the subtitle files it fetches itself (SRT, and other sites' files) are in, with a black
 * placeholder until then.
 *
 * @param {VideoSurfaceProps} props - The props for the component.
 * @returns {React.ReactElement} The video surface.
 */
export const VideoSurface: FC<VideoSurfaceProps> = (props) => {
  const [mounted, setMounted] = useState(Platform.OS !== 'web');
  useEffect(() => {
    setMounted(true);
  }, []);
  const files = useSubtitleFiles(props.source);

  if (!mounted || !files.ready) return <View style={[styles.placeholder, props.style]} />;
  return <VideoSurfaceContent {...props} playerSource={files.source} />;
};

const styles = StyleSheet.create({
  placeholder: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: 'black',
  },
});
