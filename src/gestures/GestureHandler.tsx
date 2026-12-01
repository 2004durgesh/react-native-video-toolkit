import { usePanGesture, useSingleTapGesture } from '../hooks';
import { useDoubleTapSeek, type DoubleTapValue } from '../hooks/gestures/useDoubleTapSeek';
import { useLongPressBoost } from '../hooks/gestures/useLongPressBoost';
import React, { type FC, type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, useExclusiveGestures, useSimultaneousGestures } from 'react-native-gesture-handler';
import Animated, { FadeInUp, FadeOutDown } from 'react-native-reanimated';
import { useVideoSelector } from '../providers';
import type { GestureHandlerProps } from '../types';
import { webSafeAnimation } from '../utils/platform';
import { BOOSTED_RATE, DEFAULT_SEEK_INTERVAL } from '../hooks/gestures/tap';
import { useStoreValue, type ValueStore } from '../utils/valueStore';

export const SeekText: FC<{ children: ReactNode }> = ({ children }) => {
  return <Text style={styles.seekText}>{children}</Text>;
};

export const OverlayedView = React.forwardRef<
  any,
  {
    children: ReactNode;
    style: StyleProp<ViewStyle>;
  }
>(({ children, style }, ref) => {
  return (
    <Animated.View ref={ref as any} style={[styles.overlayedView, style]}>
      {children}
    </Animated.View>
  );
});

/** A double tap's "+10s" or "-10s", re-rendering alone as the taps add up. */
const SeekLabel = ({ value, direction }: { value: ValueStore<DoubleTapValue>; direction: keyof DoubleTapValue }) => {
  const seconds = useStoreValue(value, (current) => current[direction]);
  return <SeekText>{`${direction === 'forward' ? '+' : '-'}${seconds}s`}</SeekText>;
};

/** The "2x" badge while a long press holds the boosted rate. */
const BoostBadge = ({ boosted }: { boosted: ValueStore<boolean> }) => {
  const shown = useStoreValue(boosted);
  const background = useVideoSelector((state) => state.theme.colors.badgeBackground);
  if (!shown) return null;
  return (
    <Animated.View
      entering={webSafeAnimation(FadeInUp.duration(250))}
      exiting={webSafeAnimation(FadeOutDown.duration(200))}
      style={styles.badgeContainer}>
      <Text style={[styles.badgeText, { backgroundColor: background }]}>{BOOSTED_RATE}x</Text>
    </Animated.View>
  );
};

/**
 * The player's gestures: a tap toggles the controls, a double tap on either half seeks, vertical
 * pans and swipes call your handlers, and a long press plays at 2x until released.
 */
export const GestureHandler: FC<GestureHandlerProps> = ({
  doubleTapSeekInterval = DEFAULT_SEEK_INTERVAL,
  onDoubleTapSeekStart,
  onDoubleTapSeekEnd,
  onSingleTap,
  onLongPressStart,
  onLongPressEnd,
  onLeftVerticalPan,
  onRightVerticalPan,
  onGlobalVerticalPan,
  onSwipeUp,
  onSwipeDown,
  children,
}) => {
  const enableDoubleTapGestures = useVideoSelector((state) => state.config.enableDoubleTapGestures);
  const enablePanGestures = useVideoSelector((state) => state.config.enablePanGestures);
  // While the source has ended the player's gestures are off: an UpNext card covers the video
  // then, and taps on it would also seek or toggle the controls behind it. Playing again turns
  // them back on.
  const ended = useVideoSelector((state) => state.ended);
  const doubleTapEnabled = !ended && Boolean(enableDoubleTapGestures);
  const panEnabled = !ended && Boolean(enablePanGestures);
  // The seek labels and the badge read their values themselves, so a tap doesn't re-render this,
  // which would also give the detector a new composed gesture
  const {
    doubleTapGesture,
    seekValue,
    backwardRippleRef,
    forwardRippleRef,
    backwardAnimatedRipple,
    forwardAnimatedRipple,
    forwardAnimatedStyle,
    backwardAnimatedStyle,
  } = useDoubleTapSeek({
    doubleTapSeekInterval,
    onDoubleTapSeekStart,
    onDoubleTapSeekEnd,
    enabled: doubleTapEnabled,
  });
  const { singleTapGesture } = useSingleTapGesture({ onSingleTap, enabled: !ended });
  const { longPressGesture, boosted } = useLongPressBoost({
    onLongPressStart,
    onLongPressEnd,
    enabled: doubleTapEnabled || panEnabled,
  });
  const { verticalPanGesture } = usePanGesture({
    onLeftVerticalPan,
    onRightVerticalPan,
    onGlobalVerticalPan,
    onSwipeUp,
    onSwipeDown,
    enabled: panEnabled,
  });
  // The taps and the pan in order of priority: each waits for the ones before it to fail. The long
  // press runs alongside them, timing itself: by the time it activates the taps have failed, and the
  // pan never started, as the finger held still. Composing is a hook, so all four are always in; the
  // ones turned off with `enabled` take no touches and hold none back.
  const tapsAndPan = useExclusiveGestures(doubleTapGesture, singleTapGesture, verticalPanGesture);
  const composedGesture = useSimultaneousGestures(tapsAndPan, longPressGesture);
  return (
    <GestureDetector gesture={composedGesture}>
      <View style={StyleSheet.absoluteFill}>
        <BoostBadge boosted={boosted} />
        <OverlayedView ref={backwardRippleRef} style={styles.backwardSide}>
          <Animated.View style={backwardAnimatedRipple} />
          <Animated.View style={backwardAnimatedStyle}>
            <SeekLabel value={seekValue} direction="backward" />
          </Animated.View>
        </OverlayedView>
        <OverlayedView ref={forwardRippleRef} style={styles.forwardSide}>
          <Animated.View style={forwardAnimatedRipple} />
          <Animated.View style={forwardAnimatedStyle}>
            <SeekLabel value={seekValue} direction="forward" />
          </Animated.View>
        </OverlayedView>
        {children}
      </View>
    </GestureDetector>
  );
};

export default GestureHandler;

const styles = StyleSheet.create({
  seekText: {
    fontSize: 15,
    fontWeight: 'bold',
    color: 'white',
    padding: 15,
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 12,
  },
  // An oval past the player's top, bottom and outer side, so only its curved inner edge shows. It's
  // sized rather than scaled up, so a tap maps straight into it and the ripple grows from the finger.
  overlayedView: {
    position: 'absolute',
    top: '-25%',
    height: '150%',
    width: '75%',
    justifyContent: 'center',
    alignItems: 'center',
    pointerEvents: 'none',
    zIndex: 10,
    overflow: 'hidden',
    borderRadius: '50%',
  },
  backwardSide: {
    left: '-27.5%',
  },
  forwardSide: {
    right: '-27.5%',
  },
  badgeContainer: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    zIndex: 99,
    top: '5%',
  },
  badgeText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
    paddingHorizontal: 16,
    textAlign: 'center',
    borderRadius: 6,
  },
});
