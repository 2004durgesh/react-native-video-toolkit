import React, { memo, useMemo, type ComponentType, type ReactElement } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { SubtitleTrack } from '../../tracks/types';
import { usePlaybackRate, useSettings } from '../../hooks';
import { useSettingsContext, useVideoSelector } from '../../providers';
import { usePlayerTestID } from '../../utils/testIDs';
import { trackLabel, videoTrackLabel } from '../../tracks/labels';
import { isOffTrack, isSelectedVideoTrack } from '../../tracks/selection';
import { Audio, Quality, Speed, Subtitles } from '../svgs';
import { Subtitle, Title } from '../display';
import { Menu } from './Menu';
import type { IconProps } from '../../types/svg';

/** Rows and views added to the settings menu: `DefaultLayout`'s menu slots. */
export interface SettingsMenuSlots {
  beforeMenuItems?: ReactElement;
  afterMenuItems?: ReactElement;
  beforeSubtitleTracks?: ReactElement;
  afterSubtitleTracks?: ReactElement;
  menuViews?: ReactElement;
}

export interface SettingsMenuProps {
  /** Subtitle tracks it returns `true` for are listed first, above "Off". */
  pinSubtitleTrack?: (track: SubtitleTrack) => boolean;
  slots?: SettingsMenuSlots;
}

/** One choice in a section's list. */
interface SettingsOption {
  /** Its part of the row's test ID: `1.5` in `video-settings-rate-1.5`. */
  id: string;
  label: string;
  selected: boolean;
  select: () => void;
}

/** A row of the menu's first view, and the list of choices it opens. */
interface SettingsSection {
  /** The view the row opens. */
  view: string;
  /** Its part of the test IDs: `rate` in `video-settings-rate` and `video-settings-rate-1.5`. */
  id: string;
  /** The row's label, and the title of the view it opens. */
  label: string;
  icon: ComponentType<IconProps>;
  /** The current choice, shown on the row. */
  value: string;
  options: SettingsOption[];
  /** What the view says when there's nothing to choose. */
  empty: string;
  /** Rows above and below the choices, or the empty state. */
  before?: ReactElement;
  after?: ReactElement;
}

/**
 * Each quality's part of its `testID`: its height (`750p`), or `auto` for a custom list's entry with
 * height 0. A height listed again, or one already `taken`, gets `-2`, `-3`... so every row has its
 * own ID.
 */
