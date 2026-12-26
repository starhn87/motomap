import { APP_FONT_FAMILY } from '@/lib/typography';
import { fitTextToAndroidWidth } from '@/lib/typographySizing';
import React, { useCallback, useEffect, useState } from 'react';
import { requireOptionalNativeModule } from 'expo';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs, useFocusEffect, usePathname } from 'expo-router';
import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSequence,
  withTiming,
  Easing,
  type SharedValue,
} from 'react-native-reanimated';
import type { BottomTabBarButtonProps } from 'expo-router/js-tabs';

import Colors, { semantic } from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { useUnreadCount } from '@/hooks/useNotifications';
import SettingsButton from '@/components/navigation/SettingsButton';
import { useAppTypographyScale } from '@/components/ui/AppText';
import { NativeTabDeviceInsetsContext } from '@/components/navigation/NativeTabScreen';
import {
  ANDROID_TAB_BAR_HEIGHT, ANDROID_TAB_LIFT, ANDROID_TAB_SIDE_INSET,
  FLOATING_TAB_BAR_HEIGHT, FLOATING_TAB_LIFT, TabOcclusionContext, useJsTabOcclusion,
} from '@/components/navigation/tabOcclusion';

const androidSystemBars = Platform.OS === 'android'
  ? requireOptionalNativeModule<{ setTheme: (dark: boolean | null) => Promise<void> }>('MotoTabSystemBarsModule')
  : null;

// 누르는 동안 움츠리고(pressIn) 떼는 순간 한 번만 튕기며 복귀(pressOut).
// tabPress 는 손을 뗀 뒤에야 발생해 이 구분이 불가능하므로 tabBarButton 을 커스텀해
// pressIn/pressOut 을 직접 잡는다. 스프링 물리식은 잔진동이 여러 번 남아서,
// 오버슛 1회가 보장되는 timing 시퀀스(0.82 → 1.06 → 1, 총 210ms)로 만든다.
function useTabPressScale() {
  const scale = useSharedValue(1);
  return {
    scale,
    pressIn: () => {
      scale.value = withTiming(0.82, { duration: 90 });
    },
    pressOut: () => {
      scale.value = withSequence(
        withTiming(1.06, { duration: 110, easing: Easing.out(Easing.quad) }),
        withTiming(1, { duration: 100, easing: Easing.inOut(Easing.quad) }),
      );
    },
  };
}

type TabScale = ReturnType<typeof useTabPressScale>;

// 탭 버튼 — 시각 효과는 아이콘의 Animated.View 가 sharedValue 를 구독해 처리하고,
// 여기서는 제스처 시점만 sharedValue 에 흘려보낸다
function TabButton({ tab, props }: { tab: TabScale; props: BottomTabBarButtonProps }) {
  const { children, style, onPress, onLongPress, accessibilityState, accessibilityLabel, testID } =
    props;
  return (
    <Pressable
      style={style}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={tab.pressIn}
      onPressOut={tab.pressOut}
      accessibilityRole="button"
      accessibilityState={accessibilityState}
      accessibilityLabel={accessibilityLabel}
      testID={testID}>
      {children}
    </Pressable>
  );
}

function TabBarIcon({
  name,
  color,
  scale,
  unread,
}: {
  name: React.ComponentProps<typeof Ionicons>['name'];
  color: React.ComponentProps<typeof Ionicons>['color'];
  scale: SharedValue<number>;
  unread?: boolean;
}) {
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={animatedStyle}>
      <Ionicons size={24} name={name} color={color} />
      {unread && <View style={styles.unreadDot} pointerEvents="none" accessible={false} importantForAccessibility="no" />}
    </Animated.View>
  );
}

