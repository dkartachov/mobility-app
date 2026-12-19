import { StyleSheet, View } from 'react-native';
import { css } from 'react-native-reanimated';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';

import { Icon } from './icon';
import { PressableScale } from './pressable-scale';
import { ThemedText } from './themed-text';

type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** One of several that can be selected together, rather than one of a group of options. */
  multiSelect?: boolean;
};

export function Chip({ label, selected, onPress, multiSelect }: ChipProps) {
  const theme = useTheme();

  return (
    <PressableScale
      accessibilityRole={multiSelect ? 'checkbox' : 'radio'}
      accessibilityState={multiSelect ? { checked: selected } : { selected }}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={[
        styles.chip,
        cssStyles.fade,
        {
          backgroundColor: selected ? theme.tintSoft : 'transparent',
          borderColor: selected ? theme.tintSoft : theme.border,
        },
      ]}>
      <View style={styles.row}>
        {selected && multiSelect && <Icon name={{ ios: 'checkmark', android: 'check' }} size={18} color="tint" />}
        <ThemedText type="smallBold" themeColor={selected ? 'tint' : 'textSecondary'}>
          {label}
        </ThemedText>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  chip: {
    borderRadius: Radius.full,
    borderWidth: 1,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + Spacing.half,
  },
});

/** Reanimated CSS transitions, which React Native's `StyleSheet.create` doesn't type. */
const cssStyles = css.create({
  // Fades between selected and not, instead of snapping.
  fade: {
    transitionProperty: ['backgroundColor', 'borderColor'],
    transitionDuration: 150,
  },
});
