import React, { useImperativeHandle, type Ref } from 'react';
import { BackHandler, Dimensions, Platform, StyleSheet } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import RNOrientationDirector, { Orientation } from 'react-native-orientation-director';
import { NativeVideoToolkit } from '../../NativeVideoToolkit';
import { VideoProvider, useVideo } from '../index';
import { VideoPlayer, type VideoPlayerProps } from '../../components/VideoPlayer';
import { useFullscreen, usePictureInPicture, usePlayback, usePlaybackRate, useProgress, useVolume } from '../../hooks';
import type { VideoPlayerConfig } from '../../types';
import { lastPlayer, viewHandles } from '../../../jest/fakeVideo';

type Handle = {
  video: ReturnType<typeof useVideo>;
  playback: ReturnType<typeof usePlayback>;
  progress: ReturnType<typeof useProgress>;
  volume: ReturnType<typeof useVolume>;
  rate: ReturnType<typeof usePlaybackRate>;
  fullscreen: ReturnType<typeof useFullscreen>;
  pictureInPicture: ReturnType<typeof usePictureInPicture>;
};

const Inspector = ({ handle }: { handle: Ref<Handle> }) => {
  const video = useVideo();
  const playback = usePlayback();
  const progress = useProgress();
  const volume = useVolume();
  const rate = usePlaybackRate();
  const fullscreen = useFullscreen();
  const pictureInPicture = usePictureInPicture();
  useImperativeHandle(handle, () => ({ video, playback, progress, volume, rate, fullscreen, pictureInPicture }));
  return null;
};

const setUp = async (config: Partial<VideoPlayerConfig> = {}, viewProps?: VideoPlayerProps['viewProps']) => {
  const handle = React.createRef<Handle>();
  await render(
    <GestureHandlerRootView>
      <VideoProvider config={{ autoPlay: false, ...config }}>
        <VideoPlayer source={{ uri: 'https://example.com/movie.mp4' }} viewProps={viewProps}>
          <Inspector handle={handle} />
        </VideoPlayer>
      </VideoProvider>
    </GestureHandlerRootView>
  );
  const state = () => handle.current!.video.state;
  const seekSpy = () => lastPlayer().seekTo;
  return { handle, state, seekSpy };
};

