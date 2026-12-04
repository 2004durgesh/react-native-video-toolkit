# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository

`react-native-video-toolkit` is a UI toolkit (controls, gestures, menus, subtitles, theming) on top of `react-native-video` 7 (`useVideoPlayer` + `VideoView`, Nitro modules), for iOS, Android, Android TV and web. It is a Yarn 3 workspace monorepo (use `yarn`, never `npm`):

- `/` is the library. `src/` is built by react-native-builder-bob into `lib/` (commonjs, module, typescript).
- `example/` is an Expo app (expo-router tabs) that resolves the library from `../src`, so JS changes show up without a build. Native changes need a rebuild.
- `docs/` is the Next.js + fumadocs site (`docs/content/docs/**/*.mdx`). It imports the library from `lib/`, so run `npx bob build` before building or previewing docs after changing `src/`. Read `docs/AGENTS.md` before touching the Next.js code: this Next version differs from older ones.

## Commands

```sh
yarn test                                   # Jest, all suites (src/**/__tests__)
yarn jest src/subtitles/__tests__/srtToVtt.test.ts   # one file
yarn jest -t "drops cues that end before"   # tests whose name matches
yarn typecheck                              # tsc in every workspace
yarn lint                                   # eslint (yarn lint --fix to fix)
npx bob build                               # build lib/ (also `yarn prepare`)
yarn docs build:docs                        # production docs build (catches SSR errors)
yarn docs dev                               # docs dev server

yarn example start                          # Metro for the example app
yarn example android | ios | web            # run the example
yarn example start:tv / android:tv          # Android TV (EXPO_TV=1)
yarn example prebuild / prebuild:tv         # regenerate native projects
```

The pre-commit hook (`.husky/pre-commit`) runs `bob build`, the docs build when `docs/` is staged, `yarn typecheck`, `yarn test`, prettier and `eslint --fix`, then re-stages only the files that were staged. Commit messages follow conventional commits, checked by commitlint: lowercase subject of at least 10 characters, no trailing period, body lines at most 100 characters.

## Architecture

**One store per player.** `VideoProvider` (`src/providers/VideoProvider.tsx`) owns a small external store (reducer and `subscribe`) holding player state, config, theme and the react-native-video player that drives it (`state.player`, set by `VideoSurface` with `SET_PLAYER`; a new source gets a new player, `replaces` the old one and keeps playing). With several `VideoPlayer`s mounted under one provider, the last mounted drives the store (`state.mountedPlayers`, `CLEAR_PLAYER` on unmount): the others pause, their events don't reach the store, and the previous one takes it back from its own state as the last unmounts. A mount starts as `autoPlay` says, and so does the next one once none is left. Components subscribe to slices with `useVideoSelector(state => state.field)`, so a change re-renders only the components that read it. `useVideo()` returns everything and re-renders on every change: it exists for apps, and toolkit code never calls it. Reducer cases return the same `state` object when nothing changes.

Config and theme props are merged through the `INITIALIZE` action, so they apply live. Every nested group of the defaults merges one level down, and the merged values compare by content, so inline props don't produce new states. Select config fields (`state.config.autoPlay`), never the whole `config`: inline callbacks make it a new object on every parent render. Read callbacks at call time with `store.getState().config.onX`. The provider also owns the window size (`state.dimensions`).

Fast-changing and cross-cutting state lives beside the store, also created per provider:

- `ProgressStore`: the playback position (`useProgress()`, `useProgressValue(select)`), with Reanimated shared values for the slider. Only the player calls `report()`; seeks and resets call `update()`, and listeners get the cause.
- `ControlsController`: shows and hides the controls with one auto-hide timer, and shows them when playback starts or stops.
- `PlayerCommands` (`src/providers/PlayerCommands.ts`): every action on playback (seek with its clamp, play and pause, volume, rate, entering and leaving fullscreen, picture-in-picture through the `VideoView` ref that `VideoSurface` attaches). Hooks, gestures, the TV remote, `VideoSurface` and the fullscreen exits call these rather than dispatching. Playing, volume and rate go to the store; a seek goes to `state.player.seekTo`.
- `SettingsProvider`: available and selected audio, video and text tracks, and the settings menu.
- `ComponentsProvider`: replaceable building blocks (`Sheet`, `Slider`, `Spinner`, `PressFeedback`) from the `components` prop, with defaults in `src/components/defaults/`.

