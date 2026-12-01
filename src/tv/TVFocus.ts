import { createContext, useContext, useMemo, useState, useSyncExternalStore } from 'react';
import type { PressableProps, ViewProps } from 'react-native';

/**
 * Keep the D-pad's focus inside a view, on Android: react-native-tvos's `trapFocus*` props. Plain
 * React Native's types don't have them, and it ignores them.
 * @internal
 */
export const TRAP_FOCUS = {
  trapFocusUp: true,
  trapFocusDown: true,
  trapFocusLeft: true,
  trapFocusRight: true,
} as ViewProps;

/** @internal */
export const TRAP_FOCUS_HORIZONTAL = { trapFocusLeft: true, trapFocusRight: true } as ViewProps;

/**
 * `hasTVPreferredFocus`, which react-native-tvos uses to focus a view when it turns `true`. Plain
 * React Native's types mark it deprecated, having dropped TV, so it's passed untyped like the
 * `trapFocus*` props.
 * @internal
 */
export const tvPreferredFocus = (preferred: boolean): { hasTVPreferredFocus?: boolean } => ({
  hasTVPreferredFocus: preferred,
});

/**
 * Makes a view a react-native-tvos focus guide: focusing it focuses its first focusable child, or
 * the one focused last. Ignored without the TV fork.
 * @internal
 */
export const TV_FOCUS_GUIDE = { autoFocus: true } as unknown as ViewProps;

/**
 * Moves the remote's focus to a view with react-native-tvos's `requestTVFocus`, which waits for a
 * view that isn't attached yet. Does nothing without the TV fork.
 * @internal
 */
export const requestTVFocus = (view: unknown): void => {
  (view as { requestTVFocus?: () => void } | null | undefined)?.requestTVFocus?.();
};

/**
 * A name the TV remote's focus can be sent to. The player's own are `'surface'` (what holds the
 * focus while the controls are hidden), `'play'`, `'progress'`, `'upNext'` (the up-next card's "Play
 * now") and `'settings'`. Any other string names a button of yours, given as its `tvFocusTarget`.
 */
export type TVFocusTarget = 'surface' | 'play' | 'progress' | 'upNext' | 'settings' | (string & {});

/**
 * Which kind of the player's views has focus, or `null` when focus is elsewhere on the screen. An
 * `'overlay'` is a button outside the controls that stays focusable while they're hidden, such as
 * `SkipButton`.
 * @internal
 */
export type TVFocusHolder = 'surface' | 'progress' | 'button' | 'overlay' | null;

/** How long after losing the focus the player still counts as having it, as its views unmount. */
const RECENT_FOCUS = 500;

/** @internal */
export interface TVFocus {
  /**
   * Reported by the player's focusable views as they gain and lose focus, with the target the view
   * answers to, if any.
   */
  setHolder: (holder: TVFocusHolder, target?: TVFocusTarget) => void;
  getHolder: () => TVFocusHolder;
  /** Whether the player has the focus, or lost it a moment ago (as its views unmount). */
  hadFocusRecently: () => boolean;
  /** Whether the view answering to `target` has the focus, or lost it a moment ago. */
  holds: (target: TVFocusTarget) => boolean;
  /** The view that should take focus next. Views read it as `hasTVPreferredFocus`. */
  getTarget: () => TVFocusTarget | null;
  /**
   * Sends the focus to `target`. Asking again for the current target moves the focus there again,
   * in case it went elsewhere meanwhile.
   */
  setTarget: (target: TVFocusTarget | null) => void;
  /** Whether a target was set and nothing in the player has had the focus since. */
  isWaiting: () => boolean;
  /**
   * Sends the remote back into the player after something outside it, such as a menu, had it: to
   * the control with a target that had it last while the controls show, else to the surface.
   */
  returnFocus: () => void;
  subscribe: (listener: () => void) => () => void;
  /**
   * Where the remote is moving the position (left and right held or pressed, a moment ago), for the
   * progress bar's slider; `null` otherwise. Its own listeners, so a scrub doesn't wake every button.
   */
  getScrub: () => number | null;
  setScrub: (time: number | null) => void;
  subscribeScrub: (listener: () => void) => () => void;
}

