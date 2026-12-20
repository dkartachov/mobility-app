import { StyleSheet, View } from 'react-native';
import { interpolateColor } from 'react-native-reanimated';

import { Radius, Spacing } from '@/constants/theme';
import { SCORE_COLOR_STOPS, SCORE_COLORS } from '@/data/mobility-score';
import { useTheme } from '@/hooks/use-theme';

import { Icon } from './icon';
import { PressableScale } from './pressable-scale';
import { ThemedText } from './themed-text';

const COLORS = [...SCORE_COLORS];

type AreaScoreRowProps = {
  label: string;
  /** 0–100, or `null` for no result yet. */
  score: number | null;
  /** A short tag after the label, e.g. "Focus" or "Weakest". */
  tag?: string;
  /** Without it the row isn't a button and has no chevron. */
  onPress?: () => void;
};

/** A label, a bar the score's color filled to the score, and the number, for a list of scores. */
export function AreaScoreRow({ label, score, tag, onPress }: AreaScoreRowProps) {
  const theme = useTheme();
  const value = score === null ? null : Math.round(score);
  const content = (
    <>
      <View style={styles.label}>
        <ThemedText type="smallBold" numberOfLines={1} style={styles.labelText}>
          {label}
        </ThemedText>
        {tag && (
          <View style={[styles.tag, { backgroundColor: theme.tintSoft }]}>
            <ThemedText type="eyebrow" themeColor="tint" style={styles.tagText}>
              {tag}
            </ThemedText>
          </View>
        )}
      </View>
      <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
        {value !== null && (
          <View
            style={[
              styles.fill,
              { width: `${Math.max(value, 2)}%`, backgroundColor: interpolateColor(value / 100, SCORE_COLOR_STOPS, COLORS) },
            ]}
          />
        )}
      </View>
      <ThemedText type="smallBold" style={styles.value}>
        {value ?? '–'}
      </ThemedText>
      {onPress && <Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} color="textSecondary" size={14} />}
    </>
  );
  const accessibilityLabel = `${label}${tag ? `, ${tag}` : ''}, ${value === null ? 'no result' : value}`;

  return onPress ? (
    <PressableScale accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={styles.row}>
      {content}
    </PressableScale>
  ) : (
    <View accessible accessibilityLabel={accessibilityLabel} style={styles.row}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoAndHalf,
    minHeight: 40,
  },
  label: {
    width: 128,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + Spacing.half,
  },
  labelText: {
    flexShrink: 1,
  },
  tag: {
    paddingHorizontal: Spacing.one + Spacing.half,
    paddingVertical: 1,
    borderRadius: Radius.full,
  },
  tagText: {
    fontSize: 11,
    lineHeight: 14,
  },
  track: {
    flex: 1,
    height: 8,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: Radius.full,
  },
  value: {
    width: 28,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
});
