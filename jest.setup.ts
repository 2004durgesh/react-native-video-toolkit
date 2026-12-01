/* eslint-env jest */
// Mocks for the native parts the toolkit's components touch, so they render under Jest.

jest.mock('react-native-worklets', () => require('react-native-worklets/lib/module/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));

// react-native-video 7, faked: `useVideoPlayer` returns a `FakeVideoPlayer` that tests drive
// (`lastPlayer().load()`, `.emit(...)`), and `VideoView` is a view with test ID `native-video`.
jest.mock('react-native-video', () => require('./jest/fakeVideo').fakeVideoModule);
beforeEach(() => require('./jest/fakeVideo').resetFakeVideo());

// An English device, whatever the machine's locale: the toolkit turns on subtitles in the device's language
jest.mock('./src/tracks/language', () => ({ ...jest.requireActual('./src/tracks/language'), DEVICE_LANGUAGE: 'en' }));

jest.mock('./src/NativeVideoToolkit', () => {
  const module = {
    enterFullscreen: jest.fn(async () => true),
    exitFullscreen: jest.fn(async () => true),
    isFullscreen: jest.fn(async () => false),
    isPictureInPictureSupported: jest.fn(() => false),
  };
  return { __esModule: true, NativeVideoToolkit: module, default: module };
});

// Only what the toolkit calls
jest.mock('react-native-orientation-director', () => ({
  __esModule: true,
  default: {
    lockTo: jest.fn(),
    unlock: jest.fn(),
    isLockableOrientation: jest.fn(() => true),
  },
  Orientation: { portrait: 1, landscape: 5 },
}));
