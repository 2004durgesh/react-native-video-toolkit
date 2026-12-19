import { useEffect } from 'react';
import { BackHandler } from 'react-native';
import { useVideoSelector } from '../providers';
import { usePlayerCommands } from '../providers/PlayerCommands';
import { PlatformUtils } from '../utils/platform';
import { onPlatformFullscreenExit } from './platform';
import { isToolkitFullscreen } from './mode';

/**
 * Leaves fullscreen the ways the platform offers besides the button: the browser's Esc and its own
 * controls, and Android's back button (as in other video apps, instead of leaving the screen; not
 * with `backExitsFullscreen` off). A
 * menu open over the player registers its back handler later, so back closes the menu first.
 * @internal
 */
export const useFullscreenExits = (): void => {
  // Native fullscreen has its own swipe and Done on iOS, and Esc in the browser
  const toolkitFullscreen = useVideoSelector(isToolkitFullscreen);
  const fullscreen = useVideoSelector((state) => state.fullscreen);
  const native = useVideoSelector((state) => state.config.fullscreenMode === 'native');
  const backExits = useVideoSelector((state) => state.config.backExitsFullscreen);
  const { exitFullscreen } = usePlayerCommands();

  useEffect(() => (native ? undefined : onPlatformFullscreenExit(exitFullscreen)), [native, exitFullscreen]);

  // Android's Back in both modes. In native fullscreen, React Native's own back callback gets the
  // press ahead of the fullscreen screen's, so without this Back left the screen (a navigator took
  // it, closing fullscreen on the way); `exitFullscreen` asks the view, which ignores a second exit.
  useEffect(() => {
    if (!backExits || !(toolkitFullscreen || (native && fullscreen))) return;
    if (!PlatformUtils.isAndroid() || PlatformUtils.isTV()) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      exitFullscreen();
      return true;
    });
    return () => subscription.remove();
  }, [backExits, toolkitFullscreen, native, fullscreen, exitFullscreen]);
};
