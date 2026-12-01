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

// Events the toolkit always listens to; the app's other `events` are added as it passes them
const TOOLKIT_EVENTS = [
  'onLoadStart',
  'onLoad',
  'onProgress',
  'onBuffer',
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

  // react-native-video makes a new player whenever the source changes
  const player = useVideoPlayer(playerSource, (created) => {
    // Plays sound with the iOS silent switch on, as a video app does
    if (Platform.OS === 'ios') created.ignoreSilentSwitchMode = 'ignore';
    setup?.(created);
  });

  const tracks = useMediaTracks(player, { customAudioTracks, customVideoTracks });
  const subtitleTracks = useSubtitleTracks(player, source);
  const subtitleStyle = useVideoSelector((state) => state.theme.subtitles);

  useLayoutEffect(() => {
    dispatch({ type: 'SET_PLAYER', payload: player });
    return () => dispatch({ type: 'SET_PLAYER', payload: null });
  }, [dispatch, player]);

  // A player mounting under an existing provider (one at the app root, say) starts with its
  // controls up; the provider shows them again when playback starts or stops
  useEffect(() => {
    showControls();
  }, [showControls]);

  /**
   * Resets what belongs to the previous source, in one place: for each new player, and on
   * `onLoadStart`. Selections stay, so the next video keeps the viewer's languages; the tracks are
   * listed as the player reports them.
   */
  const startSource = () => {
    dispatch({ type: 'START_SOURCE' });
    progressStore.update({ currentTime: 0, playableDuration: 0 });
    tracks.startSource();
    subtitleTracks.startSource();
  };

  const handleLoad = (data: OnLoadData) => {
    dispatch({ type: 'LOADED', payload: { duration: knownDuration(data.duration) } });
    if (store.getState().config.autoPlay) commands.setPlaying(true);
    // A play() from before the media was ready doesn't stick on every platform
    if (store.getState().isPlaying) player.play();
    tracks.onLoad(naturalSizeOf(data).height);
    subtitleTracks.onLoad();
  };

  const handlers: Partial<AllPlayerEvents> = {
    onLoadStart: startSource,
    onLoad: handleLoad,
    onProgress: (data: OnProgressData) => {
      // `bufferDuration` is how far past the playhead the player has buffered
      progressStore.report({ currentTime: data.currentTime, playableDuration: data.currentTime + data.bufferDuration });
    },
    onBuffer: (buffering) => dispatch({ type: 'SET_BUFFERING', payload: buffering }),
    onError: (error: VideoRuntimeError) => {
      dispatch({ type: 'SET_ERROR', payload: error?.message || 'An unknown error occurred' });
      // Android can report buffering before the error and never that it stopped, so the spinner would stay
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

  // The latest handlers, so each player gets its listeners once
  const latest = useRef({ handlers, events, startSource, handleLoad });
  useEffect(() => {
    latest.current = { handlers, events, startSource, handleLoad };
  });

  // Listens again only when the set of the app's event names changes, not on every render
  const appEventNames = Object.keys(events ?? {})
    .sort()
    .join(',');
  useEffect(() => {
    const names = new Set<keyof AllPlayerEvents>([
      ...TOOLKIT_EVENTS,
      ...(appEventNames ? (appEventNames.split(',') as (keyof AllPlayerEvents)[]) : []),
    ]);
    const subscriptions = [...names].map((name) =>
      player.addEventListener(name, ((...args: unknown[]) => {
        (latest.current.handlers[name] as EventHandler | undefined)?.(...args);
        (latest.current.events?.[name] as EventHandler | undefined)?.(...args);
      }) as AllPlayerEvents[typeof name])
    );
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, [player, appEventNames]);

  // A new player is a new source. One that loaded before its listeners were added (a small local
  // file) sent its `onLoad` to nobody, so it's handled from the player's own state.
  useEffect(() => {
    latest.current.startSource();
    if (player.status === 'readyToPlay') {
      latest.current.handleLoad({
        currentTime: player.currentTime,
        duration: player.duration,
        width: 0,
        height: 0,
        orientation: 'unknown',
      });
    }
  }, [player]);

  // The toolkit's store is the source of truth: playing, the volume and the rate go from it to the
  // player. Through a subscription, so a change doesn't re-render the video.
  useEffect(() => {
    let applied: { isPlaying?: boolean; volume?: number; muted?: boolean; rate?: number; interval?: number } = {};
    const apply = () => {
      const { isPlaying, volume, muted, playbackRate, config } = store.getState();
      if (isPlaying !== applied.isPlaying) {
        if (isPlaying) player.play();
        else player.pause();
      }
      if (volume !== applied.volume) player.volume = volume;
      if (muted !== applied.muted) player.muted = muted;
      if (playbackRate !== applied.rate && playbackRate > 0) player.rate = playbackRate;
      if (config.progressUpdateInterval !== applied.interval) {
        player.progressUpdateInterval = config.progressUpdateInterval;
      }
      applied = { isPlaying, volume, muted, rate: playbackRate, interval: config.progressUpdateInterval };
    };
    apply();
    return store.subscribe(apply);
  }, [store, player]);

  const attachView = useCallback((view: VideoViewRef | null) => commands.attachView(view), [commands]);

  /**
   * The platform's controls play and pause the video while they're in charge (native fullscreen,
   * picture-in-picture), past the store, so as they hand back the store takes the player's state:
   * the toolkit's play button then matches what the video does. Not while buffering, when Android
   * reports a video that's about to play as paused.
   */
  const takePlayingFromPlayer = () => {
    const state = store.getState();
    if (state.buffering) return;
    const playing = player.isPlaying;
    if (playing !== state.isPlaying) commands.setPlaying(playing);
  };

  const viewHandlers = {
    onPictureInPictureChange: (isActive: boolean) => {
      dispatch({ type: 'SET_PICTURE_IN_PICTURE', payload: isActive });
      if (!isActive) takePlayingFromPlayer();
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
        if (!isActive) takePlayingFromPlayer();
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
        // A TextureView on Android, so the video composes with the toolkit's overlays and animations
        surfaceType="texture"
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
 * once its SRT subtitle files are converted to WebVTT, with a black placeholder until then.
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
