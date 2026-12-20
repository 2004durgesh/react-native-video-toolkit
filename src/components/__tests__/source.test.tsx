import React, { useImperativeHandle, type Ref } from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { Dimensions, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import type { VideoRuntimeError } from 'react-native-video';
import { VideoProvider, useVideo } from '../../providers';
import { useVideoStore } from '../../providers/VideoProvider';
import { VideoPlayer, type VideoPlayerProps } from '../VideoPlayer';
import { useProgress, useSettings } from '../../hooks';
import type { VideoPlayerConfig } from '../../types';
import { lastPlayer, players, type FakeVideoPlayer } from '../../../jest/fakeVideo';

type Snapshot = {
  video: ReturnType<typeof useVideo>;
  progress: ReturnType<typeof useProgress>;
  settings: ReturnType<typeof useSettings>;
  store: ReturnType<typeof useVideoStore>;
};

const Inspector = ({ handle }: { handle: Ref<Snapshot> }) => {
  const video = useVideo();
  const progress = useProgress();
  const settings = useSettings();
  const store = useVideoStore();
  useImperativeHandle(handle, () => ({ video, progress, settings, store }));
  return null;
};

const handle = React.createRef<Snapshot>();
const state = () => handle.current!.video.state;

const player = (
  uri: string,
  config: Partial<VideoPlayerConfig> = {},
  props: Omit<VideoPlayerProps, 'source'> = {}
) => (
  <GestureHandlerRootView>
    <VideoProvider config={{ autoPlay: false, ...config }}>
      <VideoPlayer source={{ uri }} {...props}>
        <Inspector handle={handle} />
      </VideoPlayer>
    </VideoProvider>
  </GestureHandlerRootView>
);

const error = (message: string) => ({ message }) as VideoRuntimeError;
const send = (run: (current: FakeVideoPlayer) => void) => act(() => run(lastPlayer()));
const load = () =>
  send((current) => {
    current.audioTracks = [{ id: 'a0', label: 'English', language: 'en', selected: true }];
    current.videoTracks = [{ id: 'v0', label: '1080p', selected: false, width: 1920, height: 1080, bitrate: 1 }];
    current.load();
  });

describe('a new video in the same player', () => {
  it('gets a new player, and starts clean, though the last one failed partway', async () => {
    const { rerender } = await render(player('https://example.com/a.mp4'));
    const first = lastPlayer();
    await load();
    await send((current) => current.progress(30));
    await send((current) => current.fail('Network lost'));
    expect(state().error).toBe('Network lost');
    expect(handle.current!.settings.audioTracks).toHaveLength(1);
    expect(handle.current!.settings.videoTracks).toHaveLength(1);

    await rerender(player('https://example.com/b.mp4'));
    expect(players).toHaveLength(2);
    expect(first.released).toBe(true);
    expect(state().player).toBe(lastPlayer());
    expect(state().error).toBeNull();
    expect(state().duration).toBe(0);
    expect(handle.current!.progress.currentTime).toBe(0);
    expect(handle.current!.settings.audioTracks).toHaveLength(0);
    expect(handle.current!.settings.videoTracks).toHaveLength(0);
  });

  it('keeps its player while the source stays the same', async () => {
    const { rerender } = await render(player('https://example.com/a.mp4'));
    await rerender(player('https://example.com/a.mp4'));
    expect(players).toHaveLength(1);
  });

  it('starts clean on onLoadStart, after the last one ended', async () => {
    await render(player('https://example.com/a.mp4'));
    await load();
    await send((current) => current.emit('onEnd'));
    expect(state().ended).toBe(true);

    await send((current) => current.emit('onLoadStart', { sourceType: 'network', source: {} as never }));
    expect(state().ended).toBe(false);
    expect(state().duration).toBe(0);
  });

  it('plays the next video with autoPlay, though the last one ended paused', async () => {
    const { rerender } = await render(player('https://example.com/a.mp4', { autoPlay: true }));
    await load();
    await send((current) => current.emit('onEnd'));
    expect(state().isPlaying).toBe(false);

    await rerender(player('https://example.com/b.mp4', { autoPlay: true }));
    await load();
    expect(state().isPlaying).toBe(true);
    expect(lastPlayer().play).toHaveBeenCalled();
  });

  it('takes the load of a player that finished loading before the toolkit listened', async () => {
    await render(
      player(
        'https://example.com/a.mp4',
        {},
        {
          setup: (created) => {
            Object.assign(created, { status: 'readyToPlay', duration: 42 });
          },
        }
      )
    );
    expect(state().duration).toBe(42);
  });

  it("takes the load of a player whose onLoad came before the toolkit listened, as it's ready (iOS)", async () => {
    await render(
      player('https://example.com/a.mp4', {}, { setup: (created) => Object.assign(created, { status: 'loading' }) })
    );
    expect(state().duration).toBe(0);
    await send((current) => {
      Object.assign(current, { status: 'readyToPlay', duration: 42 });
      current.emit('onStatusChange', 'readyToPlay');
    });
    expect(state().duration).toBe(42);
  });

  it("gives the app's onLoad the load of a player that finished loading before anyone listened", async () => {
    const onLoad = jest.fn();
    await render(
      player(
        'file:///downloads/a.mp4',
        {},
        { events: { onLoad }, setup: (created) => Object.assign(created, { status: 'readyToPlay', duration: 42 }) }
      )
    );
    expect(onLoad).toHaveBeenCalledTimes(1);
    expect(onLoad).toHaveBeenCalledWith(expect.objectContaining({ duration: 42 }));
  });

  it("gives the app's onLoad a load the toolkit takes as the player turns ready (iOS)", async () => {
    const onLoad = jest.fn();
    await render(
      player(
        'file:///downloads/a.mp4',
        {},
        { events: { onLoad }, setup: (created) => Object.assign(created, { status: 'loading' }) }
      )
    );
    expect(onLoad).not.toHaveBeenCalled();
    await send((current) => {
      Object.assign(current, { status: 'readyToPlay', duration: 42 });
      current.emit('onStatusChange', 'readyToPlay');
    });
    expect(onLoad).toHaveBeenCalledTimes(1);
  });

  it("calls the app's onLoad once when the player's own comes after the toolkit took the load (Android)", async () => {
    const onLoad = jest.fn();
    await render(
      player(
        'file:///downloads/a.mp4',
        {},
        { events: { onLoad }, setup: (created) => Object.assign(created, { status: 'readyToPlay', duration: 42 }) }
      )
    );
    await send((current) =>
      current.emit('onLoad', { currentTime: 0, duration: 42, width: 1920, height: 1080, orientation: 'landscape' })
    );
    expect(onLoad).toHaveBeenCalledTimes(1);
  });

  it("calls the app's onLoad again for the next source of the same player", async () => {
    const onLoad = jest.fn();
    await render(player('https://example.com/a.mp4', {}, { events: { onLoad } }));
    await load();
    await send((current) => current.emit('onLoadStart', { sourceType: 'network', source: {} as never }));
    await load();
    expect(onLoad).toHaveBeenCalledTimes(2);
  });

  it('starts the position where the player starts the video (`startPosition`)', async () => {
    await render(player('https://example.com/a.mp4'));
    await send((current) => current.load({ currentTime: 30 }));
    expect(handle.current!.progress.currentTime).toBe(30);
  });

  it("takes the volume, mute and rate the app's setup gives the player, and stays paused", async () => {
    await render(
      player(
        'https://example.com/a.mp4',
        {},
        {
          setup: (created) => {
            Object.assign(created, { volume: 0.3, muted: true, rate: 1.5 });
          },
        }
      )
    );
    await act(async () => {});
    expect(state()).toMatchObject({ volume: 0.3, muted: true, playbackRate: 1.5, isPlaying: false });
    expect(lastPlayer()).toMatchObject({ volume: 0.3, muted: true, isPlaying: false });
  });
});

describe('two players under one provider', () => {
  const two = (withSecond: boolean) => (
    <GestureHandlerRootView>
      <VideoProvider config={{ autoPlay: false }}>
        <VideoPlayer source={{ uri: 'https://example.com/a.mp4' }}>
          <Inspector handle={handle} />
        </VideoPlayer>
        {withSecond ? <VideoPlayer source={{ uri: 'https://example.com/b.mp4' }} /> : null}
      </VideoProvider>
    </GestureHandlerRootView>
  );

  it('lets the last one mounted drive the store, and gives it back to the first as it unmounts', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { rerender } = await render(two(false));
    const first = lastPlayer();
    await act(() => first.load({ duration: 60 }));
    await act(() => handle.current!.store.dispatch({ type: 'SET_PLAYING', payload: true }));

    // A screen with its own player on top of this one, say
    await rerender(two(true));
    const second = lastPlayer();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('the same VideoProvider'));
    expect(state().player).toBe(second);
    // The first waits, paused, and the second starts as `autoPlay` says
    expect(first.isPlaying).toBe(false);
    expect(state().isPlaying).toBe(false);
    await act(() => second.load({ duration: 30 }));
    expect(state().duration).toBe(30);
    // The first one's events are its own
    await act(() => first.progress(50));
    expect(handle.current!.progress.currentTime).toBe(0);

    await rerender(two(false));
    expect(second.released).toBe(true);
    expect(state().player).toBe(first);
    expect(state()).toMatchObject({ duration: 60, isPlaying: false });
    expect(handle.current!.progress.currentTime).toBe(50);
  });

  it('starts the next player as `autoPlay` says once the last one is gone', async () => {
    const { rerender } = await render(player('https://example.com/a.mp4'));
    await act(() => handle.current!.store.dispatch({ type: 'SET_PLAYING', payload: true }));
    const store = handle.current!.store;
    await rerender(
      <GestureHandlerRootView>
        <VideoProvider config={{ autoPlay: false }}>{null}</VideoProvider>
      </GestureHandlerRootView>
    );
    expect(store.getState()).toMatchObject({ player: null, isPlaying: false });
  });
});

