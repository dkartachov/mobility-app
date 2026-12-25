/**
 * Colors used in the app, defined for light and dark mode in both the classic palette and the
 * experimental Studio UI palette (Warm Studio light / Nocturnal Calm dark).
 */

import { Platform, StyleSheet } from 'react-native';

export const Colors = {
  light: {
    text: '#0B1A19',
    textSecondary: '#5B6B69',
    background: '#F5F8F7',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E3EEEC',
    border: '#DCE6E4',
    /** Fainter than `border`, for outlining cards rather than dividing things. */
    borderSubtle: '#E8EFEE',
    tint: '#0F8F82',
    tintSoft: '#D5F0EC',
    onTint: '#FFFFFF',
    trained: '#C97A12',
    danger: '#C62828',
  },
  dark: {
    text: '#F2F7F6',
    textSecondary: '#9EB8B4',
    background: '#0A1E1D',
    // A step lighter than the background, so cards stand out from it as well as by their outline.
    backgroundElement: '#153330',
    backgroundSelected: '#1E413C',
    border: '#254743',
    borderSubtle: '#1E3B38',
    tint: '#2CC5B4',
    tintSoft: '#0F423C',
    onTint: '#00201D',
    trained: '#F2A33A',
    danger: '#EF5350',
  },
} as const;

export const StudioColors = {
  light: {
    text: '#191917',
    textSecondary: '#66625A',
    background: '#F4F1EA',
    backgroundElement: '#EBE6DC',
    backgroundSelected: '#DFD9CC',
    border: '#D6CFC2',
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
 * Nunito for the classic UI; Spectral + IBM Plex Mono for the experimental Studio UI.
 * Loaded at runtime in the root layout (so they ship by OTA update).
 */
export const Fonts = {
  display: 'Nunito',
  studioDisplay: 'Spectral',
  mono: 'IBMPlexMono',
} as const;

export const DISPLAY_FONT_FACES = [
  {
    fontFamily: Fonts.display,
    fontDefinitions: [
      { path: require('@/assets/fonts/Nunito_700Bold.ttf'), weight: 700 },
      { path: require('@/assets/fonts/Nunito_800ExtraBold.ttf'), weight: 800 },
    ],
  },
  {
    fontFamily: Fonts.studioDisplay,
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
  small: 8,
  medium: 12,
  large: 20,
  xl: 28,
  full: 999,
} as const;

export const StudioRadius = {
  small: 6,
  medium: 10,
  large: 14,
  xl: 18,
  full: 999,
} as const;

/**
 * Card elevation. Classic light mode lifts cards with a soft shadow; Studio mode uses crisp
 * architectural hairlines in both light and dark mode.
 */
export const Elevation = {
  light: {
    boxShadow: '0 1px 2px rgba(11, 26, 25, 0.04), 0 6px 20px rgba(11, 26, 25, 0.06)',
  },
  dark: {
    borderWidth: 1,
    borderColor: Colors.dark.borderSubtle,
  },
} as const;

export const StudioElevation = {
  light: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: StudioColors.light.border,
  },
  dark: {
    borderWidth: 1,
    borderColor: StudioColors.dark.borderSubtle,
  },
} as const;
