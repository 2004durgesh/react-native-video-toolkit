import { useCallback, useEffect, useRef } from 'react';
import { isWorkletFunction, scheduleOnRN } from 'react-native-worklets';

/**
 * An app's callback for a gesture worklet to call on the JS thread: `js` calls the latest one and
 * never changes, so a new inline function doesn't rebuild the gesture (Gesture Handler sends a
 * changed config to the native side). `present` says whether there is one, so the worklet skips the
 * trip to the JS thread when there isn't.
 *
 * @param {Function | undefined} callback - The app's callback.
 * @returns {{ present: boolean, js: Function }} Whether there's a callback, and its stable caller.
 * @internal
 */
export const useJSCallback = <A extends unknown[]>(callback: ((...args: A) => void) | undefined) => {
  const latest = useRef(callback);
  useEffect(() => {
    latest.current = callback;
  });
  const js = useCallback((...args: A) => latest.current?.(...args), []);
  return { present: callback !== undefined, js };
};

/**
 * Like `useJSCallback`, for a callback the gesture calls on every frame: a worklet (a function that
 * starts with `'worklet'`) is returned as `worklet`, for the gesture to call on the UI thread with no
 * trip to the JS thread at all. Its identity is part of the gesture, so pass a stable one.
 *
 * @param {Function | undefined} callback - The app's callback, a worklet or a plain function.
 * @returns {{ worklet?: Function, js?: Function }} The worklet to call, or else the stable JS caller.
 * @internal
 */
export const useFrameCallback = <A extends unknown[]>(callback: ((...args: A) => void) | undefined) => {
  const { present, js } = useJSCallback(callback);
  if (callback !== undefined && isWorkletFunction<A, void>(callback)) return { worklet: callback, js: undefined };
  return { worklet: undefined, js: present ? js : undefined };
};

/**
 * Calls a frame callback from a gesture worklet: the worklet on the UI thread, or the JS function
 * through the JS thread.
 * @internal
 */
export const callFrameCallback = <E>(
  worklet: ((event: E) => void) | undefined,
  js: ((event: E) => void) | undefined,
  event: E
) => {
  'worklet';
  if (worklet) worklet(event);
  else if (js) scheduleOnRN(js, event);
};