const videoTrackTestIDs = (tracks: { height?: number }[], taken: string[]): string[] => {
  const seen = new Map(taken.map((id) => [id, 1]));
  return tracks.map((track) => {
    const base = track.height ? `${track.height}p` : 'auto';
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base}-${count}`;
  });
};

/**
 * The settings menu's sections, from the player's tracks, its rate and the rates it offers. Each is
 * memoized on what it shows, so picking a rate re-renders the rate's row and list but not the rest.
 */
const useSettingsSections = ({ pinSubtitleTrack, slots }: SettingsMenuProps): SettingsSection[] => {
  const {
    audioTrack,
    audioTracks,
    setAudioTrack,
    videoTrack,
    videoTracks,
    setVideoTrack,
    textTrack,
    textTracks,
    setTextTrack,
  } = useSettings();
  const customVideoList = useSettingsContext().state.isCustomVideoList;
  const { playbackRate, setPlaybackRate } = usePlaybackRate();
  const playbackRates = useVideoSelector((state) => state.config.playbackRates);
  const beforeSubtitleTracks = slots?.beforeSubtitleTracks;
  const afterSubtitleTracks = slots?.afterSubtitleTracks;

  const audio = useMemo<SettingsSection>(
    () => ({
      view: 'audio',
      id: 'audio',
      label: 'Audio',
      icon: Audio,
      value: audioTrack ? trackLabel(audioTrack) : 'None',
      // Each track's place in the list is its test ID part: the player's ids are opaque
      options: audioTracks.map((track, i) => ({
        id: String(i),
        label: trackLabel({ ...track, index: i }),
        selected: audioTrack === track || (audioTrack?.id !== undefined && audioTrack.id === track.id),
        select: () => setAudioTrack(track),
      })),
      empty: 'No audio tracks available',
    }),
    [audioTrack, audioTracks, setAudioTrack]
  );

  const video = useMemo<SettingsSection>(() => {
    const optionIDs = videoTrackTestIDs(videoTracks, customVideoList ? [] : ['auto']);
    return {
      view: 'video',
      id: 'video',
      label: 'Quality',
      icon: Quality,
      value: videoTrack ? videoTrackLabel(videoTrack) : 'Auto',
      options: [
        // Adaptive quality, the default. A custom list brings its own "Auto" entry if it wants one.
        ...(customVideoList
          ? []
          : [{ id: 'auto', label: 'Auto', selected: !videoTrack, select: () => setVideoTrack(null) }]),
        ...videoTracks.map((track, i) => ({
          id: optionIDs[i]!,
          label: videoTrackLabel(track),
          selected: isSelectedVideoTrack(videoTrack, track),
          select: () => setVideoTrack(track),
        })),
      ],
      empty: 'No video tracks available',
    };
  }, [videoTrack, videoTracks, customVideoList, setVideoTrack]);

  const subtitles = useMemo<SettingsSection>(() => {
    // Pinned tracks go above "Off", which leads the rest
    const listed = pinSubtitleTrack
      ? [...textTracks.filter(pinSubtitleTrack), ...textTracks.filter((track) => !pinSubtitleTrack(track))]
      : textTracks;
    return {
      view: 'subtitles',
      id: 'subtitles',
      label: 'Subtitles',
      icon: Subtitles,
      value: textTrack ? trackLabel(textTrack) : 'Off',
      options: listed.map((track) => ({
        id: isOffTrack(track) ? 'off' : String(track.index),
        label: trackLabel(track),
        selected: textTrack?.index === track.index,
        select: () => setTextTrack(track),
      })),
      empty: 'No subtitles available',
      before: beforeSubtitleTracks,
      after: afterSubtitleTracks,
    };
  }, [textTrack, textTracks, pinSubtitleTrack, setTextTrack, beforeSubtitleTracks, afterSubtitleTracks]);

  const rate = useMemo<SettingsSection>(
    () => ({
      view: 'playbackRate',
      id: 'rate',
      label: 'Speed',
      icon: Speed,
      value: `${playbackRate}x`,
      options: playbackRates.map((value) => ({
        id: String(value),
        label: `${value}x`,
        selected: playbackRate === value,
        select: () => setPlaybackRate(value),
      })),
      empty: 'No playback rates available',
    }),
    [playbackRate, playbackRates, setPlaybackRate]
  );

  // What people change most first: quality and speed, then subtitles and audio
  return useMemo(() => [video, rate, subtitles, audio], [video, rate, subtitles, audio]);
};

/** A row of the first view: the section's icon and label, and its current choice. */
const SettingsRow = memo(function SettingsRow({
  section,
  testID,
}: {
  section: SettingsSection;
  testID: string;
}): ReactElement {
  const color = useVideoSelector((state) => state.theme.colors.menuText);
  const iconSize = useVideoSelector((state) => state.theme.iconSizes.sm);
  const Icon = section.icon;
  return (
    <Menu.Item navigateTo={section.view} title={section.label} testID={testID}>
      <View style={[styles.row, styles.spread]}>
        <View style={[styles.row, styles.rowLabel]}>
          <Icon size={iconSize} color={color} shadow={false} />
          <Title text={section.label} style={{ color }} />
        </View>
        <Subtitle text={section.value} style={{ color }} testID={`${testID}-value`} />
      </View>
    </Menu.Item>
  );
});

/** A section's choices, one of them picked, or what it says when there are none. */
const OptionList = memo(function OptionList({
  section,
  testID,
}: {
  section: SettingsSection;
  testID: string;
}): ReactElement {
  const color = useVideoSelector((state) => state.theme.colors.menuText);
  return section.options.length > 0 ? (
    <ScrollView style={styles.list}>
      {section.before}
      {section.options.map((option) => (
        <Menu.RadioItem
          key={option.id}
          testID={`${testID}-${option.id}`}
          selected={option.selected}
          onSelect={option.select}>
          {option.label}
        </Menu.RadioItem>
      ))}
      {section.after}
    </ScrollView>
  ) : (
    <>
      {section.before}
      <View style={styles.empty}>
        <Subtitle text={section.empty} style={{ color }} />
      </View>
      {section.after}
    </>
  );
});

/**
 * Renders the settings button and the settings menu it opens.
 *
 * The menu lists quality, speed, subtitles and audio, each opening its list, and is
 * open while `useSettings().isSettingsMenuVisible` is. It reads the settings itself, so the layout
 * around it doesn't re-render as they change. Its test IDs start with the player's:
 * `video-settings-rate`, `video-settings-rate-1.5`.
 *
 * @param {SettingsMenuProps} props - The subtitle tracks to pin, and the rows and views to add.
 * @returns {React.ReactElement} The settings button and its menu.
 * @internal
 */
export const SettingsMenu = ({ pinSubtitleTrack, slots }: SettingsMenuProps): ReactElement => {
  const { isSettingsMenuVisible, setSettingsMenuVisible } = useSettings();
  const sections = useSettingsSections({ pinSubtitleTrack, slots });
  const id = usePlayerTestID();

  return (
    <Menu.Root open={isSettingsMenuVisible} onOpenChange={setSettingsMenuVisible}>
      <Menu.Trigger />
      <Menu.Content>
        <Menu.SubContent viewId="root">
          {slots?.beforeMenuItems}
          {sections.map((section) => (
            <SettingsRow key={section.view} section={section} testID={`${id}-settings-${section.id}`} />
          ))}
          {slots?.afterMenuItems}
        </Menu.SubContent>
        {sections.map((section) => (
          <Menu.SubContent key={section.view} viewId={section.view}>
            <OptionList section={section} testID={`${id}-settings-${section.id}`} />
          </Menu.SubContent>
        ))}
        {slots?.menuViews}
      </Menu.Content>
    </Menu.Root>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  spread: { justifyContent: 'space-between' },
  rowLabel: { gap: 12 },
  list: { maxHeight: '100%' },
  empty: { padding: 10 },
});
