import React, { useContext, useEffect, useId, type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useVideoSelector } from '../../providers';
import { useVideoStore } from '../../providers/VideoProvider';
import { BaseButton, TVBaseButton } from '../common/BaseButton';
import { Fade } from '../common/fade';
import { ControlsFocusableContext, TRAP_FOCUS, TVFocusContext, type TVFocusTarget } from '../../tv/TVFocus';
import { PlatformUtils } from '../../utils/platform';
import { useTestID } from '../../utils/testIDs';

export interface SkipButtonProps {
  /**
   * The button's text, such as `"Skip intro"`. Screen readers announce it, also when `children`
   * replace it.
   */
  label: string;
  /**
   * Called when the button is pressed. Seek past the part here.
   */
  onPress: () => void;
  /**
   * Whether to show the button. It fades in and out, and takes no taps (and on TV no focus) while
   * hidden. On TV it takes the remote's focus as it shows.
   * @default true
   */
  visible?: boolean;
  /**
   * Content to show instead of the label, such as an icon with text. Keep it free of pressables:
   * the button handles the press.
   */
  children?: ReactNode;
  /**
   * Styles for the button.
   */
  style?: StyleProp<ViewStyle>;
  /**
   * Styles for the label.
   */
  textStyle?: StyleProp<TextStyle>;
  /**
   * On TV, the name `useTVFocus().focus()` sends the remote here by. Each button has a name of its
   * own unless you give it one.
   */
  tvFocusTarget?: TVFocusTarget;
  /**
   * On TV, the look while focused, in place of the default (see BaseButton's `tvFocusedStyle`).
   */
  tvFocusedStyle?: StyleProp<ViewStyle>;
  /**
   * Identifies the button in end-to-end tests.
   * @default `video-skip`, with the player's `testID` in place of `video`
   */
  testID?: string;
}

const SkipLabel = ({ label, textStyle }: Pick<SkipButtonProps, 'label' | 'textStyle'>) => {
  const color = useVideoSelector((state) => state.theme.colors.textMain);
  const fontSize = useVideoSelector((state) => state.theme.fontSizes.md);
  return (
    <Text style={[styles.label, { color, fontSize }, textStyle]} numberOfLines={1}>
      {label}
    </Text>
  );
};

const useButtonStyle = (style: StyleProp<ViewStyle>) => {
  const backgroundColor = useVideoSelector((state) => state.theme.colors.badgeBackground);
  const borderColor = useVideoSelector((state) => state.theme.colors.textSecondary);
  return [styles.button, { backgroundColor, borderColor }, style];
};

const TouchSkipButton = ({
  label,
  onPress,
  visible = true,
  children,
  style,
  textStyle,
  testID,
}: SkipButtonProps): React.ReactElement => {
  const buttonTestID = useTestID('skip', testID);
  const buttonStyle = useButtonStyle(style);
  return (
    <Fade shown={visible}>
      <BaseButton
        onTap={onPress}
        testID={buttonTestID}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={buttonStyle}>
        {children ?? <SkipLabel label={label} textStyle={textStyle} />}
      </BaseButton>
    </Fade>
  );
};

/**
 * On TV the button takes the remote as it shows, while the player has it or waits for it (but not
 * from the progress bar, mid-scrub), so one press of select skips, controls hidden or not. As it hides with the focus,
 * the focus goes back to the play button, or to the player while the controls are hidden.
 */
const TVSkipButton = ({
  label,
  onPress,
  visible = true,
  children,
  style,
  textStyle,
  tvFocusTarget,
  tvFocusedStyle,
  testID,
}: SkipButtonProps): React.ReactElement => {
  const buttonTestID = useTestID('skip', testID);
  const buttonStyle = useButtonStyle(style);
  const ownTarget = `skip-${useId()}`;
  const target = tvFocusTarget ?? ownTarget;
  const tvFocus = useContext(TVFocusContext);
  const store = useVideoStore();
  // Inside faded-out controls it stays out of reach, whatever `visible` says
  const focusable = useContext(ControlsFocusableContext) && visible;
  const controlsVisible = useVideoSelector((state) => state.controlsVisible);

  useEffect(() => {
    if (!tvFocus) return;
    if (visible) {
      // Or, with nothing focused in the player, while it waits for its starting focus
      const holder = tvFocus.getHolder();
      if (holder === null ? tvFocus.isWaiting() : holder !== 'progress') tvFocus.setTarget(target);
    } else if (tvFocus.holds(target) && !(tvFocus.isWaiting() && tvFocus.getTarget() !== target)) {
      // Unless another view asked for it meanwhile: a skip in the controls taking over from one over the video
      tvFocus.setTarget(store.getState().controlsVisible ? 'play' : 'surface');
    }
  }, [visible, target, tvFocus, store]);

  return (
    <Fade shown={visible}>
      <ControlsFocusableContext.Provider value={focusable}>
        {/* Over the hidden controls there's nothing else to move to: a press brings them up instead */}
        <View collapsable={false} {...(controlsVisible ? null : TRAP_FOCUS)}>
          <TVBaseButton
            onTap={onPress}
            tvFocusTarget={target}
            tvHolder="overlay"
            tvFocusedStyle={tvFocusedStyle}
            testID={buttonTestID}
            accessibilityRole="button"
            accessibilityLabel={label}
            style={buttonStyle}>
            {children ?? <SkipLabel label={label} textStyle={textStyle} />}
          </TVBaseButton>
        </View>
      </ControlsFocusableContext.Provider>
    </Fade>
  );
};

/**
 * A button that skips part of the video, such as its intro or recap: "Skip intro". It renders where
 * you place it and shows while `visible`. To keep it on screen while the controls are hidden, place
 * it outside them, in a `VideoPlayer.Overlay`.
 *
 * On TV it takes the remote's focus as it appears, controls hidden or not, so one press of select
 * skips; when it hides, the focus returns to the player.
 *
 * @param {SkipButtonProps} props - The props for the component.
 * @returns {React.ReactElement} The button, faded out while hidden.
 */
export const SkipButton: (props: SkipButtonProps) => React.ReactElement = PlatformUtils.isTV()
  ? TVSkipButton
  : TouchSkipButton;

const styles = StyleSheet.create({
  button: {
    borderRadius: 8,
    borderWidth: 1,
    overflow: 'hidden',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  label: {
    fontWeight: '600',
  },
});
