import { useMemo } from 'react';
import { usePlayerWidth } from './usePlayerWidth';
import { usePanGesture as useGesturePan, type PanGestureConfig } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import type { UsePanGestureProps } from '../../types';
import { callFrameCallback, useFrameCallback, useJSCallback } from './gestureCallback';

/** How far (px) or how fast (px/s) a vertical pan must end to count as a swipe. */
const SWIPE_DISTANCE = 60;
const SWIPE_VELOCITY = 800;

/**
 * A hook for vertical pans on the player, reported for its left and right halves, and for swipes up
 * and down. A pan callback that's a worklet (it starts with `'worklet'`) runs on the UI thread on
 * every frame of the pan; a plain function runs on the JS thread.
 *
 * @param props - The properties for the hook.
 * @returns An object with the following properties:
 * - `verticalPanGesture`: The gesture handler for vertical pans.
 */
export const usePanGesture = ({
  onLeftVerticalPan,
  onRightVerticalPan,
  onGlobalVerticalPan,
  onSwipeUp,
  onSwipeDown,
  enabled = true,
}: UsePanGestureProps = {}) => {
  const playerWidth = usePlayerWidth();
  // Worklets run on the UI thread on every frame; plain functions are called on the JS thread through
  // functions that never change, so new inline callbacks don't rebuild the gesture
  const { worklet: leftWorklet, js: leftJS } = useFrameCallback(onLeftVerticalPan);
  const { worklet: rightWorklet, js: rightJS } = useFrameCallback(onRightVerticalPan);
  const { worklet: globalWorklet, js: globalJS } = useFrameCallback(onGlobalVerticalPan);
  const swipeUp = useJSCallback(onSwipeUp);
  const swipeDown = useJSCallback(onSwipeDown);
  const swipeUpJS = swipeUp.present ? swipeUp.js : undefined;
  const swipeDownJS = swipeDown.present ? swipeDown.js : undefined;

  // Memoized: Gesture Handler sends the config to the native side whenever the object changes
  const config = useMemo<PanGestureConfig>(
    () => ({
      enabled,
      activeOffsetY: [-10, 10],
      onUpdate: (event) => {
        'worklet';
        if (globalWorklet || globalJS) {
          callFrameCallback(globalWorklet, globalJS, event);
          return;
        }
        if (event.x < playerWidth / 2) callFrameCallback(leftWorklet, leftJS, event);
        else callFrameCallback(rightWorklet, rightJS, event);
      },
      onDeactivate: (event) => {
        'worklet';
        const isUp = event.translationY < -SWIPE_DISTANCE || event.velocityY < -SWIPE_VELOCITY;
        const isDown = event.translationY > SWIPE_DISTANCE || event.velocityY > SWIPE_VELOCITY;
        if (isUp && swipeUpJS) scheduleOnRN(swipeUpJS);
        else if (isDown && swipeDownJS) scheduleOnRN(swipeDownJS);
      },
    }),
    [enabled, playerWidth, leftWorklet, leftJS, rightWorklet, rightJS, globalWorklet, globalJS, swipeUpJS, swipeDownJS]
  );
  const verticalPanGesture = useGesturePan(config);

  return {
    verticalPanGesture,
  };
};

export default usePanGesture;
