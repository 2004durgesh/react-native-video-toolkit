import { useMemo, type ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { Slider } from 'react-native-awesome-slider';
import type { ProgressBarSegment, SliderProps } from '../../types';
import { webDependencies } from '../../utils/platform';

/**
 * Props for {@link SliderView}: the slider props, with the value and the buffered value as shared
 * values.
 * @internal
 */
export interface SliderViewProps extends Omit<SliderProps, 'variant' | 'value' | 'bufferedValue'> {
  progress: SharedValue<number>;
  cache?: SharedValue<number>;
}

const renderNoBubble = () => null;

type RenderContainer = NonNullable<ComponentProps<typeof Slider>['renderContainer']>;

/**
 * The track as awesome-slider draws it, with the segments between the buffered and the played parts.
 * They sit in a box inset by half the thumb, as the played part ends at the thumb's centre.
 */
const segmentedTrack = (
  segments: ProgressBarSegment[] | undefined,
  minimumValue: number,
  maximumValue: number,
  thumbWidth: number,
  color: string | undefined
): RenderContainer | undefined => {
  const range = maximumValue - minimumValue;
  if (!segments?.length || range <= 0) return undefined;
  const percent = (time: number) =>
    ((Math.min(Math.max(time, minimumValue), maximumValue) - minimumValue) / range) * 100;
  const marks = segments
    .map(({ start, end }) => ({ left: percent(start), width: percent(end) - percent(start) }))
    .filter(({ width }) => width > 0);
  if (marks.length === 0) return undefined;
  const inset = { left: thumbWidth / 2, right: thumbWidth / 2 };
  return ({ style, seekStyle, cacheXStyle, heartbeatStyle }) => (
    <Animated.View style={style}>
      <Animated.View style={cacheXStyle} />
      <Animated.View style={heartbeatStyle} />
      <View style={[styles.segments, inset]}>
        {marks.map(({ left, width }, index) => (
          <View
            key={index}
            style={[styles.segment, { left: `${left}%`, width: `${width}%`, backgroundColor: color }]}
          />
        ))}
      </View>
      <Animated.View style={seekStyle} />
    </Animated.View>
  );
};

/**
 * The default slider's view, driven by shared values. `ProgressBar` passes the progress store's
 * shared values, so the thumb follows playback on the UI thread without a React render.
 * @internal
 */
export const SliderView = ({
  progress,
  cache,
  minimumValue,
  maximumValue,
  onValueChange,
  onSlidingStart,
  onSlidingComplete,
  height,
  thumbWidth,
  width,
  colors,
  segments,
}: SliderViewProps): React.ReactElement => {
  const min = useDerivedValue(() => minimumValue, webDependencies([minimumValue]));
  const max = useDerivedValue(() => maximumValue, webDependencies([maximumValue]));
  const theme = useMemo(
    () => ({
      minimumTrackTintColor: colors.active,
      maximumTrackTintColor: colors.inactive,
      bubbleBackgroundColor: colors.thumb,
      cacheTrackTintColor: colors.buffered,
    }),
    [colors.active, colors.inactive, colors.thumb, colors.buffered]
  );
  const containerStyle = useMemo(() => ({ height, borderRadius: height / 2 }), [height]);
  // A given width goes on the slider's own view, which awesome-slider measures to map touches; the
  // track fills it. On the track, the touch area stayed wider than the track.
  const sliderStyle = useMemo(() => (width !== undefined ? { width } : undefined), [width]);
  const renderContainer = useMemo(
    () => segmentedTrack(segments, minimumValue, maximumValue, thumbWidth, colors.segment),
    [segments, minimumValue, maximumValue, thumbWidth, colors.segment]
  );

  return (
    <Slider
      progress={progress}
      minimumValue={min}
      maximumValue={max}
      cache={cache}
      onSlidingStart={onSlidingStart}
      onSlidingComplete={onSlidingComplete}
      onValueChange={onValueChange}
      theme={theme}
      renderBubble={renderNoBubble}
      thumbWidth={thumbWidth}
      containerStyle={containerStyle}
      style={sliderStyle}
      renderContainer={renderContainer}
    />
  );
};

/**
 * The toolkit's default `Slider`, built on `react-native-awesome-slider`.
 *
 * @param {SliderProps} props - The props for the slider.
 * @returns {React.ReactElement} The slider component.
 */
export const DefaultSlider = ({
  value,
  bufferedValue,
  variant: _variant,
  ...rest
}: SliderProps): React.ReactElement => {
  // react-native-awesome-slider works with shared values; derive them from the plain props.
  const progress = useDerivedValue(() => value, webDependencies([value]));
  const cache = useDerivedValue(() => bufferedValue ?? 0, webDependencies([bufferedValue]));

  return <SliderView {...rest} progress={progress} cache={bufferedValue !== undefined ? cache : undefined} />;
};

const styles = StyleSheet.create({
  segments: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    pointerEvents: 'none',
  },
  segment: {
    position: 'absolute',
    top: 0,
    bottom: 0,
  },
});
