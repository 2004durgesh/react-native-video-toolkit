import { useMemo } from 'react';
import { useControlsController } from '../../providers/ControlsController';
import { useTapGesture, type TapGestureConfig } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import type { UseSingleTapGestureProps } from '../../types';
import { TAP_MAX_DISTANCE, TAP_MAX_DURATION } from './tap';
import { useJSCallback } from './gestureCallback';

/**
 * A hook for handling single tap gestures to toggle the visibility of the video controls.
 *
 * @returns An object with the following properties:
 * - `singleTapGesture`: The gesture handler for single taps.
 */
export const useSingleTapGesture = ({ onSingleTap, enabled = true }: UseSingleTapGestureProps = {}) => {
  // The controller directly: `useControlsVisibility()` would re-render this on every toggle
  const { toggle: toggleControls } = useControlsController();
  // Called through a function that never changes, so a new inline callback doesn't rebuild the gesture
  const singleTap = useJSCallback(onSingleTap);
  const singleTapJS = singleTap.present ? singleTap.js : undefined;
  // Memoized: Gesture Handler sends the config to the native side whenever the object changes
  const config = useMemo<TapGestureConfig>(
    () => ({
      enabled,
      maxDuration: TAP_MAX_DURATION,
      maxDistance: TAP_MAX_DISTANCE,
      numberOfTaps: 1,
      onDeactivate: (event) => {
        'worklet';
        scheduleOnRN(toggleControls);
        if (singleTapJS) {
          scheduleOnRN(singleTapJS, event);
        }
      },
    }),
    [enabled, toggleControls, singleTapJS]
  );
  const singleTapGesture = useTapGesture(config);
  return { singleTapGesture };
};

export default useSingleTapGesture;
