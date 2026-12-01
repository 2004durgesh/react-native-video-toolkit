import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Pressable, View, StyleSheet, type ViewStyle, type StyleProp } from 'react-native';
import { usePlayerCommands } from '../../providers/PlayerCommands';
import { useHeldProgress, useProgressStore } from '../../providers/ProgressStore';
import { useVideoSelector, useVideoComponents } from '../../providers';
import { useControlsController } from '../../providers/ControlsController';
import { DefaultSlider, SliderView } from '../defaults/DefaultSlider';
import { useFadeShown } from '../common/fade';
import { TRAP_FOCUS_HORIZONTAL, useTVFocusable, useTVScrub } from '../../tv/TVFocus';
import type { ProgressBarSegment } from '../../types';
import { PlatformUtils } from '../../utils/platform';
import { useTestID } from '../../utils/testIDs';

export interface ProgressBarProps {
  height?: number;
  thumbWidth?: number;
  style?: StyleProp<ViewStyle>;
  /** Callback fired when the user starts seeking. */
  onSeekStart?: () => void;
  /** Callback fired when the user finishes seeking, with the time in whole seconds. */
  onSeekEnd?: (time: number) => void;
  /** Callback fired when the seek position changes, with the time in whole seconds. */
  onSeek?: (time: number) => void;
  /**
   * Parts of the video to mark on the bar, such as its intro and outro, in seconds. A custom
   * `Slider` gets them as its `segments`.
   */
  segments?: ProgressBarSegment[];
  /**
   * Identifies the bar in end-to-end tests.
   * @default `video-progress-bar`, with the player's `testID` in place of `video`
   */
  testID?: string;
}

/** The least time between two seeks while dragging, so a drag doesn't seek on every frame. */
const DRAG_SEEK_INTERVAL_MS = 150;

/**
 * Everything the slider gets except the position, shared by both ways of rendering the bar. The
 * callbacks and colours keep their identity across renders, so a slider that builds its gestures
 * from them doesn't rebuild them.
 */
const useProgressBarSlider = ({
  height = 4,
  thumbWidth = 12,
  onSeekStart,
  onSeekEnd,
  onSeek,
  segments,
}: ProgressBarProps) => {
  const duration = useVideoSelector((state) => state.duration);
  const { seek } = usePlayerCommands();
  const progress = useProgressStore();
  const { show: showControls } = useControlsController();
  const themeColors = useVideoSelector((state) => state.theme.colors);

  // Read when called, so new callbacks from the app don't give the slider new ones
  const callbacks = useRef({ onSeekStart, onSeekEnd, onSeek });
  useEffect(() => {
    callbacks.current = { onSeekStart, onSeekEnd, onSeek };
  });

  // While dragging, the bar holds the dragged time (the player's reports would pull the thumb back),
  // and the player seeks at most every DRAG_SEEK_INTERVAL_MS, then once more where the drag ends
  const drag = useRef({ time: null as number | null, sought: null as number | null, at: 0 });
  const trailingSeek = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelTrailingSeek = () => {
    if (trailingSeek.current) clearTimeout(trailingSeek.current);
    trailingSeek.current = null;
  };
  const seekTo = useCallback(
    (time: number) => {
      drag.current.sought = time;
      drag.current.at = Date.now();
      seek(time);
    },
    [seek]
  );
  const endDrag = useCallback(() => {
    cancelTrailingSeek();
    if (drag.current.time !== null) progress.setPreview(null);
    drag.current = { time: null, sought: null, at: 0 };
  }, [progress]);
  // A drag cut short by unmounting mustn't leave the position held
  useEffect(() => endDrag, [endDrag]);

  const onSlidingStart = useCallback(() => {
    endDrag();
    showControls();
    callbacks.current.onSeekStart?.();
  }, [endDrag, showControls]);

  const onValueChange = useCallback(
    (value: number) => {
      const time = Math.round(value);
      if (time === drag.current.time) return;
      drag.current.time = time;
      progress.setPreview(time);
      showControls();
      callbacks.current.onSeek?.(time);
      cancelTrailingSeek();
      const wait = drag.current.at + DRAG_SEEK_INTERVAL_MS - Date.now();
      if (wait <= 0) {
        seekTo(time);
      } else {
        trailingSeek.current = setTimeout(() => seekTo(time), wait);
      }
    },
    [progress, seekTo, showControls]
  );

  const onSlidingComplete = useCallback(
    (value: number) => {
      const time = Math.round(value);
      const sought = drag.current.sought;
      endDrag();
      if (sought !== time) seek(time);
      showControls();
      callbacks.current.onSeekEnd?.(time);
    },
    [endDrag, seek, showControls]
  );

  const colors = useMemo(
    () => ({
      active: themeColors.sliderTrackActive,
      inactive: themeColors.sliderTrackInactive,
      buffered: themeColors.sliderTrackCache,
      thumb: themeColors.sliderThumb,
      segment: themeColors.sliderSegment,
    }),
    [themeColors]
  );

  return {
    minimumValue: 0,
    maximumValue: duration,
    onSlidingStart,
    onSlidingComplete,
    onValueChange,
    height,
    thumbWidth,
    segments,
    colors,
  };
};

