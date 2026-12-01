import React, { useImperativeHandle, type Ref } from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { VideoProvider, useVideo } from '../../providers';
import { VideoPlayer } from '../VideoPlayer';
import { DefaultLayout } from '../../layouts/DefaultLayout';
import { ProgressBar } from '../controls/ProgressBar';
import { useTVFocus } from '../../tv/TVFocus';
import { defaultTheme } from '../../themes/defaultTheme';
import type { ProgressBarSegment, SliderProps, VideoPlayerConfig } from '../../types';
import { lastPlayer } from '../../../jest/fakeVideo';

const Inspector = ({ handle }: { handle: Ref<ReturnType<typeof useVideo>> }) => {
  const video = useVideo();
  useImperativeHandle(handle, () => video);
  return null;
};

const handle = React.createRef<ReturnType<typeof useVideo>>();
const setUp = (children: React.ReactNode, config: Partial<VideoPlayerConfig> = {}) =>
  render(
    <GestureHandlerRootView>
      <VideoProvider config={{ autoPlay: false, ...config }}>
        <VideoPlayer source={{ uri: 'https://example.com/movie.mp4' }}>
          <Inspector handle={handle} />
          {children}
        </VideoPlayer>
      </VideoProvider>
    </GestureHandlerRootView>
  );
const state = () => handle.current!.state;
const tap = (testID: string) => act(() => fireGestureHandler(getByGestureTestId(testID)));

describe('control buttons', () => {
  it('play and pause, showing the matching icon at the theme size and colour', async () => {
    await setUp(
      <VideoPlayer.PlayButton
        renderPlayIcon={((props: { size: number; color: string }) => <Text>{`play ${props.size} ${props.color}`}</Text>) as never}
        renderPauseIcon={(() => <Text>pause</Text>) as never}
      />
    );
    expect(screen.getByText('play 24 #FAFAFA')).toBeTruthy();
    await tap('video-play-button');
    expect(state().isPlaying).toBe(true);
    expect(screen.getByText('pause')).toBeTruthy();
  });

  it('mute, fullscreen and settings act on the player', async () => {
    await setUp(
      <>
        <VideoPlayer.MuteButton />
        <VideoPlayer.FullscreenButton />
        <VideoPlayer.SettingsButton />
      </>
    );
    await tap('video-mute-button');
    expect(state().muted).toBe(true);
    await tap('video-fullscreen-button');
    expect(state().fullscreen).toBe(true);
    await tap('video-fullscreen-button');
    expect(state().fullscreen).toBe(false);
  });

  it('leaves out picture-in-picture where it is unsupported', async () => {
    await setUp(<VideoPlayer.PictureInPictureButton />, { enablePictureInPicture: true });
    expect(screen.queryByTestId('video-picture-in-picture-button')).toBeNull();
  });
});

describe('VideoPlayer', () => {
  it('passes View props to its outer view, with containerStyle over style', async () => {
    await render(
      <GestureHandlerRootView>
        <VideoProvider config={{ autoPlay: false }}>
          <VideoPlayer
            source={{ uri: 'https://example.com/movie.mp4' }}
            testID="trailer"
            accessibilityLabel="Trailer"
            style={{ margin: 4, padding: 1 }}
            containerStyle={{ padding: 2 }}
          />
        </VideoProvider>
      </GestureHandlerRootView>
    );
    const outer = screen.getByTestId('trailer');
    expect(outer.props.accessibilityLabel).toBe('Trailer');
    expect(StyleSheet.flatten(outer.props.style)).toMatchObject({ margin: 4, padding: 2 });
  });
});

