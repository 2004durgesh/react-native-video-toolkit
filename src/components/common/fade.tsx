import React, { createContext, useContext, type ReactNode } from 'react';
import { StyleSheet, View, type ViewProps, type ViewStyle } from 'react-native';
import Animated, { type CSSStyle } from 'react-native-reanimated';
import { ControlsFocusableContext } from '../../tv/TVFocus';
import { PlatformUtils } from '../../utils/platform';

const DURATION = 100;
const EASING = [0.25, 0.1, 0.25, 1] as const;

/** Props for the `Fade` component. @internal */
export interface FadeProps extends Pick<ViewProps, 'style' | 'testID' | 'onLayout'> {
  shown: boolean;
  /** How far it slides as it fades out. */
  offsetY?: number;
  /** The touches it takes while shown. Hidden, it takes none. */
  touches?: 'box-none' | 'auto' | 'none';
  children?: ReactNode;
}

/**
 * Whether every `Fade` around a component is shown. Left out of the portal bridge on purpose: a
 * sheet shows whether or not the controls behind it do.
 * @internal
 */
const FadeShownContext = createContext(true);

/**
 * Whether the component can be seen: `false` inside a faded-out `Fade`, such as hidden controls.
 * Something that changes often, like the time, can skip updates until it shows again.
 * @internal
 */
export const useFadeShown = (): boolean => useContext(FadeShownContext);

/** Shown only while the `Fade`s around this one are, so nested fades hide what's in them. */
const NestedShown = ({ shown, children }: { shown: boolean; children?: ReactNode }) => {
  const visible = useContext(FadeShownContext) && shown;
  const focusable = useContext(ControlsFocusableContext) && shown;
  return (
    <FadeShownContext.Provider value={visible}>
      {PlatformUtils.isTV() ? (
        <ControlsFocusableContext.Provider value={focusable}>{children}</ControlsFocusableContext.Provider>
      ) : (
        children
      )}
    </FadeShownContext.Provider>
  );
};

const touchStyles = StyleSheet.create({
  'box-none': { pointerEvents: 'box-none' },
  'auto': { pointerEvents: 'auto' },
  'none': { pointerEvents: 'none' },
});

/**
 * Takes faded-out content out of screen readers, so they can't land on buttons nobody can see.
 * `aria-hidden` rather than the native props, which react-native-web drops.
 */
const fadeAccessibility = (shown: boolean): ViewProps => (shown ? {} : { 'aria-hidden': true });

// A CSS transition on the native view: the UI thread animates each change of the style, with no
// worklet to rebuild as the content shows and hides. The curve is EASING, which is CSS's `ease`.
const nativeTransition: CSSStyle<ViewStyle> = {
  transitionProperty: ['opacity', 'transform'],
  transitionDuration: DURATION,
  transitionTimingFunction: 'ease',
};

// Created rather than `Animated.View`, whose style type doesn't take CSS transitions
const AnimatedView = Animated.createAnimatedComponent(View);

const NativeFade = ({ shown, offsetY = 0, touches = 'box-none', style, children, ...props }: FadeProps) => {
  return (
    <AnimatedView
      style={[
        style,
        { opacity: shown ? 1 : 0, transform: [{ translateY: shown ? 0 : offsetY }] },
        nativeTransition,
        touchStyles[shown ? touches : 'none'],
      ]}
      {...props}
      {...fadeAccessibility(shown)}>
      <NestedShown shown={shown}>{children}</NestedShown>
    </AnimatedView>
  );
};

// Reanimated's web views drop `pointerEvents: 'box-none'`, which has no CSS value, so content shown
// again would keep `none` and its buttons would stop taking clicks. A plain view fades with CSS.
const webTransition = {
  transitionProperty: 'opacity, transform',
  transitionDuration: `${DURATION}ms`,
  transitionTimingFunction: `cubic-bezier(${EASING.join(', ')})`,
} as ViewStyle;

const WebFade = ({ shown, offsetY = 0, touches = 'box-none', style, children, ...props }: FadeProps) => (
  <View
    style={[
      style,
      webTransition,
      { opacity: shown ? 1 : 0, transform: [{ translateY: shown ? 0 : offsetY }] },
      touchStyles[shown ? touches : 'none'],
    ]}
    {...props}
    {...fadeAccessibility(shown)}>
    <NestedShown shown={shown}>{children}</NestedShown>
  </View>
);

/**
 * Content that fades in and out with `shown`, sliding `offsetY` as it goes: the controls, and
 * overlays that come and go with them, all fade this way. Faded out, it stays mounted, takes no
 * touches, and is hidden from screen readers and the TV remote.
 * @internal
 */
export const Fade = PlatformUtils.isWeb() ? WebFade : NativeFade;
