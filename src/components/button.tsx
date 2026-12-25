import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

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
  const isPrimary = variant === 'primary';
  const isSecondary = variant === 'secondary';
  const textColor = isPrimary ? 'onTint' : variant === 'destructive' ? 'danger' : 'text';

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.button,
        { backgroundColor: isPrimary ? theme.tint : theme.backgroundElement },
        isSecondary && { borderColor: theme.border },
        isSecondary && styles.outlined,
        variant === 'destructive' && { backgroundColor: theme.backgroundElement, borderColor: theme.danger },
        variant === 'destructive' && styles.outlined,
        disabled && { backgroundColor: theme.backgroundSelected, borderColor: 'transparent' },
      ]}>
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator color={theme[textColor]} />
        ) : (
          <ThemedText type="smallBold" themeColor={disabled ? 'textSecondary' : textColor} style={styles.label}>
            {title}
          </ThemedText>
        )}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: Radius.medium,
    borderCurve: 'continuous',
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.four,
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
    fontSize: 15,
    letterSpacing: 0.2,
    // Full width rather than sized to the text: Android can measure bold, letter-spaced text a few
    // pixels short, which wraps the last word onto a line the button has no room for.
    alignSelf: 'stretch',
    textAlign: 'center',
  },
});
