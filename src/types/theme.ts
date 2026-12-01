import type { SubtitleStyle } from 'react-native-video';

/**
 * Represents the theme for the video player.
 */
export interface Theme {
  /**
   * The colors used in the theme.
   */
  colors: {
    textMain: string;
    textSecondary: string;
    iconNormal: string;
    sliderTrackActive: string;
    sliderTrackInactive: string;
    sliderTrackCache: string;
    sliderThumb: string;
    /** Parts of the video marked on the progress bar, such as its intro (`ProgressBar`'s `segments`). */
    sliderSegment?: string;
    menuBackground: string;
    menuBorder: string;
    menuText: string;
    menuSeparator: string;
    /** Filled buttons, such as UpNext's "Play now". */
    buttonPrimaryBackground?: string;
    buttonPrimaryText?: string;
    /** Outlined buttons, such as UpNext's "Cancel". */
    buttonSecondaryBorder?: string;
    buttonSecondaryText?: string;
    badgeBackground: string;
    scrim?: string;
    ripple: string;
    /** Highlight behind the focused control on TV. */
    tvFocus?: string;
    spinner: string;
  };
  /**
   * The icon sizes used in the theme.
   */
  iconSizes: {
    sm: number;
    md: number;
    lg: number;
  };
  /**
   * The font sizes used in the theme.
   */
  fontSizes: {
    sm: number;
    md: number;
    lg: number;
  };
  /**
   * How the player draws subtitles: react-native-video's `SubtitleStyle`, passed to `VideoView` as
   * it is. Empty by default, which keeps the platform's style and the viewer's system subtitle settings.
   * - Colours are `#RRGGBB` or alpha-first `#AARRGGBB` (`#80000000` is half-transparent black).
   * - `windowColor` and `edgeColor` work on Android only.
   * - `bottomPadding` (a share of the video's height) adds space under the subtitles on Android,
   *   but pins their position on iOS, overriding the system's placement.
   * - On web the browser draws subtitles with its `::cue` styles, and this has no effect.
   */
  subtitles?: SubtitleStyle;
}

/**
 * The `theme` you pass to `VideoProvider`: any group, and any key within a group. Keys left out
 * keep their defaults.
 */
// One field per group of `Theme`: a group added there goes here too. Not a mapped type
// (`{ [K in keyof Theme]?: … }`), which crashes the eslint unused-imports fixer the hook runs.
export interface ThemeOverrides {
  colors?: Partial<Theme['colors']>;
  iconSizes?: Partial<Theme['iconSizes']>;
  fontSizes?: Partial<Theme['fontSizes']>;
  subtitles?: SubtitleStyle;
}

/**
 * The theme after the provider merges in the defaults: every color is set.
 * @internal
 */
export type ResolvedTheme = Omit<Theme, 'colors' | 'subtitles'> & {
  colors: Required<Theme['colors']>;
  subtitles: SubtitleStyle;
};
