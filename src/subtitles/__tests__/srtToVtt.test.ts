import { srtToVtt } from '../srtToVtt';

describe('srtToVtt', () => {
  it('adds the header and puts a dot before the milliseconds, with or without cue numbers', () => {
    const srt = '1\n00:00:01,000 --> 00:00:02,500\nHello\n\n00:00:03.250 --> 00:00:04.000\nWorld\n';
    expect(srtToVtt(srt)).toBe('WEBVTT\n\n00:00:01.000 --> 00:00:02.500\nHello\n\n00:00:03.250 --> 00:00:04.000\nWorld\n');
  });

  it('reads Windows and old Mac line endings, a byte order mark, and no blank line at the end', () => {
    const srt = `${String.fromCharCode(0xfeff)}1\r\n00:00:01,000 --> 00:00:02,000\r\nOne\r\ntwo lines\r\n\r\n2\r00:00:05,000 --> 00:00:06,000\rLast`;
    expect(srtToVtt(srt)).toBe(
      'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nOne\ntwo lines\n\n00:00:05.000 --> 00:00:06.000\nLast\n'
    );
  });

  it('pads short hours and milliseconds, and drops SRT position coordinates', () => {
    expect(srtToVtt('1\n0:00:01,5 --> 0:00:02,25 X1:10 X2:20 Y1:30 Y2:40\nHi')).toBe(
      'WEBVTT\n\n00:00:01.500 --> 00:00:02.250\nHi\n'
    );
  });

  it('skips blocks without a timing line', () => {
    expect(srtToVtt('junk\n\n1\n00:00:01,000 --> 00:00:02,000\nKept\n\n\n')).toBe(
      'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nKept\n'
    );
  });
});
