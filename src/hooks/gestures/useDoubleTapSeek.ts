import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { HostInstance } from 'react-native';
import { usePlayerWidth } from './usePlayerWidth';
import { useTapGesture, type TapGestureConfig } from 'react-native-gesture-handler';
import {
  Easing,
  Extrapolation,
  interpolate,
  measure,
  useAnimatedRef,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import type { UseDoubleTapGestureProps } from '../../types';
import { usePlayerCommands } from '../../providers/PlayerCommands';
import { webDependencies } from '../../utils/platform';
import { useValueStore, type ValueStore } from '../../utils/valueStore';
import { DEFAULT_SEEK_INTERVAL, TAP_MAX_DISTANCE, TAP_MAX_DURATION } from './tap';
import type { UseDoubleTapGestureReturn } from './useDoubleTapGesture';

/** The seconds the current run of double taps has seeked, forward and backward. @internal */
export type DoubleTapValue = UseDoubleTapGestureReturn['doubleTapValue'];

/** What `useDoubleTapSeek` returns: `useDoubleTapGesture`'s values, with the changing ones in stores. @internal */
export interface DoubleTapSeek extends Omit<UseDoubleTapGestureReturn, 'isDoubleTap' | 'doubleTapValue'> {
  /** Whether a double tap is in progress. */
  active: ValueStore<boolean>;
  /** The seconds the current run of taps has seeked, for the labels. */
  seekValue: ValueStore<DoubleTapValue>;
}

/**
 * How soon a double tap on the same side has to follow the last one to add to its run: a little
 * longer than the label shows, so tapping again while it shows always adds up. With a shorter window,
 * double taps at a normal pace each started a new run and the label stayed at the interval.
 */
const RUN_WINDOW_MS = 1000;

/**
 * How long a tap's label and ripple last. Each is one timing from 0 to 1 that its styles follow: a
 * sequence of animations settles partway (the label at full opacity), and Reanimated syncs settled
 * values back into React, so nonstop taps could leave the label stuck on screen. A single timing
 * settles only at its end, where everything is hidden.
 */
const LABEL_MS = 800;
const RIPPLE_MS = 500;
const linear = { easing: Easing.linear };

/** The label: shown at once, popping to 1.2x and back, then fading out over its last 30%. */
const labelStyle = (progress: number) => {
  'worklet';
  return {
    opacity: interpolate(progress, [0, 0.7, 1], [1, 1, 0], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(progress, [0, 0.15, 0.35], [1, 1.2, 1], Extrapolation.CLAMP) }],
  };
};

const INITIAL_VALUE: DoubleTapValue = { forward: 0, backward: 0 };
const sameValue = (a: DoubleTapValue, b: DoubleTapValue) => a.forward === b.forward && a.backward === b.backward;

/**
 * The double tap's seek, with `isDoubleTap` and `doubleTapValue` in stores rather than state, so the
 * component that owns the gesture doesn't re-render on every tap: only the labels that read them do.
 *
 * @param {UseDoubleTapGestureProps} props - The hook's props.
 * @returns {DoubleTapSeek} The gesture, its stores, and the ripples' and labels' refs and styles.
 * @internal
 */
