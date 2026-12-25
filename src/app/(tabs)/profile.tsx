import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { MilestoneBadges } from '@/components/milestone-badges';
import { MilestoneRing } from '@/components/milestone-ring';
import { PressableScale } from '@/components/pressable-scale';
import { Screen } from '@/components/screen';
import { SectionHeader } from '@/components/section-header';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { SEX_LABELS, useProfile } from '@/db/profile';
import { useStats } from '@/db/sessions';
import { useTheme } from '@/hooks/use-theme';
import { ageFromDateKey, formatDateKey, formatDuration } from '@/lib/dates';
import { useExperimentalUi } from '@/lib/ui-style-preference';

const AVATAR_SIZE = 96;
/** The milestone ring sits this far outside the avatar. */
const RING_GAP = Spacing.one + Spacing.half;
const RING_THICKNESS = 3;
/** Lets the tab finish appearing before the ring fills. */
const ANIMATION_DELAY_MS = 200;

export default function ProfileScreen() {
  const theme = useTheme();
  const studio = useExperimentalUi();
  const profile = useProfile();
  const stats = useStats();

  // Native tabs all mount when the app loads, so the ring waits for this tab to be opened to fill.
  const [opened, setOpened] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setOpened(true);
    }, [])
  );

  if (!profile) return null;

  const fullName = `${profile.firstName} ${profile.lastName}`.trim();
  const initials = `${profile.firstName.charAt(0)}${profile.lastName.charAt(0)}`.toUpperCase();
  const details = [
    profile.dateOfBirth && `${ageFromDateKey(profile.dateOfBirth)} years old`,
    profile.sex && SEX_LABELS[profile.sex],
  ].filter(Boolean);

  const profileInner = (
    <>
      <MilestoneRing
        totalSeconds={stats?.totalSeconds ?? 0}
        size={AVATAR_SIZE + (RING_GAP + RING_THICKNESS) * 2}
        thickness={RING_THICKNESS}
        play={opened && stats !== undefined}
        delayMs={ANIMATION_DELAY_MS}>
        <Avatar photoFile={profile.photoFile} initials={initials} size={AVATAR_SIZE} />
      </MilestoneRing>
      <View style={[styles.profileText, studio && styles.studioProfileText]}>
        <ThemedText type="subtitle">{fullName || 'Your name'}</ThemedText>
        {details.length > 0 && <ThemedText themeColor="textSecondary">{details.join(' · ')}</ThemedText>}
        {stats?.firstSessionDate && (
          <ThemedText type={studio ? 'mono' : 'small'} themeColor="textSecondary">
            {studio ? `Since ${formatDateKey(stats.firstSessionDate)}` : `Training since ${formatDateKey(stats.firstSessionDate)}`}
          </ThemedText>
        )}
      </View>

      <View style={styles.editButton}>
        <Button title="Edit profile" variant="secondary" onPress={() => router.navigate('/edit-profile')} />
      </View>
    </>
  );

  const statsInner = stats && (
    <>
      <Stat value={formatDuration(stats.totalSeconds)} label={studio ? 'Time' : 'Mobility time'} studio={studio} />
      <View style={[styles.divider, { backgroundColor: theme.border }]} />
      <Stat value={String(stats.sessionCount)} label={stats.sessionCount === 1 ? 'Session' : 'Sessions'} studio={studio} />
      <View style={[styles.divider, { backgroundColor: theme.border }]} />
      <Stat
        value={String(stats.trainedDayCount)}
        label={
          studio
            ? stats.trainedDayCount === 1
              ? 'Day'
              : 'Days'
            : stats.trainedDayCount === 1
              ? 'Day trained'
              : 'Days trained'
        }
        studio={studio}
      />
    </>
  );

  return (
    <Screen
      title="Profile"
      headerAction={
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Settings"
          hitSlop={Spacing.two}
          onPress={() => router.navigate('/settings')}
          style={[
            styles.settingsButton,
            studio && styles.studioSettingsButton,
            { backgroundColor: theme.backgroundElement, borderColor: theme.border },
          ]}>
          <Icon
            name={{ ios: 'gearshape.fill', android: 'settings' }}
            size={studio ? 20 : 22}
            color={studio ? 'text' : 'textSecondary'}
          />
        </PressableScale>
      }>
      {studio ? (
        <View style={styles.profileHeader}>{profileInner}</View>
      ) : (
        <Card style={styles.profileCard}>{profileInner}</Card>
      )}

      {stats &&
        (studio ? (
          <View style={[styles.statsStrip, { borderTopColor: theme.border, borderBottomColor: theme.border }]}>
            {statsInner}
          </View>
        ) : (
          <Card style={styles.statsCard}>{statsInner}</Card>
        ))}

      {stats && (
        <View style={styles.milestones}>
          <SectionHeader title="Milestones" action={{ label: 'See all', href: '/mobility-time' }} />
          <MilestoneBadges totalSeconds={stats.totalSeconds} />
        </View>
      )}
    </Screen>
  );
}

function Stat({ value, label, studio }: { value: string; label: string; studio: boolean }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={[styles.stat, studio && styles.studioStat]}>
      <ThemedText type="subtitle" numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </ThemedText>
      <ThemedText type={studio ? 'eyebrow' : 'small'} themeColor="textSecondary" numberOfLines={1} adjustsFontSizeToFit>
        {label}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  profileCard: {
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.four,
  },
  profileHeader: {
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.two,
  },
  profileText: {
    alignItems: 'center',
    gap: Spacing.half,
  },
  studioProfileText: {
    gap: Spacing.one,
  },
  editButton: {
    alignSelf: 'stretch',
  },
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.half,
  },
  studioStat: {
    gap: Spacing.one,
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
  },
  milestones: {
    gap: Spacing.three,
  },
  settingsButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  studioSettingsButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
