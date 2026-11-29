import React, { useEffect, useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { useVideoSelector } from '../providers';
import { useVideoStore } from '../providers/VideoProvider';
import { usePlayerCommands } from '../providers/PlayerCommands';
import { useControlsController } from '../providers/ControlsController';
import { useProgressStore } from '../providers/ProgressStore';
import { addTVRemoteListener } from './tvRemote';
import { createTVFocus, TRAP_FOCUS, TVFocusContext, tvPreferredFocus } from './TVFocus';
import { useTestID } from '../utils/testIDs';

/** How far the remote's left and right, and its rewind and fast-forward keys, seek, in seconds. */
const SEEK_STEP = 10;

/** While left or right is held, the position moves a step this often, in milliseconds. */
const SCRUB_TICK = 250;

/** How long the slider still shows a scrub after the remote's last step, in milliseconds. */
const SCRUB_LINGER = 1000;

/** The step while held: faster the longer the hold, as TV video apps do. */
const scrubStep = (heldFor: number) => (heldFor < 2000 ? 10 : heldFor < 5000 ? 30 : 60);

/** Keys that bring up the controls from the hidden player, with the play button focused. */
const SHOW_CONTROLS_KEYS = new Set(['select', 'up', 'down']);

/**
 * Drives the player from a TV remote, the way TV video apps do. The player takes the focus as it
 * mounts. While the controls are hidden, a surface over the video holds focus: left and right seek
 * and bring up the progress bar, and select, up and down bring up the controls on the play button.
 * With the controls up, the D-pad moves between them, any key keeps them up, and Back hides them.
 * Holding left or right scrubs, faster the longer it's held, and seeks once on release. The media
 * keys work wherever focus is.
 * Rendered by `VideoPlayer` on TV only, around the layout.
 * @internal
 */
export const TVPlayerFocus = ({ children }: { children: ReactNode }): React.ReactElement => {
  const store = useVideoStore();
  const progressStore = useProgressStore();
  const controls = useControlsController();
  const commands = usePlayerCommands();
  const [focus] = useState(() => createTVFocus(() => store.getState().controlsVisible));
  const controlsVisible = useVideoSelector((state) => state.controlsVisible);
  // From the focus state directly: this component provides it, so the context hook above it sees none
  const target = useSyncExternalStore(focus.subscribe, focus.getTarget, focus.getTarget);
  const surfacePreferred = target === 'surface' && !controlsVisible;
  const surfaceTestID = useTestID('tv-surface');

  // The player starts with the focus, as TV video apps do: on the play button while the controls
  // show. After mounting, so `hasTVPreferredFocus` turns on for attached views, and before its parts'
  // effects, so a SkipButton showing from the start can take it over. An app that mounts a new player
  // for the next episode gets it back from the first thing on screen.
  useLayoutEffect(() => {
    focus.setTarget(store.getState().controlsVisible ? 'play' : 'surface');
  }, [store, focus]);

  useEffect(() => {
    // The slider shows where the remote moves the position while it does, and a moment after
    let lingering: ReturnType<typeof setTimeout> | null = null;
    const showScrub = (time: number) => {
      focus.setScrub(time);
      if (lingering) clearTimeout(lingering);
      lingering = setTimeout(() => {
        lingering = null;
        focus.setScrub(null);
      }, SCRUB_LINGER);
    };
    const seekBy = (seconds: number) => {
      const time = commands.clampTime(progressStore.getSnapshot().currentTime + seconds);
      if (commands.seek(time)) showScrub(time);
    };

    // Holding left or right: the thumb and the time move on a timer, and the player seeks once on
    // release, rather than a seek on every step at a stream that would buffer each one
    let scrub: { startedAt: number; time: number; timer: ReturnType<typeof setInterval> } | null = null;
    const endScrub = (commit: boolean) => {
      if (!scrub) return;
      clearInterval(scrub.timer);
      const { time } = scrub;
      scrub = null;
      progressStore.setPreview(null);
      if (commit && commands.seek(time)) showScrub(time);
    };
    const startScrub = (direction: 1 | -1) => {
      endScrub(true);
      const startedAt = Date.now();
      const step = () => {
        if (!scrub) return;
        // The player lost the focus without a release, so stop where it got to
        if (focus.getHolder() === null) return endScrub(true);
        scrub.time = commands.clampTime(scrub.time + direction * scrubStep(Date.now() - startedAt));
        progressStore.setPreview(scrub.time);
        showScrub(scrub.time);
        controls.show();
      };
      scrub = { startedAt, time: progressStore.getSnapshot().currentTime, timer: setInterval(step, SCRUB_TICK) };
      step();
    };

    const stopRemote = addTVRemoteListener(({ eventType, eventKeyAction }) => {
      // A held key comes as a long press: `longLeft`/`longRight` as the hold starts, and again with
      // `eventKeyAction` 1 on release
      if (eventType === 'longLeft' || eventType === 'longRight') {
        if (eventKeyAction === 1) return endScrub(true);
        const holder = focus.getHolder();
        if (holder !== 'surface' && holder !== 'progress') return;
        if (holder === 'surface') focus.setTarget('progress');
        return startScrub(eventType === 'longRight' ? 1 : -1);
      }
      // Another key ends a hold whose release went missing
      endScrub(true);
      // Android TV reports the release (and a press only when key-down events are on), so act on the
      // release, and skip the press wherever both come
      if (eventKeyAction === 0) return;
      switch (eventType) {
        case 'playPause':
          commands.togglePlay();
          return controls.show();
        case 'play':
        case 'pause':
          commands.setPlaying(eventType === 'play');
          return controls.show();
        case 'fastForward':
        case 'rewind':
          seekBy(eventType === 'fastForward' ? SEEK_STEP : -SEEK_STEP);
          return controls.show();
      }
      const holder = focus.getHolder();
      if (holder === null) return;
      const direction = eventType === 'left' ? -1 : eventType === 'right' ? 1 : 0;
      if (holder === 'surface') {
        if (direction !== 0) seekBy(direction * SEEK_STEP);
        else if (!SHOW_CONTROLS_KEYS.has(eventType)) return;
        // Batched with showing the controls, so the target is focusable when it's focused
        focus.setTarget(direction !== 0 ? 'progress' : 'play');
      } else if (holder === 'progress') {
        if (direction !== 0) seekBy(direction * SEEK_STEP);
        else if (eventType === 'select') commands.togglePlay();
      } else if (holder === 'overlay' && eventType === 'select') {
        // Pressing a button over the hidden controls (skipping an intro) doesn't bring them up
        return;
      }
      // Any press keeps the controls up
      controls.show();
    });

    // The faded-out controls can't keep focus, so it would jump elsewhere on the screen: move it to
    // the surface when they hide while one of them has it, or while the player still waits for the
    // focus it asked for. Read at the dispatch, before React renders.
    let visible = store.getState().controlsVisible;
    const unsubscribe = store.subscribe(() => {
      const next = store.getState().controlsVisible;
      if (next === visible) return;
      visible = next;
      const holder = focus.getHolder();
      if (!next && (holder === 'button' || holder === 'progress' || focus.isWaiting())) {
        focus.setTarget('surface');
      }
      // And the surface stops taking focus when they show, so if something other than a key brought
      // them up (the source ending, playback starting), focus moves to the play button with them,
      // unless a control was already asked for
      const pending = focus.getTarget();
      if (next && (holder === 'surface' || focus.isWaiting()) && (pending === null || pending === 'surface')) {
        focus.setTarget('play');
      }
    });

    // Back hides the controls first, as TV apps do; with them hidden it goes back as usual
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!store.getState().controlsVisible || focus.getHolder() === null) return false;
      controls.hide();
      return true;
    });

    return () => {
      endScrub(false);
      if (lingering) clearTimeout(lingering);
      focus.setScrub(null);
      stopRemote();
      unsubscribe();
      back.remove();
    };
  }, [store, progressStore, controls, commands, focus]);

  return (
    <TVFocusContext.Provider value={focus}>
      {/* Traps the D-pad while the controls are hidden, so a press drives the player rather than
          moving focus out of it before the controls come up */}
      <View style={StyleSheet.absoluteFill} collapsable={false} {...(controlsVisible ? null : TRAP_FOCUS)}>
        <Pressable
          style={StyleSheet.absoluteFill}
          testID={surfaceTestID}
          focusable={!controlsVisible}
          {...tvPreferredFocus(surfacePreferred)}
          onFocus={() => {
            // Arriving from elsewhere on the screen brings the controls up on the play button, so
            // the player shows it has the focus; being handed the focus as they hid doesn't
            const arriving = !focus.hadFocusRecently();
            focus.setHolder('surface');
            if (arriving) {
              focus.setTarget('play');
              controls.show();
            }
          }}
          onBlur={() => focus.setHolder(null)}
        />
      </View>
      {children}
    </TVFocusContext.Provider>
  );
};