const createListeners = () => {
  const listeners = new Set<() => void>();
  return {
    notify: () => listeners.forEach((listener) => listener()),
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};

/**
 * Creates a player's TV focus state. `controlsVisible` tells `returnFocus` whether the controls show.
 * @internal
 */
export const createTVFocus = (controlsVisible: () => boolean = () => true): TVFocus => {
  let holder: TVFocusHolder = null;
  let heldTarget: TVFocusTarget | null = null;
  let lostTarget: TVFocusTarget | null = null;
  let lostAt = 0;
  let target: TVFocusTarget | null = null;
  let waiting = false;
  let lastTarget: TVFocusTarget | null = null;
  let scrub: number | null = null;
  const targetListeners = createListeners();
  const scrubListeners = createListeners();

  const recentlyLost = () => holder === null && Date.now() - lostAt < RECENT_FOCUS;
  const setTarget = (next: TVFocusTarget | null) => {
    if (next !== target) {
      target = next;
      waiting = next !== null;
      targetListeners.notify();
      return;
    }
    if (next === null) return;
    // `hasTVPreferredFocus` moves the focus only as it turns `true`, so it's off for a frame first
    target = null;
    targetListeners.notify();
    requestAnimationFrame(() => {
      if (target !== null) return;
      target = next;
      waiting = true;
      targetListeners.notify();
    });
  };

  return {
    setHolder: (next, nextTarget) => {
      if (holder !== null && next === null) {
        lostAt = Date.now();
        lostTarget = heldTarget;
      }
      holder = next;
      heldTarget = next === null ? null : (nextTarget ?? null);
      if (next !== null) waiting = false;
      if (nextTarget) lastTarget = nextTarget;
    },
    getHolder: () => holder,
    hadFocusRecently: () => holder !== null || recentlyLost(),
    holds: (query) => heldTarget === query || (recentlyLost() && lostTarget === query),
    getTarget: () => target,
    setTarget,
    isWaiting: () => waiting,
    returnFocus: () => setTarget(controlsVisible() ? (lastTarget ?? 'play') : 'surface'),
    subscribe: targetListeners.subscribe,
    getScrub: () => scrub,
    setScrub: (time) => {
      if (time === scrub) return;
      scrub = time;
      scrubListeners.notify();
    },
    subscribeScrub: scrubListeners.subscribe,
  };
};

/**
 * The TV focus of the nearest player; `null` off a TV, or outside a player.
 * @internal
 */
export const TVFocusContext = createContext<TVFocus | null>(null);

/**
 * Whether the controls around a view can take focus: off while they're faded out, so the remote
 * can't land on a button nobody can see. Only TV provides it; elsewhere it stays `true`.
 * @internal
 */
export const ControlsFocusableContext = createContext(true);

const subscribeNever = () => () => {};
const getNull = () => null;
const getFalse = () => false;

/**
 * Whether `target` should take focus now. The view passes it as `hasTVPreferredFocus`, which
 * focuses it when it turns `true`.
 * @internal
 */
export const useTVPreferredFocus = (target: TVFocusTarget | undefined): boolean => {
  const focus = useContext(TVFocusContext);
  // Whether it's this view's turn, not the target itself: a new target then re-renders only the
  // views it starts or stops being, not every focusable one
  const isTarget = focus && target !== undefined ? () => focus.getTarget() === target : getFalse;
  return useSyncExternalStore(focus?.subscribe ?? subscribeNever, isTarget, isTarget);
};

/**
 * Where the TV remote is moving the playback position, while it does and a moment after; `null`
 * otherwise, and always off a TV.
 * @internal
 */
export const useTVScrub = (): number | null => {
  const focus = useContext(TVFocusContext);
  return useSyncExternalStore(
    focus?.subscribeScrub ?? subscribeNever,
    focus?.getScrub ?? getNull,
    focus?.getScrub ?? getNull
  );
};

/**
 * A control the TV remote can focus: it takes focus only while the controls show, takes it when the
 * player sends the remote to `target`, and tells the player it holds focus as `holder`. Spread
 * `props` on the focusable `Pressable`, and highlight it while `focused`.
 * @internal
 */
export const useTVFocusable = (
  holder: Exclude<TVFocusHolder, null>,
  target?: TVFocusTarget
): { focused: boolean; props: PressableProps } => {
  const focus = useContext(TVFocusContext);
  const focusable = useContext(ControlsFocusableContext);
  const preferred = useTVPreferredFocus(target);
  const [focused, setFocused] = useState(false);
  return {
    focused,
    props: {
      focusable,
      ...tvPreferredFocus(focusable && preferred),
      onFocus: () => {
        setFocused(true);
        focus?.setHolder(holder, target);
      },
      onBlur: () => {
        setFocused(false);
        focus?.setHolder(null);
      },
    },
  };
};

/**
 * Moves the TV remote's focus within a player, from your own parts of it.
 */
export interface TVFocusControls {
  /**
   * Sends the remote's focus to a view of the player: one of its own (`'play'`, `'progress'`,
   * `'settings'`, `'upNext'`, or `'surface'` while the controls are hidden) or a button you gave
   * that `tvFocusTarget`. A view that can't take the focus yet, such as a button in hidden controls,
   * takes it once it can.
   */
  focus: (target: TVFocusTarget) => void;
  /** Whether the remote's focus is on the player: its surface, a control or one of your buttons in it. */
  hasFocus: () => boolean;
}

const NO_TV_FOCUS: TVFocusControls = { focus: () => {}, hasFocus: () => false };

/**
 * Moves the TV remote's focus around the player, for parts you add to it: your own buttons in its
 * layout, slots and overlays. Call it inside `VideoPlayer`. Off a TV, or outside a player, its
 * functions do nothing. Both are stable, and calling the hook doesn't re-render anything.
 *
 * @returns {TVFocusControls} `focus(target)` and `hasFocus()`.
 */
export const useTVFocus = (): TVFocusControls => {
  const tvFocus = useContext(TVFocusContext);
  return useMemo<TVFocusControls>(
    () =>
      tvFocus
        ? { focus: (target) => tvFocus.setTarget(target), hasFocus: () => tvFocus.getHolder() !== null }
        : NO_TV_FOCUS,
    [tvFocus]
  );
};
