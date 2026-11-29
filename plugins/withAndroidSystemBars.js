const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { withAppBuildGradle } = require('expo/config-plugins');

module.exports = function withAndroidSystemBars(config) {
  return withAppBuildGradle(config, (config) => {
    const script = readFileSync(join(__dirname, 'androidSystemBars.gradle'), 'utf8');
    const block = `// @generated begin motomap-system-bars\n${script.trimEnd()}\n// @generated end motomap-system-bars\n`;
    const existing = /^\/\/ @generated begin motomap-system-bars\n[\s\S]*?^\/\/ @generated end motomap-system-bars\n/m;
    const contents = config.modResults.contents;
    config.modResults.contents = existing.test(contents)
      ? contents.replace(existing, () => block)
      : `${block}\n${contents}`;
    return config;
  });
};
