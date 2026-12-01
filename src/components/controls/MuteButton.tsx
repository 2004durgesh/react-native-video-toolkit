import { useVideoSelector } from '../../providers';
import { usePlayerCommands } from '../../providers/PlayerCommands';
import { VolumeUp, VolumeOff } from '../svgs';
import { IconControl, type IconControlProps, type IconRenderer } from '../common/IconControl';

export interface MuteButtonProps extends IconControlProps {
  renderMuteIcon?: IconRenderer;
  renderUnmuteIcon?: IconRenderer;
}

/**
 * A button that mutes and unmutes the video.
 *
 * @param {MuteButtonProps} props - The props for the component.
 * @returns {React.ReactElement} The mute button component.
 */
export const MuteButton = ({ renderMuteIcon, renderUnmuteIcon, ...props }: MuteButtonProps): React.ReactElement => {
  // `muted` alone: `useVolume()` would also re-render it as the volume changes
  const muted = useVideoSelector((state) => state.muted);
  const { toggleMute } = usePlayerCommands();
  return (
    <IconControl
      {...props}
      part="mute-button"
      icon={muted ? (renderMuteIcon ?? VolumeOff) : (renderUnmuteIcon ?? VolumeUp)}
      label={muted ? 'Unmute' : 'Mute'}
      onTap={toggleMute}
    />
  );
};
