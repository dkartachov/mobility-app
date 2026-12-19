import { Switch as NativeSwitch } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

export type SwitchProps = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
};

/**
 * The app's on/off switch. On iOS it's the system switch, tinted. Android has its own file, with
 * Material 3's switch, since React Native's draws the older Material style there.
 */
export function Switch({ value, onValueChange, accessibilityLabel, disabled }: SwitchProps) {
  const theme = useTheme();
  return (
    <NativeSwitch
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      trackColor={{ true: theme.tint, false: theme.backgroundSelected }}
      accessibilityLabel={accessibilityLabel}
    />
  );
}
