import React, { useImperativeHandle, type Ref } from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { Dimensions } from 'react-native';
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
    await send((current) => current.emit('onError', error('Network lost')));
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

  it('stops buffering on an error, which Android reports without the end of buffering', async () => {
    await render(player('https://example.com/a.mp4'));
    await send((current) => current.emit('onBuffer', true));
    expect(state().buffering).toBe(true);
    await send((current) => current.emit('onError', error('Decoder failed')));
    expect(state().buffering).toBe(false);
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

  it('listens once per event however often the player renders', async () => {
    const { rerender } = await render(player('https://example.com/a.mp4', {}, { events: { onSeek: () => {} } }));
    await rerender(player('https://example.com/a.mp4', {}, { events: { onSeek: () => {} } }));
    expect(lastPlayer().listenerCount('onSeek')).toBe(1);
    expect(lastPlayer().listenerCount('onLoad')).toBe(1);
  });
});
