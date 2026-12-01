import React, { useImperativeHandle, type Ref } from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import type { AudioTrack, TextTrack, VideoTrack } from 'react-native-video';
import { VideoProvider } from '../../providers';
import { VideoPlayer, type VideoPlayerProps } from '../../components/VideoPlayer';
import { SubtitleToggleButton } from '../../components/controls/SubtitleToggleButton';
import { useSettings } from '../../hooks';
import { trackLabel, languageDisplayName } from '../../utils';
import { pickAudioTrack, pickTextTrack } from '../selection';
import { lastPlayer } from '../../../jest/fakeVideo';

const Inspector = ({ handle }: { handle: Ref<ReturnType<typeof useSettings>> }) => {
  const settings = useSettings();
  useImperativeHandle(handle, () => settings);
  return null;
};

const handle = React.createRef<ReturnType<typeof useSettings>>();
const player = (uri: string, props: Omit<VideoPlayerProps, 'source'> = {}) => (
  <GestureHandlerRootView>
    <VideoProvider config={{ autoPlay: false }}>
      <VideoPlayer source={{ uri }} {...props}>
        <Inspector handle={handle} />
        <SubtitleToggleButton />
      </VideoPlayer>
    </VideoProvider>
  </GestureHandlerRootView>
);

const text = (id: string, language: string, selected = false): TextTrack => ({ id, label: '', language, selected });
const audio = (id: string, language: string, selected = false): AudioTrack => ({ id, label: '', language, selected });
const video = (id: string, height: number, bitrate = height): VideoTrack => ({
  id,
  label: `${height}p`,
  selected: false,
  width: Math.round((height * 16) / 9),
  height,
  bitrate,
});

/** Loads the current player's source with these tracks, on its default audio track. */
const load = (tracks: { textTracks?: TextTrack[]; audioTracks?: AudioTrack[]; videoTracks?: VideoTrack[] }, height = 1080) =>
  act(() => {
    const selectedAudioTrackId = tracks.audioTracks?.find((track) => track.selected)?.id;
    Object.assign(lastPlayer(), { textTracks: [], audioTracks: [], videoTracks: [], selectedAudioTrackId, ...tracks });
    lastPlayer().load({ height });
  });

const settings = () => handle.current!;

