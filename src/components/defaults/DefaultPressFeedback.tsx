import { useMemo } from 'react';
import { StyleSheet, type ColorValue, type ViewStyle } from 'react-native';
import Animated, { type CSSStyle } from 'react-native-reanimated';
import { PlatformUtils } from '../../utils/platform';
import type { PressFeedbackProps } from '../../types';

const IS_WEB = PlatformUtils.isWeb();

/**
 * Builds press feedback that runs natively, without re-rendering or a trip to the JS thread: a
 * background in `color` and a smaller scale while pressed (Reanimated's `:active` pseudo-class,
 * which the platform tracks itself), and the same background on hover on web. Touch screens get no
 * `:hover`: it stays on after a tap there.
 *
 * A pseudo-selector object owns its property, so pass a background from the view's own `style` as
 * `resting`, or it's lost.
 *
 * @param {ColorValue} resting - The background when neither hovered nor pressed.
 * @param {ColorValue} color - The background while hovered or pressed.
 * @param {number} scale - The scale while pressed.
 * @param {number} duration - How long the change takes, in ms.
 * @returns {CSSStyle<ViewStyle>} A style to put after the view's own.
 * @internal
 */
export const pressFeedbackStyle = (
  resting: ColorValue,
  color: ColorValue,
  scale: number,
  duration: number
): CSSStyle<ViewStyle> => ({
  backgroundColor: IS_WEB
    ? { 'default': resting, ':hover': color, ':active': color }
    : { 'default': resting, ':active': color },
  transform: { 'default': [{ scale: 1 }], ':active': [{ scale }] },
  transitionProperty: ['backgroundColor', 'transform'],
  transitionDuration: duration,
});

/**
 * The toolkit's default `PressFeedback`: a round tint in `color` that shrinks the button slightly
 * while it's pressed (and tints on hover on web). It runs on the UI thread, with no re-render.
 *
 * @param {PressFeedbackProps} props - The props for the press feedback.
 * @returns {React.ReactElement} The press feedback wrapper.
 */
export const DefaultPressFeedback = ({
  children,
  color,
  style,
  ...viewProps
}: PressFeedbackProps): React.ReactElement => {
  const resting = StyleSheet.flatten(style)?.backgroundColor ?? 'transparent';
  // The same object while the colours stay, as a new one makes Reanimated re-register the styles
  const feedback = useMemo(() => pressFeedbackStyle(resting, color, 0.92, 150), [resting, color]);
  return (
    // One accessible element, with the button's role and label, as the touchable it replaces was
    <Animated.View accessible style={[styles.container, style, feedback]} {...viewProps}>
      {children}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: 50,
  },
});