const setWindow = (width: number, height: number) => {
  const window = { width, height, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};

beforeEach(() => {
  jest.clearAllMocks();
  setWindow(390, 844);
});

describe('playback', () => {
  it('toggles play and pause, and shows the controls', async () => {
    const { handle, state } = await setUp();
    await act(() => handle.current!.video.dispatch({ type: 'SET_CONTROLS_VISIBLE', payload: false }));
    await act(() => handle.current!.playback.togglePlayPause());
    expect(state()).toMatchObject({ isPlaying: true, controlsVisible: true });
    await act(() => handle.current!.playback.togglePlayPause());
    expect(state().isPlaying).toBe(false);
  });

  it('plays again from the end, clearing ended', async () => {
    const { handle, state } = await setUp();
    await act(() => handle.current!.video.dispatch({ type: 'SET_ENDED', payload: true }));
    await act(() => handle.current!.playback.togglePlayPause());
    expect(state()).toMatchObject({ isPlaying: true, ended: false });
  });
});

describe('the player', () => {
  it('is shared in the store', async () => {
    const { state } = await setUp();
    expect(state().player).toBe(lastPlayer());
  });

  it('plays and pauses as the store says', async () => {
    const { handle } = await setUp();
    const player = lastPlayer();
    expect(player.play).not.toHaveBeenCalled();
    await act(() => handle.current!.playback.setPlaying(true));
    expect(player.play).toHaveBeenCalledTimes(1);
    await act(() => handle.current!.playback.setPlaying(false));
    expect(player.pause).toHaveBeenCalled();
    expect(player.isPlaying).toBe(false);
  });

  it('takes the volume, mute and rate from the store', async () => {
    const { handle } = await setUp({ progressUpdateInterval: 100 });
    const player = lastPlayer();
    expect(player.progressUpdateInterval).toBe(100);
    await act(() => handle.current!.volume.setVolume(0.4));
    await act(() => handle.current!.volume.toggleMute());
    await act(() => handle.current!.playback.setPlaying(true));
    await act(() => handle.current!.rate.setPlaybackRate(1.5));
    expect(player).toMatchObject({ volume: 0.4, muted: true, rate: 1.5 });
  });

  it('keeps its rate when the player reports another', async () => {
    const { handle, state } = await setUp();
    await act(() => handle.current!.playback.setPlaying(true));
    await act(() => handle.current!.rate.setPlaybackRate(1.5));
    await act(() => lastPlayer().emit('onPlaybackRateChange', 0));
    expect(state().playbackRate).toBe(1.5);
    expect(lastPlayer().rate).toBe(1.5);
  });

  it('keeps a paused video paused as the rate changes, and plays it at that rate', async () => {
    const { handle } = await setUp();
    const player = lastPlayer();
    await act(() => player.load());
    // iOS plays as its rate is set: none goes to a paused player, `autoPlay: false`'s first one included
    await act(() => handle.current!.rate.setPlaybackRate(1.5));
    expect(player.isPlaying).toBe(false);
    expect(player.rateWrites).toEqual([]);
    await act(() => handle.current!.playback.setPlaying(true));
    // Ahead of play(), as a rate changed in playback's first moments can stall iOS's clock
    expect(player.rateWrites).toEqual([{ rate: 1.5, playing: false }]);
    expect(player).toMatchObject({ isPlaying: true, rate: 1.5 });
  });

  it("sets a volume changed while muted on unmute, as Android's mute is a volume of 0", async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const { handle } = await setUp();
    const player = lastPlayer();
    await act(() => handle.current!.volume.toggleMute());
    await act(() => handle.current!.volume.setVolume(0.4));
    expect(player.muted).toBe(true);
    await act(() => handle.current!.volume.toggleMute());
    expect(player).toMatchObject({ muted: false, volume: 0.4 });
  });
});

describe('the player playing or pausing by itself', () => {
  const report = (isPlaying: boolean, isBuffering = false) =>
    act(() => {
      lastPlayer().isPlaying = isPlaying;
      lastPlayer().emit('onPlaybackStateChange', { isPlaying, isBuffering });
    });

  const playing = async () => {
    const setup = await setUp();
    await act(() => lastPlayer().load());
    await act(() => setup.handle.current!.playback.setPlaying(true));
    return setup;
  };

  it('is followed, and not told back, which would cancel its resume after a call', async () => {
    const { state } = await playing();
    const player = lastPlayer();
    player.play.mockClear();
    player.pause.mockClear();
    // A call, another app taking the audio, the lock screen
    await report(false);
    expect(state()).toMatchObject({ isPlaying: false, controlsVisible: true });
    expect(player.pause).not.toHaveBeenCalled();
    // The call ends, or the lock screen plays it
    await report(true);
    expect(state().isPlaying).toBe(true);
    expect(player.play).not.toHaveBeenCalled();
  });

  it("isn't paused by a video buffering, nor by a report that trails its own play", async () => {
    const { handle, state } = await playing();
    // Android and iOS report a video about to play as paused while it buffers
    await act(() => lastPlayer().emit('onPlaybackStateChange', { isPlaying: false, isBuffering: true }));
    expect(state().isPlaying).toBe(true);
    // Paused here, with the player's report of playing still on its way
    await act(() => handle.current!.playback.setPlaying(false));
    await act(() => lastPlayer().emit('onPlaybackStateChange', { isPlaying: true, isBuffering: false }));
    expect(state().isPlaying).toBe(false);
  });

  it("isn't followed while the source loads", async () => {
    const { state } = await setUp({ autoPlay: true });
    await report(false);
    expect(state().isPlaying).toBe(true);
  });

  it('pauses when headphones are unplugged, which Android plays on through', async () => {
    const { state } = await playing();
    await act(() => lastPlayer().emit('onAudioBecomingNoisy'));
    expect(state().isPlaying).toBe(false);
    expect(lastPlayer().pause).toHaveBeenCalled();
  });
});

