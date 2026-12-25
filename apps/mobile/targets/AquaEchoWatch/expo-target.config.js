/** The Apple Watch app. Its Info.plist is written by plugins/with-watch-info.js. @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: 'watch',
  name: 'AquaEchoWatch',
  displayName: 'AquaEcho',
  bundleIdentifier: '.watchkitapp',
  icon: '../../assets/icon.png',
  deploymentTarget: '10.0',
  frameworks: ['HealthKit', 'WatchConnectivity', 'CoreMotion'],
  entitlements: { 'com.apple.developer.healthkit': true },
};