describe('subtitle tracks', () => {
  it('turns on the device language (English here) when a video first loads', async () => {
    await render(player('https://example.com/a.mp4'));
    await load({ textTracks: [text('de-0', 'de'), text('en-0', 'en')] });
    expect(settings().textTrack).toMatchObject({ index: 1, language: 'en' });
    expect(lastPlayer().selectTextTrack).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'en-0' }));
  });

  it('keeps native subtitles off until a track is chosen, as iOS would pick one itself', async () => {
    await render(player('https://example.com/a.mp4'));
    await load({ textTracks: [] });
    expect(lastPlayer().selectTextTrack).toHaveBeenLastCalledWith(null);
  });

  it("falls back to the player's own pick, then English, then the first track", async () => {
    await render(player('https://example.com/a.mp4'));
    await load({ textTracks: [text('0', 'de'), text('1', 'fr', true)] });
    expect(settings().textTrack).toMatchObject({ language: 'fr' });
    const tracks = [
      { index: 0, language: 'de' },
      { index: 1, language: 'en' },
    ];
    expect(pickTextTrack(tracks, null, 'ja')).toMatchObject({ language: 'en' });
    expect(pickTextTrack([tracks[0]!], null, 'ja')).toMatchObject({ language: 'de' });
  });

  it("keeps the viewer's language on the next video, never the id", async () => {
    const { rerender } = await render(player('https://example.com/a.mp4'));
    await load({ textTracks: [text('0', 'en'), text('1', 'fr')] });
    await act(() => settings().setTextTrack(settings().textTracks.find((track) => track.language === 'fr')!));
    expect(lastPlayer().selectTextTrack).toHaveBeenLastCalledWith(expect.objectContaining({ id: '1' }));
    await rerender(player('https://example.com/b.mp4'));
    // The same ids, in other languages
    await load({ textTracks: [text('0', 'fr'), text('1', 'en')] });
    expect(settings().textTrack).toMatchObject({ id: '0', language: 'fr' });
    expect(lastPlayer().selectTextTrack).toHaveBeenLastCalledWith(expect.objectContaining({ id: '0' }));
  });

  it('keeps subtitles off on the next video', async () => {
    const { rerender } = await render(player('https://example.com/a.mp4'));
    await load({ textTracks: [text('0', 'en')] });
    await act(() => settings().setTextTrack(settings().textTracks.find((track) => track.index === -1)!));
    expect(lastPlayer().selectTextTrack).toHaveBeenLastCalledWith(null);
    await rerender(player('https://example.com/b.mp4'));
    await load({ textTracks: [text('0', 'en')] });
    expect(settings().textTrack?.index).toBe(-1);
    expect(lastPlayer().selectTextTrack).toHaveBeenLastCalledWith(null);
  });

  it("keeps the viewer's language past a video without subtitles", async () => {
    const { rerender } = await render(player('https://example.com/a.mp4'));
    await load({ textTracks: [text('0', 'en'), text('1', 'fr')] });
    await act(() => settings().setTextTrack(settings().textTracks.find((track) => track.language === 'fr')!));
    await rerender(player('https://example.com/b.mp4'));
    await load({ textTracks: [] });
    expect(settings().textTrack).toBeNull();
    await rerender(player('https://example.com/c.mp4'));
    await load({ textTracks: [text('0', 'en'), text('1', 'fr')] });
    expect(settings().textTrack).toMatchObject({ language: 'fr' });
  });

  it("relists on the player's track changes and keeps the chosen track among two in one language", async () => {
    await render(player('https://example.com/a.m3u8'));
    await load({ textTracks: [text('en', 'en')] });
    const sdh = { ...text('en-sdh', 'en'), label: 'English SDH' };
    await act(() => {
      lastPlayer().textTracks = [text('en', 'en'), sdh];
      lastPlayer().emit('onTrackChange', null);
    });
    expect(settings().textTracks.map((track) => track.id)).toEqual(['off', 'en', 'en-sdh']);
    await act(() => settings().setTextTrack(settings().textTracks.find((track) => track.id === 'en-sdh')!));
    await act(() => lastPlayer().emit('onTrackChange', sdh));
    expect(settings().textTrack).toMatchObject({ id: 'en-sdh' });
  });

  it('numbers the source\'s subtitle files from 1000, with their uri, and the rest from 0', async () => {
    const externalSubtitles = [
      { uri: 'https://example.com/en.vtt', label: 'English', language: 'en' },
      { uri: 'https://example.com/hi.srt', label: 'Hindi', language: 'hi' },
    ] as const;
    await render(
      <GestureHandlerRootView>
        <VideoProvider config={{ autoPlay: false }}>
          <VideoPlayer source={{ uri: 'https://example.com/a.mp4', externalSubtitles: [...externalSubtitles] }}>
            <Inspector handle={handle} />
          </VideoPlayer>
        </VideoProvider>
      </GestureHandlerRootView>
    );
    expect(lastPlayer().source).toMatchObject({ externalSubtitles });
    await load({
      textTracks: [
        { id: 'builtin', label: 'Japanese', language: 'ja', selected: false },
        { id: 'external-1', label: 'English', language: 'en', selected: false },
        { id: 'external-2', label: 'Hindi', language: 'hi', selected: false },
      ],
    });
    expect(settings().textTracks.map(({ index, source, uri }) => ({ index, source, uri }))).toEqual([
      { index: -1, source: undefined, uri: undefined },
      { index: 0, source: 'native', uri: undefined },
      { index: 1000, source: 'file', uri: 'https://example.com/en.vtt' },
      { index: 1001, source: 'file', uri: 'https://example.com/hi.srt' },
    ]);
  });

  it('lists Off first, and the subtitles button turns the same language back on', async () => {
    await render(player('https://example.com/a.mp4'));
    await load({ textTracks: [text('0', 'en'), text('1', 'fr')] });
    expect(settings().textTracks[0]?.index).toBe(-1);
    await act(() => settings().setTextTrack(settings().textTracks.find((track) => track.language === 'fr')!));
    await act(() => fireGestureHandler(getByGestureTestId('video-subtitles-button')));
    expect(settings().textTrack?.index).toBe(-1);
    await act(() => fireGestureHandler(getByGestureTestId('video-subtitles-button')));
    expect(settings().textTrack).toMatchObject({ language: 'fr' });
  });

  it('names the subtitles button for screen readers after what a tap does', async () => {
    await render(player('https://example.com/a.mp4'));
    await load({ textTracks: [text('0', 'en')] });
    expect(screen.getByRole('button', { name: 'Hide subtitles' })).toBeTruthy();
    await act(() => fireGestureHandler(getByGestureTestId('video-subtitles-button')));
    expect(screen.getByRole('button', { name: 'Show subtitles' })).toBeTruthy();
  });
});

