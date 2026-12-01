// A fake of react-native-video 7 for the toolkit's tests: `useVideoPlayer` returns a
// `FakeVideoPlayer`, an event emitter whose events tests send with `emit`, and `VideoView` is a
// plain view (test ID `native-video`) whose props tests read.
import { forwardRef, useEffect, useImperativeHandle, useMemo, useState } from 'react';
import { View } from 'react-native';
import type {
  AllPlayerEvents,
  AudioTrack,
  OnLoadData,
  TextTrack,
  VideoPlayerStatus,
  VideoTrack,
  VideoViewProps,
} from 'react-native-video';

type EventName = keyof AllPlayerEvents;
type Listener = (...args: any[]) => void;

/** Every player the fake `useVideoPlayer` created in the current test, oldest first. */
export const players: FakeVideoPlayer[] = [];

/**
 * A player that does nothing by itself. Tests send its events with `emit` (or `load`), set what its
 * getters return (`audioTracks`, `videoTracks`, `textTracks`, `status`...), and check its spies.
 */
export class FakeVideoPlayer {
  readonly source: unknown;
  released = false;

  volume = 1;
  muted = false;
  rate = 1;
  loop = false;
  progressUpdateInterval = 250;
  ignoreSilentSwitchMode = 'auto';
  currentTime = 0;
  duration = NaN;
  status: VideoPlayerStatus = 'idle';
  isPlaying = false;

  audioTracks: AudioTrack[] = [];
  videoTracks: VideoTrack[] = [];
  textTracks: TextTrack[] = [];
  selectedAudioTrackId: string | undefined = undefined;
  selectedVideoTrackId: string | undefined = undefined;
  selectedTrack: TextTrack | undefined = undefined;

  private listeners = new Map<EventName, Set<Listener>>();

  constructor(source: unknown) {
    this.source = source;
  }

  play = jest.fn(() => {
    this.isPlaying = true;
  });
  pause = jest.fn(() => {
    this.isPlaying = false;
  });
  seekTo = jest.fn((time: number) => {
    this.currentTime = time;
  });
  seekBy = jest.fn((time: number) => {
    this.currentTime += time;
  });
  getAvailableAudioTracks = jest.fn(() => this.audioTracks);
  getAvailableVideoTracks = jest.fn(() => this.videoTracks);
  getAvailableTextTracks = jest.fn(() => this.textTracks);
  selectAudioTrack = jest.fn((id?: string) => {
    this.selectedAudioTrackId = id;
  });
  selectVideoTrack = jest.fn((id?: string) => {
    this.selectedVideoTrackId = id;
  });
  selectTextTrack = jest.fn((track: TextTrack | null) => {
    this.selectedTrack = track ?? undefined;
  });
  release = () => {
    this.released = true;
    this.listeners.clear();
  };

  addEventListener(name: EventName, listener: Listener) {
    if (!this.listeners.has(name)) this.listeners.set(name, new Set());
    this.listeners.get(name)!.add(listener);
    return { remove: () => this.listeners.get(name)?.delete(listener) };
  }

  /** How many listeners an event has. */
  listenerCount(name: EventName): number {
    return this.listeners.get(name)?.size ?? 0;
  }

  /** Sends an event to its listeners, as the native player would. */
  emit<E extends EventName>(name: E, ...args: Parameters<AllPlayerEvents[E]>) {
    for (const listener of [...(this.listeners.get(name) ?? [])]) listener(...args);
  }

  /** Loads the source: `onLoadStart`, then `onLoad` with a 60 s, 1920x1080 video by default. */
  load(data: Partial<OnLoadData> = {}) {
    const loaded: OnLoadData = {
      currentTime: 0,
      duration: 60,
      width: 1920,
      height: 1080,
      orientation: 'landscape',
      ...data,
    };
    this.duration = loaded.duration;
    this.emit('onLoadStart', { sourceType: 'network', source: this.source as never });
    this.status = 'readyToPlay';
    this.emit('onLoad', loaded);
  }

  /** Reports the position, with 10 s buffered past it by default. */
  progress(currentTime: number, bufferDuration = 10) {
    this.currentTime = currentTime;
    this.emit('onProgress', { currentTime, bufferDuration });
  }
}

/** The player of the mounted `VideoPlayer`: the one created last. */
export const lastPlayer = (): FakeVideoPlayer => {
  const player = players[players.length - 1];
  if (!player) throw new Error('No player was created');
  return player;
};

/** A new player whenever the source changes, as react-native-video's own hook does. */
const useVideoPlayer = (source: unknown, setup?: (player: FakeVideoPlayer) => void) => {
  const key = JSON.stringify(source);
  const player = useMemo(() => {
    const created = new FakeVideoPlayer(source);
    players.push(created);
    setup?.(created);
    return created;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new player per source, by content
  }, [key]);
  useEffect(() => () => player.release(), [player]);
  return player;
};

/** The video view's handle, with spies for picture-in-picture and fullscreen. */
export interface FakeVideoViewHandle {
  enterPictureInPicture: jest.Mock;
  exitPictureInPicture: jest.Mock;
  enterFullscreen: jest.Mock;
  exitFullscreen: jest.Mock;
  canEnterPictureInPicture: jest.Mock;
  addEventListener: jest.Mock;
}

/** Every video view handle created in the current test, oldest first. */
export const viewHandles: FakeVideoViewHandle[] = [];

const VideoView = forwardRef<FakeVideoViewHandle, VideoViewProps>((props, ref) => {
  const [handle] = useState<FakeVideoViewHandle>(() => {
    const created = {
      enterPictureInPicture: jest.fn(),
      exitPictureInPicture: jest.fn(),
      enterFullscreen: jest.fn(),
      exitFullscreen: jest.fn(),
      canEnterPictureInPicture: jest.fn(() => true),
      addEventListener: jest.fn(() => ({ remove: () => {} })),
    };
    viewHandles.push(created);
    return created;
  });
  useImperativeHandle(ref, () => handle, [handle]);
  return <View {...props} testID="native-video" />;
});

const useEvent = (player: FakeVideoPlayer, name: EventName, callback: Listener) => {
  useEffect(() => {
    const subscription = player.addEventListener(name, callback);
    return () => {
      subscription.remove();
    };
  }, [player, name, callback]);
};

/** What `jest.mock('react-native-video')` returns. */
export const fakeVideoModule = {
  __esModule: true,
  useVideoPlayer,
  useEvent,
  VideoView,
  default: VideoView,
  VideoPlayer: FakeVideoPlayer,
};

/** Forgets the previous test's players and views. */
export const resetFakeVideo = () => {
  players.length = 0;
  viewHandles.length = 0;
};
