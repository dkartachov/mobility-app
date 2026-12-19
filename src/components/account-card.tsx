import { reloadAppAsync } from 'expo';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import { showDialog } from '@/components/dialog';
import { SettingsGroup, SettingsRow } from '@/components/settings-list';
import { useAuthState } from '@/lib/auth';
import { deleteAccount, signOutAndErase } from '@/lib/backup';

/**
 * The signed-in account on the Account & backup screen: who is signed in, signing out and deleting
 * the account. Render it only in builds with backups.
 */
export function AccountCard() {
  const db = useSQLiteContext();
  const { email } = useAuthState();
  const [signingOut, setSigningOut] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  const signOut = async () => {
    setSigningOut(true);
    try {
      await signOutAndErase(db);
      await reloadAppAsync('Signed out');
    } catch (error) {
      setSigningOut(false);
      showDialog({
        title: "Couldn't sign out",
        message: `You're still signed in and nothing was removed. ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  };

  const confirmSignOut = () => {
    showDialog({
      title: 'Sign out?',
      message: 'Your data is backed up, then removed from this phone. Signing in again brings it back.',
      confirm: { label: 'Sign out', onPress: signOut },
    });
  };

  const removeAccount = async () => {
    setDeletingAccount(true);
    try {
      await deleteAccount();
      await reloadAppAsync('Account deleted');
    } catch (error) {
      setDeletingAccount(false);
      showDialog({
        title: "Couldn't delete the account",
        message: `Your data is still on this phone. Try again. ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  };

  const confirmDeleteAccount = () => {
    showDialog({
      title: 'Delete account?',
      message:
        'This deletes your sign-in account and every cloud backup, and removes your data from this phone. It cannot be undone.',
      confirm: { label: 'Delete account', onPress: removeAccount },
    });
  };

  return (
    <SettingsGroup>
      {email && <SettingsRow title={email} subtitle="Signed in" icon={{ ios: 'person.fill', android: 'person' }} />}
      <SettingsRow
        title="Sign out"
        onPress={confirmSignOut}
        loading={signingOut}
        disabled={deletingAccount}
      />
      <SettingsRow
        title="Delete account"
        tone="danger"
        onPress={confirmDeleteAccount}
        loading={deletingAccount}
        disabled={signingOut}
      />
    </SettingsGroup>
  );
}
