import type { AudioTrack, VideoConfig, VideoSource, VideoTrack } from 'react-native-video';

/**
 * What `VideoPlayer` plays: a URL, a `require()`d file, or a react-native-video `VideoConfig`
 * (headers, DRM, `externalSubtitles`, buffer settings...).
 */
export type VideoPlayerSource = VideoConfig | VideoSource;

/**
 * A video quality you list yourself, through `VideoPlayer`'s `customVideoTracks`.
 */
export interface CustomVideoTrack extends Partial<VideoTrack> {
  /**
   * User-friendly label to display in the UI (e.g., "Auto", "1080p", "720p HD").
   * If not provided, the height will be used to generate a label.
   */
  label?: string;
  /**
   * A link to this quality's own stream. The toolkit doesn't read it: picking the track selects the
   * player's rendition of the same `height`, if it has one. Keep it here if you switch `source`
   * yourself when the viewer picks this track.
   */
  uri?: string;
  /**
   * The height of the video track in pixels: it selects the player's rendition of that height,
   * carries the choice over to the next source, and labels the track (`720p`) without a `label`.
   */
  height?: number;
}

/**
 * An audio track you list yourself, through `VideoPlayer`'s `customAudioTracks`. Picking it selects
 * the player's track with the same `id`, or else the first in its `language`, or with its `label`.
 */
export type CustomAudioTrack = Partial<AudioTrack>;

/**
 * Represents the state of the video player.
 */
export interface VideoState {
  /**
   * Whether the video is currently playing.
   */
  isPlaying: boolean;
  /**
   * Whether playback reached the end of the source. Cleared when it plays again or a new source loads.
   */
  ended: boolean;
  /**
   * The duration of the video in seconds.
   */
  duration: number;
  /**
   * Whether the video is currently buffering.
   */
  buffering: boolean;
  /**
   * Whether the video is muted.
   */
  muted: boolean;
  /**
   * The volume of the video, between 0 and 1.
   */
  volume: number;
  /**
   * The playback speed, where 1 is normal speed.
   */
  playbackRate: number;
  /**
   * Whether the video is in fullscreen mode.
   */
  fullscreen: boolean;
  /**
   * Whether the video is playing in picture-in-picture.
   */
  pictureInPicture: boolean;
  /**
   * An error message, if any.
   */
  error: string | null;
}

/**
 * Represents the configuration for the video player.
 */
export interface VideoPlayerConfig {
  /**
   * Whether the controls hide by themselves `autoHideDelay` after they show, while the video plays.
   * @default true
   */
  autoHideControls: boolean;
  /**
   * Whether to automatically play the video when it is loaded.
   * @default true
   */
  autoPlay: boolean;
  /**
   * The delay in milliseconds before the controls are hidden.
   * @default 5000
   */
  autoHideDelay: number;
  /**
   * Whether Android's back button leaves fullscreen, as in other video apps, rather than the screen.
   * Turn it off for a player screen that is always fullscreen: Back then reaches your own handler or
   * the navigator, which can close the screen without the player first turning to portrait.
   * @default true
   */
  backExitsFullscreen: boolean;
  /**
   * Whether to enable double tap gestures to seek forward and backward.
   * @default true
   */
  enableDoubleTapGestures: boolean;
  /**
   * Whether to enable the fullscreen button.
   * @default true
   */
  enableFullscreen: boolean;
  /**
   * Whether to show the picture-in-picture button. Off by default, because picture-in-picture needs
   * native setup: the `audio` background mode on iOS and `supportsPictureInPicture` on Android.
   */
  enablePictureInPicture: boolean;
  /**
   * Whether the player's vertical pans and swipes call `gestureProps`' pan handlers.
   * @default true
   */
  enablePanGestures: boolean;
  /**
   * Whether entering fullscreen turns the screen to landscape. Exiting turns phones back to portrait
   * and lets tablets rotate freely. With `fullscreenMode: 'native'`, it sets `VideoView`'s
   * `fullscreenOrientation` (`'landscape'`, or `'all'` when off) unless `viewProps` sets it.
   * @default true
   */
  enableScreenRotation: boolean;
  /**
   * Whose fullscreen the player uses.
   * - `'toolkit'`: the player fills the screen with the toolkit's layout, controls, menus and
   *   gestures, hides the system bars and turns the screen with `react-native-orientation-director`.
   * - `'native'`: react-native-video's own fullscreen, with the platform's controls (Android's
   *   player controls, iOS's `AVPlayerViewController`, the browser's fullscreen of the video). The
   *   toolkit's layout and menus don't show there; the platform handles Back, swipes and Esc.
   * @default 'toolkit'
   */
  fullscreenMode?: 'toolkit' | 'native';
  /**
   * The speeds the settings menu offers, where 1 is normal speed.
   * @default [0.5, 1, 1.25, 1.5, 2]
   */
  playbackRates: number[];
  /**
   * A callback function that is called when the player enters fullscreen mode.
   */
  onEnterFullscreen?: () => void;
  /**
   * A callback function that is called when the player exits fullscreen mode.
   */
  onExitFullscreen?: () => void;
  /**
   * A callback function that is called when the player enters picture-in-picture.
   */
  onEnterPictureInPicture?: () => void;
  /**
   * A callback function that is called when the player exits picture-in-picture.
   */
  onExitPictureInPicture?: () => void;
  /**
   * A callback function that is called when the controls are hidden.
   */
  onHideControls?: () => void;
  /**
   * A callback function that is called when the controls are shown.
   */
  onShowControls?: () => void;
  /**
   * How often the player reports its position, in milliseconds, which sets how smoothly
   * `useProgress()` updates.
   * @default 250
   */
  progressUpdateInterval?: number;
  /**
   * The screen's safe-area insets, for example from `react-native-safe-area-context`'s
   * `useSafeAreaInsets()`. The default settings sheet keeps its last row above the bottom one
   * (Android's navigation bar, the home indicator).
   */
  safeAreaInsets?: { top?: number; bottom?: number; left?: number; right?: number };
}

/**
 * The config after the provider fills in the defaults: the options with a default are always set.
 * @internal
 */
export type ResolvedConfig = VideoPlayerConfig &
  Required<Pick<VideoPlayerConfig, 'progressUpdateInterval' | 'fullscreenMode'>>;
