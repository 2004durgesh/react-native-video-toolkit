import { useCallback, useEffect, useMemo, useRef } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useVideoSelector, useVideoComponents } from '../../providers';
import { useVideoStore } from '../../providers/VideoProvider';
import { usePlayerCommands } from '../../providers/PlayerCommands';
import { useTestID } from '../../utils/testIDs';

export interface VolumeControlProps {
  width?: number;
  height?: number;
  thumbWidth?: number;
  trackColor?: string;
  progressColor?: string;
  style?: StyleProp<ViewStyle>;
  /** Callback fired when the volume changes. */
  onVolumeChange?: (volume: number) => void;
  /**
   * Identifies the control in end-to-end tests.
   * @default `video-volume`, with the player's `testID` in place of `video`
   */
  testID?: string;
}

/**
 * `VolumeControl` is a slider component that allows users to adjust the video's volume.
 * It provides a visual representation of the current volume level and allows for interactive changes.
 * It renders the `Slider` from `VideoProvider`'s `components` (`react-native-awesome-slider` by default)
 * and integrates with the video player's volume state.
 *
 * @param {VolumeControlProps} props - The props for the VolumeControl component.
 * @returns {React.ReactElement} A slider component for volume control.
 */
export const VolumeControl = ({
  width = 100,
  height = 4,
  thumbWidth = 12,
  trackColor,
  progressColor,
  style,
  onVolumeChange,
  testID,
}: VolumeControlProps): React.ReactElement => {
  const controlTestID = useTestID('volume', testID);
  const volume = useVideoSelector((state) => state.volume);
  const themeColors = useVideoSelector((state) => state.theme.colors);
  const { setVolume } = usePlayerCommands();
  const store = useVideoStore();
  const { Slider } = useVideoComponents();

  const onVolumeChangeRef = useRef(onVolumeChange);
  useEffect(() => {
    onVolumeChangeRef.current = onVolumeChange;
  });
  // In steps of 0.01, so a drag changes the volume (and re-renders) only when the step changes,
  // not on every frame; and the same function every render, so the slider keeps its gestures
  const updateVolume = useCallback(
    (value: number) => {
      const next = Math.round(value * 100) / 100;
      if (next === store.getState().volume) return;
      setVolume(next);
      onVolumeChangeRef.current?.(next);
    },
    [setVolume, store]
  );
  const colors = useMemo(
    () => ({
      active: progressColor ?? themeColors.sliderTrackActive,
      inactive: trackColor ?? themeColors.sliderTrackInactive,
      thumb: themeColors.sliderThumb,
    }),
    [progressColor, trackColor, themeColors]
  );

  return (
    <View style={style} testID={controlTestID}>
      <Slider
        variant="volume"
        value={volume}
        minimumValue={0}
        maximumValue={1}
        onValueChange={updateVolume}
        height={height}
        thumbWidth={thumbWidth}
        width={width}
        colors={colors}
      />
    </View>
  );
};
