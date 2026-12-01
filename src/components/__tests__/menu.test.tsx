import React, { useImperativeHandle, type Ref } from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import type { AudioTrack, TextTrack, VideoTrack } from 'react-native-video';
import { VideoProvider, useVideo } from '../../providers';
import { VideoPlayer } from '../VideoPlayer';
import { DefaultLayout, type DefaultLayoutProps } from '../../layouts/DefaultLayout';
import { Menu, useMenuContext } from '../menu';
import { useSettings } from '../../hooks';
import type { CustomAudioTrack, CustomVideoTrack, ThemeOverrides, VideoPlayerConfig, VideoPlayerSource } from '../../types';
import { lastPlayer } from '../../../jest/fakeVideo';

type Player = { video: ReturnType<typeof useVideo>; settings: ReturnType<typeof useSettings> };
const Inspector = ({ handle }: { handle: Ref<Player> }) => {
  const video = useVideo();
  const settings = useSettings();
  useImperativeHandle(handle, () => ({ video, settings }));
  return null;
};
const handle = React.createRef<Player>();
const settings = () => handle.current!.settings;
const video = () => handle.current!.video.state;

const MOVIE = { uri: 'https://example.com/movie.mp4' };

const player = ({
  layout,
  config,
  theme,
  source = MOVIE,
  customVideoTracks,
  children,
}: {
  layout?: DefaultLayoutProps;
  config?: Partial<VideoPlayerConfig>;
  theme?: ThemeOverrides;
  source?: VideoPlayerSource;
  customVideoTracks?: CustomVideoTrack[];
  children?: React.ReactNode;
} = {}) => (
  <GestureHandlerRootView>
    <VideoProvider config={{ autoPlay: false, ...config }} theme={theme}>
      <VideoPlayer source={source} customVideoTracks={customVideoTracks}>
        <Inspector handle={handle} />
        {children ?? <DefaultLayout {...layout} />}
      </VideoPlayer>
    </VideoProvider>
  </GestureHandlerRootView>
);
const setUp = (options?: Parameters<typeof player>[0]) => render(player(options));

/** The player loads the video and lists its tracks. */
const load = (tracks: { audioTracks?: AudioTrack[]; videoTracks?: VideoTrack[]; textTracks?: TextTrack[] } = {}) =>
  act(() => {
    Object.assign(lastPlayer(), { audioTracks: [], videoTracks: [], textTracks: [], ...tracks });
    lastPlayer().load();
  });

const tap = (testID: string) => act(() => fireGestureHandler(getByGestureTestId(testID)));
const press = (testID: string) => act(() => fireEvent.press(screen.getByTestId(testID)));
const openMenu = () => tap('video-settings-button');
const isOpen = () => screen.queryByTestId('video-settings') !== null;
const title = () => screen.getByTestId('video-settings-title');
/** Whether a radio row shows its check mark: the row's only icon. */
const hasCheck = (testID: string): boolean => {
  type Node = { type?: unknown; children?: (Node | string)[] };
  const hasIcon = (node: Node | string): boolean =>
    typeof node !== 'string' &&
    ((typeof node.type === 'string' && node.type.startsWith('RNSVG')) || !!node.children?.some(hasIcon));
  return hasIcon(screen.getByTestId(testID) as unknown as Node);
};

const GoBackRow = () => {
  const { goBack } = useMenuContext();
  return (
    <Menu.Item testID="go-back" autoClose={false} onPress={() => goBack()}>
      Back
    </Menu.Item>
  );
};

const AUDIO: AudioTrack[] = [
  { id: 'en', language: 'en', label: 'English', selected: false },
  { id: 'ja', language: 'ja', label: 'Japanese', selected: false },
];
const VIDEO: VideoTrack[] = [
  { id: 'hd', label: '1080p', selected: false, width: 1920, height: 1080, bitrate: 2 },
  { id: 'sd', label: '720p', selected: false, width: 1280, height: 720, bitrate: 1 },
];

