const { AndroidConfig, withGradleProperties } = require('expo/config-plugins');

module.exports = function withAndroidGradleMemory(config) {
  return withGradleProperties(config, (config) => {
    // 기본 메타스페이스 512MB에서는 현재 의존성 조합의 R8 최적화가 실패한다.
    config.modResults = AndroidConfig.BuildProperties.updateAndroidBuildProperty(
      config.modResults,
      'org.gradle.jvmargs',
      '-Xmx4096m -XX:MaxMetaspaceSize=1024m',
    );
    return config;
  });
};
