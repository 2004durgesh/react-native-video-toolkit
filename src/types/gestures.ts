import type {
  LongPressGestureActiveEvent,
  LongPressGestureDeactivateEvent,
  PanGestureActiveEvent,
  TapGestureDeactivateEvent,
} from 'react-native-gesture-handler';

/**
 * Turns a gesture hook's gesture on and off.
 */
export interface GestureEnabledProps {
  /**
   * Whether the gesture recognizes touches. When off, the gestures composed with it act as if it
   * weren't there.
   * @default true
   */
  enabled?: boolean;
}

/**
 * Props for the useDoubleTapGesture hook.
 */
export interface UseDoubleTapGestureProps extends GestureEnabledProps {
  /**
   * The interval in seconds to seek forward or backward when double tapping.
   * @default 10
   */
  doubleTapSeekInterval?: number;
  /**
   * A callback function that is called when a double tap seek starts.
   */
  onDoubleTapSeekStart?: () => void;
  /**
   * A callback function that is called when a double tap seek ends.
   */
  onDoubleTapSeekEnd?: () => void;
}

/**
 * Props for the usePanGesture hook.
 *
 * The pan callbacks are called on every frame of a pan. Make one a worklet (start it with
 * `'worklet'`) and it runs on the UI thread, with no trip to the JS thread: set a shared value there,
 * and call JS with `scheduleOnRN` only when you need to. A plain function runs on the JS thread.
 */
export interface UsePanGestureProps extends GestureEnabledProps {
  /**
   * Called on every frame of a vertical pan on the left half of the player. A worklet runs on the UI thread.
   */
  onLeftVerticalPan?: (e: PanGestureActiveEvent) => void;
  /**
   * Called on every frame of a vertical pan on the right half of the player. A worklet runs on the UI thread.
   */
  onRightVerticalPan?: (e: PanGestureActiveEvent) => void;
  /**
   * Called on every frame of a vertical pan anywhere on the player. While it's set, `onLeftVerticalPan` and
   * `onRightVerticalPan` aren't called. A worklet runs on the UI thread.
   */
  onGlobalVerticalPan?: (e: PanGestureActiveEvent) => void;
  /**
   * A callback function that is called once when a vertical pan ends as an upward swipe (far or fast enough).
   */
  onSwipeUp?: () => void;
  /**
   * A callback function that is called once when a vertical pan ends as a downward swipe (far or fast enough).
   */
  onSwipeDown?: () => void;
}

/**
 * Props for the useSingleTapGesture hook.
 */
export interface UseSingleTapGestureProps extends GestureEnabledProps {
  /**
   * A callback function that is called when a single tap gesture is performed anywhere on the player.
   */
  onSingleTap?: (e: TapGestureDeactivateEvent) => void;
}

/**
 * Props for the useLongPressGesture hook.
 */
export interface UseLongPressGestureProps extends GestureEnabledProps {
  /**
   * Called as a press held for 2 seconds speeds playback up, with where the press is.
   */
  onLongPressStart?: (e: LongPressGestureActiveEvent) => void;

  /**
   * Called as that press ends and playback goes back to its rate.
   */
  onLongPressEnd?: (e: LongPressGestureDeactivateEvent) => void;
}

/**
 * Props for the GestureHandler component.
 */
export interface GestureHandlerProps
  extends
    Partial<Omit<UseDoubleTapGestureProps, 'enabled'>>,
    Partial<Omit<UsePanGestureProps, 'enabled'>>,
    Partial<Omit<UseSingleTapGestureProps, 'enabled'>>,
    Partial<Omit<UseLongPressGestureProps, 'enabled'>> {
  /**
   * The children to render inside the gesture handler.
   */
  children?: React.ReactNode;
}
