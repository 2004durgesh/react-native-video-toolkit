import React, { type FC, type ReactNode, useId, useMemo } from 'react';
import { View, StyleSheet, type StyleProp, type ViewStyle, Platform, type ViewProps } from 'react-native';
import {
  PlayButton,
  ProgressBar,
  VolumeControl,
  FullscreenButton,
  MuteButton,
  SettingsButton,
  SubtitleToggleButton,
  PictureInPictureButton,
  UpNext,
  SkipButton,
} from './controls';
import type { VideoPlayer as PlayerInstance } from 'react-native-video';
import type { GestureHandlerProps, CustomAudioTrack, CustomVideoTrack, VideoPlayerSource } from '../types';
import { VideoSurface, type VideoPlayerEventHandlers, type VideoSurfaceViewProps } from './core';
import { GestureHandler } from '../gestures';
import { useVideoSelector } from '../providers';
import { TimeDisplay, LoadingSpinner, VideoOverlay } from './display';
import { getFullscreenHeight } from '../fullscreen/height';
import { isToolkitFullscreen } from '../fullscreen/mode';
import { DevProfiler } from '../utils/DevProfiler';
import { useFullscreenExits } from '../fullscreen/useFullscreenExits';
import { PLAYER_ID_PREFIX } from '../fullscreen/playerId';
import { PLAYER_LAYERS } from './layers';
import { TVPlayerFocus } from '../tv/TVPlayerFocus';
import { PlatformUtils } from '../utils/platform';
import { DEFAULT_VIDEO_TEST_ID, TestIDContext, useTestID } from '../utils/testIDs';

/**
 * Props for the VideoPlayer component. Other `View` props go to the player's outer view, apart from
 * `id`, which the player sets itself.
 */
export interface VideoPlayerProps extends ViewProps {
  /**
   * The video to play: a URL, a `require()`d file, or a react-native-video `VideoConfig` (headers,
   * DRM, `externalSubtitles` for subtitle files, buffer settings...). A new source gets a new
   * react-native-video player.
   */
  source: VideoPlayerSource;
  /**
   * Children components to be rendered on top of the video player.
   * This can be used to add custom controls or overlays.
   */
  children?: ReactNode;
  /**
   * Style for the container of the video player.
   */
  containerStyle?: StyleProp<ViewStyle>;
  /**
   * Props for react-native-video's `VideoView` (`resizeMode`, `poster`, `surfaceType`,
   * `keepScreenAwake`...), all but `player`.
   */
  viewProps?: VideoSurfaceViewProps;
  /**
   * Player events (`onLoad`, `onProgress`, `onEnd`, `onError`...). Each runs after the toolkit's own
   * handling of it.
   */
  events?: VideoPlayerEventHandlers;
  /**
   * Sets up each new player, once per source, before it plays: `loop`, `playInBackground`,
   * `mixAudioMode` and the other player properties. Read the current player with
   * `useVideoSelector((state) => state.player)`.
   */
  setup?: (player: PlayerInstance) => void;
  /**
   * Props to be passed to the GestureHandler component.
   */
  gestureProps?: GestureHandlerProps;
  /**
   * Style for the video itself. Takes the place of `viewProps.style`.
   */
  videoStyle?: StyleProp<ViewStyle>;
  /** Audio tracks to list instead of the source's own. Passing them turns them on. */
  customAudioTracks?: CustomAudioTrack[];
  /**
   * Video qualities to list instead of the source's own, often with your own "Auto" entry. Passing
   * them turns them on.
   */
  customVideoTracks?: CustomVideoTrack[];
  /**
   * Identifies the player in end-to-end tests. Its parts' IDs start with it, so two players on a
   * screen don't share IDs: `video-play-button`, or `trailer-play-button` with `testID="trailer"`.
   * @default 'video'
   */
  testID?: string;
}

const VideoPlayerComponent = ({
  source,
  children,
  containerStyle,
  viewProps,
  events,
  setup,
  gestureProps,
  videoStyle,
  customAudioTracks,
  customVideoTracks,
  testID = DEFAULT_VIDEO_TEST_ID,
  style,
  ...outerProps
}: VideoPlayerProps) => {
  // Each player's own id: web fullscreen finds the player around its video by this prefix, and a
  // shared id made the first player on the page go fullscreen whichever button was pressed
  const playerId = `${PLAYER_ID_PREFIX}-${useId()}`;
  useFullscreenExits();
  const fullscreen = useVideoSelector(isToolkitFullscreen);
  const height = useVideoSelector((state) =>
    isToolkitFullscreen(state)
      ? getFullscreenHeight(state.dimensions, state.config.enableScreenRotation)
      : state.videoLayout.height
  );

  // For web fullscreen, we need to adjust overflow to ensure controls are visible
  const innerViewStyle = useMemo(() => {
    const baseStyle = {
      overflow: 'hidden' as const,
    };

    if (Platform.OS === 'web') {
      return {
        ...baseStyle,
        flex: 1,
        position: 'relative' as const,
        ...(fullscreen && { overflow: 'visible' as const }),
      };
    }

    return baseStyle;
  }, [fullscreen]);

  return (
    <TestIDContext.Provider value={testID}>
      <View
        {...outerProps}
        id={playerId}
        testID={testID}
        style={[
          {
            position: 'relative',
            height,
            ...(Platform.OS === 'web' && { width: '100%', height: '100%', overflow: 'hidden' }),
          },
          style,
          containerStyle,
        ]}>
        <GestureHandler {...gestureProps}>
          <View style={innerViewStyle}>
            <DevProfiler id="VideoSurface">
              <VideoSurface
                source={source}
                viewProps={viewProps}
                events={events}
                setup={setup}
                style={videoStyle}
                customAudioTracks={customAudioTracks}
                customVideoTracks={customVideoTracks}
              />
            </DevProfiler>
            {PlatformUtils.isTV() ? <TVPlayerFocus>{children}</TVPlayerFocus> : children}
          </View>
        </GestureHandler>
      </View>
    </TestIDContext.Provider>
  );
};

/** Props for `VideoPlayer.Controls`. */
export interface VideoControlsProps {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /**
   * Identifies the controls in end-to-end tests.
   * @default `video-controls`, with the player's `testID` in place of `video`
   */
  testID?: string;
}

/**
 * A container for video controls.
 * This component is used to group controls together and position them on top of the video.
 */
const VideoControls: FC<VideoControlsProps> = ({ children, style, testID }) => {
  const controlsTestID = useTestID('controls', testID);
  return (
    <View style={[styles.controlsContainer, style]} testID={controlsTestID}>
      {children}
    </View>
  );
};

/**
 * Plays a video with the toolkit's gestures, and renders its children over it: usually
 * `DefaultLayout`, or a layout of your own built from its parts (`VideoPlayer.PlayButton`,
 * `VideoPlayer.ProgressBar`...). Needs a `VideoProvider` above it.
 */
export const VideoPlayer = Object.assign(VideoPlayerComponent, {
  Controls: VideoControls,
  PlayButton,
  ProgressBar,
  TimeDisplay,
  VolumeControl,
  FullscreenButton,
  MuteButton,
  LoadingSpinner,
  SettingsButton,
  SubtitleToggleButton,
  PictureInPictureButton,
  UpNext,
  SkipButton,
  Overlay: VideoOverlay,
});

const styles = StyleSheet.create({
  controlsContainer: {
    ...StyleSheet.absoluteFill,
    ...(Platform.OS === 'web' && {
      zIndex: PLAYER_LAYERS.controls,
      pointerEvents: 'box-none',
    }),
  },
});
