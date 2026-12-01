import { useVideoSelector } from '../../providers';

/**
 * Return type for the useBuffering hook.
 */
export interface UseBufferingReturn {
  /** Whether the video is currently buffering. */
  buffering: boolean;
}

/**
 * A hook for reading whether the video is buffering.
 *
 * @returns An object with the following properties:
 * - `buffering`: Whether the video is buffering.
 */
export const useBuffering = (): UseBufferingReturn => {
  const buffering = useVideoSelector((state) => state.buffering);
  return { buffering };
};
