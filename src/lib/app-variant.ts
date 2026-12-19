import * as Application from 'expo-application';

/**
 * Whether this is the development build, by the installed app's ID. Unlike `__DEV__`, this stays
 * true when the development build runs an EAS update, which is always a production bundle.
 */
export const IS_DEV_VARIANT = Application.applicationId === 'com.hogos.plie.dev';

/**
 * Whether the Developer screen (Settings, Developer tools) and its switches are available: in the development
 * build, whether its code comes from the dev server or an EAS update, and in anything running from
 * the dev server.
 */
export const DEV_TOOLS_ENABLED = __DEV__ || IS_DEV_VARIANT;
