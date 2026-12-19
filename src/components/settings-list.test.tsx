import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { SettingsGroup, SettingsRow } from './settings-list';

const icon = { ios: 'person.fill', android: 'person' } as const;

/** Where each line between rows starts, from the card's left edge. */
function dividerInsets() {
  return screen.getAllByTestId('settings-divider').map((divider) => StyleSheet.flatten(divider.props.style).marginLeft);
}

describe('settings group', () => {
  it('starts each line where the text of the row under it starts', async () => {
    // As on Account & backup: an icon row, then rows without icons.
    await render(
      <SettingsGroup>
        <SettingsRow title="Signed in" icon={icon} />
        <SettingsRow title="Sign out" />
        <SettingsRow title="Delete account" />
        <SettingsRow title="Back up now" icon={icon} />
      </SettingsGroup>
    );

    const [aboveSignOut, aboveDelete, aboveBackUp] = dividerInsets();
    expect(aboveSignOut).toBe(aboveDelete);
    expect(aboveBackUp).toBeGreaterThan(aboveSignOut);
  });

  it("doesn't count rows left out", async () => {
    await render(
      <SettingsGroup>
        {false && <SettingsRow title="Hidden" />}
        <SettingsRow title="Only" />
      </SettingsGroup>
    );

    expect(screen.queryAllByTestId('settings-divider')).toHaveLength(0);
  });
});
