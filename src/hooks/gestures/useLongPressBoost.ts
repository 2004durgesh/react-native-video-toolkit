import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  useLongPressGesture as useGestureLongPress,
  type LongPressGesture,
  type LongPressGestureActiveEvent,
  type LongPressGestureConfig,
  type LongPressGestureDeactivateEvent,
} from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import type { UseLongPressGestureProps } from '../../types';
import { useVideoStore } from '../../providers/VideoProvider';
import { usePlayerCommands } from '../../providers/PlayerCommands';
import { useValueStore, type ValueStore } from '../../utils/valueStore';
import { BOOSTED_RATE } from './tap';

/** How long a press holds before playback speeds up. */
const BOOST_AFTER_MS = 2000;

/**
 * The long press's boost, with `isPlaybackRateIncreased` in a store rather than state, so the
 * component that owns the gesture doesn't re-render: only the badge that reads it does.
 *
 * The gesture times the press itself, on the native side, and activates after 2 seconds: the JS
 * thread hears of it only as the boost starts and ends, not on every touch. `GestureHandler` runs it
 * alongside the taps and the pan, which the press makes fail by holding still.
 *
 * @param {UseLongPressGestureProps} props - The hook's props.
 * @returns {{ longPressGesture: LongPressGesture, boosted: ValueStore<boolean> }} The gesture, and
 * whether a long press holds playback at the boosted rate.
 * @internal
 */
export const useLongPressBoost = ({
  onLongPressStart,
  onLongPressEnd,
  enabled = true,
}: UseLongPressGestureProps = {}): { longPressGesture: LongPressGesture; boosted: ValueStore<boolean> } => {
  const { setRate } = usePlayerCommands();
  const store = useVideoStore();
  // The rate picked before the 2x boost, so releasing goes back to it rather than to 1x
  const rateBeforeBoost = useRef(1);
  const boosted = useValueStore(false);
  // Read when called, so new callbacks don't rebuild the gesture
  const callbacks = useRef({ onLongPressStart, onLongPressEnd });
  useEffect(() => {
    callbacks.current = { onLongPressStart, onLongPressEnd };
  });

  const startBoost = useCallback(
    (event: LongPressGestureActiveEvent) => {
      rateBeforeBoost.current = store.getState().playbackRate;
      boosted.set(true);
      callbacks.current.onLongPressStart?.(event);
      setRate(BOOSTED_RATE);
    },
    [boosted, setRate, store]
  );

  const endBoost = useCallback(
    (event: LongPressGestureDeactivateEvent) => {
      if (!boosted.get()) return;
      setRate(rateBeforeBoost.current);
      callbacks.current.onLongPressEnd?.(event);
      boosted.set(false);
    },
    [boosted, setRate]
  );

  // Memoized: Gesture Handler sends the config to the native side whenever the object changes
  const config = useMemo<LongPressGestureConfig>(
    () => ({
      enabled,
      minDuration: BOOST_AFTER_MS,
      onActivate: (event) => {
        'worklet';
        scheduleOnRN(startBoost, event);
      },
      onDeactivate: (event) => {
        'worklet';
        scheduleOnRN(endBoost, event);
      },
    }),
    [enabled, startBoost, endBoost]
  );
  const longPressGesture = useGestureLongPress(config);

  return { longPressGesture, boosted };
};