describe('picture-in-picture', () => {
  it("asks the video view, and follows the view's reports", async () => {
    const onEnterPictureInPicture = jest.fn();
    const { handle, state } = await setUp({ onEnterPictureInPicture });
    const view = viewHandles[viewHandles.length - 1]!;
    await act(() => handle.current!.pictureInPicture.enterPictureInPicture());
    expect(view.enterPictureInPicture).toHaveBeenCalledTimes(1);
    expect(state().pictureInPicture).toBe(false);
    await act(() => screen.getByTestId('native-video').props.onPictureInPictureChange(true));
    expect(state().pictureInPicture).toBe(true);
    expect(onEnterPictureInPicture).toHaveBeenCalledTimes(1);
    await act(() => handle.current!.pictureInPicture.togglePictureInPicture());
    expect(view.exitPictureInPicture).toHaveBeenCalledTimes(1);
  });
});

describe('seek', () => {
  it('seeks the video within its duration and publishes the position', async () => {
    const { handle, seekSpy } = await setUp();
    await act(() => handle.current!.video.dispatch({ type: 'SET_DURATION', payload: 60 }));
    await act(() => handle.current!.progress.seek(30));
    expect(seekSpy()).toHaveBeenLastCalledWith(30);
    expect(handle.current!.progress.currentTime).toBe(30);
    await act(() => handle.current!.progress.seek(100));
    expect(seekSpy()).toHaveBeenLastCalledWith(60);
    await act(() => handle.current!.progress.seek(-5));
    expect(seekSpy()).toHaveBeenLastCalledWith(0);
  });

  it('does not clamp while the duration is unknown', async () => {
    const { handle, seekSpy } = await setUp();
    await act(() => handle.current!.progress.seek(100));
    expect(seekSpy()).toHaveBeenLastCalledWith(100);
  });
});

describe('volume and rate', () => {
  it('keeps the volume between 0 and 1, and toggles mute with the controls up', async () => {
    const { handle, state } = await setUp();
    await act(() => handle.current!.volume.setVolume(2));
    expect(state().volume).toBe(1);
    await act(() => handle.current!.volume.setVolume(-1));
    expect(state().volume).toBe(0);
    await act(() => handle.current!.video.dispatch({ type: 'SET_CONTROLS_VISIBLE', payload: false }));
    await act(() => handle.current!.volume.toggleMute());
    expect(state()).toMatchObject({ muted: true, controlsVisible: true });
  });

  it('sets the playback rate', async () => {
    const { handle, state } = await setUp();
    await act(() => handle.current!.rate.setPlaybackRate(1.5));
    expect(state().playbackRate).toBe(1.5);
  });
});

