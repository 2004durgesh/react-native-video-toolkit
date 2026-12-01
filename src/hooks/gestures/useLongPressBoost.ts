import { useMemo, useRef, useCallback, useEffect } from 'react';
import {
  useLongPressGesture as useGestureLongPress,
  type GestureTouchEvent,
  type LongPressGesture,
  type LongPressGestureConfig,
  type LongPressGestureFinalizeEvent,
} from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import type { UseLongPressGestureProps } from '../../types';
import { useVideoStore } from '../../providers/VideoProvider';
import { usePlayerCommands } from '../../providers/PlayerCommands';
import { useValueStore, type ValueStore } from '../../utils/valueStore';
import { BOOSTED_RATE } from './tap';

/**
 * The long press's boost, with `isPlaybackRateIncreased` in a store rather than state, so the
 * component that owns the gesture doesn't re-render on every touch: only the badge that reads it does.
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
  const longPressGestureStarted = useRef(false);
  // The rate picked before the 2x boost, so releasing goes back to it rather than to 1x
  const rateBeforeBoost = useRef(1);
  const boosted = useValueStore(false);
  // Read when called, so new callbacks don't rebuild the gesture
  const callbacks = useRef({ onLongPressStart, onLongPressEnd });
  useEffect(() => {
    callbacks.current = { onLongPressStart, onLongPressEnd };
  });
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const startLongPress = useCallback(
    (event: GestureTouchEvent) => {
      longPressGestureStarted.current = false;
      boosted.set(false);
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }

      timeoutRef.current = setTimeout(() => {
        longPressGestureStarted.current = true;
        rateBeforeBoost.current = store.getState().playbackRate;
        boosted.set(true);
        callbacks.current.onLongPressStart?.(event);
        setRate(BOOSTED_RATE);
      }, 2000);
    },
    [boosted, setRate, store]
  );

  const endLongPress = useCallback(
    (event: LongPressGestureFinalizeEvent) => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      if (longPressGestureStarted.current) {
        setRate(rateBeforeBoost.current);
        callbacks.current.onLongPressEnd?.(event);
        longPressGestureStarted.current = false;
        boosted.set(false);
      }
    },
    [boosted, setRate]
  );

  // Memoized: Gesture Handler sends the config to the native side whenever the object changes
  const config = useMemo<LongPressGestureConfig>(
    () => ({
      enabled,
      onTouchesDown: (event) => {
        'worklet';
        scheduleOnRN(startLongPress, event);
      },
      onFinalize: (event) => {
        'worklet';
        scheduleOnRN(endLongPress, event);
      },
    }),
    [enabled, startLongPress, endLongPress]
  );
  const longPressGesture = useGestureLongPress(config);

  return { longPressGesture, boosted };
};
