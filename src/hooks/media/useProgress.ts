import { useVideoSelector } from '../../providers';
import { useProgressStore } from '../../providers/ProgressStore';
import { usePlayerCommands } from '../../providers/PlayerCommands';
import { useSyncExternalStore } from 'react';

/**
 * Return type for the useProgress hook.
 */
export interface UseProgressReturn {
  /** The current time of the video in seconds. */
  currentTime: number;
  /** The duration of the video in seconds. */
  duration: number;
  /** The playable (buffered) duration of the video in seconds. */
  playableDuration: number;
  /** Seeks to a time in seconds, kept within the video's duration. */
  seek: (time: number) => void;
}

/**
 * A hook for controlling video progress.
 *
 * This is the way to read the playback position: it isn't in `useVideo().state`, so progress
 * events re-render only the components that call this hook.
 *
 * @returns An object with the following properties:
 * - `currentTime`: The current time of the video in seconds.
 * - `playableDuration`: The playable duration of the video in seconds.
 * - `duration`: The duration of the video in seconds.
 * - `seek`: A function to seek to a specific time in the video, within its duration.
 */
export const useProgress = (): UseProgressReturn => {
  const duration = useVideoSelector((state) => state.duration);
  const progressStore = useProgressStore();
  const commands = usePlayerCommands();
  // The third argument is the snapshot for server rendering, which React requires there
  const { currentTime, playableDuration } = useSyncExternalStore(
    progressStore.subscribe,
    progressStore.getSnapshot,
    progressStore.getSnapshot
  );

  return {
    currentTime,
    duration,
    playableDuration,
    seek: commands.seek,
  };
};
