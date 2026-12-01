import type { HostInstance } from 'react-native';
import type { TapGesture } from 'react-native-gesture-handler';
import type { AnimatedRef, useAnimatedStyle } from 'react-native-reanimated';
import type { UseDoubleTapGestureProps } from '../../types';
import { useStoreValue } from '../../utils/valueStore';
import { useDoubleTapSeek } from './useDoubleTapSeek';

/**
 * Return type for the useDoubleTapGesture hook. Written out rather than inferred: the refs' inferred
 * type names an internal React Native type, which published type definitions can't refer to.
 */
export interface UseDoubleTapGestureReturn {
  /** The gesture handler for double taps. */
  doubleTapGesture: TapGesture;
  /** Whether a double tap is in progress. */
  isDoubleTap: boolean;
  /** The seconds the current run of taps has seeked, forward and backward. */
  doubleTapValue: { forward: number; backward: number };
  /** A ref for the backward ripple animation container. */
  backwardRippleRef: AnimatedRef<HostInstance>;
  /** A ref for the forward ripple animation container. */
  forwardRippleRef: AnimatedRef<HostInstance>;
  /** The animated style for the backward ripple effect. */
  backwardAnimatedRipple: ReturnType<typeof useAnimatedStyle>;
  /** The animated style for the forward ripple effect. */
  forwardAnimatedRipple: ReturnType<typeof useAnimatedStyle>;
  /** The animated style for the forward seek label. */
  forwardAnimatedStyle: ReturnType<typeof useAnimatedStyle>;
  /** The animated style for the backward seek label. */
  backwardAnimatedStyle: ReturnType<typeof useAnimatedStyle>;
}

/**
 * A hook for handling double tap gestures to seek forward or backward in the video.
 *
 * @param props - The properties for the hook.
 * @returns An object with the following properties:
 * - `doubleTapGesture`: The gesture handler for double taps.
 * - `isDoubleTap`: A boolean indicating whether a double tap is in progress.
 * - `doubleTapValue`: An object with the forward and backward seek values.
 * - `backwardRippleRef`: A ref for the backward ripple animation container.
 * - `forwardRippleRef`: A ref for the forward ripple animation container.
 * - `backwardAnimatedRipple`: The animated style for the backward ripple effect.
 * - `forwardAnimatedRipple`: The animated style for the forward ripple effect.
 * - `forwardAnimatedStyle`: The animated style for the forward seek animation.
 * - `backwardAnimatedStyle`: The animated style for the backward seek animation.
 */
export const useDoubleTapGesture = (props: UseDoubleTapGestureProps = {}): UseDoubleTapGestureReturn => {
  const { active, seekValue, ...gesture } = useDoubleTapSeek(props);
  return { ...gesture, isDoubleTap: useStoreValue(active), doubleTapValue: useStoreValue(seekValue) };
};

export default useDoubleTapGesture;