describe('audio tracks', () => {
  it("lists the tracks the player reports as they arrive, starting on the player's pick", async () => {
    await render(player('https://example.com/a.m3u8'));
    await load({});
    expect(settings().audioTracks).toHaveLength(0);
    const availableTracks = [audio('a', 'en'), audio('b', 'ja', true)];
    await act(() => {
      lastPlayer().selectedAudioTrackId = 'b';
      lastPlayer().emit('onAudioTrackChange', { availableTracks, selectedTrackId: 'b' });
    });
    expect(settings().audioTracks.map((track) => track.id)).toEqual(['a', 'b']);
    expect(settings().audioTrack).toMatchObject({ id: 'b', language: 'ja' });
    // Already the player's selection: nothing to select
    expect(lastPlayer().selectAudioTrack).not.toHaveBeenCalled();
  });

  it('selects the chosen track in the player by its id', async () => {
    await render(player('https://example.com/a.m3u8'));
    await load({ audioTracks: [audio('a', 'en'), audio('b', 'ja', true)] });
    await act(() => settings().setAudioTrack(settings().audioTracks.find((track) => track.id === 'a')!));
    expect(lastPlayer().selectAudioTrack).toHaveBeenLastCalledWith('a');
    // The player's report of its new selection changes nothing
    await act(() =>
      lastPlayer().emit('onAudioTrackChange', { availableTracks: lastPlayer().audioTracks, selectedTrackId: 'a' })
    );
    expect(settings().audioTrack).toMatchObject({ id: 'a' });
    expect(lastPlayer().selectAudioTrack).toHaveBeenCalledTimes(1);
  });

  it("keeps the viewer's language on the next video, never the id", async () => {
    const { rerender } = await render(player('https://example.com/a.m3u8'));
    await load({ audioTracks: [audio('0', 'en'), audio('1', 'ja', true)] });
    expect(settings().audioTrack).toMatchObject({ language: 'ja' });
    await act(() => settings().setAudioTrack(settings().audioTracks.find((track) => track.language === 'en')!));
    await rerender(player('https://example.com/b.m3u8'));
    const next = lastPlayer();
    expect(next.selectAudioTrack).not.toHaveBeenCalled();
    // The same ids, in other languages
    await load({ audioTracks: [audio('0', 'ja', true), audio('1', 'en')] });
    expect(settings().audioTrack).toMatchObject({ id: '1', language: 'en' });
    expect(next.selectAudioTrack).toHaveBeenLastCalledWith('1');
  });

  it("selects the player's track in a custom track's language", async () => {
    await render(player('https://example.com/a.m3u8', { customAudioTracks: [{ label: 'Original' }, { label: 'English dub', language: 'en' }] }));
    await load({ audioTracks: [audio('x', 'ja', true), audio('y', 'en')] });
    expect(settings().audioTracks.map((track) => track.label)).toEqual(['Original', 'English dub']);
    await act(() => settings().setAudioTrack(settings().audioTracks[1]!));
    expect(lastPlayer().selectAudioTrack).toHaveBeenLastCalledWith('y');
  });
});

