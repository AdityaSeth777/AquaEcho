const { withDangerousMod } = require('expo/config-plugins');
const { mkdir, writeFile } = require('node:fs/promises');
const { join } = require('node:path');

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const text = (key, value) => `  <key>${key}</key>\n  <string>${escape(value)}</string>\n`;

/** Writes the watch app's Info.plist, so its version, permissions and API address always match the phone app's. */
module.exports = (config, { apiUrl }) =>
  withDangerousMod(config, ['ios', async (c) => {
    const { NSMotionUsageDescription, NSHealthUpdateUsageDescription, NSHealthShareUsageDescription } = c.ios.infoPlist;
    const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
${text('CFBundleShortVersionString', c.version)}${text('CFBundleVersion', c.ios.buildNumber ?? '1')}${text('AquaEchoAPI', apiUrl)}${text('NSMotionUsageDescription', NSMotionUsageDescription)}${text('NSHealthUpdateUsageDescription', NSHealthUpdateUsageDescription)}${text('NSHealthShareUsageDescription', NSHealthShareUsageDescription)}  <key>NSAppTransportSecurity</key>
  <dict><key>NSAllowsLocalNetworking</key><true/></dict>
  <key>WKApplication</key>
  <true/>
  <key>WKBackgroundModes</key>
  <array><string>workout-processing</string></array>
</dict>
</plist>
`;
    const dir = join(c.modRequest.projectRoot, 'targets/AquaEchoWatch');
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'Info.plist'), plist);
    return c;
  }]);
