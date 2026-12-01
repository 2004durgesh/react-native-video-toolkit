import React, { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, useTapGesture, type TapGestureConfig } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { TAP_MAX_DISTANCE, TAP_MAX_DURATION } from '../../hooks/gestures/tap';
import { useVideoSelector, useVideoComponents } from '../../providers';
import type { PressFeedbackProps } from '../../types';
import { useTVFocusable, type TVFocusTarget } from '../../tv/TVFocus';
import { PlatformUtils } from '../../utils/platform';

export interface BaseButtonProps extends Omit<PressFeedbackProps, 'children' | 'color'> {
  children: ReactNode;
  onTap: () => void;
  /**
   * On TV, the name the remote's focus can be sent to this button by, with `useTVFocus().focus()`.
   * The player's own controls use `'play'`, `'progress'`, `'settings'` and `'upNext'`, so give
   * yours a name of your own.
   */
  tvFocusTarget?: TVFocusTarget;
  /**
   * On TV, the look while focused, in place of the default (the theme's `tvFocus` fill, scaled up).
   * For a button whose own fill should stay, like a white skip button that shows its focus with a ring.
   */
  tvFocusedStyle?: StyleProp<ViewStyle>;
}

const TouchBaseButton = ({
  children,
  onTap,
  tvFocusTarget: _tvFocusTarget,
  tvFocusedStyle: _tvFocusedStyle,
  ...props
}: BaseButtonProps) => {
  const rippleColor = useVideoSelector((state) => state.theme.colors.ripple);
  const { PressFeedback } = useVideoComponents();

  // The latest `onTap`, called through a function that never changes, so an inline handler doesn't
  // rebuild the gesture on every render
  const onTapRef = useRef(onTap);
  useEffect(() => {
    onTapRef.current = onTap;
  });
  const tap = useCallback(() => onTapRef.current(), []);

  // Memoized: Gesture Handler sends the config to the native side whenever the object changes. The
  // gesture carries the button's test ID, so tests can tap it with Gesture Handler's test utilities.
  const { testID } = props;
  const config = useMemo<TapGestureConfig>(
    () => ({
      testID,
      maxDuration: TAP_MAX_DURATION,
      maxDistance: TAP_MAX_DISTANCE,
      numberOfTaps: 1,
      onDeactivate: () => {
        'worklet';
        scheduleOnRN(tap);
      },
    }),
    [tap, testID]
  );
  const gesture = useTapGesture(config);

  return (
    <GestureDetector gesture={gesture}>
      <PressFeedback color={rippleColor} {...props}>
        {children}
      </PressFeedback>
    </GestureDetector>
  );
};

/**
 * The remote, on TV: a gesture tap never fires there, and a remote needs a button it can focus and
 * see focused. Select presses it. The press feedback is left out, as it's a touchable of its own that
 * would take the focus.
 * @internal
 */
export const TVBaseButton = ({
  children,
  onTap,
  tvFocusTarget,
  tvFocusedStyle,
  tvHolder = 'button',
  style,
  ...props
}: BaseButtonProps & {
  /** `'overlay'` for a button outside the controls that the remote can reach while they're hidden. */
  tvHolder?: 'button' | 'overlay';
}) => {
  const tvFocusColor = useVideoSelector((state) => state.theme.colors.tvFocus);
  const tv = useTVFocusable(tvHolder, tvFocusTarget);

  return (
    <Pressable
      {...props}
      {...tv.props}
      onPress={onTap}
      style={[
        styles.tvButton,
        style,
        tv.focused && (tvFocusedStyle ?? [styles.tvFocused, { backgroundColor: tvFocusColor }]),
      ]}>
      {children}
    </Pressable>
  );
};

/**
 * `BaseButton` is a foundational component for creating interactive buttons within the video player.
 * It handles the tap gesture and wraps its content in the `PressFeedback` from `VideoProvider`'s
 * `components` (a round press tint by default) for a consistent user experience. On TV it's a button
 * the remote can focus, highlighted while focused.
 *
 * @param {BaseButtonProps} props - The props for the BaseButton component.
 * @returns {React.ReactElement} A touchable button with press feedback.
 */
export const BaseButton: (props: BaseButtonProps) => React.ReactElement = PlatformUtils.isTV()
  ? TVBaseButton
  : TouchBaseButton;

const styles = StyleSheet.create({
  tvButton: {
    borderRadius: 999,
  },
  tvFocused: {
    transform: [{ scale: 1.1 }],
  },
});