describe('settings menu', () => {
  it('opens with the settings button on its first view, and closes with the close button', async () => {
    await setUp();
    expect(isOpen()).toBe(false);
    await openMenu();
    expect(isOpen()).toBe(true);
    expect(settings().isSettingsMenuVisible).toBe(true);
    expect(screen.getByTestId('video-settings-view-root')).toBeTruthy();
    expect(title()).toHaveTextContent('Settings');
    // Nothing to go back to on the first view
    expect(screen.queryByTestId('video-settings-back')).toBeNull();
    for (const row of ['audio', 'video', 'subtitles', 'rate']) {
      expect(screen.getByTestId(`video-settings-${row}`)).toBeTruthy();
    }
    await tap('video-settings-close');
    expect(isOpen()).toBe(false);
    expect(settings().isSettingsMenuVisible).toBe(false);
  });

  it("draws its rows in the menu's text colour, not the player's", async () => {
    await setUp({ theme: { colors: { textMain: '#ffeb3b', menuText: '#fafafa' } } });
    await openMenu();
    const value = screen.getByTestId('video-settings-audio-value');
    expect(StyleSheet.flatten(value.props.style).color).toBe('#fafafa');
  });

  it('opens and closes from useSettings()', async () => {
    await setUp();
    await act(() => settings().openSettings());
    expect(isOpen()).toBe(true);
    await act(() => settings().closeSettings());
    expect(isOpen()).toBe(false);
    await act(() => settings().setSettingsMenuVisible(true));
    expect(isOpen()).toBe(true);
    await act(() => settings().setSettingsMenuVisible(false));
    expect(isOpen()).toBe(false);
  });

  it('goes into each view and back, and reopens on the first view', async () => {
    await setUp();
    await load({ audioTracks: AUDIO, videoTracks: VIDEO });
    await openMenu();
    for (const [row, view] of [
      ['audio', 'audio'],
      ['video', 'video'],
      ['subtitles', 'subtitles'],
      ['rate', 'playbackRate'],
    ] as const) {
      await press(`video-settings-${row}`);
      expect(screen.getByTestId(`video-settings-view-${view}`)).toBeTruthy();
      expect(screen.queryByTestId('video-settings-view-root')).toBeNull();
      await tap('video-settings-back');
      expect(screen.getByTestId('video-settings-view-root')).toBeTruthy();
    }
    await press('video-settings-audio');
    await tap('video-settings-close');
    await openMenu();
    expect(screen.getByTestId('video-settings-view-root')).toBeTruthy();
  });

  it('titles each view with the label of the row that opens it', async () => {
    await setUp();
    await openMenu();
    for (const [row, label] of [
      ['audio', 'Audio'],
      ['video', 'Video'],
      ['subtitles', 'Subtitles'],
      ['rate', 'Playback Rate'],
    ] as const) {
      expect(within(screen.getByTestId(`video-settings-${row}`)).getByText(label)).toBeTruthy();
      await press(`video-settings-${row}`);
      expect(title()).toHaveTextContent(label);
      await tap('video-settings-back');
    }
    expect(title()).toHaveTextContent('Settings');
  });

  it('picks an audio track', async () => {
    await setUp();
    await load({ audioTracks: AUDIO });
    await openMenu();
    expect(screen.getByTestId('video-settings-audio-value')).toHaveTextContent('English');
    await press('video-settings-audio');
    expect(screen.getByTestId('video-settings-audio-0')).toHaveTextContent('English');
    expect(hasCheck('video-settings-audio-0')).toBe(true);
    expect(hasCheck('video-settings-audio-1')).toBe(false);
    await press('video-settings-audio-1');
    expect(settings().audioTrack).toMatchObject({ id: 'ja', language: 'ja' });
    expect(lastPlayer().selectAudioTrack).toHaveBeenLastCalledWith('ja');
    expect(hasCheck('video-settings-audio-1')).toBe(true);
    // A pick keeps the menu open on its view
    expect(screen.getByTestId('video-settings-view-audio')).toBeTruthy();
    await tap('video-settings-back');
    expect(screen.getByTestId('video-settings-audio-value')).toHaveTextContent('Japanese');
  });

  it('picks a video quality, and Auto again', async () => {
    await setUp();
    await load({ videoTracks: VIDEO });
    await openMenu();
    expect(screen.getByTestId('video-settings-video-value')).toHaveTextContent('Auto');
    await press('video-settings-video');
    expect(hasCheck('video-settings-video-auto')).toBe(true);
    expect(screen.getByTestId('video-settings-video-720p')).toHaveTextContent('720p');
    await press('video-settings-video-720p');
    expect(settings().videoTrack).toMatchObject({ height: 720 });
    expect(lastPlayer().selectVideoTrack).toHaveBeenLastCalledWith('sd');
    expect(hasCheck('video-settings-video-720p')).toBe(true);
    expect(hasCheck('video-settings-video-auto')).toBe(false);
    await tap('video-settings-back');
    expect(screen.getByTestId('video-settings-video-value')).toHaveTextContent('720p');
    await press('video-settings-video');
    await press('video-settings-video-auto');
    expect(settings().videoTrack).toBeNull();
  });

  it('gives each quality its own test ID when heights repeat', async () => {
    const custom: CustomVideoTrack[] = [
      { height: 750, label: '750p SD' },
      { height: 750, label: '750p HD' },
    ];
    await setUp({ customVideoTracks: custom });
    await load();
    await openMenu();
    await press('video-settings-video');
    expect(screen.getByTestId('video-settings-video-750p')).toHaveTextContent('750p SD');
    expect(screen.getByTestId('video-settings-video-750p-2')).toHaveTextContent('750p HD');
    // Both have the picked height, and the row picked last names it
    await press('video-settings-video-750p-2');
    await tap('video-settings-back');
    expect(screen.getByTestId('video-settings-video-value')).toHaveTextContent('750p HD');
  });

  it('picks a subtitle track, and Off', async () => {
    const source = {
      ...MOVIE,
      externalSubtitles: [{ label: 'English', language: 'en', type: 'vtt' as const, uri: 'https://example.com/en.vtt' }],
    };
    await setUp({ source });
    await load({
      textTracks: [
        { id: 'builtin-de', language: 'de', label: 'Deutsch', selected: false },
        { id: 'external-1', language: 'en', label: 'English', selected: false },
      ],
    });
    await openMenu();
    expect(screen.getByTestId('video-settings-subtitles-value')).toHaveTextContent('English');
    await press('video-settings-subtitles');
    expect(screen.getByTestId('video-settings-subtitles-off')).toHaveTextContent('Off');
    expect(screen.getByTestId('video-settings-subtitles-0')).toHaveTextContent('Deutsch');
    expect(screen.getByTestId('video-settings-subtitles-1000')).toHaveTextContent('English');
    expect(hasCheck('video-settings-subtitles-1000')).toBe(true);
    await press('video-settings-subtitles-0');
    expect(settings().textTrack).toMatchObject({ index: 0 });
    expect(lastPlayer().selectTextTrack).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'builtin-de' }));
    await press('video-settings-subtitles-off');
    expect(settings().textTrack?.index).toBe(-1);
    expect(lastPlayer().selectTextTrack).toHaveBeenLastCalledWith(null);
    expect(hasCheck('video-settings-subtitles-off')).toBe(true);
    await tap('video-settings-back');
    expect(screen.getByTestId('video-settings-subtitles-value')).toHaveTextContent('Off');
  });

  it('lists pinned subtitle tracks above Off, in their order', async () => {
    await setUp({ layout: { pinSubtitleTrack: (track) => track.label === 'Added' } });
    await load({
      textTracks: [
        { id: '0', language: 'en', label: 'English', selected: false },
        { id: '1', language: 'fr', label: 'Added', selected: false },
      ],
    });
    await openMenu();
    await press('video-settings-subtitles');
    const rows = screen
      .getAllByTestId(/^video-settings-subtitles-(off|\d+)$/)
      .map((row) => row.props.testID.replace('video-settings-subtitles-', ''));
    expect(rows).toEqual(['1', 'off', '0']);
  });

  it('changes the playback rate, keeping the menu open on the rates', async () => {
    await setUp({ config: { playbackRates: [1, 1.5, 2] } });
    await openMenu();
    expect(screen.getByTestId('video-settings-rate-value')).toHaveTextContent('1x');
    await press('video-settings-rate');
    expect(screen.getByTestId('video-settings-rate-1.5')).toHaveTextContent('1.5x');
    expect(hasCheck('video-settings-rate-1')).toBe(true);
    await press('video-settings-rate-1.5');
    expect(video().playbackRate).toBe(1.5);
    expect(hasCheck('video-settings-rate-1.5')).toBe(true);
    // Choosing the current rate again leaves it
    await press('video-settings-rate-1.5');
    expect(video().playbackRate).toBe(1.5);
    expect(screen.getByTestId('video-settings-view-playbackRate')).toBeTruthy();
    await tap('video-settings-back');
    expect(screen.getByTestId('video-settings-rate-value')).toHaveTextContent('1.5x');
  });

  it('says when there is nothing to pick', async () => {
    await setUp({
      layout: {
        slots: {
          beforeSubtitleTracks: <Text testID="before-subtitles">before</Text>,
          afterSubtitleTracks: <Text testID="after-subtitles">after</Text>,
        },
      },
    });
    await openMenu();
    expect(screen.getByTestId('video-settings-audio-value')).toHaveTextContent('None');
    await press('video-settings-audio');
    expect(screen.getByText('No audio tracks available')).toBeTruthy();
    await tap('video-settings-back');
    // Without tracks of its own, the player still offers Auto
    await press('video-settings-video');
    expect(screen.getByTestId('video-settings-video-auto')).toBeTruthy();
    expect(screen.queryByText('No video tracks available')).toBeNull();
    await tap('video-settings-back');
    await press('video-settings-subtitles');
    expect(screen.getByText('No subtitles available')).toBeTruthy();
    expect(screen.getByTestId('before-subtitles')).toBeTruthy();
    expect(screen.getByTestId('after-subtitles')).toBeTruthy();
  });

  it('shows a custom quality list as it is, without an Auto row of its own', async () => {
    const custom: CustomVideoTrack[] = [
      { height: 0, label: 'Automatic' },
      { height: 720, label: '720p HD' },
    ];
    await setUp({ customVideoTracks: custom });
    await load({ videoTracks: VIDEO });
    await openMenu();
    await press('video-settings-video');
    // The list's own entry with height 0 is its Auto
    expect(screen.getAllByTestId('video-settings-video-auto')).toHaveLength(1);
    expect(screen.getByTestId('video-settings-video-auto')).toHaveTextContent('Automatic');
    expect(screen.queryByTestId('video-settings-video-1080p')).toBeNull();
    expect(screen.getByTestId('video-settings-video-720p')).toHaveTextContent('720p HD');
    await press('video-settings-video-720p');
    expect(settings().videoTrack).toMatchObject({ label: '720p HD' });
  });

  it('says so when a custom quality list is empty', async () => {
    await setUp({ customVideoTracks: [] });
    await load({ videoTracks: VIDEO });
    await openMenu();
    await press('video-settings-video');
    expect(screen.getByText('No video tracks available')).toBeTruthy();
    expect(screen.queryByTestId('video-settings-video-auto')).toBeNull();
  });

  it('renders the menu slots, and extra views titled by their id', async () => {
    const CloseRow = () => {
      const { closeSettings } = useMenuContext();
      return (
        <Menu.Item testID="servers-close" autoClose={false} onPress={() => closeSettings()}>
          Close it
        </Menu.Item>
      );
    };
    await setUp({
      layout: {
        slots: {
          beforeMenuItems: (
            <Menu.Item testID="video-settings-server" navigateTo="servers">
              <Text>Server</Text>
            </Menu.Item>
          ),
          afterMenuItems: <Text testID="after-items">after</Text>,
          menuViews: (
            <Menu.SubContent viewId="servers">
              <CloseRow />
            </Menu.SubContent>
          ),
        },
      },
    });
    await openMenu();
    expect(screen.getByTestId('after-items')).toBeTruthy();
    await press('video-settings-server');
    expect(screen.getByTestId('video-settings-view-servers')).toBeTruthy();
    // The header capitalizes it
    expect(title()).toHaveTextContent('servers');
    expect(screen.getByTestId('video-settings-back')).toBeTruthy();
    await press('servers-close');
    expect(isOpen()).toBe(false);
  });

  it('closes after a row without a view is pressed', async () => {
    await setUp({
      layout: {
        slots: { beforeMenuItems: <Menu.Item testID="plain-row">Plain</Menu.Item> },
      },
    });
    await openMenu();
    await press('plain-row');
    await waitFor(() => expect(isOpen()).toBe(false));
  });

  it('works as a menu of your own, opened by its trigger', async () => {
    const onChange = jest.fn();
    await setUp({
      children: (
        <Menu.Root>
          <Menu.Trigger />
          <Menu.Content>
            <Menu.SubContent viewId="root">
              <Menu.Label>Options</Menu.Label>
              <Menu.Separator />
              <Menu.Group>
                <Menu.Item testID="quality-row" navigateTo="quality">
                  Quality
                </Menu.Item>
                <GoBackRow />
              </Menu.Group>
            </Menu.SubContent>
            <Menu.SubContent viewId="quality">
              <Menu.CheckboxItem testID="hd" onCheckedChange={onChange}>
                HD
              </Menu.CheckboxItem>
            </Menu.SubContent>
          </Menu.Content>
        </Menu.Root>
      ),
    });
    await openMenu();
    expect(screen.getByText('Options')).toBeTruthy();
    await press('quality-row');
    expect(screen.getByTestId('video-settings-view-quality')).toBeTruthy();
    // Without `checked`, a checkbox keeps its own state
    expect(hasCheck('hd')).toBe(false);
    await press('hd');
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(hasCheck('hd')).toBe(true);
    expect(isOpen()).toBe(true);
    await press('hd');
    expect(onChange).toHaveBeenLastCalledWith(false);
    await tap('video-settings-back');
    expect(screen.getByTestId('video-settings-view-root')).toBeTruthy();
    // Going back from the first view closes the menu
    await press('go-back');
    expect(isOpen()).toBe(false);
  });

  it("names the parts after the player's testID", async () => {
    await render(
      <GestureHandlerRootView>
        <VideoProvider config={{ autoPlay: false }}>
          <VideoPlayer source={MOVIE} testID="main">
            <DefaultLayout />
          </VideoPlayer>
        </VideoProvider>
      </GestureHandlerRootView>
    );
    await tap('main-settings-button');
    expect(screen.getByTestId('main-settings')).toBeTruthy();
    expect(screen.getByTestId('main-settings-title')).toBeTruthy();
    await act(() => fireEvent.press(screen.getByTestId('main-settings-rate')));
    expect(screen.getByTestId('main-settings-rate-1.5')).toBeTruthy();
    expect(screen.getByTestId('main-settings-back')).toBeTruthy();
    expect(screen.getByTestId('main-settings-close')).toBeTruthy();
  });

  it('leaves the layout as it is while the menu opens and its settings change', async () => {
    await setUp({ layout: { title: 'Movie' } });
    await load({ audioTracks: AUDIO, videoTracks: VIDEO });
    // The title is a new element only when the layout renders
    const titleStyle = () => screen.getByTestId('video-title').props.style;
    const before = titleStyle();
    await openMenu();
    await press('video-settings-rate');
    await press('video-settings-rate-1.5');
    await tap('video-settings-back');
    await press('video-settings-audio');
    await press('video-settings-audio-1');
    await tap('video-settings-close');
    expect(titleStyle()).toBe(before);
    // Nor as it goes fullscreen: only the padded groups around the controls read that
    await act(() => handle.current!.video.dispatch({ type: 'SET_FULLSCREEN', payload: true }));
    expect(titleStyle()).toBe(before);
    // What the layout reads still re-renders it
    await act(() =>
      handle.current!.video.dispatch({ type: 'INITIALIZE', payload: { config: { enableFullscreen: false } } })
    );
    expect(titleStyle()).not.toBe(before);
  });
});

