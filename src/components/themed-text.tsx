import { StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useExperimentalUi } from '@/lib/ui-style-preference';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'subtitle' | 'small' | 'smallBold' | 'stat' | 'eyebrow' | 'mono';
  themeColor?: ThemeColor;
};

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  const studio = useExperimentalUi();

  return <Text style={[{ color: theme[themeColor ?? 'text'] }, (studio ? studioStyles : classicStyles)[type], style]} {...rest} />;
}

const classicStyles = StyleSheet.create({
  small: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 500,
  },
  smallBold: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 700,
  },
  default: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: 500,
  },
  title: {
    fontFamily: Fonts.display,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: 800,
    letterSpacing: -0.6,
  },
  subtitle: {
    fontFamily: Fonts.display,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: 700,
    letterSpacing: -0.2,
  },
  stat: {
    fontFamily: Fonts.display,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: 800,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  eyebrow: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: 700,
    letterSpacing: 0.1,
  },
  mono: {
    fontFamily: Fonts.mono,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: 500,
    letterSpacing: 0.2,
    fontVariant: ['tabular-nums'],
  },
});

const studioStyles = StyleSheet.create({
  small: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 400,
  },
  smallBold: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 600,
  },
  default: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: 400,
  },
  title: {
    fontFamily: Fonts.studioDisplay,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: 600,
    letterSpacing: -0.6,
  },
  subtitle: {
    fontFamily: Fonts.studioDisplay,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: 600,
    letterSpacing: -0.3,
  },
  stat: {
    fontFamily: Fonts.studioDisplay,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: 600,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  /** Small uppercase tracked monospace label above a title or group. */
  eyebrow: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    lineHeight: 16,
    fontWeight: 600,
    letterSpacing: 1.0,
    textTransform: 'uppercase',
  },
  /** Tabular monospace for timers, counters, and test measurements. */
  mono: {
    fontFamily: Fonts.mono,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: 500,
    letterSpacing: 0.2,
    fontVariant: ['tabular-nums'],
  },
});
