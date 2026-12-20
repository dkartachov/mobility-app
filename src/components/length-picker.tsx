import { StyleSheet, View } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { DAILY_MINUTES } from '@/lib/workout';

import { PressableScale } from './pressable-scale';
import { ThemedText } from './themed-text';

type LengthPickerProps = {
  minutes: number;
  onChange: (minutes: number) => void;
};

/** A compact row of workout lengths, one always picked, for starting a routine in place. */
export function LengthPicker({ minutes, onChange }: LengthPickerProps) {
  const theme = useTheme();

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Workout length"
      style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
      {DAILY_MINUTES.map((value) => {
        const selected = value === minutes;
        return (
          <PressableScale
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={`${value} minutes`}
            onPress={() => {
              if (selected) return;
              haptic.select();
              onChange(value);
            }}
            style={[styles.option, selected && { backgroundColor: theme.backgroundElement, boxShadow: '0 1px 4px rgba(0, 0, 0, 0.12)' }]}>
            <ThemedText type="smallBold" themeColor={selected ? 'text' : 'textSecondary'}>
              {value} min
            </ThemedText>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: Spacing.half + 1,
    borderRadius: Radius.full,
  },
  option: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.two,
    borderRadius: Radius.full,
  },
});
