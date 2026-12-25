const { AndroidConfig, withStringsXml } = require('expo/config-plugins');
const withWatchInfo = require('./plugins/with-watch-info');

/** Android's Health Connect opens this address to explain why AquaEcho asks for access. */
const withPrivacyUrl = (config, url) => withStringsXml(config, (c) => {
  c.modResults = AndroidConfig.Strings.setStringItem([{ $: { name: 'aquaecho_privacy_url', translatable: 'false' }, _: url }], c.modResults);
  return c;
});

/** Fixed settings are in app.json. This adds the ones that come from .env.local. */
module.exports = ({ config }) => {
  const google = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  const plugins = [...config.plugins, '@bacons/apple-targets'];
  if (google) plugins.push(['@react-native-google-signin/google-signin', { iosUrlScheme: google.split('.').reverse().join('.') }]);
  const site = process.env.EXPO_PUBLIC_SITE_URL;
  const next = withWatchInfo({ ...config, ios: { ...config.ios, appleTeamId: process.env.APPLE_TEAM_ID }, plugins }, { apiUrl: process.env.EXPO_PUBLIC_API_URL ?? '' });
  return site ? withPrivacyUrl(next, `${site}/privacy/`) : next;
};
