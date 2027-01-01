const { AndroidConfig, withAndroidColorsNight } = require('expo/config-plugins');

// expo-notifications는 색을 하나만 받는다. 같은 이름을 values-night에 더해 다크 모드에서만 바꾼다.
module.exports = function withNotificationNightColor(config, { color }) {
  return withAndroidColorsNight(config, (config) => {
    config.modResults = AndroidConfig.Colors.assignColorValue(config.modResults, {
      name: 'notification_icon_color', value: color,
    });
    return config;
  });
};
