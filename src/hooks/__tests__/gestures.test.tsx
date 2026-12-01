import React from 'react';
import { act, render } from '@testing-library/react-native';
import { Dimensions } from 'react-native';
import { GestureHandlerRootView, State } from 'react-native-gesture-handler';
import { fireGestureHandler } from 'react-native-gesture-handler/jest-utils';
import { VideoProvider } from '../../providers';
import { VideoPlayer } from '../../components/VideoPlayer';
import { useDoubleTapGesture, type UseDoubleTapGestureReturn } from '../gestures/useDoubleTapGesture';
import { lastPlayer } from '../../../jest/fakeVideo';

let doubleTap: UseDoubleTapGestureReturn;
const DoubleTap = ({ onDoubleTapSeekStart }: { onDoubleTapSeekStart?: () => void }) => {
  doubleTap = useDoubleTapGesture({ doubleTapSeekInterval: 10, onDoubleTapSeekStart });
  return null;
};

const setUp = (onDoubleTapSeekStart?: () => void) =>
  render(
    <GestureHandlerRootView>
      <VideoProvider config={{ autoPlay: false, enableDoubleTapGestures: false }}>
        <VideoPlayer source={{ uri: 'https://example.com/movie.mp4' }}>
          <DoubleTap onDoubleTapSeekStart={onDoubleTapSeekStart} />
        </VideoPlayer>
      </VideoProvider>
    </GestureHandlerRootView>
  );

const width = Dimensions.get('window').width;
const doubleTapAt = (x: number) =>
  act(() =>
    fireGestureHandler(doubleTap.doubleTapGesture, [
      { state: State.BEGAN, x, y: 10 },
      { state: State.ACTIVE, x, y: 10 },
      { state: State.END, x, y: 10 },
    ])
  );

describe('useDoubleTapGesture', () => {
  afterEach(() => jest.useRealTimers());

  it('seeks by the interval on either half, adding up taps in a row in doubleTapValue', async () => {
    const onStart = jest.fn();
    await setUp(onStart);
    await act(() => lastPlayer().load());
    await act(() => lastPlayer().progress(30));

    await doubleTapAt(width * 0.9);
    expect(lastPlayer().seekTo).toHaveBeenLastCalledWith(40);
    expect(doubleTap.doubleTapValue.forward).toBe(10);
    expect(onStart).toHaveBeenCalledTimes(1);

    await doubleTapAt(width * 0.9);
    expect(lastPlayer().seekTo).toHaveBeenLastCalledWith(50);
    expect(doubleTap.doubleTapValue.forward).toBe(20);
    // Not in progress once the tap has ended
    expect(doubleTap.isDoubleTap).toBe(false);

    await doubleTapAt(width * 0.1);
    expect(lastPlayer().seekTo).toHaveBeenLastCalledWith(40);
    expect(doubleTap.doubleTapValue.backward).toBe(10);
  });

  it('adds up double taps a normal pace apart, and starts a new run after a pause', async () => {
    jest.useFakeTimers();
    await setUp();
    await act(() => lastPlayer().load());
    // The seek reaches the JS thread on a timer here, so each tap lets time pass
    const doubleTapThenWait = async (ms: number) => {
      await doubleTapAt(width * 0.9);
      await act(() => jest.advanceTimersByTime(ms));
    };
    // About as soon as a person double taps again, while the label still shows
    await doubleTapThenWait(650);
    await doubleTapThenWait(1);
    expect(doubleTap.doubleTapValue.forward).toBe(20);
    await act(() => jest.advanceTimersByTime(649));
    await doubleTapThenWait(1);
    expect(doubleTap.doubleTapValue.forward).toBe(30);
    // A pause ends the run
    await act(() => jest.advanceTimersByTime(1500));
    await doubleTapThenWait(1);
    expect(doubleTap.doubleTapValue.forward).toBe(10);
  });

  it('calls the latest onDoubleTapSeekStart', async () => {
    const first = jest.fn();
    const latest = jest.fn();
    const view = await setUp(first);
    await act(() => lastPlayer().load());
    await view.rerender(
      <GestureHandlerRootView>
        <VideoProvider config={{ autoPlay: false, enableDoubleTapGestures: false }}>
          <VideoPlayer source={{ uri: 'https://example.com/movie.mp4' }}>
            <DoubleTap onDoubleTapSeekStart={latest} />
          </VideoPlayer>
        </VideoProvider>
      </GestureHandlerRootView>
    );
    await doubleTapAt(width * 0.9);
    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledTimes(1);
  });
});