describe('DefaultLayout', () => {
  it('takes faded-out controls out of reach of touches and screen readers, and back when shown', async () => {
    await setUp(<DefaultLayout />);
    const bottom = () => screen.getByTestId('video-controls-bottom', { includeHiddenElements: true });
    const pointerEvents = () => StyleSheet.flatten(bottom().props.style).pointerEvents;
    expect(pointerEvents()).not.toBe('none');
    expect(screen.queryByTestId('video-controls-bottom')).not.toBeNull();
    await act(() => handle.current!.dispatch({ type: 'SET_CONTROLS_VISIBLE', payload: false }));
    expect(pointerEvents()).toBe('none');
    // Hidden from accessibility, so a screen reader can't land on invisible buttons
    expect(screen.queryByTestId('video-controls-bottom')).toBeNull();
    await act(() => handle.current!.dispatch({ type: 'SET_CONTROLS_VISIBLE', payload: true }));
    expect(pointerEvents()).not.toBe('none');
    expect(screen.queryByTestId('video-controls-bottom')).not.toBeNull();
  });

  it('pads the top and bottom controls more in fullscreen', async () => {
    await setUp(<DefaultLayout />);
    const padding = (part: string) =>
      StyleSheet.flatten(screen.getByTestId(`video-controls-${part}`, { includeHiddenElements: true }).props.style)
        .padding;
    expect([padding('top'), padding('bottom')]).toEqual([10, 10]);
    await act(() => handle.current!.dispatch({ type: 'SET_FULLSCREEN', payload: true }));
    expect([padding('top'), padding('bottom')]).toEqual([20, 20]);
  });

  it('hides the centre play button while buffering without unmounting it', async () => {
    await setUp(<DefaultLayout />);
    const button = screen.getByTestId('video-play-button');
    await act(() => handle.current!.dispatch({ type: 'SET_BUFFERING', payload: true }));
    // Out of reach behind the spinner, but the same view, so a buffer doesn't rebuild the button
    expect(screen.queryByTestId('video-play-button')).toBeNull();
    expect(screen.getByTestId('video-play-button', { includeHiddenElements: true })).toBe(button);
    await act(() => handle.current!.dispatch({ type: 'SET_BUFFERING', payload: false }));
    expect(screen.getByTestId('video-play-button')).toBe(button);
  });

  it('opens and closes the settings menu without re-rendering the video', async () => {
    const video = jest.requireMock('react-native-video');
    const renders = jest.spyOn(video, 'useVideoPlayer');
    await setUp(<DefaultLayout />);
    await act(() => lastPlayer().load());
    const before = renders.mock.calls.length;
    await tap('video-settings-button');
    expect(screen.getByTestId('video-settings-rate')).toBeTruthy();
    await act(() => fireEvent.press(screen.getByTestId('video-settings-close')));
    expect(renders.mock.calls.length).toBe(before);
  });

  it('opens the settings menu and changes the playback rate from it', async () => {
    await setUp(<DefaultLayout />);
    await tap('video-settings-button');
    expect(screen.getByTestId('video-settings-rate')).toBeTruthy();
    await act(() => fireEvent.press(screen.getByTestId('video-settings-rate')));
    await act(() => fireEvent.press(screen.getByTestId('video-settings-rate-1.5')));
    expect(state().playbackRate).toBe(1.5);
  });
});

