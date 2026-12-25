/**
 * Colors used in the app, defined for light and dark mode.
 * Light mode uses a warm linen studio palette with deep cypress (`tint`) and terracotta (`trained`).
 * Dark mode uses warm matte obsidian with muted sage (`tint`) and burnished amber (`trained`).
 */

import { Platform, StyleSheet } from 'react-native';

export const Colors = {
  light: {
    text: '#191917',
    textSecondary: '#66625A',
    background: '#F4F1EA',
    backgroundElement: '#EBE6DC',
    backgroundSelected: '#DFD9CC',
    border: '#D6CFC2',
    /** Fainter than `border`, for outlining cards rather than dividing things. */
    borderSubtle: '#E2DCD0',
    tint: '#1E4D45',
    tintSoft: '#DDE7E3',
    onTint: '#F4F1EA',
    trained: '#B85D3B',
    danger: '#B33A2E',
  },
  dark: {
    text: '#EDEAE2',
    textSecondary: '#9A958B',
    background: '#141311',
    // A step lighter than the background, so surfaces separate quietly without neon outlines.
    backgroundElement: '#1D1B18',
    backgroundSelected: '#2A2723',
    border: '#322E29',
    borderSubtle: '#282520',
    tint: '#73A396',
    tintSoft: '#202C28',
    onTint: '#141311',
    trained: '#D99B43',
    danger: '#E06C61',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/**
 * Spectral for editorial titles and hero numbers, IBM Plex Mono for timers and technical labels;
 * body text stays in the system font. Loaded at runtime in the root layout (so it ships by OTA update).
 */
export const Fonts = {
  display: 'Spectral',
  mono: 'IBMPlexMono',
} as const;

export const DISPLAY_FONT_FACES = [
  {
    fontFamily: Fonts.display,
    fontDefinitions: [
      { path: require('@/assets/fonts/Spectral-Medium.ttf'), weight: 500 },
      { path: require('@/assets/fonts/Spectral-SemiBold.ttf'), weight: 600 },
      { path: require('@/assets/fonts/Spectral-Bold.ttf'), weight: 700 },
    ],
  },
  {
    fontFamily: Fonts.mono,
    fontDefinitions: [
      { path: require('@/assets/fonts/IBMPlexMono-Medium.ttf'), weight: 500 },
      { path: require('@/assets/fonts/IBMPlexMono-SemiBold.ttf'), weight: 600 },
    ],
  },
];

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  twoAndHalf: 12,
  three: 16,
  threeAndHalf: 20,
  four: 24,
  five: 32,
  six: 64,
  /** Side padding of every screen, so content doesn't shift sideways between them. */
  screen: 20,
} as const;

/** Native tabs draw over screen content, so scrollable screens pad their bottom by this much. */
export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;

export const Radius = {
  small: 6,
  medium: 10,
  large: 14,
  xl: 18,
  full: 999,
} as const;

/**
 * Surface framing. Uses crisp architectural hairlines in both light and dark mode rather than
 * soft drop shadows, so surfaces sit quietly on the canvas like printed studio cards.
 */
export const Elevation = {
  light: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.light.border,
  },
  dark: {
    borderWidth: 1,
    borderColor: Colors.dark.borderSubtle,
  },
} as const;
