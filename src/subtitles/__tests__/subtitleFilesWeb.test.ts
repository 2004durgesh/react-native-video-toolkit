import { act, renderHook } from '@testing-library/react-native';
import { useSubtitleFiles } from '../useSubtitleFiles.web';

const source = {
  uri: 'https://example.com/movie.mp4',
  externalSubtitles: [{ label: 'English', language: 'en', type: 'srt' as const, uri: 'https://example.com/en.srt' }],
};

describe('SRT files on web', () => {
  const realFetch = global.fetch;
  let signals: AbortSignal[];
  beforeEach(() => {
    jest.useFakeTimers();
    signals = [];
    // A host that never answers, until the request is stopped
    global.fetch = jest.fn(
      (_uri: unknown, init?: { signal?: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          signals.push(init!.signal!);
          init!.signal!.addEventListener('abort', () => reject(new Error('aborted')));
        })
    ) as unknown as typeof fetch;
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    jest.useRealTimers();
    global.fetch = realFetch;
  });

  it('stops waiting for a host that never answers after 5 seconds, leaving its file out', async () => {
    const { result } = await renderHook(() => useSubtitleFiles(source));
    expect(result.current.ready).toBe(false);
    await act(() => jest.advanceTimersByTime(5000));
    expect(result.current.ready).toBe(true);
    expect(typeof result.current.source === 'object' && result.current.source.externalSubtitles).toEqual([]);
  });

  it('stops the download when the player goes', async () => {
    const { unmount } = await renderHook(() => useSubtitleFiles(source));
    await unmount();
    expect(signals[0]!.aborted).toBe(true);
  });
});

describe('WebVTT files on web', () => {
  const realFetch = global.fetch;
  const vtt = 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nHello\n';
  beforeEach(() => {
    global.fetch = jest.fn(async () => ({ ok: true, text: async () => vtt })) as unknown as typeof fetch;
  });
  afterEach(() => {
    global.fetch = realFetch;
  });

  it("fetches one from another site, which the browser's <track> blocks, and passes it as a blob", async () => {
    const files = [
      { label: 'English', language: 'en', type: 'vtt' as const, uri: 'https://cdn.example.org/en.vtt' },
      { label: 'Deutsch', language: 'de', type: 'vtt' as const, uri: '/subtitles/de.vtt' },
    ];
    const { result } = await renderHook(() => useSubtitleFiles({ uri: 'https://example.com/movie.mp4', externalSubtitles: files }));
    await act(async () => {});
    expect(result.current.ready).toBe(true);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledWith('https://cdn.example.org/en.vtt', expect.anything());
    const passed = typeof result.current.source === 'object' ? result.current.source.externalSubtitles : [];
    expect(passed?.[0]).toMatchObject({ label: 'English', type: 'vtt', uri: expect.stringMatching(/^blob:/) });
    // A file on the page's own site loads as it is
    expect(passed?.[1]).toEqual(files[1]);
  });
});