describe('menus of your own', () => {
  const OwnMenu = ({ name, ...props }: { name: string } & Parameters<typeof Menu.Root>[0]) => (
    <Menu.Root {...props}>
      <Menu.Trigger testID={`${name}-button`} />
      <Menu.Content testID={name}>
        <Menu.SubContent viewId="root">
          <Menu.Item testID={`${name}-row`}>Row</Menu.Item>
        </Menu.SubContent>
      </Menu.Content>
    </Menu.Root>
  );

  it('open on their own, apart from each other and from the settings menu', async () => {
    await setUp({
      children: (
        <>
          <DefaultLayout />
          <OwnMenu name="first">{null}</OwnMenu>
          <OwnMenu name="second">{null}</OwnMenu>
        </>
      ),
    });
    await tap('first-button');
    expect(screen.queryByTestId('first')).not.toBeNull();
    expect(screen.queryByTestId('second')).toBeNull();
    expect(isOpen()).toBe(false);
    expect(settings().isSettingsMenuVisible).toBe(false);
    await press('first-row');
    await waitFor(() => expect(screen.queryByTestId('first')).toBeNull());
    await openMenu();
    expect(isOpen()).toBe(true);
    expect(screen.queryByTestId('first')).toBeNull();
    expect(screen.queryByTestId('second')).toBeNull();
  });

  it('can be controlled with open and onOpenChange', async () => {
    const onOpenChange = jest.fn();
    const Controlled = () => {
      const [open, setOpen] = React.useState(false);
      return (
        <OwnMenu
          name="controlled"
          open={open}
          onOpenChange={(next) => {
            onOpenChange(next);
            setOpen(next);
          }}>
          {null}
        </OwnMenu>
      );
    };
    await setUp({ children: <Controlled /> });
    await tap('controlled-button');
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    expect(screen.queryByTestId('controlled')).not.toBeNull();
    await tap('video-settings-close');
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(screen.queryByTestId('controlled')).toBeNull();
  });

  it('title views by the row that opens them, and the first view by the menu', async () => {
    await setUp({
      children: (
        <Menu.Root title="Options">
          <Menu.Trigger />
          <Menu.Content>
            <Menu.SubContent viewId="root">
              <Menu.Item testID="speed-row" navigateTo="speed">
                Playback Speed
              </Menu.Item>
              <Menu.Item testID="quality-row" navigateTo="quality" title="Video quality">
                <Text>Quality</Text>
              </Menu.Item>
              <Menu.Item testID="more-row" navigateTo="moreOptions">
                <Text>More</Text>
              </Menu.Item>
            </Menu.SubContent>
          </Menu.Content>
        </Menu.Root>
      ),
    });
    await openMenu();
    expect(title()).toHaveTextContent('Options');
    for (const [row, heading] of [
      ['speed-row', 'Playback Speed'],
      ['quality-row', 'Video quality'],
      // Without a title, the view's id, which the header capitalizes
      ['more-row', 'more Options'],
    ]) {
      await press(row!);
      expect(title()).toHaveTextContent(heading!);
      await tap('video-settings-back');
    }
  });

  it('show the back button only with a view to go back to', async () => {
    await setUp({
      children: (
        <Menu.Root initialView="speed">
          <Menu.Trigger />
          <Menu.Content>
            <Menu.SubContent viewId="speed">
              <Menu.Item testID="more-row" navigateTo="more">
                More
              </Menu.Item>
            </Menu.SubContent>
          </Menu.Content>
        </Menu.Root>
      ),
    });
    await openMenu();
    expect(screen.getByTestId('video-settings-view-speed')).toBeTruthy();
    expect(screen.queryByTestId('video-settings-back')).toBeNull();
    await press('more-row');
    expect(screen.getByTestId('video-settings-back')).toBeTruthy();
  });

  it('render Menu.Back in a custom header only with a view to go back to, and name both buttons', async () => {
    await setUp({
      children: (
        <Menu.Root>
          <Menu.Trigger />
          <Menu.Content
            header={() => (
              <>
                <Menu.Back />
                <Menu.Close />
              </>
            )}>
            <Menu.SubContent viewId="root">
              <Menu.Item testID="more-row" navigateTo="more">
                More
              </Menu.Item>
            </Menu.SubContent>
            <Menu.SubContent viewId="more">{null}</Menu.SubContent>
          </Menu.Content>
        </Menu.Root>
      ),
    });
    await openMenu();
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
    // On the first view a Back button would close the menu, so there is none
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    await press('more-row');
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
    await tap('video-settings-back');
    expect(screen.getByTestId('video-settings-view-root')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    expect(isOpen()).toBe(true);
  });

  it('mark radio rows for screen readers', async () => {
    const onSelect = jest.fn();
    await setUp({
      children: (
        <Menu.Root>
          <Menu.Trigger />
          <Menu.Content>
            <Menu.SubContent viewId="root">
              <Menu.RadioItem testID="on" selected onSelect={onSelect}>
                On
              </Menu.RadioItem>
              <Menu.RadioItem testID="off" selected={false} onSelect={onSelect}>
                Off
              </Menu.RadioItem>
            </Menu.SubContent>
          </Menu.Content>
        </Menu.Root>
      ),
    });
    await openMenu();
    expect(screen.getByTestId('on').props.accessibilityRole).toBe('radio');
    expect(screen.getByTestId('on').props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByTestId('off').props.accessibilityState).toMatchObject({ checked: false });
    await press('off');
    expect(onSelect).toHaveBeenCalledTimes(1);
    // A pick keeps the menu open
    expect(isOpen()).toBe(true);
  });
});

describe('custom tracks', () => {
  const CUSTOM_AUDIO: CustomAudioTrack[] = [{ language: 'fr', label: 'Français' }];
  const CUSTOM_VIDEO: CustomVideoTrack[] = [
    { height: 480, label: 'SD' },
    { height: 720, label: 'HD' },
  ];

  it('turn on with the props alone', async () => {
    await render(
      <GestureHandlerRootView>
        <VideoProvider config={{ autoPlay: false }}>
          <VideoPlayer source={MOVIE} customAudioTracks={CUSTOM_AUDIO} customVideoTracks={CUSTOM_VIDEO}>
            <Inspector handle={handle} />
            <DefaultLayout />
          </VideoPlayer>
        </VideoProvider>
      </GestureHandlerRootView>
    );
    await load({ audioTracks: AUDIO, videoTracks: VIDEO });
    expect(settings().audioTracks).toEqual(CUSTOM_AUDIO);
    expect(settings().videoTracks).toEqual(CUSTOM_VIDEO);
    await openMenu();
    await press('video-settings-video');
    // The app's list, without the player's Auto
    expect(screen.queryByTestId('video-settings-video-auto')).toBeNull();
    expect(screen.getByTestId('video-settings-video-480p')).toHaveTextContent('SD');
    expect(screen.getByTestId('video-settings-video-720p')).toHaveTextContent('HD');
  });

  it("offer Auto with the player's own qualities", async () => {
    await setUp();
    await load({ videoTracks: VIDEO });
    await openMenu();
    await press('video-settings-video');
    expect(screen.getByTestId('video-settings-video-auto')).toBeTruthy();
    expect(screen.getByTestId('video-settings-video-1080p')).toBeTruthy();
  });
});
