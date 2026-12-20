# Changelog

## <small>2.2.1 (2026-12-20)</small>

* fix: send the app's load event for a player that loaded before it listened ([3ccfaa9](https://github.com/2004durgesh/react-native-video-toolkit/commit/3ccfaa9))

## 2.2.0 (2026-12-19)

* feat: add a config flag so android's back can leave an always-fullscreen screen ([fe265b9](https://github.com/2004durgesh/react-native-video-toolkit/commit/fe265b9))

## 2.1.0 (2026-12-12)

* fix: follow the player's own pauses and keep a paused video paused on ios ([626989b](https://github.com/2004durgesh/react-native-video-toolkit/commit/626989b))
* fix: hand the tv focus between a skip button in the controls and one over the video ([ff6796f](https://github.com/2004durgesh/react-native-video-toolkit/commit/ff6796f))
* fix: list an hls source's subtitle files on ios under their own labels ([c716448](https://github.com/2004durgesh/react-native-video-toolkit/commit/c716448))
* fix: match subtitle files only to tracks react-native-video marks as files ([ea54c91](https://github.com/2004durgesh/react-native-video-toolkit/commit/ea54c91))
* feat: call the settings menu's rows quality and speed, list them first, export the track labels ([9481335](https://github.com/2004durgesh/react-native-video-toolkit/commit/9481335))
* chore(example): build @expo/ui from source so its patch applies ([2fc2e94](https://github.com/2004durgesh/react-native-video-toolkit/commit/2fc2e94))

## 2.0.0 (2026-12-01)

* fix: native fullscreen keeps the play state and android's back on its screen ([b296d5a](https://github.com/2004durgesh/react-native-video-toolkit/commit/b296d5a))
* chore(example): add repros for two react-native-video rc.0 subtitle bugs on ios ([1549d7e](https://github.com/2004durgesh/react-native-video-toolkit/commit/1549d7e))
* feat!: migrate to react-native-video v7 ([75f45f7](https://github.com/2004durgesh/react-native-video-toolkit/commit/75f45f7))
* perf!: native press feedback and long press, worklet pans and a memoized settings menu ([a9995af](https://github.com/2004durgesh/react-native-video-toolkit/commit/a9995af))
* perf!: v7 perf pass on gestures, the seek bar, the stores and the settings menu ([74976a7](https://github.com/2004durgesh/react-native-video-toolkit/commit/74976a7))


### BREAKING CHANGE

* onLongPressStart receives LongPressGestureActiveEvent instead of a touch event,
and the default PressFeedback no longer draws a material ripple.
* requires react-native-video 7 and react-native-nitro-modules.
videoProps, videoRef and v6 track shapes are replaced; see the migration guide.
* state.naturalSize and state.resizeMode are removed, with the SET_NATURAL_SIZE,
SET_RESIZE_MODE, TOGGLE_PLAY_PAUSE and TOGGLE_MUTE actions.

## 1.4.0 (2026-11-30)

* feat: tv focus api, skip button, seek bar segments and tv scrub state ([44b37c2](https://github.com/2004durgesh/react-native-video-toolkit/commit/44b37c2))
* feat: tvfocusedstyle keeps a button's own fill and shows focus its own way on tv ([c839997](https://github.com/2004durgesh/react-native-video-toolkit/commit/c839997))
* perf: a custom seek bar holds its position while the controls are hidden ([2d37dff](https://github.com/2004durgesh/react-native-video-toolkit/commit/2d37dff))

## 1.3.0 (2026-11-22)

* feat: a preview of the subtitle style, drawn as the player draws it ([37b59ff](https://github.com/2004durgesh/react-native-video-toolkit/commit/37b59ff))
* feat: subtitle files can carry their own request headers ([3d54ae1](https://github.com/2004durgesh/react-native-video-toolkit/commit/3d54ae1))
* fix: subtitles stay clear of the play button while the player buffers ([eb5187e](https://github.com/2004durgesh/react-native-video-toolkit/commit/eb5187e))

## 1.2.0 (2026-11-20)

* fix: android fullscreen resolves its promise once, from the ui thread ([e2bbfd0](https://github.com/2004durgesh/react-native-video-toolkit/commit/e2bbfd0))
* fix: buttons take clicks on web again after the controls fade out ([2aa6060](https://github.com/2004durgesh/react-native-video-toolkit/commit/2aa6060))
* fix: example crashed on web after the portrait lock at startup ([5ed9ab8](https://github.com/2004durgesh/react-native-video-toolkit/commit/5ed9ab8))
* fix: ios reads the fullscreen flag on the main queue, where it's written ([078a02d](https://github.com/2004durgesh/react-native-video-toolkit/commit/078a02d))
* fix: overlays above custom controls on web, the menu's text colour, and web accessibility ([272abae](https://github.com/2004durgesh/react-native-video-toolkit/commit/272abae))
* fix: pre-commit hook failed on every commit that deletes a file ([c36dd45](https://github.com/2004durgesh/react-native-video-toolkit/commit/c36dd45))
* fix: settle the state layer after the re-audit ([9dd3e81](https://github.com/2004durgesh/react-native-video-toolkit/commit/9dd3e81))
* fix: subtitle overlap, settings sheet insets and fullscreen on android and ios ([2c93acf](https://github.com/2004durgesh/react-native-video-toolkit/commit/2c93acf))
* docs: fix pages the re-audit found wrong ([2977faf](https://github.com/2004durgesh/react-native-video-toolkit/commit/2977faf))
* docs: fix the provider state table, the media hook examples and config wording ([2fbdbc7](https://github.com/2004durgesh/react-native-video-toolkit/commit/2fbdbc7))
* docs: record the second audit round in claude.md ([7b01fb9](https://github.com/2004durgesh/react-native-video-toolkit/commit/7b01fb9))
* refactor: finish the component patterns after the re-audit ([f9fc0a3](https://github.com/2004durgesh/react-native-video-toolkit/commit/f9fc0a3))
* refactor: one implementation per component pattern ([f8cd580](https://github.com/2004durgesh/react-native-video-toolkit/commit/f8cd580))
* refactor: one implementation per player action, and fullscreen in one folder ([8acf20f](https://github.com/2004durgesh/react-native-video-toolkit/commit/8acf20f))
* refactor: one owner each for config, theme, window size and controls ([8f5c744](https://github.com/2004durgesh/react-native-video-toolkit/commit/8f5c744))
* refactor: one subtitle error policy, and tests for the per-source reset ([0dfe737](https://github.com/2004durgesh/react-native-video-toolkit/commit/0dfe737))
* refactor: one tracks module for languages, labels and track picking ([00b3de3](https://github.com/2004durgesh/react-native-video-toolkit/commit/00b3de3))
* refactor: remove comments that only restate the code ([42ed113](https://github.com/2004durgesh/react-native-video-toolkit/commit/42ed113)), closes [#video-player](https://github.com/2004durgesh/react-native-video-toolkit/issues/video-player)
* refactor: subtitles own their track handling, and draw once per player ([6cef760](https://github.com/2004durgesh/react-native-video-toolkit/commit/6cef760))
* refactor: the menu as generic parts, and the settings menu built from data ([38eba7b](https://github.com/2004durgesh/react-native-video-toolkit/commit/38eba7b))
* refactor: the settings store holds caption tracks, and tests that pass on any machine ([d8348a8](https://github.com/2004durgesh/react-native-video-toolkit/commit/d8348a8))
* chore: tidy up after the refactor groups ([9a6876c](https://github.com/2004durgesh/react-native-video-toolkit/commit/9a6876c))
* test: keep only tests that fail on a regression ([04e246c](https://github.com/2004durgesh/react-native-video-toolkit/commit/04e246c))
* feat: draw subtitles in js with full styling instead of the native renderer ([954b9f5](https://github.com/2004durgesh/react-native-video-toolkit/commit/954b9f5))

## 1.1.0 (2026-11-14)

* feat: add test ids to every part of the player for end-to-end tests ([e219c60](https://github.com/2004durgesh/react-native-video-toolkit/commit/e219c60))

## 1.0.0 (2026-11-01)

* feat: add before and after menu item slots to the settings menu ([c17956f](https://github.com/2004durgesh/react-native-video-toolkit/commit/c17956f))
* feat: drive the player with a tv remote on android tv ([23fdd00](https://github.com/2004durgesh/react-native-video-toolkit/commit/23fdd00))
* chore: declare the example tabs for expo router 58 and regenerate its native projects for tv ([7c58808](https://github.com/2004durgesh/react-native-video-toolkit/commit/7c58808))
* feat!: move gestures to gesture handler 3 hooks and bump to expo sdk 58 ([5bd2274](https://github.com/2004durgesh/react-native-video-toolkit/commit/5bd2274))
* fix: name audio and caption tracks by their language when the player gives them no title ([bfe2074](https://github.com/2004durgesh/react-native-video-toolkit/commit/bfe2074))


### BREAKING CHANGE

* react-native-gesture-handler 3 or later is required

## 0.13.0 (2026-10-19)

* feat: add caption menu slots, custom menu views and pinned caption tracks ([c513216](https://github.com/2004durgesh/react-native-video-toolkit/commit/c513216))
* feat: default tracks to the device language and add theme colors for up next buttons ([6e3ce51](https://github.com/2004durgesh/react-native-video-toolkit/commit/6e3ce51))

## 0.12.0 (2026-10-15)

* fix: fix player, track and gesture bugs, and the fullscreen double tap ([fa22473](https://github.com/2004durgesh/react-native-video-toolkit/commit/fa22473))
* feat: add a video overlay and a tint behind the controls ([b22d60c](https://github.com/2004durgesh/react-native-video-toolkit/commit/b22d60c))
* feat: add an up next card and a state selector, cut player re-renders ([7c1c739](https://github.com/2004durgesh/react-native-video-toolkit/commit/7c1c739))
* feat: add swipe callbacks and a before title slot ([43c4be8](https://github.com/2004durgesh/react-native-video-toolkit/commit/43c4be8))

## <small>0.11.1 (2026-10-11)</small>

* fix: skip menu exit animations when the sheet closes ([0f0d3d1](https://github.com/2004durgesh/react-native-video-toolkit/commit/0f0d3d1))
* chore: update yarn.lock for the new reanimated and worklets peer ranges ([9c58e3c](https://github.com/2004durgesh/react-native-video-toolkit/commit/9c58e3c))

## 0.11.0 (2026-10-09)

* feat: add picture-in-picture support and speed, audio, quality and skip icons ([1eb8c6a](https://github.com/2004durgesh/react-native-video-toolkit/commit/1eb8c6a))
* feat: replace icon glow with soft shadows, add hover and press feedback, require reanimated 4.5 ([acfa75f](https://github.com/2004durgesh/react-native-video-toolkit/commit/acfa75f))

## 0.10.0 (2026-10-05)

* feat: add components prop to bring your own sheet, slider, spinner and press feedback ([c565c33](https://github.com/2004durgesh/react-native-video-toolkit/commit/c565c33))
* feat: let the menu sheet open above navigation with a root portal host ([952c121](https://github.com/2004durgesh/react-native-video-toolkit/commit/952c121))
* feat(bottom-sheet): adapt layout for landscape and tv, and fix pre-commit tooling ([963285e](https://github.com/2004durgesh/react-native-video-toolkit/commit/963285e))
* chore: upgrade example to Expo SDK 57 and react-native-tvos 0.86 ([a44234c](https://github.com/2004durgesh/react-native-video-toolkit/commit/a44234c))
* chore(docs): upgrade to next 16 and fumadocs 16 ([6b1d950](https://github.com/2004durgesh/react-native-video-toolkit/commit/6b1d950))
* fix: RN 0.86 compatibility and iOS fullscreen native module ([0097337](https://github.com/2004durgesh/react-native-video-toolkit/commit/0097337))
* fix(web): resolve bottom sheet crashes on react-native-web ([a05eeac](https://github.com/2004durgesh/react-native-video-toolkit/commit/a05eeac))

## 0.9.0 (2026-04-26)

* refactor: new detailed color tokens and double tap bug fix ([38aae40](https://github.com/2004durgesh/react-native-video-toolkit/commit/38aae40))
* feat: popover implementation for menu ([45ec1cc](https://github.com/2004durgesh/react-native-video-toolkit/commit/45ec1cc))

## <small>0.8.2 (2026-04-19)</small>

* Fix muted playback by guarding audio track selection and honoring iOS silent switch behavior (#1) ([c99e80f](https://github.com/2004durgesh/react-native-video-toolkit/commit/c99e80f)), closes [#1](https://github.com/2004durgesh/react-native-video-toolkit/issues/1)

## 0.8.0 (2026-04-19)

* feat: refactor baseiconbutton to support optional icon prop and remove bottomsheet component ([945841c](https://github.com/2004durgesh/react-native-video-toolkit/commit/945841c))

## <small>0.7.2 (2026-02-08)</small>

* refactor: enhance time formatting logic to handle invalid inputs and support hours ([b504a3e](https://github.com/2004durgesh/react-native-video-toolkit/commit/b504a3e))

## <small>0.7.1 (2026-02-01)</small>

* refactor(components): extract basebutton and improve react compiler compatibility ([d552276](https://github.com/2004durgesh/react-native-video-toolkit/commit/d552276))

## 0.7.0 (2026-01-28)

* feat(ui): upgrade layout, menu animations and icon styles ([fd72085](https://github.com/2004durgesh/react-native-video-toolkit/commit/fd72085))

## 0.6.0 (2026-01-17)

* feat: add custom video track type with label/uri support ([1b3f360](https://github.com/2004durgesh/react-native-video-toolkit/commit/1b3f360))
* refactor(core): fix memory leaks, stale closures and improve api naming ([76a14ff](https://github.com/2004durgesh/react-native-video-toolkit/commit/76a14ff))
* refactor(hooks): improve api with explicit types, callbacks and fullscreen controls ([875d420](https://github.com/2004durgesh/react-native-video-toolkit/commit/875d420))

## 0.5.0 (2026-01-07)

* chore: bump example app's expo version ([0c12f9b](https://github.com/2004durgesh/react-native-video-toolkit/commit/0c12f9b))
* chore: update release-it version ([696e2f7](https://github.com/2004durgesh/react-native-video-toolkit/commit/696e2f7))
* refactor(components): remove videosource type and fix circular dependencies ([95d7c78](https://github.com/2004durgesh/react-native-video-toolkit/commit/95d7c78))
* refactor(example): restructure example app and refine fullscreen orientation ([a8a99f4](https://github.com/2004durgesh/react-native-video-toolkit/commit/a8a99f4))
* feat: replace lucide-react-native with custom svg icons ([a07a88d](https://github.com/2004durgesh/react-native-video-toolkit/commit/a07a88d))
* docs: update audio track type and readme ([4328c6a](https://github.com/2004durgesh/react-native-video-toolkit/commit/4328c6a))

## 0.4.0 (2025-10-07)

* feat(video): enable custom audio and video track support in player & surface ([c912a9d](https://github.com/2004durgesh/react-native-video-toolkit/commit/c912a9d))
* fix(ci): correct indentation for push and pull_request triggers ([b190241](https://github.com/2004durgesh/react-native-video-toolkit/commit/b190241))
* docs(customization): add theme selector example to showcase theming capabilities ([e04836e](https://github.com/2004durgesh/react-native-video-toolkit/commit/e04836e))
* docs(examples): enhance video player component demos and usage ([ce20c13](https://github.com/2004durgesh/react-native-video-toolkit/commit/ce20c13))
* refactor(example): refactor example app [skip ci] ([066e36f](https://github.com/2004durgesh/react-native-video-toolkit/commit/066e36f))

## 0.3.0 (2025-09-16)

* feat(example): add android release build configuration ([5412985](https://github.com/2004durgesh/react-native-video-toolkit/commit/5412985))
* feat(gestures): add long press gesture and playback rate control ([708d8b1](https://github.com/2004durgesh/react-native-video-toolkit/commit/708d8b1))
* docs: restructure and enhance documentation with interactive examples ([81b0565](https://github.com/2004durgesh/react-native-video-toolkit/commit/81b0565))
* fix(ci): fix typecheck actions failing due to no docs build, update readme.md ([0735b4c](https://github.com/2004durgesh/react-native-video-toolkit/commit/0735b4c))

## 0.2.0 (2025-09-15)

* feat(docs): migrate to fumadocs and enhance web compatibility ([c23f5fb](https://github.com/2004durgesh/react-native-video-toolkit/commit/c23f5fb))
* feat(layout): enhance default-layout with customizable slots for better ui flexibility ([095857e](https://github.com/2004durgesh/react-native-video-toolkit/commit/095857e))
* feat(progress): add playable duration and enhance progress bar ([7222441](https://github.com/2004durgesh/react-native-video-toolkit/commit/7222441))
* feat(web): implement native fullscreen and refactor theme ([2b8f46b](https://github.com/2004durgesh/react-native-video-toolkit/commit/2b8f46b))
* chore: update readme and vercel.json ([c91c0f9](https://github.com/2004durgesh/react-native-video-toolkit/commit/c91c0f9))
* chore: update scripts, configs, and refactor imports [skip ci] ([669518f](https://github.com/2004durgesh/react-native-video-toolkit/commit/669518f))
* chore(build): configure monorepo for docs build and deployment [skip ci] ([52f2bd0](https://github.com/2004durgesh/react-native-video-toolkit/commit/52f2bd0))
* docs: add vercel configuration for deployment [skip vercel] ([824eca2](https://github.com/2004durgesh/react-native-video-toolkit/commit/824eca2))
* docs: update readme [skip ci] ([f02720e](https://github.com/2004durgesh/react-native-video-toolkit/commit/f02720e))
* feat(video, layout): improve video integration and streamline layouts ([3c25509](https://github.com/2004durgesh/react-native-video-toolkit/commit/3c25509))
* refactor(docs): fallback to ssr ([74753a7](https://github.com/2004durgesh/react-native-video-toolkit/commit/74753a7))
* refactor(gitignore): exclude docs/src/lib ([02b2fc1](https://github.com/2004durgesh/react-native-video-toolkit/commit/02b2fc1))

## 0.2.0-rc.2 (2025-09-08)

* docs: restructure providers and enable react native components in docs ([3242cb5](https://github.com/2004durgesh/react-native-video-toolkit/commit/3242cb5))
* docs(refactor): improve documentation structure and clarity ([e001fee](https://github.com/2004durgesh/react-native-video-toolkit/commit/e001fee))
* feat(player): overhaul layouts and controls ([06ec0c7](https://github.com/2004durgesh/react-native-video-toolkit/commit/06ec0c7))
* refactor: enhance pre-commit script and update readme with new demo assets ([c4e576c](https://github.com/2004durgesh/react-native-video-toolkit/commit/c4e576c))
* refactor: improve components, hooks, and track handling ([a1f8b2d](https://github.com/2004durgesh/react-native-video-toolkit/commit/a1f8b2d))
* refactor: remove bare example, remove radio from menu, fix video width ([c9b2373](https://github.com/2004durgesh/react-native-video-toolkit/commit/c9b2373))
* refactor: update ci to use expo example, add docs guidelines, remove menu from video-player ([ffe2bb7](https://github.com/2004durgesh/react-native-video-toolkit/commit/ffe2bb7))
* refactor(gestures): unify tap handling and simplify example app ([eb77097](https://github.com/2004durgesh/react-native-video-toolkit/commit/eb77097))
* chore: assets for readme and docs site ([17b4c97](https://github.com/2004durgesh/react-native-video-toolkit/commit/17b4c97))

## 0.2.0-rc.1 (2025-09-03)

* docs: complete overhaul of documentation ([c18c04c](https://github.com/2004durgesh/react-native-video-toolkit/commit/c18c04c))
* docs: improve hooks, providers, and layout documentation ([55af157](https://github.com/2004durgesh/react-native-video-toolkit/commit/55af157))
* refactor: web compatibility, new hook for orientation, and changes to handle tv fullscreen ([c5a3cc5](https://github.com/2004durgesh/react-native-video-toolkit/commit/c5a3cc5))
* refactor(utils): improve rotation detection and layout handling ([b53ad7e](https://github.com/2004durgesh/react-native-video-toolkit/commit/b53ad7e))
* feat(docs): redesign homepage and implement dark theme ([f542769](https://github.com/2004durgesh/react-native-video-toolkit/commit/f542769))
* feat(menu): add nestable settings menu with advanced components ([bb99bb0](https://github.com/2004durgesh/react-native-video-toolkit/commit/bb99bb0))
* feat(docs,components): enhance documentation and refactor structure ([ede9f3c](https://github.com/2004durgesh/react-native-video-toolkit/commit/ede9f3c))
* feat(settings | layout): add unified track selection for video, audio, and text ([742a949](https://github.com/2004durgesh/react-native-video-toolkit/commit/742a949))
* fix: update import paths and improve fullscreen handling for non-web platforms ([f5756d5](https://github.com/2004durgesh/react-native-video-toolkit/commit/f5756d5))

## 0.2.0-rc.0 (2025-08-29)

* refactor: bare example working now, other deps and theming fix, changes in basic-example in docs ([562cffe](https://github.com/2004durgesh/react-native-video-toolkit/commit/562cffe))
* refactor: dimensions of video-player a better fullscreen native api ([1a70809](https://github.com/2004durgesh/react-native-video-toolkit/commit/1a70809))
* refactor: move example to expo folder, add bare rn-example and config updates ([52e874c](https://github.com/2004durgesh/react-native-video-toolkit/commit/52e874c))
* refactor: new file/folder structure ([f0d2e48](https://github.com/2004durgesh/react-native-video-toolkit/commit/f0d2e48))
* refactor: remove bottomsheetprovider and integrate portalhost ([fb01193](https://github.com/2004durgesh/react-native-video-toolkit/commit/fb01193))
* refactor: remove dependency on zustand, fix linting and formatting ([8c62787](https://github.com/2004durgesh/react-native-video-toolkit/commit/8c62787))
* refactor: remove unused layouts, video-overlay; use minimal-layout in video-player example ([156d040](https://github.com/2004durgesh/react-native-video-toolkit/commit/156d040))
* refactor: rename library to react-native-video-toolkit and all references accordingly ([c535e0c](https://github.com/2004durgesh/react-native-video-toolkit/commit/c535e0c))
* refactor(gestures): migrate to hook-based architecture ([81bc874](https://github.com/2004durgesh/react-native-video-toolkit/commit/81bc874))
* feat: add better stylings and new video player controls to default layout ([1f38eb8](https://github.com/2004durgesh/react-native-video-toolkit/commit/1f38eb8))
* feat: add sample video selection in example and improve video player controls ([0be183b](https://github.com/2004durgesh/react-native-video-toolkit/commit/0be183b))
* feat: add single/double tap handlers and android native support, fix progress bar ([4dc5f04](https://github.com/2004durgesh/react-native-video-toolkit/commit/4dc5f04))
* feat: added a lot ([f5edad1](https://github.com/2004durgesh/react-native-video-toolkit/commit/f5edad1))
* feat: enhance player extensibility, web support, and theme refactor ([9ee3551](https://github.com/2004durgesh/react-native-video-toolkit/commit/9ee3551))
* feat: implement husky ([79a6b76](https://github.com/2004durgesh/react-native-video-toolkit/commit/79a6b76))
* feat: implement turbo modules for fullscreen gandling and screen orientation ([39fdb90](https://github.com/2004durgesh/react-native-video-toolkit/commit/39fdb90))
* feat: integrate expo-router and refactor app structure in example/expo ([21d83a8](https://github.com/2004durgesh/react-native-video-toolkit/commit/21d83a8))
* feat(player): add extensibility callbacks and improve gestures ([b2ba779](https://github.com/2004durgesh/react-native-video-toolkit/commit/b2ba779))
* feat(settings): add settings bottom sheet ([87e902d](https://github.com/2004durgesh/react-native-video-toolkit/commit/87e902d))
* fix: works on android now ([1ae0561](https://github.com/2004durgesh/react-native-video-toolkit/commit/1ae0561))
* fix(ci): update ci.yml to ignore docs dir and rename deploy.yml to docs.yml ([d67d9e7](https://github.com/2004durgesh/react-native-video-toolkit/commit/d67d9e7))
* fix(docs): update production url [skip ci] ([5493283](https://github.com/2004durgesh/react-native-video-toolkit/commit/5493283))
* fix(gestures): add gesture handling for icon-buttons to avoid interfering with single tap ([c2e5669](https://github.com/2004durgesh/react-native-video-toolkit/commit/c2e5669))
* fix(temp): temporary fix to web android still not working ([b80a4fa](https://github.com/2004durgesh/react-native-video-toolkit/commit/b80a4fa))
* docs: fix getting started and theming for docs ([d105767](https://github.com/2004durgesh/react-native-video-toolkit/commit/d105767))
* docs: improve documentation and fix progress bar seek issue ([711f847](https://github.com/2004durgesh/react-native-video-toolkit/commit/711f847))
* docs: update readme [skip ci] ([f502129](https://github.com/2004durgesh/react-native-video-toolkit/commit/f502129))
* feat(docs, ci): set up docusaurus documentation and deployment ([0dcdea9](https://github.com/2004durgesh/react-native-video-toolkit/commit/0dcdea9))
* feat(jsdocs | web): add jsdocs in the code, fix web export ci by removing resolvers in metro config ([6da29cf](https://github.com/2004durgesh/react-native-video-toolkit/commit/6da29cf))
* first commit ([727d996](https://github.com/2004durgesh/react-native-video-toolkit/commit/727d996))
* fix :intermediary ([96bc00f](https://github.com/2004durgesh/react-native-video-toolkit/commit/96bc00f))
* chore: delete temp test ([5fbe208](https://github.com/2004durgesh/react-native-video-toolkit/commit/5fbe208))
* chore: remove zustand ([410ba18](https://github.com/2004durgesh/react-native-video-toolkit/commit/410ba18))
