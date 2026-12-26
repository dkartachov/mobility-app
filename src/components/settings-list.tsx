import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Radius, Spacing, StudioRadius, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { useExperimentalUi } from '@/lib/ui-style-preference';

import { Card } from './card';
import { Icon } from './icon';
import { IconBadge } from './icon-badge';
import { Pill } from './pill';
import { ThemedText } from './themed-text';

type IconName = Parameters<typeof Icon>[0]['name'];

const ROW_ICON_SIZE = 28;

/** A small heading over a group of settings, with an optional line under it. */
export function SettingsSection({ title, footer, children }: { title?: string; footer?: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      {title && (
        <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header" style={styles.sectionTitle}>
          {title}
        </ThemedText>
      )}
      {children}
      {footer && (
        <ThemedText type="small" themeColor="textSecondary" style={styles.footer}>
          {footer}
        </ThemedText>
      )}
    </View>
  );
}

/** One card of settings rows, with a line between each. Children left out with `&&` don't count. */
export function SettingsGroup({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const studio = useExperimentalUi();
  const rows = Children.toArray(children);
  return (
    <Card style={styles.group}>
      {/* Clips pressed rows to the rounded corners. Not on the card itself: on iOS that would clip its shadow too. */}
      <View style={[styles.groupClip, studio && styles.studioGroupClip]}>
        {rows.map((child, index) => (
          <Fragment key={index}>
            {index > 0 && (
              <View
                testID="settings-divider"
                style={[
                  styles.divider,
                  { backgroundColor: theme.border },
                  hasIcon(child) && { marginLeft: Spacing.three + ROW_ICON_SIZE + Spacing.twoAndHalf },
                ]}
              />
            )}
            {child}
          </Fragment>
        ))}
      </View>
    </Card>
  );
}

/** Whether a row has an icon, so the line above it starts where its text does, not under the icon. */
function hasIcon(row: ReturnType<typeof Children.toArray>[number]) {
  return isValidElement<{ icon?: unknown }>(row) && Boolean(row.props.icon);
}

type SettingsRowProps = {
  title: string;
  /** Short badge next to the title, e.g. "Beta". */
  badge?: string;
  /** A line under the title, for what the setting does or its state. */
  subtitle?: string;
  icon?: IconName;
  /** The current choice, on the right, e.g. "Off". */
  value?: string;
  /** Makes the whole row a button. */
  onPress?: () => void;
  /** Shows a chevron: the row opens another screen. */
  opens?: boolean;
  /** The title's color: tint for a row that does something right away, danger for one that deletes. */
  tone?: Extract<ThemeColor, 'text' | 'tint' | 'danger'>;
  loading?: boolean;
  disabled?: boolean;
  /** A control on the right, such as a `Switch` or `SegmentedControl`. */
  accessory?: ReactNode;
  /** A control under the title, for one too wide to sit beside it. */
  below?: ReactNode;
};

/** A row in a `SettingsGroup`: an icon, a title, and a value, control or chevron on the right. */
export function SettingsRow({
  title,
  badge,
  subtitle,
  icon,
  value,
  onPress,
  opens,
  tone = 'text',
  loading,
  disabled,
  accessory,
  below,
}: SettingsRowProps) {
  const theme = useTheme();

  const content = (
    <>
      <View style={styles.rowLine}>
        {icon && <IconBadge name={icon} size={ROW_ICON_SIZE} />}
        <View style={styles.rowText}>
          <View style={styles.titleRow}>
            <ThemedText themeColor={tone}>{title}</ThemedText>
            {badge && <Pill label={badge} tone="accent" size="small" />}
          </View>
          {subtitle && (
            <ThemedText type="small" themeColor="textSecondary">
              {subtitle}
            </ThemedText>
          )}
        </View>
        {value && (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {value}
          </ThemedText>
        )}
        {accessory}
        {loading && <ActivityIndicator color={theme[tone]} />}
        {opens && <Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} size={16} color="textSecondary" />}
      </View>
      {below}
    </>
  );

  if (!onPress) {
    return (
      <View
        style={[styles.row, disabled && styles.disabled]}
        pointerEvents={disabled ? 'none' : 'auto'}
        accessibilityState={disabled ? { disabled } : undefined}>
        {content}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle, value].filter(Boolean).join(', ')}
      accessibilityState={{ disabled: disabled || loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: theme.backgroundSelected },
        disabled && styles.disabled,
      ]}>
      {content}
    </Pressable>
  );
}

type SegmentedControlProps<T extends string | number> = {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
  /** Spreads the options across the row, instead of fitting them to their labels. */
  stretch?: boolean;
};

/** A row of a few options, one picked, for a setting with two to five choices. */
export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  accessibilityLabel,
  stretch,
}: SegmentedControlProps<T>) {
  const theme = useTheme();

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={[styles.segmented, { backgroundColor: theme.backgroundSelected }]}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            hitSlop={{ top: Spacing.two, bottom: Spacing.two }}
            onPress={() => {
              if (selected) return;
              haptic.select();
              onChange(option.value);
            }}
            style={[
              styles.segment,
              stretch && styles.segmentStretch,
              selected && { backgroundColor: theme.backgroundElement, boxShadow: '0 1px 2px rgba(0, 0, 0, 0.15)' },
            ]}>
            <ThemedText type="smallBold" themeColor={selected ? 'text' : 'textSecondary'}>
              {option.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
  },
  sectionTitle: {
    paddingHorizontal: Spacing.one,
  },
  footer: {
    paddingHorizontal: Spacing.one,
  },
  group: {
    padding: 0,
    gap: 0,
  },
  groupClip: {
    borderRadius: Radius.large,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  studioGroupClip: {
    borderRadius: StudioRadius.large,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: Spacing.three,
  },
  row: {
    minHeight: 56,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.twoAndHalf,
    justifyContent: 'center',
    gap: Spacing.twoAndHalf,
  },
  rowLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoAndHalf,
  },
  rowText: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  disabled: {
    opacity: 0.45,
  },
  segmented: {
    flexDirection: 'row',
    borderRadius: Radius.full,
    padding: Spacing.half,
  },
  segment: {
    borderRadius: Radius.full,
    paddingVertical: Spacing.one + Spacing.half,
    paddingHorizontal: Spacing.twoAndHalf,
    alignItems: 'center',
  },
  segmentStretch: {
    flex: 1,
    paddingHorizontal: Spacing.one,
  },
});
