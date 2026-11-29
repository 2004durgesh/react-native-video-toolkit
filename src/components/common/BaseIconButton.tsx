import React, { type ReactNode } from 'react';
import { View, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useVideoSelector } from '../../providers';
import { BaseButton } from './BaseButton';
import type { TVFocusTarget } from '../../tv/TVFocus';

export interface BaseIconButtonProps {
  IconComponent?: React.ElementType;
  icon?: ReactNode;
  size?: number;
  color?: string;
  onTap: () => void;
  style?: StyleProp<ViewStyle>;
  /** Identifies the button in end-to-end tests. */
  testID?: string;
  /**
   * On TV, the name the remote's focus can be sent to this button by, with `useTVFocus().focus()`.
   * The player's own controls use `'play'`, `'progress'`, `'settings'` and `'upNext'`, so give
   * yours a name of your own.
   */
  tvFocusTarget?: TVFocusTarget;
  /** What a screen reader announces for the button. */
  accessibilityLabel?: string;
}

/**
 * A foundational component for creating interactive icon buttons within the video player.
 * Supports two icon patterns: `IconComponent` for components that accept `size`/`color` props,
 * and `icon` for pre-rendered elements from external icon libraries.
 *
 * @param {BaseIconButtonProps} props - The props for the component.
 * @returns {React.ReactElement} The base icon button component.
 */
export const BaseIconButton = ({
  IconComponent,
  icon,
  size,
  color,
  onTap,
  style,
  testID,
  tvFocusTarget,
  accessibilityLabel,
}: BaseIconButtonProps): React.ReactElement => {
  const theme = useVideoSelector((state) => state.theme);

  const iconSize = size ?? theme.iconSizes.md;
  const iconColor = color || theme.colors.iconNormal;

  return (
    <BaseButton
      onTap={onTap}
      testID={testID}
      tvFocusTarget={tvFocusTarget}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}>
      <View style={[styles.iconContainer, style]}>
        {icon ? icon : IconComponent ? <IconComponent size={iconSize} color={iconColor} /> : null}
      </View>
    </BaseButton>
  );
};

const styles = StyleSheet.create({
  iconContainer: {
    padding: 10,
  },
});
