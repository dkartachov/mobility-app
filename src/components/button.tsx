import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Radius, Spacing, StudioRadius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useExperimentalUi } from '@/lib/ui-style-preference';

import { PressableScale } from './pressable-scale';
import { ThemedText } from './themed-text';

type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'destructive';
  disabled?: boolean;
  loading?: boolean;
};

export function Button({ title, onPress, variant = 'primary', disabled, loading }: ButtonProps) {
  const theme = useTheme();
  const studio = useExperimentalUi();
  const isPrimary = variant === 'primary';
  const isSecondary = variant === 'secondary';
  const textColor = isPrimary ? 'onTint' : variant === 'destructive' ? 'danger' : studio ? 'text' : 'tint';

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.button,
        studio && styles.studioButton,
        { backgroundColor: isPrimary ? theme.tint : studio ? theme.backgroundElement : theme.tintSoft },
        !studio && isPrimary && { boxShadow: `0 6px 16px ${theme.tint}40` },
        studio && isSecondary && { borderColor: theme.border },
        studio && isSecondary && styles.outlined,
        variant === 'destructive' && { backgroundColor: theme.backgroundElement, borderColor: theme.danger },
        variant === 'destructive' && styles.outlined,
        disabled && { backgroundColor: theme.backgroundSelected, boxShadow: 'none', borderColor: 'transparent' },
      ]}>
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator color={theme[textColor]} />
        ) : (
          <ThemedText
            type="smallBold"
            themeColor={disabled ? 'textSecondary' : textColor}
            style={[styles.label, studio && styles.studioLabel]}>
            {title}
          </ThemedText>
        )}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: Radius.full,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  studioButton: {
    borderRadius: StudioRadius.medium,
    borderCurve: 'continuous',
  },
  outlined: {
    borderWidth: 1,
  },
  content: {
    minHeight: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 16,
    letterSpacing: 0.2,
    // Full width rather than sized to the text: Android can measure bold, letter-spaced text a few
    // pixels short, which wraps the last word onto a line the button has no room for.
    alignSelf: 'stretch',
    textAlign: 'center',
  },
  studioLabel: {
    fontSize: 15,
  },
});
