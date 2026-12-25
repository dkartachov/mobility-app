import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Elevation, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import type { Clip3D } from '@/lib/rig3d';
import { useColorScheme } from '@/lib/theme-preference';

import { ExerciseFigure3D } from './exercise-figure-3d';
import { PressableScale } from './pressable-scale';
import { ThemedText } from './themed-text';

type StartTileProps = {
  title: string;
  subtitle: string;
  onPress: () => void;
  /** Short label above the title, e.g. "5–15 min". */
  tag?: string;
  /** Custom 3D isometric figure clip displayed on the tile's studio stage. */
  clip?: Clip3D;
  style?: StyleProp<ViewStyle>;
  /** Workout lengths shown as quick-start buttons at the bottom of the tile. */
  minutes?: readonly number[];
  onStart?: (minutes: number) => void;
};

/** Featured routine card on the Start tab, anchored by Plie's isometric 3D figure. */
export function StartTile({ title, subtitle, onPress, tag, clip, style, minutes, onStart }: StartTileProps) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const lengths = onStart ? (minutes ?? []) : [];

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}`}
      // The length buttons sit inside this tile, so screen readers reach them as its actions instead.
      accessibilityActions={lengths.map((value) => ({ name: String(value), label: `Start ${value} minutes` }))}
      onAccessibilityAction={(event) => onStart?.(Number(event.nativeEvent.actionName))}
      onPress={onPress}
      style={[
        styles.tile,
        { backgroundColor: theme.backgroundElement },
        Elevation[scheme],
        style,
      ]}>
      {clip && (
        <View style={[styles.stage, { borderBottomColor: theme.border }]}>
          <ExerciseFigure3D clip={clip} still />
        </View>
      )}
      <View style={styles.body}>
        <View style={styles.headerRow}>
          <View style={styles.text}>
            {tag && (
              <ThemedText type="eyebrow" themeColor="tint">
                {tag}
              </ThemedText>
            )}
            <ThemedText type="title">{title}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {subtitle}
            </ThemedText>
          </View>
          {lengths.length === 0 && (
            <View style={[styles.go, { backgroundColor: theme.background, borderColor: theme.border }]}>
              <SymbolView
                name={{ ios: 'arrow.right', android: 'arrow_forward' }}
                size={18}
                tintColor={theme.text}
              />
            </View>
          )}
        </View>

        {lengths.length > 0 && (
          <View style={styles.lengths}>
            {lengths.map((value, idx) => {
              const isDefault = idx === Math.floor(lengths.length / 2);
              return (
                <Pressable
                  key={value}
                  importantForAccessibility="no"
                  onPress={() => {
                    haptic.select();
                    onStart?.(value);
                  }}
                  style={({ pressed }) => [
                    styles.length,
                    isDefault
                      ? { backgroundColor: theme.tint, borderColor: theme.tint }
                      : { backgroundColor: theme.background, borderColor: theme.border },
                    pressed && styles.pressed,
                  ]}>
                  <ThemedText type="mono" themeColor={isDefault ? 'onTint' : 'text'}>
                    {value} min
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  tile: {
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  stage: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  body: {
    padding: Spacing.threeAndHalf,
    gap: Spacing.three,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.three,
  },
  text: {
    flex: 1,
    gap: Spacing.one,
  },
  go: {
    width: 40,
    height: 40,
    borderRadius: Radius.medium,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lengths: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  length: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.twoAndHalf,
    borderRadius: Radius.small,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  pressed: {
    opacity: 0.65,
  },
});