function LegacyTabLayout() {
  const typographyScale = useAppTypographyScale();
  const headerTitleSize = fitTextToAndroidWidth(18, undefined, typographyScale)?.fontSize ?? 18;
  const { fontScale } = useWindowDimensions();
  // Android 탭 바는 높이가 고정이라 라벨 확대는 1.2배까지만 따른다. 더 커지면 아래가 잘린다.
  const tabLabelSize = (fitTextToAndroidWidth(11, undefined, typographyScale)?.fontSize ?? 11)
    * (Platform.OS === 'android' ? Math.min(1, 1.2 / fontScale) : 1);
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const insets = useSafeAreaInsets();
  const occlusion = useJsTabOcclusion();
  const android = Platform.OS === 'android';
  const dark = colorScheme === 'dark';

  useFocusEffect(useCallback(() => {
    if (!androidSystemBars) return;
    void androidSystemBars.setTheme(dark).catch(() => {});
    return () => { void androidSystemBars.setTheme(null).catch(() => {}); };
  }, [dark]));

  const unreadCount = useUnreadCount();
  const mapTab = useTabPressScale();
  const coursesTab = useTabPressScale();
  const submitTab = useTabPressScale();
  const profileTab = useTabPressScale();

  return (
    <TabOcclusionContext.Provider value={occlusion}>
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: android ? Colors.dark.text : colors.tabIconSelected,
        tabBarInactiveTintColor: android ? Colors.dark.textSecondary : colors.tabIconDefault,
        // 레이아웃 높이를 먹지 않는 떠 있는 바. 화면 끝보다 조금 위에 둔다.
        tabBarStyle: {
          position: 'absolute',
          // 내비게이터의 기본 start/end가 물리적 left/right보다 우선한다.
          ...(android ? { start: ANDROID_TAB_SIDE_INSET, end: ANDROID_TAB_SIDE_INSET } : { left: 16, right: 16 }),
          bottom: insets.bottom + (android ? ANDROID_TAB_LIFT : FLOATING_TAB_LIFT),
          height: android ? ANDROID_TAB_BAR_HEIGHT : FLOATING_TAB_BAR_HEIGHT,
          borderRadius: 28,
          borderTopWidth: 0,
          paddingTop: android ? 2 : 4,
          ...(android ? { paddingBottom: 6 } : {}),
          backgroundColor: android && !dark ? colors.tint : colors.surfaceElevated,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.16,
          shadowRadius: 16,
          elevation: 8,
        },
        tabBarLabelStyle: {
          fontFamily: APP_FONT_FAMILY,
          marginTop: 2,
          fontSize: tabLabelSize,
          fontWeight: '600',
        },
        headerTitleAlign: 'center',
        headerShadowVisible: false,
        headerTitleStyle: {
          fontFamily: APP_FONT_FAMILY,
          fontSize: headerTitleSize,
          fontWeight: '700',
        },
        headerStyle: {
          backgroundColor: colors.background,
        },
        headerTintColor: colors.text,
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: '지도',
          headerShown: false,
          tabBarIcon: ({ color, focused }) => (
            <TabBarIcon name={android && !focused ? 'map-outline' : 'map'} color={color} scale={mapTab.scale} />
          ),
          tabBarButton: (props) => <TabButton tab={mapTab} props={props} />,
        }}
      />
      <Tabs.Screen
        name="submit"
        options={{
          title: '제보',
          tabBarIcon: ({ color, focused }) => (
            <TabBarIcon name={android && !focused ? 'add-circle-outline' : 'add-circle'} color={color} scale={submitTab.scale} />
          ),
          tabBarButton: (props) => <TabButton tab={submitTab} props={props} />,
        }}
      />
      <Tabs.Screen
        name="courses"
        options={{
          title: '활동',
          ...(!android ? {
            tabBarBadge: unreadCount > 0 ? '' : undefined,
            tabBarBadgeStyle: { backgroundColor: semantic.danger, minWidth: 7, width: 7, height: 7 },
          } : {}),
          tabBarIcon: ({ color, focused }) => (
            <TabBarIcon name={android && focused ? 'notifications' : 'notifications-outline'} color={color}
              scale={coursesTab.scale} unread={android && unreadCount > 0} />
          ),
          tabBarButton: (props) => <TabButton tab={coursesTab} props={props} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: '내 정보',
          headerRight: () => <SettingsButton />,
          tabBarIcon: ({ color, focused }) => (
            <TabBarIcon name={android && !focused ? 'person-outline' : 'person'} color={color} scale={profileTab.scale} />
          ),
          tabBarButton: (props) => <TabButton tab={profileTab} props={props} />,
        }}
      />
    </Tabs>
    </TabOcclusionContext.Provider>
  );
}

