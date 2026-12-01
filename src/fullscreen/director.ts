// The screen orientation lock, from react-native-orientation-director when the app has it. It's an
// optional peer: only `fullscreenMode: 'toolkit'` with `enableScreenRotation` turns the screen.
// `director.web.ts` stands in on the web, where the browser doesn't turn the screen.

// What the toolkit uses of the package, typed here so apps without it still type-check
interface Director {
  isLockableOrientation: (orientation: number) => boolean;
  lockTo: (orientation: number) => void;
  unlock: () => void;
}

/** The orientations the toolkit locks to, with react-native-orientation-director's values. */
export const Orientation = { portrait: 1, landscape: 5 } as const;

let director: Director | null | undefined;

/**
 * react-native-orientation-director's lock, or `null` without the package. Required on first use,
 * inside `try`, which Metro (0.87 and later, and Expo's config) bundles as an optional dependency.
 *
 * @returns {Director | null} The lock, or `null` when the app doesn't have the package.
 * @internal
 */
export const getDirector = (): Director | null => {
  if (director !== undefined) return director;
  try {
    director = (require('react-native-orientation-director') as { default: Director }).default;
  } catch {
    director = null;
    if (__DEV__) {
      console.warn(
        '[react-native-video-toolkit] Fullscreen can\'t turn the screen: install react-native-orientation-director, or set config.enableScreenRotation to false or config.fullscreenMode to "native".'
      );
    }
  }
  return director;
};
