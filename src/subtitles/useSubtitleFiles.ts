import type { VideoPlayerSource } from '../types/video';

/**
 * The source as the player gets it. Android and iOS load the source's subtitle files themselves;
 * the browser version fetches SRT files and other sites' files first.
 *
 * @param {VideoPlayerSource} source - The source `VideoPlayer` was given.
 * @returns An object with the following properties:
 * - `source`: The source for the player.
 * - `ready`: Whether the player can be created with it.
 * @internal
 */
export const useSubtitleFiles = (source: VideoPlayerSource): { source: VideoPlayerSource; ready: boolean } => ({
  source,
  ready: true,
});
