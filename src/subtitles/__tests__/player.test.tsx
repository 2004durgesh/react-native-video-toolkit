import React, { useImperativeHandle } from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import type { TextTrack, VideoConfig } from 'react-native-video';
import { VideoProvider } from '../../providers/VideoProvider';
import { VideoPlayer } from '../../components/VideoPlayer';
import { DefaultLayout } from '../../layouts/DefaultLayout';
import { useSettings } from '../../hooks';
import type { ThemeOverrides } from '../../types';
import { lastPlayer } from '../../../jest/fakeVideo';

// Subtitles through the whole player, with the fake react-native-video player from jest.setup.ts:
// the player loads, lists and draws them; the toolkit picks and selects the track.

const source: VideoConfig = {
  uri: 'https://example.com/movie.mp4',
  externalSubtitles: [
    { label: 'English', language: 'en', type: 'vtt', uri: 'https://example.com/en.vtt' },
    { label: 'Français', language: 'fr', type: 'srt', uri: 'https://example.com/fr.srt' },
  ],
};

/** The player's text tracks for `source`: its two files, and one inside the video. */
const TRACKS: TextTrack[] = [
  { id: 'builtin-de', label: 'Deutsch', language: 'de', selected: false },
  { id: 'external-1', label: 'English', language: 'en', selected: false },
  { id: 'external-2', label: 'Français', language: 'fr', selected: false },
];

const nativeVideo = () => screen.getByTestId('native-video');

const settingsRef = React.createRef<ReturnType<typeof useSettings>>();
/** The player's track settings, for the test to read and change. */
const settings = () => settingsRef.current!;
const Settings = () => {
  const value = useSettings();
  useImperativeHandle(settingsRef, () => value);
  return null;
};

const player = (playing: VideoConfig, theme?: ThemeOverrides) => (
  <GestureHandlerRootView>
    <VideoProvider config={{ autoPlay: false }} theme={theme}>
      <VideoPlayer source={playing}>
        <Settings />
        <DefaultLayout />
      </VideoPlayer>
    </VideoProvider>
  </GestureHandlerRootView>
);

/** The player loads the video with these text tracks. */
const loadVideo = (textTracks: TextTrack[] = TRACKS) =>
  act(() => {
    lastPlayer().textTracks = textTracks;
    lastPlayer().load();
  });

describe('subtitles', () => {
  it("gives the player the subtitle files, and the platform's style by default", async () => {
    await render(player(source));
    expect(lastPlayer().source).toEqual(source);
    expect(nativeVideo().props.subtitleStyle).toEqual({});
  });

  it("passes theme.subtitles to the player's view as it is", async () => {
    const subtitles = { foregroundColor: '#FFFFEB3B', backgroundColor: '#80000000', edgeType: 'outline', fontScale: 1.25 };
    await render(player(source, { subtitles: subtitles as ThemeOverrides['subtitles'] }));
    expect(nativeVideo().props.subtitleStyle).toEqual(subtitles);
  });

  it('selects the picked track in the player, a track inside the video too, and null for Off', async () => {
    await render(player(source));
    await loadVideo();
    // The device's language, English
    expect(lastPlayer().selectTextTrack).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'external-1' }));
    await act(() => settings().setTextTrack(settings().textTracks.find((track) => track.language === 'de')!));
    expect(lastPlayer().selectTextTrack).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'builtin-de' }));
    await act(() => settings().setTextTrack(settings().textTracks.find((track) => track.index === -1)!));
    expect(lastPlayer().selectTextTrack).toHaveBeenLastCalledWith(null);
  });

  it("lists the next video's tracks for its own player, keeping the language", async () => {
    const { rerender } = await render(player(source));
    await loadVideo();
    await act(() => settings().setTextTrack(settings().textTracks.find((track) => track.language === 'fr')!));
    const first = lastPlayer();
    await rerender(player({ ...source, uri: 'https://example.com/next.mp4' }));
    expect(lastPlayer()).not.toBe(first);
    expect(settings().textTracks).toHaveLength(0);
    await loadVideo([
      { id: 'external-1', label: 'Français', language: 'fr', selected: false },
      { id: 'external-2', label: 'English', language: 'en', selected: false },
    ]);
    expect(settings().textTrack).toMatchObject({ language: 'fr', id: 'external-1' });
    expect(lastPlayer().selectTextTrack).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'external-1' }));
  });

  it("lists an HLS source's files on iOS, which reports them by their language's name", async () => {
    const hls: VideoConfig = {
      uri: 'https://example.com/movie.m3u8',
      externalSubtitles: [
        { label: 'English', language: 'en', type: 'vtt', uri: 'https://example.com/en.vtt' },
        { label: 'العربية', language: 'ar', type: 'vtt', uri: 'https://example.com/ar.vtt' },
      ],
    };
    await render(player(hls));
    // As iOS lists them: marked as files, but labelled `Arabic`
    await loadVideo([
      { id: 'external-0', label: 'English', language: 'en', selected: false },
      { id: 'external-1', label: 'Arabic', language: 'ar', selected: false },
    ]);
    expect(settings().textTracks.find((track) => track.language === 'ar')).toMatchObject({
      index: 1001,
      label: 'العربية',
      source: 'file',
      uri: 'https://example.com/ar.vtt',
    });
  });

  it("keeps a file in the same language as one of the stream's own tracks", async () => {
    const hls: VideoConfig = {
      uri: 'https://example.com/movie.m3u8',
      externalSubtitles: [{ label: 'English', language: 'en', type: 'vtt', uri: 'https://example.com/en.vtt' }],
    };
    await render(player(hls));
    await loadVideo([
      { id: 'builtin-English-en', label: 'English', language: 'en', selected: false },
      { id: 'external-1', label: 'English', language: 'en', selected: false },
    ]);
    // The file is the track react-native-video marked as one, not the stream's own of the same name
    const english = settings().textTracks.filter((track) => track.language === 'en');
    expect(english.map((track) => [track.id, track.index, track.source])).toEqual([
      ['builtin-English-en', 0, 'native'],
      ['external-1', 1000, 'file'],
    ]);
  });

  it('lets the settings menu and the subtitles button pick from the listed tracks', async () => {
    await render(player(source));
    await loadVideo();
    expect(settings().textTracks.map((track) => track.index)).toEqual([-1, 0, 1000, 1001]);
    expect(screen.getByRole('button', { name: 'Hide subtitles', hidden: true })).toBeTruthy();
  });
});
