/** An SRT timestamp (`00:01:02,500`, or with a dot), with its parts. */
const SRT_TIME = /(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})/g;

/** `0:01:02,5` as WebVTT's `00:01:02.500`. */
const toVttTime = (_match: string, hours: string, minutes: string, seconds: string, ms: string) =>
  `${hours.padStart(2, '0')}:${minutes}:${seconds}.${ms.padEnd(3, '0')}`;

/**
 * Converts a SubRip (SRT) file to WebVTT, which the browser's `<track>` plays: a `WEBVTT` header,
 * a dot before the milliseconds, and only the timing and text of each cue. Cue numbers, a byte
 * order mark and Windows line endings are dropped, and blocks without a timing line skipped.
 *
 * @param {string} srt - The SRT file's text.
 * @returns {string} The same cues as a WebVTT file.
 * @internal
 */
export const srtToVtt = (srt: string): string => {
  const text = (srt.charCodeAt(0) === 0xfeff ? srt.slice(1) : srt).replace(/\r\n?/g, '\n');
  const cues: string[] = [];
  for (const block of text.split(/\n[ \t]*\n/)) {
    const lines = block.split('\n');
    const timing = lines.findIndex((line) => line.includes('-->'));
    if (timing < 0) continue;
    const times = lines[timing]!.match(SRT_TIME);
    if (!times || times.length < 2) continue;
    const [start, end] = times.map((time) => time.replace(SRT_TIME, toVttTime));
    // WebVTT ends a cue at a blank line, so the text keeps none
    const body = lines.slice(timing + 1).filter((line) => line.trim() !== '');
    cues.push([`${start} --> ${end}`, ...body].join('\n'));
  }
  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
};