describe('the native view', () => {
  const nativeVideo = () => screen.getByTestId('native-video');

  it('keeps its props through inline viewProps and a window resize, so nothing is re-sent to it', async () => {
    const viewProps = () => ({ poster: { source: { uri: 'https://example.com/poster.jpg' } }, style: { opacity: 1 } });
    const { rerender } = await render(player('https://example.com/a.mp4', {}, { viewProps: viewProps() }));
    const before = nativeVideo().props;
    await rerender(player('https://example.com/a.mp4', {}, { viewProps: viewProps() }));
    const window = { width: 900, height: 500, scale: 2, fontScale: 1 };
    await act(() => Dimensions.set({ window, screen: window }));
    expect(nativeVideo().props.style).toBe(before.style);
    expect(nativeVideo().props.poster).toBe(before.poster);
  });

  it('keeps the screen on only while playing on Android, which would keep it on while paused', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await render(player('https://example.com/a.mp4'));
    expect(nativeVideo().props.keepScreenAwake).toBe(false);
    await act(() => handle.current!.store.dispatch({ type: 'SET_PLAYING', payload: true }));
    expect(nativeVideo().props.keepScreenAwake).toBe(true);
  });

  it('draws DRM video on a SurfaceView, as a TextureView shows it black, and other video on a TextureView', async () => {
    const { rerender } = await render(player('https://example.com/a.mp4'));
    expect(nativeVideo().props.surfaceType).toBe('texture');
    await rerender(
      <GestureHandlerRootView>
        <VideoProvider>
          <VideoPlayer source={{ uri: 'https://example.com/a.mpd', drm: { licenseUrl: 'https://example.com/license' } }} />
        </VideoProvider>
      </GestureHandlerRootView>
    );
    expect(nativeVideo().props.surfaceType).toBe('surface');
  });
});

