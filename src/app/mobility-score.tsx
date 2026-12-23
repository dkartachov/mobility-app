import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { IconBadge } from '@/components/icon-badge';
import { PageHeader } from '@/components/page-header';
import { ScoreChangePill } from '@/components/pill';
import { PressableScale } from '@/components/pressable-scale';
import { ScoreBars } from '@/components/score-bars';
import { ScoreBreakdown } from '@/components/score-breakdown';
import { ScoreHistory } from '@/components/score-history';
import { ScoreRing } from '@/components/score-ring';
import { ScrollView } from '@/components/scroll-view';
import { SectionHeader } from '@/components/section-header';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { NO_AREA_SCORES } from '@/data/mobility-score';
import { resolveOverallChange, useMobilityScore, useTestHistory, useTestSchedule, type TestSchedule } from '@/db/mobility-tests';
import { useTheme } from '@/hooks/use-theme';
import { formatDateKey, formatShortDate } from '@/lib/dates';

/** Lets the screen finish sliding in before the score animates. */
const ANIMATION_DELAY_MS = 300;

function nextTestLabel(schedule: TestSchedule) {
  if (!schedule.lastTestDate) return 'Take your first test';
  if (schedule.isDue) return "It's test day!";
  const n = schedule.daysUntilNext;
  return `Next test in ${n} ${n === 1 ? 'day' : 'days'}`;
}

export default function MobilityScoreScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const schedule = useTestSchedule();
  const score = useMobilityScore();
  const history = useTestHistory();
  const overallChange = score ? resolveOverallChange(score) : null;

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.four }]}>
        <PageHeader
          eyebrow={schedule?.lastTestDate ? `Last tested ${formatDateKey(schedule.lastTestDate)}` : undefined}
          title="Mobility score"
          action={
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="How your score works"
              hitSlop={Spacing.two}
              onPress={() => router.navigate('/score-info')}
              style={[styles.infoButton, { backgroundColor: theme.backgroundElement }]}>
              <Icon name={{ ios: 'info.circle', android: 'info' }} size={22} color="textSecondary" />
            </PressableScale>
          }
        />

        <Card style={styles.hero}>
          <View style={styles.ring}>
            <ScoreRing
              score={score?.overall ?? null}
              label="Overall"
              size={180}
              thickness={14}
              delayMs={ANIMATION_DELAY_MS}
            />
            {score === null && (
              <ThemedText type="small" themeColor="textSecondary">
                Take a flexibility test to get your score.
              </ThemedText>
            )}
            {overallChange !== null && (
              <ScoreChangePill
                change={overallChange.change}
                suffix={overallChange.fromFirst ? ` since ${formatShortDate(overallChange.fromFirst)}` : ' since last test'}
                explainable
              />
            )}
          </View>
          <View style={[styles.divider, { backgroundColor: theme.border }]} />
          <ScoreBars
            scores={score?.areas ?? NO_AREA_SCORES}
            changes={score?.changes?.areas}
            delayMs={ANIMATION_DELAY_MS}
            barHeight={140}
          />
        </Card>

        {schedule && (
          <Card style={styles.testCard}>
            <IconBadge
              name={{ ios: 'calendar', android: 'calendar_month' }}
              color={schedule.isDue ? 'onTint' : 'tint'}
              background={schedule.isDue ? 'tint' : 'tintSoft'}
            />
            <ThemedText type="smallBold" style={styles.testLabel} themeColor={schedule.isDue ? 'tint' : 'text'}>
              {nextTestLabel(schedule)}
            </ThemedText>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={schedule.lastTestDate ? 'Retake test' : 'Take first test'}
              onPress={() => router.navigate('/mobility-test')}
              pressedScale={0.94}
              style={[styles.retake, { backgroundColor: theme.tint }]}>
              <Icon name={{ ios: 'arrow.counterclockwise', android: 'restart_alt' }} size={18} color="onTint" />
              <ThemedText type="smallBold" themeColor="onTint">
                {schedule.lastTestDate ? 'Retake' : 'Start'}
              </ThemedText>
            </PressableScale>
          </Card>
        )}

        {score && (
          <View style={styles.breakdown}>
            <SectionHeader title="Breakdown" />
            <ScoreBreakdown score={score} />
          </View>
        )}

        {/* Only once there's a test to look back on besides the one above. */}
        {history && history.length > 1 && (
          <View style={styles.breakdown}>
            <SectionHeader title="History" />
            <ScoreHistory tests={history} />
          </View>
        )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.screen,
    paddingVertical: Spacing.three,
    gap: Spacing.three,
  },
  hero: {
    gap: Spacing.three,
    paddingVertical: Spacing.four,
  },
  ring: {
    alignItems: 'center',
    gap: Spacing.three,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  breakdown: {
    gap: Spacing.three,
  },
  testCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  testLabel: {
    flex: 1,
  },
  infoButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retake: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + Spacing.half,
    paddingHorizontal: Spacing.three,
    height: 40,
    borderRadius: Radius.full,
  },
});