export const useDoubleTapSeek = ({
  doubleTapSeekInterval = DEFAULT_SEEK_INTERVAL,
  onDoubleTapSeekStart,
  onDoubleTapSeekEnd,
  enabled = true,
}: UseDoubleTapGestureProps = {}): DoubleTapSeek => {
  const playerWidth = usePlayerWidth();
  const commands = usePlayerCommands();
  const active = useValueStore(false);
  const seekValue = useValueStore<DoubleTapValue>(INITIAL_VALUE, sameValue);
  const animationTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (animationTimeoutRef.current) clearTimeout(animationTimeoutRef.current);
    },
    []
  );
  // Read when called, so new callbacks don't rebuild the gesture
  const callbacks = useRef({ onDoubleTapSeekStart, onDoubleTapSeekEnd });
  useEffect(() => {
    callbacks.current = { onDoubleTapSeekStart, onDoubleTapSeekEnd };
  });

  // 1 is hidden: each tap runs its label from 0 to 1
  const forwardLabel = useSharedValue(1);
  const backwardLabel = useSharedValue(1);

  const consecutiveTapCount = useRef({
    forward: 0,
    backward: 0,
    lastDirection: null as 'forward' | 'backward' | null,
    lastTapTime: 0,
  });

  const forwardTranslateX = useSharedValue(0);
  const forwardTranslateY = useSharedValue(0);
  const backwardTranslateX = useSharedValue(0);
  const backwardTranslateY = useSharedValue(0);

  // The ripple grows from the finger as it fades: 0 is a new tap, 1 is gone
  const ripple = useSharedValue(1);

  // Radius that covers each ripple container, measured once per tap rather than on every frame
  const forwardRadius = useSharedValue(0);
  const backwardRadius = useSharedValue(0);

  const backwardRippleRef = useAnimatedRef<HostInstance>();
  const forwardRippleRef = useAnimatedRef<HostInstance>();
  const activeDirection = useSharedValue<'forward' | 'backward' | null>(null);

  const resetConsecutiveCount = useCallback(
    (direction: 'forward' | 'backward') => {
      consecutiveTapCount.current = {
        forward: 0,
        backward: 0,
        lastDirection: null,
        lastTapTime: 0,
      };
      seekValue.set({ ...seekValue.get(), [direction]: doubleTapSeekInterval });
    },
    [doubleTapSeekInterval, seekValue]
  );

  // The label itself pops on the UI thread as the tap lands (in `onActivate`); this ends the run
  const showTapAnimation = useCallback(
    (direction: 'forward' | 'backward') => {
      if (animationTimeoutRef.current) {
        clearTimeout(animationTimeoutRef.current);
      }
      animationTimeoutRef.current = setTimeout(() => resetConsecutiveCount(direction), RUN_WINDOW_MS);
    },
    [resetConsecutiveCount]
  );

  const handleSeek = useCallback(
    (direction: 'forward' | 'backward') => {
      const seekAmount = direction === 'forward' ? doubleTapSeekInterval : -doubleTapSeekInterval;
      if (!commands.seekBy(seekAmount)) return;

      const now = Date.now();
      const timeSinceLastTap = now - consecutiveTapCount.current.lastTapTime;
      const isConsecutive = timeSinceLastTap < RUN_WINDOW_MS && direction === consecutiveTapCount.current.lastDirection;

      if (isConsecutive) {
        consecutiveTapCount.current[direction]++;
        seekValue.set({
          ...seekValue.get(),
          [direction]: doubleTapSeekInterval * (consecutiveTapCount.current[direction] + 1),
        });
      } else {
        consecutiveTapCount.current = {
          forward: 0,
          backward: 0,
          lastDirection: direction,
          lastTapTime: now,
        };
        seekValue.set({ ...seekValue.get(), [direction]: doubleTapSeekInterval });
      }

      consecutiveTapCount.current.lastDirection = direction;
      consecutiveTapCount.current.lastTapTime = now;

      showTapAnimation(direction);
    },
    [commands, doubleTapSeekInterval, seekValue, showTapAnimation]
  );

  // One trip to the JS thread as a double tap starts, and one as it ends
  const activate = useCallback(
    (direction: 'forward' | 'backward') => {
      active.set(true);
      callbacks.current.onDoubleTapSeekStart?.();
      handleSeek(direction);
    },
    [active, handleSeek]
  );
  const deactivate = useCallback(() => {
    active.set(false);
    callbacks.current.onDoubleTapSeekEnd?.();
  }, [active]);

  // Memoized: Gesture Handler sends the config to the native side whenever the object changes
  const config = useMemo<TapGestureConfig>(
    () => ({
      enabled,
      numberOfTaps: 2,
      maxDuration: TAP_MAX_DURATION,
      maxDistance: TAP_MAX_DISTANCE,
      onActivate: (event) => {
        'worklet';
        const midPoint = playerWidth / 2;
        const direction = event.x < midPoint ? 'backward' : 'forward';
        activeDirection.value = direction;

        // The tap inside the ripple's container, which is offset from the player, so the ripple
        // grows from the finger; and the radius that covers the container
        const box = measure(direction === 'forward' ? forwardRippleRef : backwardRippleRef);
        const originX = box ? box.x : direction === 'forward' ? midPoint : 0;
        const originY = box ? box.y : 0;
        const radius = box ? Math.sqrt(box.width ** 2 + box.height ** 2) : 0;
        if (direction === 'forward') {
          forwardTranslateX.value = event.x - originX;
          forwardTranslateY.value = event.y - originY;
          if (radius) forwardRadius.value = radius;
        } else {
          backwardTranslateX.value = event.x - originX;
          backwardTranslateY.value = event.y - originY;
          if (radius) backwardRadius.value = radius;
        }

        ripple.value = 0;
        ripple.value = withTiming(1, { duration: RIPPLE_MS, ...linear });
        // The label pops with the ripple, rather than a trip to the JS thread later
        const label = direction === 'forward' ? forwardLabel : backwardLabel;
        label.value = 0;
        label.value = withTiming(1, { duration: LABEL_MS, ...linear });

        scheduleOnRN(activate, direction);
      },
      onDeactivate: () => {
        'worklet';
        scheduleOnRN(deactivate);
      },
    }),
    [
      enabled,
      activeDirection,
      forwardTranslateX,
      forwardTranslateY,
      backwardTranslateX,
      backwardTranslateY,
      forwardRippleRef,
      backwardRippleRef,
      forwardRadius,
      backwardRadius,
      ripple,
      forwardLabel,
      backwardLabel,
      activate,
      deactivate,
      playerWidth,
    ]
  );
  const doubleTapGesture = useTapGesture(config);

  const backwardAnimatedRipple = useAnimatedStyle(
    () => {
      const radius = backwardRadius.value;
      if (activeDirection.value !== 'backward' || radius === 0) {
        return { opacity: 0 };
      }
      const diameter = radius * 2;

      return {
        width: diameter,
        height: diameter,
        borderRadius: radius,
        backgroundColor: 'white',
        position: 'absolute',
        top: 0,
        left: 0,
        zIndex: 1,
        opacity: 0.4 * (1 - ripple.value),
        transform: [
          { translateX: backwardTranslateX.value - radius },
          { translateY: backwardTranslateY.value - radius },
          { scale: ripple.value },
        ],
      };
    },
    webDependencies([activeDirection, backwardRadius, backwardTranslateX, backwardTranslateY, ripple])
  );

  const forwardAnimatedRipple = useAnimatedStyle(
    () => {
      const radius = forwardRadius.value;
      if (activeDirection.value !== 'forward' || radius === 0) {
        return { opacity: 0 };
      }
      const diameter = radius * 2;

      return {
        width: diameter,
        height: diameter,
        borderRadius: radius,
        backgroundColor: 'white',
        position: 'absolute',
        top: 0,
        left: 0,
        zIndex: 1,
        opacity: 0.4 * (1 - ripple.value),
        transform: [
          { translateX: forwardTranslateX.value - radius },
          { translateY: forwardTranslateY.value - radius },
          { scale: ripple.value },
        ],
      };
    },
    webDependencies([activeDirection, forwardRadius, forwardTranslateX, forwardTranslateY, ripple])
  );

  const forwardAnimatedStyle = useAnimatedStyle(() => labelStyle(forwardLabel.value), webDependencies([forwardLabel]));

  const backwardAnimatedStyle = useAnimatedStyle(
    () => labelStyle(backwardLabel.value),
    webDependencies([backwardLabel])
  );

  return {
    doubleTapGesture,
    active,
    seekValue,
    backwardRippleRef,
    forwardRippleRef,
    backwardAnimatedRipple,
    forwardAnimatedRipple,
    forwardAnimatedStyle,
    backwardAnimatedStyle,
  };
};