describe('tracks', () => {
  it("lists no qualities on web, where the browser picks them and picking none turns the picture off", async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await render(player('https://example.com/a.m3u8'));
    await load();
    expect(handle.current!.settings.videoTracks).toEqual([]);
    expect(lastPlayer().selectVideoTrack).not.toHaveBeenCalled();
  });

  it("takes the audio and subtitles picked with the platform's controls as native fullscreen closes", async () => {
    await render(player('https://example.com/a.m3u8', { fullscreenMode: 'native' }));
    const english = { id: 'builtin-English-en', label: 'English', language: 'en', selected: false };
    const french = { id: 'builtin-Français-fr', label: 'Français', language: 'fr', selected: false };
    await send((current) => {
      current.audioTracks = [
        { id: 'a0', label: 'English', language: 'en', selected: true },
        { id: 'a1', label: 'Français', language: 'fr', selected: false },
      ];
      current.textTracks = [english, french];
      current.load();
    });
    expect(handle.current!.settings.audioTrack?.id).toBe('a0');
    await act(() => screen.getByTestId('native-video').props.onFullscreenChange(true));
    // The viewer picks French audio and subtitles in the platform's menus, which the store doesn't hear of
    Object.assign(lastPlayer(), { selectedAudioTrackId: 'a1', selectedTrack: french });
    lastPlayer().selectAudioTrack.mockClear();
    await act(() => screen.getByTestId('native-video').props.onFullscreenChange(false));
    expect(handle.current!.settings.audioTrack?.id).toBe('a1');
    expect(handle.current!.settings.textTrack?.id).toBe(french.id);
    // Already the player's: nothing goes back to it
    expect(lastPlayer().selectAudioTrack).not.toHaveBeenCalled();
  });
});

