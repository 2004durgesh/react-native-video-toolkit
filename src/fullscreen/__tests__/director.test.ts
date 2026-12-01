// The director is an optional peer, required on first use: each test loads the toolkit's
// orientation code afresh, with or without it.
describe('the orientation director', () => {
  it("turns nothing without it, and says what's missing", () => {
    jest.isolateModules(() => {
      jest.doMock('react-native-orientation-director', () => {
        throw new Error("Cannot find module 'react-native-orientation-director'");
      });
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
      const { rotateForFullscreen, restoreAfterFullscreen } = require('../orientation');
      expect(() => rotateForFullscreen()).not.toThrow();
      expect(() => restoreAfterFullscreen()).not.toThrow();
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('install react-native-orientation-director'));
    });
  });

  it('locks the screen with it when the app has it', () => {
    const director = { lockTo: jest.fn(), unlock: jest.fn(), isLockableOrientation: jest.fn(() => true) };
    jest.isolateModules(() => {
      jest.doMock('react-native-orientation-director', () => ({ __esModule: true, default: director }));
      require('../orientation').rotateForFullscreen();
    });
    expect(director.lockTo).toHaveBeenLastCalledWith(5);
  });
});
