import { StyleSheet, type ViewProps } from 'react-native';

import { Radius, Spacing, StudioRadius } from '@/constants/theme';
import { useElevation } from '@/hooks/use-theme';
import { useExperimentalUi } from '@/lib/ui-style-preference';

import { ThemedView } from './themed-view';

export function Card({ style, ...props }: ViewProps) {
  const elevation = useElevation();
  const studio = useExperimentalUi();
  return (
    <ThemedView
      type="backgroundElement"
      style={[styles.card, studio && styles.studioCard, elevation, style]}
      {...props}
    />
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.large,
    borderCurve: 'continuous',
    padding: Spacing.three,
    gap: Spacing.two,
  },
  studioCard: {
    borderRadius: StudioRadius.large,
  },
});
