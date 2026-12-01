import type { UseLongPressGestureProps } from '../../types';
import { useStoreValue } from '../../utils/valueStore';
import { useLongPressBoost } from './useLongPressBoost';

/**
 * A hook for handling long press gestures to temporarily increase playback rate.
 *
 * @returns An object with the following properties:
 * - `longPressGesture`: The gesture handler for long presses.
 * - `isPlaybackRateIncreased`: Whether a long press is holding playback at the boosted rate.
 */
export const useLongPressGesture = (props: UseLongPressGestureProps = {}) => {
  const { longPressGesture, boosted } = useLongPressBoost(props);
  return { longPressGesture, isPlaybackRateIncreased: useStoreValue(boosted) };
};

export default useLongPressGesture;
