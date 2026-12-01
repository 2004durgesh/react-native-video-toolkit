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