**Player composition.** `VideoPlayer` (`src/components/VideoPlayer.tsx`) is a compound component. It renders `VideoSurface`, then its children (usually `DefaultLayout`, or a custom layout built from `VideoPlayer.PlayButton`, `VideoPlayer.ProgressBar` and so on).

`VideoSurface` (`src/components/core/`) is the only code that talks to `react-native-video`:
- it creates the player with `useVideoPlayer(source, setup)` and renders `<VideoView player>`; `VideoPlayer`'s `viewProps` go to the view, `events` run after the toolkit's own listeners, `setup` runs once per player;
- the store is the source of truth: a subscription mirrors `isPlaying`, `volume`, `muted`, `playbackRate` and `progressUpdateInterval` into the player without re-rendering the view. The rate goes only to a playing player, ahead of `play()` (iOS plays as its rate is set; before iOS 16 `play()` plays at 1, so it goes again after); the volume waits while muted (Android's mute is volume 0); the app's `setup` values for volume, mute and rate go to the store;
- the player's own pauses and plays (calls, audio focus, the lock screen, backgrounding, the browser's media keys, a refused web autoplay) go to the store through `follow()`, which doesn't tell the player back (that would cancel rc.0's resume-on-return). `onPlaybackStateChange` is followed only after the source loaded, not as paused while buffering (native), and only when `player.isPlaying` agrees, as a report can trail the toolkit's own `play()`/`pause()`;
- it wires the player's events into the stores (the toolkit's listeners once per player, the app's `events` separately by name, latest handlers through a ref) and catches up on a player that loaded before it listened: from its state at mount, and on `onStatusChange('readyToPlay')` on iOS and web, whose `onLoad` comes first (Android's comes after);
- `onError` is the viewer's error only when `player.status` is `'error'`; a failed call (a track picked before load) just warns;
- on Android `keepScreenAwake` follows `isPlaying` (rc.0 keeps the screen on while mounted), and the view is a `'texture'`, but a `'surface'` for DRM sources and on TV;
- `startSource()` resets per-source state for each new player and on `onLoadStart`;
- tracks: `useMediaTracks` (`src/tracks/`, audio and video) and `useSubtitleTracks` (`src/subtitles/`, text) list them and push the selection to the player;
- `theme.subtitles` goes to `VideoView`'s `subtitleStyle` as it is;
- on web it mounts the player only in the browser (v7 can't create one during SSR), with a black placeholder.

`GestureHandler` wraps the player with `Gesture.Exclusive(doubleTap, singleTap, pan, longPress)`.

`DefaultLayout` (`src/layouts/`) groups its controls in `FadingControls` wrappers: they are the only parts that read `controlsVisible`, so a tap doesn't re-render the controls inside them.

**Tracks** (`src/tracks/`): one place for languages (ISO 639-1/2 codes, display names, the device language), track labels, the Off entry, and the pick rules for a new source (the viewer's language carries over; otherwise the device's language, the player's pick, then English; video by height). These are pure functions. `useMediaTracks` lists audio and video tracks from `onAudioTrackChange`/`onVideoTrackChange` and the getters at `onLoad` (the web player sends no track events), picks once per source, keeps the pick by id within the source, and selects with `selectAudioTrack(id)` / `selectVideoTrack(id?)` (no id is Auto). Custom lists (`customAudioTracks`/`customVideoTracks`) select the player's track with the same id, language or label, or the rendition of the same height. A selection is only pushed to the player whose tracks were listed, so the previous source's id never reaches the next player.

**Fullscreen** (`src/fullscreen/`) has two modes, `config.fullscreenMode`:

- `'toolkit'` (default): the toolkit's own, a JS layout (`isToolkitFullscreen(state)` in `mode.ts` sizes the player; `getFullscreenHeight`), the native module's system bars, and the screen lock from `react-native-orientation-director`, with the browser's Esc and Android's Back handled in `useFullscreenExits`. The toolkit's controls, menus and gestures show over it.
  - the platform calls (`platform.ts` / `platform.web.ts`, which finds the player from `WebVideoPlayer.nativeHtmlVideoElement`);
  - the orientation lock (`orientation.ts`, through `director.ts`, which requires the director lazily inside `try`: it's an optional peer, and Metro 0.87+ and Expo bundle such a require as optional. Without it, a dev warning and no turning. `director.web.ts` is a stub);
  - `useFullscreen`, and the Esc and Android back handlers.
- `'native'`: react-native-video's own (`VideoViewRef.enterFullscreen()`/`exitFullscreen()`), with the platform's controls: `VideoSurface` turns `controls` on from `willEnterFullscreen` until `onFullscreenChange(false)` (Android's fullscreen fragment shows its controls anyway; iOS's `AVPlayerViewController` and the web skin follow the prop). The platform handles swipes and Done (iOS) and Esc (web), the system bars and the orientation. Android's Back goes through the toolkit's handler in `useFullscreenExits`, which asks the view to exit and consumes the press: React Native's back callback gets it ahead of the fullscreen fragment's, so without it a navigator also went back. As fullscreen and picture-in-picture hand back, `VideoSurface` takes what the platform's controls did past it (`takeStateFromPlayer`): `isPlaying` (not while buffering), the rate (only while playing, as iOS reports 0 paused), and the audio and subtitle selections (`takeFromPlayer` in the track hooks, which don't push them back). The orientation is `fullscreenOrientation` (`'landscape'`/`'all'` from `enableScreenRotation`), with autorotate on, and `viewProps` win. `onFullscreenChange` is the one owner of `state.fullscreen` there (`PlayerCommands.syncNativeFullscreen`); the commands only ask the view. The inline layout stays as it is.

The player id prefix (`video-player-<id>`) used by web fullscreen is in `playerId.ts`.

**Menus, sheets and portals.** `Menu` (`src/components/menu/Menu.tsx`) is a set of generic parts: `Menu.Root` keeps its own open state (or takes `open`/`onOpenChange`) and a page stack, and `Menu.Trigger`, `Menu.Content`, `Menu.SubContent` (a page), `Menu.Item` and `Menu.RadioItem` build on it. The settings menu (`SettingsMenu.tsx`, internal) is built from data with those parts. A menu renders through the `Sheet` component into a portal host (`VideoPortalHost`, `@rn-primitives/portal`). Portal content sits outside the providers, so `Menu.Content` re-provides the toolkit's contexts with `ContextBridge` (`src/providers/ContextBridge.tsx`): a new context goes in its `BRIDGED` list.

**Subtitles** (`src/subtitles/`) are fully native on every platform: the player loads, times, selects and draws them (the source's `externalSubtitles`, HLS renditions, tracks inside the file). The toolkit draws none (iOS can't hide AVFoundation's own drawing in rc.0, so a toolkit overlay was dropped).

- **Tracks:** `useSubtitleTracks`, called by `VideoSurface`, lists `player.getAvailableTextTracks()` on `onLoad` and `onTrackChange`, with the Off entry (-1), the source's files from index 1000 (with the file's own label, `source: 'file'` and `uri`; matched by label, then by language for a track react-native-video marked `external-`, as iOS labels an HLS source's files with their language's name in the device's language; files are never deduped against the stream's own tracks) and the player's other tracks from 0. It picks once per source by the viewer's last choice (kept past a source without subtitles) and selects with `selectTextTrack(track | null)` (`null` is Off, and is sent on load so iOS doesn't pick one itself).
- **Style:** `theme.subtitles` is react-native-video's `SubtitleStyle`, `{}` by default (the platform's style and the viewer's system caption settings). Colours are alpha-first; `windowColor`/`edgeColor` are Android-only; `bottomPadding` pads on Android but pins on iOS; the browser ignores it (`::cue` CSS).
- **Web files:** the browser's `<track>` plays only WebVTT, and rc.0's `<video>` has no `crossorigin`, so the browser blocks other sites' files. `useSubtitleFiles.web.ts` fetches SRT files and other sites' files (their hosts need CORS), converts SRT (`srtToVtt.ts`) and passes `blob:` URLs; the player waits for them.

**TV.** `src/tv/` adds D-pad support: `TVPlayerFocus` puts a focusable surface under the layout, handles the remote and gives the player its starting focus on mount, and `TVFocus` tracks which control should hold focus (its target, read as `hasTVPreferredFocus`), which kind of view holds it (`surface`, `progress`, `button`, or `overlay` for a button over the hidden controls such as `SkipButton`), and the remote's scrub for a custom `Slider`'s `scrubbing`/`scrubTime`. Apps name their own targets with `tvFocusTarget` and move the focus with the public `useTVFocus()`. Use `PlatformUtils.isTV()` (`src/utils/platform.ts`) for TV checks.

**Native and web.** `NativeVideoToolkit` is a TurboModule (`ios/`, `android/`) with a `.web.ts` counterpart. Screen orientation goes through `react-native-orientation-director`, via `src/fullscreen/`; the public `useOrientation` and `utils/orientation` helpers are deprecated. Web fullscreen fullscreens the closest element whose id starts with `video-player` around the player's own `<video>`.

**Test IDs.** Every part takes a `testID`, built by `useTestID(part)` as `<player testID>-<part>`; the player's prefix defaults to `video` (`video-play-button`, `video-settings-subtitles-1000`). See `docs/content/docs/testing.mdx`.

**Profiling.** `DevProfiler` (`src/utils/DevProfiler.tsx`) wraps hot components. It does nothing unless the example runs its perf harness (`example/perf/`, Metro started with `EXPO_PUBLIC_PERF_RUN=1`).

## Rules learned from past bugs

- Every `useSyncExternalStore` call passes a third argument (`getServerSnapshot`). The docs site prerenders players on the server, and `next build` fails without it.
- Never dispatch to the video store during render. Sync props in a layout effect.
- Use explicit `SET_X(value)` actions rather than toggles for anything two callers or an effect might change.
- Reset per-source state in `VideoSurface`'s `startSource()` (called for each new player and on `onLoadStart`, which a listener added late may miss), not in `onLoad`.
- Size fullscreen with `getFullscreenHeight(dimensions, enableScreenRotation)`, never with a layout measured in the other orientation.
- Faded-out controls stay mounted. Everything that fades (the controls' groups, `VideoPlayer.Overlay`) goes through `Fade` (`src/components/common/fade.tsx`), which gives it `pointerEvents: 'none'` and hides it from accessibility while hidden. Screen readers and Argent's `describe` don't list them, and Testing Library's queries skip them unless you pass `{ includeHiddenElements: true }`. In a test, show the controls before checking or tapping one.
- Reanimated's animated views drop `pointerEvents: 'box-none'` on web: a full-size one swallows every click, and one shown again keeps `none`. So `Fade` is a plain `View` with a CSS transition on web, and full-size layers over the video go through `VideoPlayer.Overlay`. Pass `useAnimatedStyle` dependencies through `webDependencies(...)`.
- react-native-video 7 quirks, checked against 7.0.0-rc.0's code:
  - gone: v6's subtitle index -1 crash (`selectTextTrack(null)` turns them off); Android's `onPlaybackRateChange` now reports the speed.
  - still there: iOS reports `onPlaybackRateChange` 0 while paused, so the toolkit still owns the rate and never reads it back. With `loop`, iOS sends `onEnd` on every pass (Android doesn't), so `onEnd` is ignored while `player.loop` is set. `onLoad`'s `duration` is `NaN` while unknown (stored as 0). iOS's `rate` setter writes `AVPlayer.rate`, which starts playback; Android's `muted` is volume 0, so setting the volume unmutes. The web player swallows a refused `play()` (autoplay), and `selectVideoTrack()`/`selectAudioTrack()` with no id deselect every track there, so the toolkit selects no quality on web.
  - new: track ids (audio, video, text) hold for one source only. The player is recreated when the source changes (`JSON.stringify` of it), so per-source state resets for each new player. `onLoadStart` is replayed to a late listener, `onLoad` isn't: a player already `readyToPlay` is handled from its state. Track selection throws (and goes to `onError`) before the source loads. iOS lists no video tracks for progressive files and only caps the bitrate; iOS loads only WebVTT files; the web player sends no audio or video track events.
- Tracks carry across sources by language (audio, text) and height (video), never by id.
- Don't change app-wide state, such as orientation, on unmount. Apps own the screen lifecycle.
- react-native-tvos moves the focus only as `hasTVPreferredFocus` turns `true`, so `TVFocus.setTarget` with the target it already has clears it for a frame first. Without that, asking again for the same target (a menu closed twice, `focus('play')` after the viewer moved) did nothing. Set a target after mounting (in an effect), so it turns on for attached views.

## Apps that use the toolkit

`../uwumi` installs the toolkit from npm (`^1.2.0`), and its Metro loads `lib/module` through `exports`. Renaming any of the following breaks uwumi, so treat that as a breaking change:

- **Components and hooks:** one global `VideoProvider` in its root layout, `VideoPlayer`, `useVideoSelector`, `BaseIconButton`, `BaseButton`, `Menu`, `useMenuContext`, `VideoPortalHost`, `useControlsVisibility`, `usePlayback`, `usePlaybackRate` and `useProgress`.
- **Props:** the `components` prop (its own `Slider` everywhere, and its own `Sheet` on phones), the layout slots (`beforeTitle`, `beforeMuteButton`, `beforeProgressBar`, `beforeMenuItems`, `beforeSubtitleTracks`, which v7 renamed from `beforeCaptionTracks`), `pinSubtitleTrack` (was `pinCaptionTrack`) and `gestureProps`.
- **Subtitles:** `useSettings()`'s `textTracks` and `setTextTrack` (it finds its added files by `uri` and `source: 'file'`). In v7 its files go in `source.externalSubtitles` (`SubtitleFile`, was `CaptionFile`) and the player fetches them with the stream's `headers`; `CaptionsPreview`, per-file `headers`, `onCaptionError` and the toolkit's subtitle drawing are gone, and its style screen sets `theme.subtitles` (`SubtitleStyle`).
- **Test IDs:** its Argent e2e tests select the toolkit's own (`video-settings-button`, `video-settings-rate-1`, `video-title`, …). v7 renamed the subtitle ones: `video-settings-subtitles`, `-subtitles-off`, `-subtitles-<n>` (were `-captions-…`).
- **Added for its player redesign (unreleased):** `VideoPlayer.SkipButton` (`label`, `onPress`, `visible`, `tvFocusTarget`, `video-skip`), `useTVFocus()` (`focus`, `hasFocus`) with `tvFocusTarget` on `BaseButton`/`BaseIconButton` and the `TVFocusTarget` type, `segments` on `ProgressBar` and `DefaultLayout`'s `progressBarProps` (`ProgressBarSegment`, theme color `sliderSegment`), and `SliderProps`' `segments`, `scrubbing`, `scrubTime` and `colors.segment`.

To try an unreleased change in uwumi:

1. Run `npx bob build`.
2. Copy `lib/` into `../uwumi/node_modules/react-native-video-toolkit/`.
3. Restart uwumi's Metro with `--clear`.

Native changes also need a uwumi rebuild, and uwumi's next `yarn install` puts the npm version back.

## Tests

**Setup:**
- Jest uses `@react-native/jest-preset`.
- `babel.config.js` switches to `@react-native/babel-preset` only when `NODE_ENV` is `test`; builds use bob's preset.
- `jest.resolver.js` chains Reanimated's resolver.
- `jest.setup.ts` mocks Reanimated, Worklets, the native module and the orientation director, and replaces `react-native-video` with `jest/fakeVideo.tsx`: `useVideoPlayer` returns a `FakeVideoPlayer` (an event emitter with `emit`, `load()`, `fail()` and `progress()` helpers, spies for `play`/`pause`/`seekTo`/`select*Track`, settable `audioTracks`/`videoTracks`/`textTracks`/`status`/`selected*Id`, `rateWrites`; by `Platform.OS`, iOS's rate starts playing and reads 0 while paused, Android's mute is volume 0), recreated when the source changes and calling `setup` as it's created; `VideoView` is a `View` (test ID `native-video`) whose ref spies are in `viewHandles`. `lastPlayer()` is the mounted player; `players` lists every one in the test.
- The config sets `restoreMocks`, so spies reset between tests.

**Writing tests:**
- `@testing-library/react-native` 14 has async `render` and `act`, so always `await` them.
- Tests that render `VideoPlayer` need a `GestureHandlerRootView`.
- The toolkit's buttons use gesture-handler taps, not `onPress`. Tap them with `fireGestureHandler(getByGestureTestId('video-play-button'))` from `react-native-gesture-handler/jest-utils`: `BaseButton`'s tap gesture carries the button's test ID.
- Drive the player through the fake: `act(() => lastPlayer().load())`, `lastPlayer().emit('onAudioTrackChange', { availableTracks })`, and check its spies (`lastPlayer().selectAudioTrack`). Set the fake's getters (`textTracks`, `selectedAudioTrackId`) before the event that reads them, as the real player would report them.

Tests check behaviour through public API, and each one should fail on a real regression.

## Testing on devices

- **Argent does all device work, unasked:** running, driving, checking and profiling the example app (`videotoolkit.example`) on the Android and Android TV emulators and the iOS simulator. Before the first argent step of a kind in a session, load its skill yourself:

  | Task | Skill |
  |---|---|
  | Start, reload or debug the app; Metro; build failures | `argent-react-native-app-workflow` |
  | Boot or connect a device | `argent-android-emulator-setup`, `argent-ios-simulator-setup` |
  | Tap, type, scroll or screenshot on a phone or simulator | `argent-device-interact` |
  | Android TV (`yarn example android:tv`; D-pad only, never taps) | `argent-tv-interact` |
  | Check a change on screen | `argent-test-ui-flow` |
  | Before/after visual check | `argent-screenshot-diff` |
  | Record a replayable flow or e2e test | `argent-create-e2e` |
  | JS logs, evaluate JS, component tree, network requests | `argent-metro-debugger` |
  | Perf | `argent-react-native-optimization` first (it measures with `argent-react-native-profiler`) |
  | Native CPU, hangs, memory, iOS launch time | `argent-native-profiler` |
  | Screen video | `argent-screen-recording` |

  - When the `mcp__argent__*` tools aren't loaded, call the same tools through the CLI: `argent run <tool> --udid <id> --x 0.5 --y 0.5` or `--args '<json>'`. `argent tools describe <tool>` lists a tool's flags. The skills' steps apply unchanged.
  - Use argent rather than raw `adb input`, `simctl` or osascript for taps and gestures. adb stays for what argent has no tool for: logcat, `reverse`, installs, deep links.
- **iOS red box "You don't have permission to save the file ReactNativeDevBundle.js in the folder tmp":** a security agent on this Mac tags the app's cached bundle (`com.dgagent.*` extended attributes, see `xattr -l`) and sometimes blocks the app from overwriting it. The code isn't at fault. Delete the cache and relaunch the app:

  ```sh
  rm "$(xcrun simctl get_app_container <udid> videotoolkit.example data)/tmp/ReactNativeDevBundle.js"
  ```

## Docs and JSDoc style

`CONTRIBUTING.md` defines the docs style guide (file naming, frontmatter, heading order, Property | Type | Default | Description tables, fumadocs `<Callout>` instead of admonitions) and strict JSDoc rules: a one-line summary, then a blank line, then `@param {Type} name - Description.` and `@returns`, in active voice. Component JSDoc goes directly above the export, with the props interface above it. Write user-facing docs for the developer using the library, not for its implementer.

## Planned work

- **Audit rounds.** The untangle refactor (2026-11-16/20, `8f5c744..d8348a8`) had two audit rounds after its fixes, and everything they found is fixed. Round 2 still found about 25 smaller items, so a third, confirming round is worth running:
  - use fresh read-only agents, one per slice (state, hooks and utils; components, layouts and TV; subtitles, tests and docs);
  - the rubric and earlier audits are local only, in `.refactor/untangle/` (git-excluded);
  - fix what's worth fixing, and repeat until they find nothing.
- **The deprecated API is removed** (v7 branch, `feat!`): the orientation helpers, `ThemeProvider`, the custom-track flags, `enableVolumeControl`, unused theme fields, the `SHOW_CONTROLS`/`HIDE_CONTROLS`/`SEEK`/`SET_VIDEO_REF`/`TOGGLE_FULLSCREEN` actions, `videoWrapperLayout`, `useProgress`'s and `useBuffering`'s setters, `MenuProvider`, `Menu.Content`'s placement props, `CommonLayoutStyles`, VolumeControl's `orientation`, `videoRef` and `SubitleProps`.
- **Open decisions:**
  - the long press has no flag of its own; it follows double tap or pan;
  - a height in `containerStyle` overrides the fullscreen height in `VideoPlayer`.