describe('ProgressBar with a custom Slider', () => {
  afterEach(() => jest.useRealTimers());

  const renderWithSlider = async (children: React.ReactNode) => {
    const values: number[] = [];
    const Slider = ({ value }: SliderProps) => {
      values.push(value);
      return null;
    };
    await render(
      <GestureHandlerRootView>
        <VideoProvider config={{ autoPlay: false }} components={{ Slider }}>
          <VideoPlayer source={{ uri: 'https://example.com/movie.mp4' }}>
            <Inspector handle={handle} />
            {children}
          </VideoPlayer>
        </VideoProvider>
      </GestureHandlerRootView>
    );
    return values;
  };
  const progress = (currentTime: number) => act(() => lastPlayer().progress(currentTime));
  const setControlsVisible = (visible: boolean) =>
    act(() => handle.current!.dispatch({ type: 'SET_CONTROLS_VISIBLE', payload: visible }));

  it('holds its position while the controls are hidden, and catches up when they show', async () => {
    const values = await renderWithSlider(<DefaultLayout />);
    await progress(5);
    expect(values.at(-1)).toBe(5);
    await setControlsVisible(false);
    const rendersWhenHidden = values.length;
    await progress(6);
    await progress(7);
    expect(values).toHaveLength(rendersWhenHidden);
    await setControlsVisible(true);
    expect(values.at(-1)).toBe(7);
  });

  it('seeks at most every 150 ms while dragging, holds the dragged time, and seeks where the drag ends', async () => {
    jest.useFakeTimers();
    const sliders: SliderProps[] = [];
    const Slider = (props: SliderProps) => {
      sliders.push(props);
      return null;
    };
    const onSeek = jest.fn();
    await render(
      <GestureHandlerRootView>
        <VideoProvider config={{ autoPlay: false }} components={{ Slider }}>
          <VideoPlayer source={{ uri: 'https://example.com/movie.mp4' }}>
            <ProgressBar onSeek={onSeek} />
          </VideoPlayer>
        </VideoProvider>
      </GestureHandlerRootView>
    );
    await act(() => lastPlayer().load());
    const slider = () => sliders.at(-1)!;
    const seekTo = lastPlayer().seekTo as jest.Mock;
    const first = slider();

    await act(() => slider().onSlidingStart?.());
    await act(() => slider().onValueChange?.(10.2));
    await act(() => slider().onValueChange?.(10.4));
    await act(() => slider().onValueChange?.(11));
    await act(() => slider().onValueChange?.(12));
    // One seek so far: the same second again is skipped, and 11 and 12 wait for the interval
    expect(seekTo.mock.calls).toEqual([[10]]);
    expect(onSeek.mock.calls).toEqual([[10], [11], [12]]);
    // The player's report doesn't pull the bar back from where the finger is
    await act(() => lastPlayer().progress(3));
    expect(slider().value).toBe(12);
    await act(() => jest.advanceTimersByTime(150));
    expect(seekTo).toHaveBeenLastCalledWith(12);

    await act(() => slider().onValueChange?.(20));
    await act(() => slider().onSlidingComplete?.(20));
    expect(seekTo).toHaveBeenLastCalledWith(20);
    await act(() => jest.advanceTimersByTime(1000));
    expect(seekTo).toHaveBeenCalledTimes(3);
    // Following playback again once the drag ends
    await act(() => lastPlayer().progress(21));
    expect(slider().value).toBe(21);
    // The same callbacks throughout, so a slider's gestures aren't rebuilt as the bar re-renders
    expect(slider().onValueChange).toBe(first.onValueChange);
    expect(slider().colors).toBe(first.colors);
  });

  it('keeps following playback outside the controls, where it stays in sight', async () => {
    const values = await renderWithSlider(<ProgressBar />);
    await setControlsVisible(false);
    await progress(6);
    expect(values.at(-1)).toBe(6);
  });
});

describe('TimeDisplay', () => {
  const currentTime = () => screen.getByTestId('video-time-current', { includeHiddenElements: true }).props.children;

  it('holds the time while the controls are hidden, and catches up when they show', async () => {
    await setUp(<DefaultLayout />);
    await act(() => lastPlayer().load());
    await act(() => lastPlayer().progress(5));
    expect(currentTime()).toBe('0:05');
    await act(() => handle.current!.dispatch({ type: 'SET_CONTROLS_VISIBLE', payload: false }));
    await act(() => lastPlayer().progress(9));
    expect(currentTime()).toBe('0:05');
    await act(() => handle.current!.dispatch({ type: 'SET_CONTROLS_VISIBLE', payload: true }));
    expect(currentTime()).toBe('0:09');
  });

  it('keeps counting outside the controls', async () => {
    await setUp(<VideoPlayer.TimeDisplay />);
    await act(() => lastPlayer().load());
    await act(() => handle.current!.dispatch({ type: 'SET_CONTROLS_VISIBLE', payload: false }));
    await act(() => lastPlayer().progress(9));
    expect(currentTime()).toBe('0:09');
  });
});