describe('video tracks', () => {
  const videoTracks = [video('hd', 1080, 2), video('sd', 720, 1)];

  it('lists the qualities the player reports, one per resolution, on Auto', async () => {
    await render(player('https://example.com/a.m3u8'));
    await load({});
    await act(() =>
      lastPlayer().emit('onVideoTrackChange', {
        availableTracks: [...videoTracks, video('hd-low', 1080, 1)],
        selectedTrackId: undefined,
      })
    );
    expect(settings().videoTracks.map((track) => track.id)).toEqual(['hd', 'sd']);
    expect(settings().videoTrack).toBeNull();
    expect(lastPlayer().selectVideoTrack).not.toHaveBeenCalled();
  });

  it('selects the chosen quality by id, and Auto with none', async () => {
    await render(player('https://example.com/a.m3u8'));
    await load({ videoTracks });
    await act(() => settings().setVideoTrack(settings().videoTracks.find((track) => track.height === 720)!));
    expect(lastPlayer().selectVideoTrack).toHaveBeenLastCalledWith('sd');
    await act(() => settings().setVideoTrack(null));
    expect(lastPlayer().selectVideoTrack).toHaveBeenLastCalledWith(undefined);
  });

  it('stays on Auto unless the viewer picks a height the next video also has, never by id', async () => {
    const { rerender } = await render(player('https://example.com/a.m3u8'));
    await load({ videoTracks });
    expect(settings().videoTrack).toBeNull();
    await act(() => settings().setVideoTrack(settings().videoTracks.find((track) => track.height === 720)!));
    await rerender(player('https://example.com/b.m3u8'));
    // The same ids, at other heights
    await load({ videoTracks: [video('sd', 1080), video('hd', 720)] });
    expect(settings().videoTrack).toMatchObject({ height: 720, id: 'hd' });
    expect(lastPlayer().selectVideoTrack).toHaveBeenLastCalledWith('hd');
    await rerender(player('https://example.com/c.m3u8'));
    await load({ videoTracks: [video('only', 1080)] });
    expect(settings().videoTrack).toBeNull();
    expect(lastPlayer().selectVideoTrack).not.toHaveBeenCalled();
  });

  it("starts a custom list at the video's height and selects the player's rendition of the chosen one", async () => {
    const customVideoTracks = [
      { label: 'Auto', height: 9999 },
      { label: '1080p', height: 1080 },
      { label: '720p', height: 720 },
    ];
    await render(player('https://example.com/a.m3u8', { customVideoTracks }));
    await load({ videoTracks }, 720);
    expect(settings().videoTrack).toMatchObject({ label: '720p' });
    expect(lastPlayer().selectVideoTrack).toHaveBeenLastCalledWith('sd');
    await act(() => settings().setVideoTrack(settings().videoTracks[0]!));
    expect(lastPlayer().selectVideoTrack).toHaveBeenLastCalledWith(undefined);
  });
});

describe('device language', () => {
  it('recognises three-letter codes, so Spanish and German tracks match a Spanish or German device', () => {
    const tracks = [
      { index: 0, language: 'eng' },
      { index: 1, language: 'spa' },
      { index: 2, language: 'ger' },
    ];
    expect(pickTextTrack(tracks, null, 'es')).toMatchObject({ language: 'spa' });
    expect(pickAudioTrack(tracks, null, 'de')).toMatchObject({ language: 'ger' });
  });
});

describe('track labels', () => {
  it("names a track by its label, else its language, ignoring the player's placeholders", () => {
    expect(trackLabel({ label: 'Director commentary', language: 'en' })).toBe('Director commentary');
    expect(trackLabel({ label: 'Unknown 1', language: 'spa' })).toBe('Spanish');
    expect(trackLabel({ label: 'Audio 2', language: 'ja' })).toBe('Japanese');
    expect(trackLabel({ language: 'pt-BR' })).toBe('Portuguese (BR)');
    expect(languageDisplayName('und')).toBeUndefined();
  });
});