describe('fullscreen', () => {
  it('turns a phone to landscape and back to portrait', async () => {
    const onEnterFullscreen = jest.fn();
    const onExitFullscreen = jest.fn();
    const { handle, state } = await setUp({ onEnterFullscreen, onExitFullscreen });
    await act(() => handle.current!.fullscreen.enterFullscreen());
    expect(state().fullscreen).toBe(true);
    expect(RNOrientationDirector.lockTo).toHaveBeenLastCalledWith(Orientation.landscape);
    expect(NativeVideoToolkit.enterFullscreen).toHaveBeenCalled();
    expect(onEnterFullscreen).toHaveBeenCalledTimes(1);

    await act(() => handle.current!.video.dispatch({ type: 'SET_CONTROLS_VISIBLE', payload: false }));
    await act(() => handle.current!.fullscreen.exitFullscreen());
    expect(state()).toMatchObject({ fullscreen: false, controlsVisible: true });
    expect(RNOrientationDirector.lockTo).toHaveBeenLastCalledWith(Orientation.portrait);
    expect(NativeVideoToolkit.exitFullscreen).toHaveBeenCalled();
    expect(onExitFullscreen).toHaveBeenCalledTimes(1);
  });

  it('lets a tablet rotate freely again after fullscreen', async () => {
    setWindow(820, 1180);
    const { handle } = await setUp();
    await act(() => handle.current!.fullscreen.enterFullscreen());
    await act(() => handle.current!.fullscreen.exitFullscreen());
    expect(RNOrientationDirector.unlock).toHaveBeenCalled();
  });

  it('leaves the orientation alone without screen rotation', async () => {
    const { handle, state } = await setUp({ enableScreenRotation: false });
    await act(() => handle.current!.fullscreen.toggleFullscreen());
    expect(state().fullscreen).toBe(true);
    await act(() => handle.current!.fullscreen.toggleFullscreen());
    expect(state().fullscreen).toBe(false);
    expect(RNOrientationDirector.lockTo).not.toHaveBeenCalled();
  });

  it("leaves fullscreen on Android's back button, and lets back through otherwise", async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const listeners: ((...args: never[]) => boolean | null | undefined)[] = [];
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, listener) => {
      listeners.push(listener);
      return { remove: () => listeners.splice(listeners.indexOf(listener), 1) };
    });
    const { handle, state } = await setUp();
    expect(listeners).toHaveLength(0);
    await act(() => handle.current!.fullscreen.enterFullscreen());
    expect(listeners.length).toBeGreaterThan(0);
    let handled: boolean | null | undefined;
    await act(async () => {
      handled = (listeners[listeners.length - 1] as () => boolean)();
    });
    expect(handled).toBe(true);
    expect(state().fullscreen).toBe(false);
    expect(listeners).toHaveLength(0);
  });

  it("lets Android's back button through in fullscreen without backExitsFullscreen", async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const addListener = jest.spyOn(BackHandler, 'addEventListener');
    const { handle, state } = await setUp({ backExitsFullscreen: false });
    await act(() => handle.current!.fullscreen.enterFullscreen());
    expect(state().fullscreen).toBe(true);
    expect(addListener).not.toHaveBeenCalled();
  });
});

