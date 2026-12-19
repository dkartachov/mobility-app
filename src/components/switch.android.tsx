import { Switch as ComposeSwitch, Host, Icon } from '@expo/ui/jetpack-compose';
import { semantics } from '@expo/ui/jetpack-compose/modifiers';

import { useTheme } from '@/hooks/use-theme';
import { useColorScheme } from '@/lib/theme-preference';

import type { SwitchProps } from './switch';

/**
 * Material 3's switch, from Jetpack Compose: the thumb sits inside the track, grows when on and
 * carries a check. In the app's colors rather than the wallpaper's.
 */
export function Switch({ value, onValueChange, accessibilityLabel, disabled }: SwitchProps) {
  const theme = useTheme();
  const scheme = useColorScheme();

  return (
    <Host matchContents colorScheme={scheme}>
      <ComposeSwitch
        value={value}
        onCheckedChange={onValueChange}
        enabled={!disabled}
        modifiers={[semantics({ contentDescription: accessibilityLabel })]}
        colors={{
          checkedTrackColor: theme.tint,
          checkedBorderColor: theme.tint,
          checkedThumbColor: theme.onTint,
          checkedIconColor: theme.tint,
          uncheckedTrackColor: theme.backgroundSelected,
          uncheckedBorderColor: theme.textSecondary,
          uncheckedThumbColor: theme.textSecondary,
        }}>
        {value && (
          <ComposeSwitch.ThumbContent>
            <Icon source={require('@/assets/icons/check.xml')} size={ComposeSwitch.DefaultIconSize} />
          </ComposeSwitch.ThumbContent>
        )}
      </ComposeSwitch>
    </Host>
  );
}
