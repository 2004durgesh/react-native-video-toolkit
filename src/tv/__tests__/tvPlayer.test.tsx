import { StyleSheet } from 'react-native';
import React, { useImperativeHandle, type ReactNode, type Ref } from 'react';
import { Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { VideoProvider, useVideo, useVideoSelector } from '../../providers';
import { VideoPlayer } from '../../components/VideoPlayer';
import { DefaultLayout } from '../../layouts/DefaultLayout';
import { BaseButton } from '../../components/common/BaseButton';
import { useTVFocus } from '../TVFocus';
import type { TVRemoteEvent } from '../tvRemote';
import type { SliderProps, VideoComponents } from '../../types';
import { lastPlayer } from '../../../jest/fakeVideo';

// A TV: the toolkit picks its remote-driven parts as its modules load
jest.mock('../../utils/platform', () => {
  const actual = jest.requireActual('../../utils/platform');
  return { ...actual, PlatformUtils: { ...actual.PlatformUtils, isTV: () => true } };
});

// The remote, pressed by the tests
const mockRemote: { listener: ((event: TVRemoteEvent) => void) | null } = { listener: null };
jest.mock('../tvRemote', () => ({
  addTVRemoteListener: (listener: (event: TVRemoteEvent) => void) => {
    mockRemote.listener = listener;
    return () => {
      if (mockRemote.listener === listener) mockRemote.listener = null;
    };
  },
}));

type Handle = { video: ReturnType<typeof useVideo>; tv: ReturnType<typeof useTVFocus> };
const Inspector = ({ handle }: { handle: Ref<Handle> }) => {
  const video = useVideo();
  const tv = useTVFocus();
  useImperativeHandle(handle, () => ({ video, tv }));
  return null;
};
const handle = React.createRef<Handle>();

const player = (children: ReactNode, components?: Partial<VideoComponents>) => (
  <GestureHandlerRootView>
    <VideoProvider config={{ autoPlay: false }} components={components}>
      <VideoPlayer source={{ uri: 'https://example.com/movie.mp4' }}>
        <Inspector handle={handle} />
        {children}
      </VideoPlayer>
    </VideoProvider>
  </GestureHandlerRootView>
);

const element = (testID: string) => screen.getByTestId(testID, { includeHiddenElements: true });
const prefersFocus = (testID: string) => element(testID).props.hasTVPreferredFocus === true;
const focusOn = (testID: string) => act(() => fireEvent(element(testID), 'focus'));
const blur = (testID: string) => act(() => fireEvent(element(testID), 'blur'));
const press = (eventType: string, eventKeyAction = 1) =>
  act(() => mockRemote.listener!({ eventType, eventKeyAction }));
const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const state = () => handle.current!.video.state;
const setControlsVisible = (visible: boolean) =>
  act(() => handle.current!.video.dispatch({ type: 'SET_CONTROLS_VISIBLE', payload: visible }));
const load = () => act(() => lastPlayer().load());

/** The player holds the remote on its surface, with the controls hidden. */
const focusHiddenPlayer = async () => {
  await focusOn('video-play-button');
  await setControlsVisible(false);
  await blur('video-play-button');
  await focusOn('video-tv-surface');
  expect(state().controlsVisible).toBe(false);
};

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('the TV player’s starting focus', () => {
  it('starts on the play button, on its first mount', async () => {
    await render(player(<DefaultLayout />));
    expect(prefersFocus('video-play-button')).toBe(true);
    expect(prefersFocus('video-tv-surface')).toBe(false);
  });

  it('starts again on the play button of a player that replaces it', async () => {
    const { rerender } = await render(player(<DefaultLayout key="1" />));
    await focusOn('video-play-button');
    await rerender(player(<DefaultLayout key="2" />));
    expect(prefersFocus('video-play-button')).toBe(true);
  });

  it('moves to the surface when the controls hide before the play button took it, and back as they show', async () => {
    await render(player(<DefaultLayout />));
    await setControlsVisible(false);
    expect(prefersFocus('video-tv-surface')).toBe(true);
    await setControlsVisible(true);
    expect(prefersFocus('video-play-button')).toBe(true);
  });

  it('leaves the focus elsewhere once the viewer moved it out of the player', async () => {
    await render(player(<DefaultLayout />));
    await focusOn('video-play-button');
    await blur('video-play-button');
    await wait(1000);
    await setControlsVisible(false);
    expect(prefersFocus('video-tv-surface')).toBe(false);
  });
});

describe('useTVFocus and tvFocusTarget', () => {
  const onEpisodes = jest.fn();
  const layout = (
    <DefaultLayout
      slots={{
        beforeProgressBar: (
          <BaseButton testID="episodes" tvFocusTarget="episodes" onTap={onEpisodes}>
            <Text>Episodes</Text>
          </BaseButton>
        ),
      }}
    />
  );

  it('sends the remote to a button of the app by its name', async () => {
    await render(player(layout));
    await act(() => handle.current!.tv.focus('episodes'));
    expect(prefersFocus('episodes')).toBe(true);
    expect(prefersFocus('video-play-button')).toBe(false);
  });

  it('focuses a button in hidden controls once they show, rather than the play button', async () => {
    await render(player(layout));
    await focusHiddenPlayer();
    await act(() => handle.current!.tv.focus('episodes'));
    expect(element('episodes').props.focusable).toBe(false);
    await setControlsVisible(true);
    expect(prefersFocus('episodes')).toBe(true);
    expect(prefersFocus('video-play-button')).toBe(false);
  });

  it('moves the focus again when asked for the target it already has', async () => {
    await render(player(layout));
    await act(() => handle.current!.tv.focus('episodes'));
    await focusOn('episodes');
    await blur('episodes');
    await act(() => handle.current!.tv.focus('episodes'));
    // `hasTVPreferredFocus` moves the focus as it turns on, so it's off for a frame first
    expect(prefersFocus('episodes')).toBe(false);
    await wait(16);
    expect(prefersFocus('episodes')).toBe(true);
  });

  it('tells whether the player has the remote', async () => {
    await render(player(layout));
    expect(handle.current!.tv.hasFocus()).toBe(false);
    await focusOn('episodes');
    expect(handle.current!.tv.hasFocus()).toBe(true);
    await blur('episodes');
    expect(handle.current!.tv.hasFocus()).toBe(false);
  });
});

describe('SkipButton on TV', () => {
  const onSkip = jest.fn();
  const skip = (visible: boolean) => (
    <>
      <DefaultLayout />
      <VideoPlayer.Overlay>
        <VideoPlayer.SkipButton label="Skip intro" visible={visible} onPress={onSkip} />
      </VideoPlayer.Overlay>
    </>
  );

  it('takes the remote as it shows over the hidden controls, and one select skips without bringing them up', async () => {
    const { rerender } = await render(player(skip(false)));
    expect(element('video-skip').props.focusable).toBe(false);
    await focusHiddenPlayer();
    await rerender(player(skip(true)));
    expect(prefersFocus('video-skip')).toBe(true);
    expect(prefersFocus('video-tv-surface')).toBe(false);

    await blur('video-tv-surface');
    await focusOn('video-skip');
    await press('select');
    await act(() => fireEvent.press(element('video-skip')));
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(state().controlsVisible).toBe(false);
  });

  it('shows its focus with tvFocusedStyle in place of the default fill', async () => {
    const ring = { borderColor: '#ffffff', borderWidth: 4 };
    await render(
      player(
        <VideoPlayer.Overlay>
          <VideoPlayer.SkipButton
            label="Skip intro"
            onPress={onSkip}
            style={{ backgroundColor: '#ffffff' }}
            tvFocusedStyle={ring}
          />
        </VideoPlayer.Overlay>
      )
    );
    await focusOn('video-skip');
    const style = StyleSheet.flatten(element('video-skip').props.style);
    expect(style).toMatchObject({ ...ring, backgroundColor: '#ffffff' });
  });

  it('gives the remote back to the surface as it hides with the controls hidden', async () => {
    const { rerender } = await render(player(skip(false)));
    await focusHiddenPlayer();
    await rerender(player(skip(true)));
    await blur('video-tv-surface');
    await focusOn('video-skip');
    await rerender(player(skip(false)));
    expect(prefersFocus('video-tv-surface')).toBe(true);
    expect(prefersFocus('video-skip')).toBe(false);
  });

  it('takes the remote from the controls, and gives it to the play button as it hides', async () => {
    const { rerender } = await render(player(skip(false)));
    await focusOn('video-mute-button');
    await rerender(player(skip(true)));
    expect(prefersFocus('video-skip')).toBe(true);
    await blur('video-mute-button');
    await focusOn('video-skip');
    await rerender(player(skip(false)));
    expect(prefersFocus('video-play-button')).toBe(true);
  });

  it('keeps the remote while the controls come and go, and a direction key brings them up', async () => {
    const { rerender } = await render(player(skip(false)));
    await focusHiddenPlayer();
    await rerender(player(skip(true)));
    await blur('video-tv-surface');
    await focusOn('video-skip');
    await press('up');
    expect(state().controlsVisible).toBe(true);
    await setControlsVisible(false);
    expect(prefersFocus('video-skip')).toBe(true);
    expect(prefersFocus('video-tv-surface')).toBe(false);
  });

  it('takes the starting focus when it shows as the player mounts', async () => {
    await render(player(skip(true)));
    expect(prefersFocus('video-skip')).toBe(true);
    expect(prefersFocus('video-play-button')).toBe(false);
  });

  it('leaves the remote alone outside the player, and on the progress bar', async () => {
    const { rerender } = await render(player(skip(false)));
    await focusOn('video-play-button');
    await blur('video-play-button');
    await rerender(player(skip(true)));
    expect(prefersFocus('video-skip')).toBe(false);

    await rerender(player(skip(false)));
    await focusOn('video-progress-bar');
    await rerender(player(skip(true)));
    expect(prefersFocus('video-skip')).toBe(false);
  });

  it('hands the remote between a skip in the controls and one over the video as the controls come and go', async () => {
    const Skips = () => {
      const controlsVisible = useVideoSelector((video) => video.controlsVisible);
      return (
        <>
          <DefaultLayout
            slots={{
              beforeProgressBar: (
                <VideoPlayer.SkipButton testID="in-controls" label="Skip" visible={controlsVisible} onPress={onSkip} />
              ),
            }}
          />
          <VideoPlayer.Overlay>
            <VideoPlayer.SkipButton testID="over-video" label="Skip" visible={!controlsVisible} onPress={onSkip} />
          </VideoPlayer.Overlay>
        </>
      );
    };
    await render(player(<Skips />));
    await focusOn('video-play-button');
    await setControlsVisible(false);
    await blur('video-play-button');
    await focusOn('over-video');

    await press('up');
    expect(state().controlsVisible).toBe(true);
    expect(prefersFocus('in-controls')).toBe(true);
    expect(prefersFocus('video-play-button')).toBe(false);

    await blur('over-video');
    await focusOn('in-controls');
    await setControlsVisible(false);
    expect(prefersFocus('over-video')).toBe(true);
    expect(prefersFocus('video-tv-surface')).toBe(false);
  });

  it('stays out of the remote’s reach inside hidden controls', async () => {
    await render(
      player(<DefaultLayout slots={{ beforeProgressBar: <VideoPlayer.SkipButton label="Skip" onPress={onSkip} /> }} />)
    );
    expect(element('video-skip').props.focusable).toBe(true);
    await setControlsVisible(false);
    expect(element('video-skip').props.focusable).toBe(false);
  });
});

describe('scrubbing with the remote', () => {
  const sliderProps: SliderProps[] = [];
  const Slider = (props: SliderProps) => {
    if (props.variant === 'progress') sliderProps.push(props);
    return null;
  };
  const slider = () => sliderProps.at(-1)!;
  const seekSpy = () => lastPlayer().seekTo;

  const setUp = async () => {
    sliderProps.length = 0;
    await render(player(<DefaultLayout />, { Slider }));
    await load();
    await focusOn('video-progress-bar');
  };

  it('tells a custom slider where a press of left or right moved to, for a moment', async () => {
    await setUp();
    expect(slider()).toMatchObject({ scrubbing: false, scrubTime: undefined });
    await press('right');
    expect(seekSpy()).toHaveBeenLastCalledWith(10);
    expect(slider()).toMatchObject({ scrubbing: true, scrubTime: 10 });
    await press('left');
    expect(slider()).toMatchObject({ scrubbing: true, scrubTime: 0 });
    await wait(1000);
    expect(slider()).toMatchObject({ scrubbing: false, scrubTime: undefined });
  });

  it('shows a held scrub on the slider and seeks once, on release', async () => {
    await setUp();
    await press('longRight', 0);
    expect(slider()).toMatchObject({ value: 10, scrubbing: true, scrubTime: 10 });
    await wait(250);
    expect(slider()).toMatchObject({ value: 20, scrubbing: true, scrubTime: 20 });
    expect(seekSpy()).not.toHaveBeenCalled();

    await press('longRight', 1);
    expect(seekSpy()).toHaveBeenCalledTimes(1);
    expect(seekSpy()).toHaveBeenLastCalledWith(20);
    expect(slider()).toMatchObject({ scrubbing: true, scrubTime: 20 });
    await wait(1000);
    expect(slider()).toMatchObject({ scrubbing: false, scrubTime: undefined });
  });
});
