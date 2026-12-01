import { useContext, useSyncExternalStore } from 'react';
import type { ResolvedTheme } from '../types';
import { VideoStoreContext } from './VideoProvider';

const noSubscription = () => () => {};

/**
 * A hook for reading the theme of the nearest `VideoProvider`, with the defaults filled in.
 *
 * @returns {ResolvedTheme} The theme.
 */
export const useTheme = (): ResolvedTheme => {
  const store = useContext(VideoStoreContext);
  const getTheme = () => store?.getState().theme;
  const theme = useSyncExternalStore(store?.subscribe ?? noSubscription, getTheme, getTheme);
  if (!theme) throw new Error('useTheme must be used within a VideoProvider');
  return theme;
};
