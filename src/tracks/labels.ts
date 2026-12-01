import type { CustomVideoTrack } from '../types';
import { languageDisplayName, namesNoLanguage } from './language';

// Labels react-native-video makes up for tracks without one
const PLACEHOLDER_LABEL = /^(Track|External|Unknown|Audio) \d+$/;

/**
 * What to call an audio or text track in menus: its own label, else its language's name, else the
 * language code, else "Track n". react-native-video's placeholders ("Unknown 1", "Audio 2") count as
 * no label, so an MP4's tagged subtitle tracks read "English" and "Arabic".
 *
 * @param {object} track - The track, with its `label`, `language` and list `index`.
 * @returns {string} The name to show.
 */
export function trackLabel(track: { label?: string; language?: string; index?: number }): string {
  const label = track.label?.trim();
  if (label && !PLACEHOLDER_LABEL.test(label)) return label;
  const name = languageDisplayName(track.language);
  if (name) return name;
  const code = track.language?.trim();
  if (code && !namesNoLanguage(code)) return code;
  return label || `Track ${(track.index ?? 0) + 1}`;
}

/**
 * What to call a video track in menus: its own label, else its height (`720p`).
 *
 * @param {CustomVideoTrack} track - The video track.
 * @returns {string} The name to show.
 */
export function videoTrackLabel(track: CustomVideoTrack): string {
  return track.label || `${track.height}p`;
}
