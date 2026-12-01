import { hexToRgba } from '../utils';
import type { ResolvedTheme } from '../types';

/**
 * The default theme for the video player.
 */
export const defaultTheme: ResolvedTheme = {
  colors: {
    textMain: '#FAFAFA',
    textSecondary: hexToRgba('#FAFAFA', 0.7),
    iconNormal: '#FAFAFA',
    sliderTrackActive: '#5A9EE6',
    sliderTrackInactive: '#2A2A2A',
    sliderTrackCache: hexToRgba('#FAFAFA', 0.7),
    sliderThumb: '#5A9EE6',
    sliderSegment: '#F2C94C',
    menuBackground: '#121212',
    menuBorder: '#3A3A3A',
    menuText: '#FAFAFA',
    menuSeparator: '#3A3A3A',
    buttonPrimaryBackground: '#5A9EE6',
    buttonPrimaryText: '#FAFAFA',
    buttonSecondaryBorder: '#3A3A3A',
    buttonSecondaryText: '#FAFAFA',
    badgeBackground: hexToRgba('#121212', 0.6),
    scrim: hexToRgba('#000000', 0.4),
    ripple: '#3A3A3A',
    tvFocus: hexToRgba('#FFFFFF', 0.25),
    spinner: '#5A9EE6',
  },
  iconSizes: {
    sm: 18,
    md: 24,
    lg: 32,
  },
  fontSizes: {
    sm: 13,
    md: 15,
    lg: 18,
  },
  // The platform's own subtitle style, which follows the viewer's system subtitle settings
  subtitles: {},
};