const activityUnreadIcons = {
  light: {
    default: require('@/assets/navigation/activity-unread/light-outline.png'),
    selected: require('@/assets/navigation/activity-unread/light-filled.png'),
  },
  dark: {
    default: require('@/assets/navigation/activity-unread/dark-outline.png'),
    selected: require('@/assets/navigation/activity-unread/dark-filled.png'),
  },
};

// 탭을 누르면 유리 렌즈가 약 0.5초 동안 아이콘 위를 지나간다. 활동 탭은 들어가자마자
// 읽음 처리되므로 그 사이에 아이콘을 바꾸면 점이 깜빡인다. 이동이 멎은 뒤에 한 번만 바꾼다.
const UNREAD_ICON_SETTLE_MS = 700;

function useSettledUnread(hasUnread: boolean) {
  const pathname = usePathname();
  const [settled, setSettled] = useState(hasUnread);
  useEffect(() => {
    if (settled === hasUnread) return;
    const timer = setTimeout(() => setSettled(hasUnread), UNREAD_ICON_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [hasUnread, settled, pathname]);
  return settled;
}

function IosTabLayout() {
  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];
  const hasUnread = useUnreadCount() > 0;
  const showUnreadIcon = useSettledUnread(hasUnread);
  const deviceInsets = useSafeAreaInsets();
  // 탭별 UIKit override는 테마 prop 변경 때 갱신되지 않는다. host의 테마만 상속한다.
  return (
    <NativeTabDeviceInsetsContext.Provider value={deviceInsets}>
      <NativeTabs labelStyle={{ fontFamily: APP_FONT_FAMILY }} unstable_nativeProps={{ colorScheme: scheme }} tintColor={colors.tint} iconColor={{ default: colors.textSecondary, selected: colors.tint }}
        badgeBackgroundColor={semantic.danger} minimizeBehavior="never" sidebarAdaptable={false}>
        <NativeTabs.Trigger name="index" disableAutomaticContentInsets disableScrollToTop disablePopToTop>
          <NativeTabs.Trigger.Icon sf={{ default: 'map', selected: 'map.fill' }} md="map" />
          <NativeTabs.Trigger.Label>지도</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="submit" disableAutomaticContentInsets disableScrollToTop>
          <NativeTabs.Trigger.Icon sf={{ default: 'plus.circle', selected: 'plus.circle.fill' }} md="add_circle" />
          <NativeTabs.Trigger.Label>제보</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="courses" disableAutomaticContentInsets disableScrollToTop
          accessibilityLabel={hasUnread ? '활동, 읽지 않은 알림 있음' : '활동'}>
          {showUnreadIcon
            ? <NativeTabs.Trigger.Icon src={activityUnreadIcons[scheme]} renderingMode="original" />
            : <NativeTabs.Trigger.Icon sf={{ default: 'bell', selected: 'bell.fill' }} md="notifications" />}
          <NativeTabs.Trigger.Label>활동</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="profile" disableAutomaticContentInsets>
          <NativeTabs.Trigger.Icon sf={{ default: 'person', selected: 'person.fill' }} md="person" />
          <NativeTabs.Trigger.Label>내 정보</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
    </NativeTabDeviceInsetsContext.Provider>
  );
}

export default function TabLayout() {
  // iOS 26 이상은 UIKit Liquid Glass, 이전 iOS는 같은 API의 기본 탭 외형이다.
  // Android·웹은 검증된 기존 JS 탭을 유지한다. 임의 BlurView나 OS별 높이를 넣지 않는다.
  return Platform.OS === 'ios' ? <IosTabLayout /> : <LegacyTabLayout />;
}

const styles = StyleSheet.create({
  unreadDot: {
    position: 'absolute',
    top: -2,
    end: -3,
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: semantic.danger,
  },
});
