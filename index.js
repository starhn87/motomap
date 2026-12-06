import { requireOptionalNativeModule } from 'expo-modules-core';
import { AppRegistry, Platform } from 'react-native';

if (Platform.OS === 'android') {
  AppRegistry.registerComponent('MotoMapAndroidGuide', () => {
    const { createElement } = require('react');
    const { AppTypographyProvider } = require('./components/ui/AppText');
    const AndroidGuidePanel = require('./components/navigation/AndroidGuidePanel').default;
    return function AndroidGuideRoot(props) {
      return createElement(AppTypographyProvider, null, createElement(AndroidGuidePanel, props));
    };
  });
} else if (Platform.OS === 'ios') {
  AppRegistry.registerComponent('MotoMapGuidePanel', () => require('./components/navigation/IOSGuidePanel').default);
  const guide = requireOptionalNativeModule('KakaoNavi');
  void guide?.enableIOSGuidePanel?.().catch(() => {});
}

require('expo-router/entry');
