/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import { Colors, Elevation, StudioColors, StudioElevation } from '@/constants/theme';
import { useColorScheme } from '@/lib/theme-preference';
import { useExperimentalUi } from '@/lib/ui-style-preference';

export function useTheme() {
  const scheme = useColorScheme();
  const studio = useExperimentalUi();
  return (studio ? StudioColors : Colors)[scheme];
}

export function useElevation() {
  const scheme = useColorScheme();
  const studio = useExperimentalUi();
  return (studio ? StudioElevation : Elevation)[scheme];
}
