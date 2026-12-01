// The web build's stand-in for react-native-orientation-director, which needs the native module.
// The toolkit never turns the screen on the web, so nothing here is called in practice.

export const Orientation = { portrait: 1, landscape: 5 } as const;

/**
 * No orientation lock on the web.
 *
 * @returns {null} Always `null`.
 * @internal
 */
export const getDirector = (): null => null;
