const { withFinalizedMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

// Sentry와 PostHog 플러그인이 같은 JS 묶음 단계를 감싼다. PostHog는 자기 스크립트와 RN 스크립트를 공백으로 이어 인자
// 하나로 넘기는데, Sentry 8은 그 인자를 파일 경로 하나로 실행해 "No such file or directory"로 빌드가 실패한다.
// 두 경로를 따로 넘긴다. PostHog 스크립트는 인자 없이 불려도 RN 스크립트를 스스로 찾는다.
// 생성된 줄: "`PostHog 경로` "`RN 경로`"" — 따옴표가 엇갈려 한 단어가 된다.
const JOINED = /(posthog-xcode\.sh'\)\\"`) \\"(`(?:(?!\\n).)*?react-native-xcode\.sh'\\"`)\\"\\"/g;
const SEPARATED = /posthog-xcode\.sh'\)\\"`\\" \\"`/;

function separateScripts(project) {
  if (!project.includes('sentry-xcode.sh') || !project.includes('posthog-xcode.sh')) return project;
  if (SEPARATED.test(project)) return project;
  // 형식이 바뀐 것을 모르고 지나가면 JS 없는 앱이 만들어질 수 있다.
  if (project.match(JOINED)?.length !== 1) {
    throw new Error('withPostHogSentryXcode: JS 묶음 단계에서 PostHog와 RN 스크립트가 이어진 자리를 찾지 못했다');
  }
  return project.replace(JOINED, '$1\\" \\"$2\\"');
}

module.exports = function withPostHogSentryXcode(config) {
  // 두 플러그인이 모두 Xcode 프로젝트를 고친 뒤에 실행한다.
  return withFinalizedMod(config, ['ios', (config) => {
    const root = config.modRequest.platformProjectRoot;
    const name = fs.readdirSync(root).find((entry) => entry.endsWith('.xcodeproj'));
    const file = path.join(root, name, 'project.pbxproj');
    fs.writeFileSync(file, separateScripts(fs.readFileSync(file, 'utf8')));
    return config;
  }]);
};
module.exports.separateScripts = separateScripts;