describe('SkipButton', () => {
  it('is a plain button off TV, faded out of reach while hidden', async () => {
    const onPress = jest.fn();
    const skip = (visible: boolean) => (
      <VideoPlayer.Overlay>
        <VideoPlayer.SkipButton label="Skip intro" visible={visible} onPress={onPress} />
      </VideoPlayer.Overlay>
    );
    const { rerender } = await setUp(skip(true));
    expect(screen.getByLabelText('Skip intro')).toBeTruthy();
    expect(screen.getByText('Skip intro')).toBeTruthy();
    await tap('video-skip');
    expect(onPress).toHaveBeenCalledTimes(1);

    await rerender(
      <GestureHandlerRootView>
        <VideoProvider config={{ autoPlay: false }}>
          <VideoPlayer source={{ uri: 'https://example.com/movie.mp4' }}>{skip(false)}</VideoPlayer>
        </VideoProvider>
      </GestureHandlerRootView>
    );
    expect(screen.queryByTestId('video-skip')).toBeNull();
    expect(screen.getByTestId('video-skip', { includeHiddenElements: true })).toBeTruthy();
  });
});

describe('useTVFocus off TV', () => {
  it('does nothing', async () => {
    const tv = React.createRef<ReturnType<typeof useTVFocus>>();
    const Reader = () => {
      const value = useTVFocus();
      useImperativeHandle(tv, () => value);
      return null;
    };
    await setUp(<Reader />);
    expect(() => tv.current!.focus('play')).not.toThrow();
    expect(tv.current!.hasFocus()).toBe(false);
  });
});

describe('ProgressBar segments', () => {
  const segments: ProgressBarSegment[] = [
    { start: 0, end: 15, kind: 'intro' },
    { start: 50, end: 70, kind: 'outro' },
  ];
  const load = () => act(() => lastPlayer().load());

  it('reach a custom Slider through DefaultLayout, with the theme colour and no remote scrub', async () => {
    let props: SliderProps | undefined;
    const Slider = (sliderProps: SliderProps) => {
      if (sliderProps.variant === 'progress') props = sliderProps;
      return null;
    };
    await render(
      <GestureHandlerRootView>
        <VideoProvider config={{ autoPlay: false }} components={{ Slider }}>
          <VideoPlayer source={{ uri: 'https://example.com/movie.mp4' }}>
            <DefaultLayout progressBarProps={{ segments }} />
          </VideoPlayer>
        </VideoProvider>
      </GestureHandlerRootView>
    );
    expect(props!.segments).toEqual(segments);
    expect(props!.colors.segment).toBe(defaultTheme.colors.sliderSegment);
    expect(props!.scrubbing).toBe(false);
  });

  it('are marked on the default slider once the duration is known, within it', async () => {
    const marks = () => {
      const found: Array<{ left: unknown; width: unknown }> = [];
      const walk = (node: unknown) => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) return node.forEach(walk);
        const { props, children } = node as { props?: { style?: unknown }; children?: unknown };
        const style = StyleSheet.flatten(props?.style as never) as Record<string, unknown> | undefined;
        if (style?.backgroundColor === defaultTheme.colors.sliderSegment) {
          found.push({ left: style.left, width: style.width });
        }
        walk(children);
      };
      walk(screen.toJSON());
      return found;
    };
    await setUp(<ProgressBar segments={segments} />);
    expect(marks()).toEqual([]);
    await load();
    expect(marks()).toEqual([
      { left: '0%', width: '25%' },
      { left: `${(50 / 60) * 100}%`, width: `${100 - (50 / 60) * 100}%` },
    ]);
  });
});
