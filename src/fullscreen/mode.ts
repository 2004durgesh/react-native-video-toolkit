/**
 * Whether the toolkit's own fullscreen is on, so the player's layout fills the screen. Native
 * fullscreen (`config.fullscreenMode: 'native'`) leaves the inline layout as it is.
 *
 * @param {object} state - The video store's state.
 * @returns {boolean} Whether to lay the player out for fullscreen.
 * @internal
 */
export const isToolkitFullscreen = (state: {
  fullscreen: boolean;
  config: { fullscreenMode: 'toolkit' | 'native' };
}): boolean => state.fullscreen && state.config.fullscreenMode !== 'native';