/**
 * The default slider reads the progress store's shared values on the UI thread, so playback moves
 * the thumb without re-rendering the bar.
 */
const SharedValueProgressBar = (props: ProgressBarProps): React.ReactElement => {
  const slider = useProgressBarSlider(props);
  const progressStore = useProgressStore();

  return (
    <View style={[styles.container, props.style]} testID={props.testID}>
      <SliderView
        {...slider}
        progress={progressStore.shared.currentTime}
        cache={progressStore.shared.playableDuration}
      />
    </View>
  );
};

/**
 * A custom `Slider` takes the position as plain numbers, so this bar re-renders on every progress event while it
 * shows. Faded out with the controls it stays mounted, and holds its position until they show again.
 * On TV it also tells the slider where the remote is scrubbing to, for a seek preview.
 */
const PropsProgressBar = (props: ProgressBarProps): React.ReactElement => {
  const slider = useProgressBarSlider(props);
  const { currentTime, playableDuration } = useHeldProgress(useFadeShown());
  const scrubTime = useTVScrub();
  const { Slider } = useVideoComponents();

  return (
    <View style={[styles.container, props.style]} testID={props.testID}>
      <Slider
        {...slider}
        variant="progress"
        value={currentTime}
        bufferedValue={playableDuration}
        scrubbing={scrubTime !== null}
        scrubTime={scrubTime ?? undefined}
      />
    </View>
  );
};

/**
 * The bar as the TV remote sees it: something to focus, highlighted while focused. Left and right
 * then seek and select plays or pauses, which the player's remote listener does.
 */
const TVProgressFocus = ({ children }: { children: ReactNode }): React.ReactElement => {
  const tvFocusColor = useVideoSelector((state) => state.theme.colors.tvFocus);
  const tv = useTVFocusable('progress', 'progress');

  // Left and right seek here, so they mustn't also move the focus off the bar
  return (
    <View collapsable={false} {...TRAP_FOCUS_HORIZONTAL}>
      <Pressable {...tv.props} style={[styles.tvFocusFrame, tv.focused && { backgroundColor: tvFocusColor }]}>
        {children}
      </Pressable>
    </View>
  );
};

/**
 * A seek bar for the video's position, with the buffered part shown behind it and `segments` marked
 * on it. Dragging it seeks as it goes and shows the controls.
 *
 * @param {ProgressBarProps} props - The props for the component.
 * @returns {React.ReactElement} - The progress bar component.
 */
export const ProgressBar = (props: ProgressBarProps): React.ReactElement => {
  const { Slider } = useVideoComponents();
  const testID = useTestID('progress-bar', props.testID);
  const bar =
    Slider === DefaultSlider ? (
      <SharedValueProgressBar {...props} testID={testID} />
    ) : (
      <PropsProgressBar {...props} testID={testID} />
    );
  return PlatformUtils.isTV() ? <TVProgressFocus>{bar}</TVProgressFocus> : bar;
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  tvFocusFrame: {
    borderRadius: 999,
  },
});