describe('native fullscreen', () => {
  const view = () => viewHandles[viewHandles.length - 1]!;
  const nativeVideo = () => screen.getByTestId('native-video');

  it("asks the video view, and leaves the orientation and the system bars to it", async () => {
    const onEnterFullscreen = jest.fn();
    const { handle, state } = await setUp({ fullscreenMode: 'native', onEnterFullscreen });
    await act(() => handle.current!.fullscreen.enterFullscreen());
    expect(view().enterFullscreen).toHaveBeenCalledTimes(1);
    expect(RNOrientationDirector.lockTo).not.toHaveBeenCalled();
    expect(NativeVideoToolkit.enterFullscreen).not.toHaveBeenCalled();
    // The view's report sets the state, once
    expect(state().fullscreen).toBe(false);
    expect(onEnterFullscreen).not.toHaveBeenCalled();
    await act(() => nativeVideo().props.onFullscreenChange(true));
    expect(state().fullscreen).toBe(true);
    expect(onEnterFullscreen).toHaveBeenCalledTimes(1);
    await act(() => handle.current!.fullscreen.toggleFullscreen());
    expect(view().exitFullscreen).toHaveBeenCalledTimes(1);
    expect(RNOrientationDirector.lockTo).not.toHaveBeenCalled();
    expect(NativeVideoToolkit.exitFullscreen).not.toHaveBeenCalled();
  });

  it('follows the viewer leaving by Back or a swipe, with the platform controls only while in it', async () => {
    const onExitFullscreen = jest.fn();
    const { handle, state } = await setUp({ fullscreenMode: 'native', onExitFullscreen });
    expect(nativeVideo().props.controls).toBe(false);
    await act(() => nativeVideo().props.willEnterFullscreen());
    expect(nativeVideo().props.controls).toBe(true);
    await act(() => nativeVideo().props.onFullscreenChange(true));
    expect(handle.current!.fullscreen.fullscreen).toBe(true);
    await act(() => nativeVideo().props.onFullscreenChange(false));
    expect(state().fullscreen).toBe(false);
    expect(onExitFullscreen).toHaveBeenCalledTimes(1);
    expect(nativeVideo().props.controls).toBe(false);
    expect(view().exitFullscreen).not.toHaveBeenCalled();
  });

  it("takes what the platform's controls did to playback as fullscreen closes", async () => {
    const { handle, state } = await setUp({ fullscreenMode: 'native' });
    await act(() => lastPlayer().load());
    await act(() => handle.current!.playback.setPlaying(true));
    await act(() => nativeVideo().props.onFullscreenChange(true));
    // The viewer pauses with the platform's controls, which the store doesn't hear of
    lastPlayer().isPlaying = false;
    await act(() => nativeVideo().props.onFullscreenChange(false));
    expect(state().isPlaying).toBe(false);
  });

  it("takes the speed picked with the platform's controls as fullscreen closes", async () => {
    const { handle, state } = await setUp({ fullscreenMode: 'native' });
    await act(() => lastPlayer().load());
    await act(() => handle.current!.playback.setPlaying(true));
    await act(() => nativeVideo().props.onFullscreenChange(true));
    lastPlayer().rate = 2;
    await act(() => nativeVideo().props.onFullscreenChange(false));
    expect(state().playbackRate).toBe(2);
  });

  it('keeps playing through fullscreen closing while it buffers, as Android reports that as paused', async () => {
    const { handle, state } = await setUp({ fullscreenMode: 'native' });
    await act(() => lastPlayer().load());
    await act(() => handle.current!.playback.setPlaying(true));
    await act(() => nativeVideo().props.onFullscreenChange(true));
    await act(() => lastPlayer().emit('onBuffer', true));
    lastPlayer().isPlaying = false;
    await act(() => nativeVideo().props.onFullscreenChange(false));
    expect(state().isPlaying).toBe(true);
  });

  it('keeps the inline layout', async () => {
    const { handle } = await setUp({ fullscreenMode: 'native' });
    const inline = StyleSheet.flatten(nativeVideo().props.style);
    await act(() => nativeVideo().props.onFullscreenChange(true));
    expect(handle.current!.fullscreen.fullscreen).toBe(true);
    expect(StyleSheet.flatten(nativeVideo().props.style)).toEqual(inline);
  });

  it("closes on Android's Back, which then goes no further, so the screen stays", async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const addListener = jest.spyOn(BackHandler, 'addEventListener');
    await setUp({ fullscreenMode: 'native' });
    expect(addListener).not.toHaveBeenCalled();
    await act(() => nativeVideo().props.onFullscreenChange(true));
    const onBack = addListener.mock.calls.at(-1)![1];
    let handled = false;
    await act(() => {
      handled = (onBack as () => boolean | null | undefined)() === true;
    });
    // Consumed, so a navigator doesn't also go back; the view is asked to close
    expect(handled).toBe(true);
    expect(view().exitFullscreen).toHaveBeenCalledTimes(1);
  });

  it('opens in landscape with screen rotation, in any orientation without, or as viewProps say', async () => {
    const orientation = () => ({
      fullscreenOrientation: nativeVideo().props.fullscreenOrientation,
      fullscreenAutorotate: nativeVideo().props.fullscreenAutorotate,
    });
    await setUp({ fullscreenMode: 'native' });
    expect(orientation()).toEqual({ fullscreenOrientation: 'landscape', fullscreenAutorotate: true });
    await setUp({ fullscreenMode: 'native', enableScreenRotation: false });
    expect(orientation().fullscreenOrientation).toBe('all');
    await setUp({ fullscreenMode: 'native' }, { fullscreenOrientation: 'portrait', fullscreenAutorotate: false });
    expect(orientation()).toEqual({ fullscreenOrientation: 'portrait', fullscreenAutorotate: false });
  });

  it("isn't used by the toolkit's fullscreen", async () => {
    const { handle, state } = await setUp();
    await act(() => handle.current!.fullscreen.enterFullscreen());
    expect(state().fullscreen).toBe(true);
    expect(view().enterFullscreen).not.toHaveBeenCalled();
    expect(nativeVideo().props.controls).toBe(false);
    // A native report outside native mode changes nothing
    await act(() => nativeVideo().props.onFullscreenChange(false));
    expect(state().fullscreen).toBe(true);
  });
});
