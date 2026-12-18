import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spacing } from '@/constants/theme';
import { IS_DEV_VARIANT } from '@/lib/app-variant';

const DEV_COLOR = '#E8590C';

/**
 * A "DEV" label in the development build, so it can't be mistaken for preview or production. It
 * sits just below the status bar, which Android draws over the app, in the top-right corner the
 * stack header leaves empty.
 */
export function DevVariantLabel() {
  return IS_DEV_VARIANT ? <DevLabel /> : null;
}

function DevLabel() {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="none" style={[styles.label, { top: insets.top + Spacing.one }]}>
      <Text style={styles.text}>DEVELOPMENT</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    position: 'absolute',
    right: Spacing.three,
    backgroundColor: DEV_COLOR,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  text: {
    color: 'white',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
});