describe('player events', () => {
  it('reports the position and how far is buffered', async () => {
    await render(player('https://example.com/a.mp4'));
    await load();
    await send((current) => current.progress(12, 8));
    expect(handle.current!.progress).toMatchObject({ currentTime: 12, playableDuration: 20 });
  });

  it('takes an unknown duration as 0', async () => {
    await render(player('https://example.com/live.m3u8'));
    await send((current) => current.load({ duration: NaN }));
    expect(state().duration).toBe(0);
  });

  it("keeps playing a looping video, though iOS reports each loop's end", async () => {
    await render(
      player(
        'https://example.com/a.mp4',
        { autoPlay: true },
        {
          setup: (created) => {
            created.loop = true;
          },
        }
      )
    );
    await load();
    await send((current) => current.emit('onEnd'));
    expect(state().isPlaying).toBe(true);
    expect(state().ended).toBe(false);
  });

  it('ends a video that does not loop: pauses, rewinds and shows the controls', async () => {
    await render(player('https://example.com/a.mp4', { autoPlay: true }));
    await load();
    await act(() => handle.current!.video.dispatch({ type: 'SET_CONTROLS_VISIBLE', payload: false }));
    await send((current) => current.emit('onEnd'));
    expect(state()).toMatchObject({ isPlaying: false, ended: true, controlsVisible: true });
    expect(lastPlayer().seekTo).toHaveBeenLastCalledWith(0);
  });

  it('stops buffering when the player fails, whatever it reported last', async () => {
    await render(player('https://example.com/a.mp4'));
    await send((current) => current.emit('onBuffer', true));
    expect(state().buffering).toBe(true);
    await send((current) => current.fail('Decoder failed'));
    expect(state()).toMatchObject({ buffering: false, error: 'Decoder failed' });
  });

  it("plays on after a failed call, which isn't an error the viewer sees", async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const onError = jest.fn();
    await render(player('https://example.com/a.mp4', {}, { events: { onError } }));
    await load();
    // react-native-video reports a track picked before the source loaded, say, and plays on
    await send((current) => current.emit('onError', error('Track selection failed')));
    expect(state().error).toBeNull();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalled();
  });

  it("calls the app's events after the toolkit's own handling, and the ones it doesn't handle", async () => {
    const seen: number[] = [];
    const onLoad = jest.fn(() => seen.push(handle.current!.store.getState().duration));
    const onSeek = jest.fn();
    await render(player('https://example.com/a.mp4', {}, { events: { onLoad, onSeek } }));
    await load();
    await send((current) => current.emit('onSeek', 12));
    expect(seen).toEqual([60]);
    expect(onSeek).toHaveBeenCalledWith(12);
  });

  it("keeps the toolkit's listeners when the app's events change, as a new one hears onLoadStart again", async () => {
    const { rerender } = await render(player('https://example.com/a.mp4', {}, { events: { onSeek: () => {} } }));
    const added = jest.spyOn(lastPlayer(), 'addEventListener');
    await rerender(player('https://example.com/a.mp4', {}, { events: { onSeek: () => {}, onBandwidthUpdate: () => {} } }));
    expect(added.mock.calls.map(([name]) => name).sort()).toEqual(['onBandwidthUpdate', 'onSeek']);
    expect(lastPlayer().listenerCount('onLoadStart')).toBe(1);
  });

  it('listens once per event however often the player renders', async () => {
    const { rerender } = await render(player('https://example.com/a.mp4', {}, { events: { onSeek: () => {} } }));
    await rerender(player('https://example.com/a.mp4', {}, { events: { onSeek: () => {} } }));
    expect(lastPlayer().listenerCount('onSeek')).toBe(1);
    expect(lastPlayer().listenerCount('onLoad')).toBe(1);
  });
});
