import { useGuidePlaceLabel } from './useGuidePlaceLabel';
import GuideLaneStrip from './GuideLaneStrip';
import type { GuideLanes } from '@/lib/guide-lanes';
import GuideSummaryMetrics from './GuideSummaryMetrics';
import GuideLookupShortcuts from './GuideLookupShortcuts';
import GuideZoomControls, { type GuideZoomAction } from './GuideZoomControls';
import type { GuideShortcut } from '@/lib/guideSession';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo, PanResponder, Pressable, StyleSheet, View, useColorScheme, useWindowDimensions,
  type GestureResponderEvent,
} from 'react-native';
import Animated, {
  Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming,
} from 'react-native-reanimated';

import { Text } from '@/components/ui/AppText';
import { APP_FONT_FAMILY } from '@/lib/typography';

type Traffic = {
  colors: number[];
  blockedSamples?: number[];
  unknownColor?: number;
  fraction: number;
  sampledFraction: number;
  routeGeneration?: number;
  positioned: boolean;
  hasVerifiedPosition?: boolean;
  gpsAvailable?: boolean;
  visible: boolean;
  height: number;
};

type Summary = {
  goalName?: string;
  goalAddress?: string;
  currentLocationName?: string;
  remainingTime?: number;
  remainingDistance?: number;
  status?: string;
  arrived?: boolean;
  showRecenter?: boolean;
  showZoom?: boolean;
  nextTurnNight?: boolean;
  canRouteEdit?: boolean;
  shortcutsHidden?: boolean;
  busy?: boolean;
  volume?: number;
  lane?: GuideLanes;
};

type Snapshot = { token: string; state: Summary; expanded: boolean; landscape?: boolean; portraitShortcutTop?: number; traffic?: Traffic;
  dockLandscapeFooter?: boolean; lookupLeftInset?: number; lookupRightInset?: number; lookupBottomInset?: number };
type PanelEvent = Snapshot | { token: string; toast: string; toastMs?: number; notice?: boolean };
type Action = 'menu' | 'refresh' | 'recenter' | 'routeEdit' | 'end' | 'volume' | 'lookupOverlay' | GuideShortcut | GuideZoomAction;
type GuideBridge = {
  bridgeVersion?: number;
  connectAndroidGuidePanel(token: string): Promise<Snapshot | null>;
  androidGuidePanelRendered(token: string): Promise<void>;
  androidGuidePanelAction(token: string, action: Action | 'laneSurface' | 'shortcutsSurface', value: number | null): Promise<void>;
  addListener(event: 'onAndroidGuidePanel', listener: (payload: PanelEvent) => void): { remove(): void };
};
const bridge = requireOptionalNativeModule<GuideBridge>('KakaoNavi');
const legacyLanePanel = (bridge?.bridgeVersion ?? 74) < 76;
const supportsShortcuts = (bridge?.bridgeVersion ?? 0) >= 89;
const supportsCompactLandscape = (bridge?.bridgeVersion ?? 0) >= 93;
const dockedShortcuts = (bridge?.bridgeVersion ?? 0) >= 94;
const supportsBrowseZoom = (bridge?.bridgeVersion ?? 0) >= 101;
const supportsInlineLookup = (bridge?.bridgeVersion ?? 0) >= 102;
const lookupOpenValue = (bridge?.bridgeVersion ?? 0) >= 105 ? 3 : (bridge?.bridgeVersion ?? 0) >= 103 ? 2 : 1;

const INK = '#18181B';
const PAPER = '#FAFAFA';
const LIGHT = { ink: INK, sheet: '#FFFFFF', floating: '#FFFFFFCC', line: '#E4E4E7',
  muted: '#71717A', volume: '#1268FA', track: '#E4E4E7', action: INK, onAction: '#FFFFFF' };
const DARK = { ink: PAPER, sheet: '#0A0A0A', floating: '#0A0A0ACC', line: '#27272A',
  muted: '#A1A1AA', volume: '#3984FF', track: '#3F3F46', action: PAPER, onAction: '#0A0A0A' };
const TRACK = '#A1A8B1';
const LEGACY_UNKNOWN = '#B8BBC0';
const MENU_HEIGHT = 238;
const BAR_HEIGHT = 68;
const BAR_INSET = 8;
const DOCKED_BAR_HEIGHT = 48;
const LANDSCAPE_PANEL_WIDTH = 328;
const RAIL_WIDTH = 24;
const RAIL_TRACK_WIDTH = 12;
const RAIL_MARKER_CENTER_INSET = 11;
const RAIL_MARKER_SIZE = 26;
const RAIL_MARKER_OUTSET = RAIL_MARKER_SIZE / 2 - RAIL_MARKER_CENTER_INSET;
const RAIL_ARROW_SCALE = RAIL_MARKER_SIZE / (2 * RAIL_MARKER_CENTER_INSET);
const RAIL_RIGHT_INSET = 12;
const ACCENT = '#22C55E';
const VOLUME_CONFIRMATION_MS = 500;

type Icon = React.ComponentProps<typeof Ionicons>['name'];

/** 경로를 확인하는 동안 새로고침 아이콘만 돌린다. */
function RefreshIcon({ spinning, color }: { spinning: boolean; color: string }) {
  const turn = useSharedValue(0);
  useEffect(() => {
    if (!spinning) return;
    turn.value = 0;
    turn.value = withRepeat(withTiming(360, { duration: 1000, easing: Easing.linear }), -1);
    return () => {
      cancelAnimation(turn);
      turn.value = 0;
    };
  }, [spinning, turn]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  return <Animated.View style={style}><MaterialIcons name="refresh" size={26} color={color} /></Animated.View>;
}

function Control({ icon, label, onPress, busy, reducedMotion, expanded, color }: {
  icon: Icon; label: string; onPress: () => void; busy?: boolean; reducedMotion?: boolean; expanded?: boolean; color: string;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled: busy, busy, expanded }} disabled={busy} onPress={onPress}
    style={({ pressed }) => [styles.control, pressed && styles.pressed]}>
    {icon === 'refresh'
      ? <RefreshIcon spinning={!!busy && !reducedMotion} color={color} />
      : <Ionicons name={icon} size={icon === 'menu' ? 30 : 22} color={color} />}
  </Pressable>;
}


function colorString(color: number) {
  return `#${(color & 0xFFFFFF).toString(16).padStart(6, '0')}`;
}

function TrafficRail({ traffic, expanded, reducedMotion, bottom, right }: {
  traffic: Traffic; expanded: boolean; reducedMotion: boolean; bottom: number; right: number;
}) {
  const { visible } = traffic;
  const progress = useSharedValue(traffic.fraction);
  const opacity = useSharedValue(0);
  const lastProgress = useRef({ fraction: traffic.fraction, verified: false, visible: false });
  const lastProfile = useRef<Traffic | null>(null);
  const [previous, setPrevious] = useState<Traffic | null>(null);
  // 짧은 막대에서 자차 표식의 위아래로 트랙 색이 남도록 한다.
  const trackInset = Math.min(11, Math.max(1, (traffic.height - 30) / 2));
  const contentHeight = Math.max(0, traffic.height - 2 * trackInset);
  const markerTravel = Math.max(0, traffic.height - 2 * RAIL_MARKER_CENTER_INSET);

  useEffect(() => {
    const previous = lastProgress.current;
    if (visible && (!previous.visible || traffic.fraction !== previous.fraction)) {
      // 복귀할 때는 숨겨 둔 동안의 이동을 다시 재생하지 않는다.
      progress.value = previous.visible && previous.verified && !reducedMotion
        ? withTiming(traffic.fraction, { duration: 300, easing: Easing.out(Easing.cubic) })
        : traffic.fraction;
    }
    lastProgress.current = { fraction: traffic.fraction, verified: traffic.hasVerifiedPosition ?? traffic.positioned, visible };
  }, [progress, traffic.fraction, traffic.positioned, traffic.hasVerifiedPosition, reducedMotion, visible]);

  useEffect(() => {
    const target = visible ? 1 : 0;
    opacity.value = reducedMotion ? target : withTiming(target, { duration: 220, easing: Easing.inOut(Easing.quad) });
  }, [opacity, visible, reducedMotion]);

  useEffect(() => {
    const old = lastProfile.current;
    lastProfile.current = traffic;
    if (!old || old.routeGeneration !== traffic.routeGeneration) setPrevious(null);
    else if (old.positioned && traffic.positioned && old.sampledFraction > traffic.sampledFraction) {
      setPrevious(old);
    } else if (!traffic.positioned || traffic.sampledFraction > old.sampledFraction) setPrevious(null);
  }, [traffic]);

  const visibility = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateX: (1 - opacity.value) * (RAIL_WIDTH + RAIL_RIGHT_INSET + RAIL_MARKER_OUTSET) }],
  }));
  const clip = useAnimatedStyle(() => ({ height: contentHeight * progress.value }));
  const marker = useAnimatedStyle(() => ({ transform: [{ translateY: markerTravel * progress.value }] }));
  const gpsAvailable = traffic.gpsAvailable ?? traffic.positioned;
  const accent = gpsAvailable ? ACCENT : '#A1A1AA';
  const unknownColor = traffic.unknownColor == null ? LEGACY_UNKNOWN : colorString(traffic.unknownColor);
  const segments = (profile: Traffic) => {
    if (!profile.colors.length) return null;
    const height = contentHeight * profile.sampledFraction;
    const step = height / profile.colors.length;
    return <View style={[styles.segments, { height }]}>
      {profile.colors.map((color, index) => {
        const fill = colorString(color);
        const blocked = profile.blockedSamples?.includes(index) ?? fill === '#851f29';
        return <View key={index} style={[styles.segment, {
          bottom: step * index,
          // 픽셀 반올림으로 인접 구간 사이에 가는 선이 생기지 않게 겹친다.
          height: step + 0.5,
          backgroundColor: fill,
        }]}>
          {blocked && Array.from({ length: Math.ceil(step / 6) }, (_, stripe) => <View
            key={stripe} style={[styles.blockedStripe, { top: stripe * 6 + 1.5 }]} />)}
        </View>;
      })}
    </View>;
  };

  return <Animated.View pointerEvents="none" accessible={visible && !expanded}
    importantForAccessibility={visible && !expanded ? 'yes' : 'no-hide-descendants'}
    accessibilityLabel={!gpsAvailable ? '경로 교통 흐름, GPS 수신 대기' :
      traffic.positioned ? '남은 경로 교통 흐름' : '경로 교통 흐름'}
    style={[styles.rail, { height: traffic.height, bottom, right }, visibility]}>
    <View style={[styles.track, { top: trackInset, height: contentHeight }]}>
      <Animated.View style={[styles.liveTrack, { backgroundColor: unknownColor }, clip]}>
        {previous && segments(previous)}
        {segments(traffic)}
      </Animated.View>
    </View>
    <Animated.View style={[styles.marker, { borderColor: accent }, marker]}>
      <View style={[styles.arrow, { borderBottomColor: accent }]}>
        <View style={styles.arrowNotch} />
      </View>
    </Animated.View>
  </Animated.View>;
}

function Volume({ value, tone, onChange }: {
  value: number; tone: typeof LIGHT; onChange: (value: number) => Promise<void> | undefined;
}) {
  const width = useRef(0);
  const drag = useRef<{ left: number; width: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [draft, setDraft] = useState<{ value: number; fallbackAt: number | null } | null>(null);
  const pending = useRef<typeof draft>(null);

  useEffect(() => {
    if (dragging || !draft || draft.fallbackAt === null) return;
    const clearDraft = () => {
      if (drag.current || pending.current !== draft) return;
      pending.current = null;
      setDraft(null);
    };
    const wait = draft.fallbackAt - Date.now();
    if (wait <= 0 || Math.abs(value - draft.value) < 1e-6) {
      clearDraft();
      return;
    }
    // 네이티브가 요청을 무시하면 호출 완료 후에도 일치하는 스냅샷이 없을 수 있다.
    const timeout = setTimeout(clearDraft, wait);
    return () => clearTimeout(timeout);
  }, [draft, dragging, value]);

  const change = (requested: number) => {
    const next = Math.round(Math.max(0, Math.min(1, requested)) * 100) / 100;
    if (Math.abs(next - (pending.current?.value ?? value)) < 1e-6) return;
    const delivery = onChange(next);
    if (!delivery) return;
    const request = { value: next, fallbackAt: null };
    pending.current = request;
    setDraft(request);
    // 중간 스냅샷의 음량이 손을 뗀 뒤에도 마지막 입력을 덮지 않게 한다.
    const finishRequest = (wait: number) => {
      if (pending.current !== request) return;
      const settled = { value: next, fallbackAt: Date.now() + wait };
      pending.current = settled;
      setDraft(settled);
    };
    void delivery.then(() => finishRequest(VOLUME_CONFIRMATION_MS), () => finishRequest(0));
  };
  const update = (event: GestureResponderEvent) => {
    const start = drag.current;
    if (start) change((event.nativeEvent.pageX - start.left) / start.width);
  };
  const endDrag = () => {
    drag.current = null;
    setDragging(false);
  };
  const shown = draft?.value ?? value;
  const percent = Math.round(shown * 100);
  return <>
    <View style={styles.volumeLabel}>
      <Text style={[styles.label, { color: tone.ink }]}>안내 음량</Text><Text style={[styles.label, { color: tone.muted }]}>{percent}%</Text>
    </View>
    <View style={styles.volumeRow}>
      <Control color={tone.ink} icon={shown === 0 ? 'volume-mute-outline' : 'volume-medium-outline'}
        label={shown === 0 ? '안내 음량 100%로 켜기' : '안내 음소거'} onPress={() => change(shown === 0 ? 1 : 0)} />
      <View accessible accessibilityRole="adjustable" accessibilityLabel="안내 음량"
        accessibilityValue={{ min: 0, max: 100, now: percent }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={event => change(shown + (event.nativeEvent.actionName === 'increment' ? 0.1 : -0.1))}
        onLayout={event => { width.current = event.nativeEvent.layout.width; }}
        onStartShouldSetResponder={() => true}
        onResponderGrant={event => {
          if (width.current <= 0) return;
          const { pageX, locationX } = event.nativeEvent;
          // 이동 중 히트 뷰가 바뀌어도 터치를 시작한 트랙에서 좌표를 계산한다.
          drag.current = { left: pageX - locationX, width: width.current };
          setDragging(true);
          update(event);
        }}
        onResponderMove={update}
        onResponderRelease={event => { update(event); endDrag(); }}
        onResponderTerminate={endDrag} style={styles.volumeTouch}>
        <View pointerEvents="none" style={[styles.volumeTrack, { backgroundColor: tone.track }]}>
          <View style={[styles.volumeFill, { backgroundColor: tone.volume, width: `${percent}%` }]} />
          <View style={[styles.volumeThumb, { left: `${percent}%` }]} />
        </View>
      </View>
    </View>
  </>;
}

export default function AndroidGuidePanel({ token }: { token: string }) {
  const tone = useColorScheme() === 'dark' ? DARK : LIGHT;
  // 글자를 키우면 음량 줄이 높아진 만큼 시트도 높여 아래 종료 버튼이 잘리지 않게 한다.
  const menuHeight = MENU_HEIGHT + 20 * Math.max(0, useWindowDimensions().fontScale - 1);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [toast, setToast] = useState<{ text: string; notice: boolean } | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const ready = useRef(false);
  const motion = useSharedValue(0);
  const expanded = snapshot?.expanded === true;
  const landscape = snapshot?.landscape === true;
  const compactLandscape = landscape && supportsCompactLandscape;
  const wideFooter = landscape && dockedShortcuts;
  const dockFooter = wideFooter && snapshot?.dockLandscapeFooter === true;
  const systemBottom = snapshot?.lookupBottomInset ?? 0;
  const railBottom = dockFooter ? DOCKED_BAR_HEIGHT + 8 : wideFooter ? 72 : compactLandscape ? BAR_INSET : BAR_HEIGHT + BAR_INSET + 8;
  // 안내 문구는 하단 바만 덮으므로 바와 같은 자리를 쓴다.
  const barFrame = [wideFooter ? styles.wideBar : compactLandscape && styles.compactBar, dockFooter && styles.dockedBar,
    dockFooter && { bottom: -systemBottom, height: DOCKED_BAR_HEIGHT + systemBottom, paddingBottom: systemBottom }];
  const state = snapshot?.state;
  const browsing = state?.showRecenter === true;
  const { place, destination, label } = useGuidePlaceLabel(state?.goalName, state?.currentLocationName,
    !!state && !expanded && !state.arrived && state.status === undefined, state?.arrived, state?.goalAddress);

  useEffect(() => {
    if (!bridge) return;
    let active = true;
    let receivedState = false;
    const subscription = bridge.addListener('onAndroidGuidePanel', payload => {
      if (payload.token !== token) return;
      if ('toast' in payload) {
        clearTimeout(toastTimer.current);
        setToast({ text: payload.toast, notice: payload.notice === true });
        toastTimer.current = setTimeout(() => setToast(null), payload.toastMs ?? 2200);
      } else {
        receivedState = true;
        setSnapshot(payload);
      }
    });
    void bridge.connectAndroidGuidePanel(token).then(payload => {
      if (active && !receivedState && payload) setSnapshot(payload);
    }).catch(() => {});
    const motionSubscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (active) setReducedMotion(value);
    }).catch(() => {});
    return () => {
      active = false;
      clearTimeout(toastTimer.current);
      subscription.remove();
      motionSubscription.remove();
    };
  }, [token]);

  useEffect(() => {
    const duration = reducedMotion ? 0 : expanded ? 220 : 180;
    motion.value = withTiming(expanded ? 1 : 0, { duration, easing: Easing.out(Easing.cubic) });
  }, [expanded, motion, reducedMotion]);

  const backdrop = useAnimatedStyle(() => ({ opacity: motion.value * 0.33 }));
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - motion.value) * menuHeight }] }));
  const act = useCallback((action: Action, value: number | null = null) => {
    return bridge?.androidGuidePanelAction(token, action, value).catch(() => {});
  }, [token]);
  const sheetDrag = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dy) > 12 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onPanResponderRelease: (_, gesture) => {
      if (expanded ? gesture.dy > 28 : gesture.dy < -28) act('menu');
    },
  }), [act, expanded]);

  if (!snapshot || !state) return null;
  const time = state.remainingTime;
  const meters = state.remainingDistance;
  const valid = time !== undefined && meters !== undefined && Number.isFinite(time) && Number.isFinite(meters) && time >= 0 && meters >= 0;

  return <View pointerEvents="box-none" style={styles.root} onLayout={() => {
    if (ready.current) return;
    ready.current = true;
    void bridge?.androidGuidePanelRendered(token).then(() => {
      const version = bridge.bridgeVersion ?? 0;
      if (version >= 98) return bridge.androidGuidePanelAction(token, 'shortcutsSurface',
        version >= 113 ? 6 : version >= 106 ? 5 : version >= 101 ? 4 : version >= 100 ? 3 : version >= 99 ? 2 : 1);
      if (legacyLanePanel) return bridge.androidGuidePanelAction(token, 'laneSurface', null);
    }).catch(() => {});
  }}>
    <GuideLookupShortcuts edgeInset={dockedShortcuts ? 12 : 40} horizontal={landscape} dark={tone === DARK}
      docked={dockedShortcuts} browsing={browsing} landscapeBottom={dockFooter ? railBottom : 72} portraitTop={snapshot.portraitShortcutTop}
      lookupLeftInset={snapshot.lookupLeftInset} lookupRightInset={snapshot.lookupRightInset}
      lookupBottomInset={snapshot.lookupBottomInset} nextTurnNight={state.nextTurnNight}
      hidden={!supportsShortcuts || !state.canRouteEdit || Boolean(state.shortcutsHidden)} arrived={Boolean(state.arrived)} menuOpen={expanded}
      setInlineLookup={supportsInlineLookup ? open => act('lookupOverlay', open ? lookupOpenValue : 0) : undefined}
      disabled={!!state.busy || !!state.status} onPress={act}>
      {snapshot.traffic && <TrafficRail traffic={snapshot.traffic} expanded={expanded} reducedMotion={reducedMotion}
        bottom={railBottom} right={RAIL_RIGHT_INSET} />}
      {supportsBrowseZoom && <GuideZoomControls visible={!expanded && state.showZoom === true}
        night={state.nextTurnNight ?? (tone === DARK)} right={RAIL_RIGHT_INSET} bottom={railBottom} onPress={act} />}
      {legacyLanePanel && !expanded && !browsing && state.lane && <GuideLaneStrip value={state.lane}
        bottom={BAR_HEIGHT + BAR_INSET + 4} dark={tone === DARK} />}
      {!expanded && browsing && <View pointerEvents="box-none"
        style={[styles.recenterRow, wideFooter && styles.wideRecenter, dockFooter && { bottom: DOCKED_BAR_HEIGHT + 10 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="현재 위치로"
          onAccessibilityTap={() => act('recenter')} onPress={() => act('recenter')}
          style={({ pressed }) => [styles.recenter,
            { backgroundColor: tone.floating, borderColor: tone.line }, pressed && styles.pressed]}>
          <Ionicons name="navigate" size={19} color={tone.ink} />
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.label, { color: tone.ink }]}>현재 위치로</Text>
        </Pressable>
      </View>}
      <View pointerEvents={expanded ? 'none' : 'auto'}
        importantForAccessibility={expanded ? 'no-hide-descendants' : 'auto'}
        style={[styles.bar, ...barFrame,
          expanded && !landscape && styles.hidden]} testID="android-guide-bar">
        {state.arrived
          ? <Pressable accessibilityRole="button" hitSlop={8} onPress={() => act('end')}
            style={({ pressed }) => [styles.arrivedEnd, wideFooter && styles.wideArrivedEnd, pressed && styles.pressed]}>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={styles.arrivedEndLabel}>안내 종료</Text>
          </Pressable>
          : <Control color={PAPER} icon="refresh" label="현재 경로 새로고침" onPress={() => act('refresh')}
            busy={state.busy} reducedMotion={reducedMotion} />}
        <View style={[styles.summary, wideFooter && styles.wideSummary]} {...sheetDrag.panHandlers}>
          <View style={[styles.inline, styles.placeRow, destination && styles.destinationRow, wideFooter && styles.wideColumn]}>
            <Ionicons name={destination ? 'location-outline' : 'navigate'} size={21} color={PAPER} />
            <Text numberOfLines={1} maxFontSizeMultiplier={1.15} accessibilityLabel={label}
              style={styles.place}>{place}</Text>
          </View>
          {!state.arrived && <View style={[styles.inline, styles.metrics, wideFooter && styles.wideColumn]}>
            {valid ? <GuideSummaryMetrics seconds={time} meters={meters} color={PAPER} />
              : <Text numberOfLines={1} style={[styles.label, styles.barLabel]}>{state.status ?? '안내 준비 중'}</Text>}
          </View>}
        </View>
        <Control color={PAPER} icon="menu" label="길안내 메뉴 열기" onPress={() => act('menu')} expanded={false} />
      </View>
      {/* 시트와 하단 바를 유지해 전환 프레임에서 뷰를 다시 만들지 않는다. */}
      <View pointerEvents={expanded ? 'box-none' : 'none'}
        importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'}
        style={styles.menuLayer}>
        <Animated.View style={[styles.backdrop, backdrop]}>
          <Pressable accessibilityRole="button" accessibilityLabel="길안내 메뉴 닫기"
            style={StyleSheet.absoluteFill} onPress={() => act('menu')} />
        </Animated.View>
        <Animated.View accessibilityViewIsModal testID="android-guide-menu"
          style={[styles.sheet, landscape && styles.landscapeSheet, compactLandscape && styles.compactSheet,
            { height: menuHeight, backgroundColor: tone.sheet, borderColor: tone.line }, sheet]}>
          <View {...sheetDrag.panHandlers} style={styles.handleTarget}><View style={styles.handle} /></View>
          <Volume tone={tone} value={state.volume ?? 1} onChange={value => bridge?.androidGuidePanelAction(token, 'volume', value)} />
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: !state.canRouteEdit || state.busy }}
            disabled={!state.canRouteEdit || state.busy}
            onPress={() => act('routeEdit')} style={({ pressed }) => [styles.action, { borderColor: tone.line }, pressed && styles.pressed, (!state.canRouteEdit || state.busy) && styles.dimmed]}>
            <Ionicons name="location-outline" size={20} color={tone.ink} /><Text style={[styles.label, { color: tone.ink }]}>목적지 변경</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => act('end')} style={({ pressed }) => [styles.end, { backgroundColor: tone.action }, pressed && styles.pressed]}>
            <Ionicons name="navigate-outline" size={18} color={tone.onAction} /><Text style={[styles.endLabel, { color: tone.onAction }]}>길안내 종료</Text>
          </Pressable>
        </Animated.View>
      </View>
      {!!toast && !(toast.notice && expanded) && <View pointerEvents="none" testID="android-guide-toast"
        style={expanded ? [styles.toast, { bottom: 0, left: compactLandscape ? 12 : 0, right: 0 }, compactLandscape && styles.compactBar]
          : [styles.toast, ...barFrame]}>
        <Text accessibilityLiveRegion="polite" numberOfLines={2} maxFontSizeMultiplier={1.3} style={[styles.endLabel, styles.toastLabel]}>{toast.text}</Text>
      </View>}
    </GuideLookupShortcuts>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metrics: { alignItems: 'baseline', gap: 6 },
  control: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  arrivedEnd: { height: 52, marginLeft: 8, marginRight: 12, paddingHorizontal: 12, borderRadius: 12, backgroundColor: PAPER,
    alignItems: 'center', justifyContent: 'center' },
  wideArrivedEnd: { height: 40, borderRadius: 10 },
  arrivedEndLabel: { color: INK, fontFamily: APP_FONT_FAMILY, fontSize: 18, fontWeight: '700', includeFontPadding: false },
  dimmed: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
  hidden: { opacity: 0 },
  bar: { position: 'absolute', bottom: BAR_INSET, left: 12, right: 12, height: BAR_HEIGHT,
    backgroundColor: INK, borderColor: DARK.line, borderRadius: 16, borderWidth: 1, elevation: 4,
    flexDirection: 'row', alignItems: 'center' },
  compactBar: { right: 44, maxWidth: LANDSCAPE_PANEL_WIDTH },
  wideBar: { height: 56 },
  dockedBar: { borderTopLeftRadius: 12, borderTopRightRadius: 12, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, borderWidth: 0, elevation: 0 },
  summary: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center' },
  wideSummary: { flexDirection: 'row-reverse', gap: 16 },
  placeRow: { gap: 6 },
  // 핀 그림은 좌우가 비어 있어 다른 아이콘보다 글자에 붙인다.
  destinationRow: { gap: 2 },
  wideColumn: { flex: 1, minWidth: 0, justifyContent: 'center' },
  place: { color: PAPER, fontFamily: APP_FONT_FAMILY, fontWeight: '600', fontSize: 16, lineHeight: 23, includeFontPadding: false, flexShrink: 1 },
  label: { color: INK, fontFamily: APP_FONT_FAMILY, fontSize: 15, fontWeight: '600', flexShrink: 1 },
  barLabel: { color: PAPER },
  // 오른쪽 확대 버튼(12+48)과 간격 8을 뺀 폭까지 넓히고, 그래도 모자라면 글자를 줄인다.
  recenterRow: { position: 'absolute', bottom: 84, left: 68, right: 68, alignItems: 'center' },
  recenter: { minWidth: 132, maxWidth: '100%', height: 44, borderRadius: 22, borderWidth: 1,
    backgroundColor: PAPER, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 5, paddingHorizontal: 12, elevation: 3 },
  wideRecenter: { bottom: 74 },
  menuLayer: { ...StyleSheet.absoluteFill, overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: '#000000' },
  sheet: { width: '100%',
    borderWidth: 1, borderBottomWidth: 0, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingHorizontal: 20, paddingBottom: 14 },
  landscapeSheet: { maxWidth: 480, maxHeight: '100%' },
  compactSheet: { maxWidth: LANDSCAPE_PANEL_WIDTH },
  handleTarget: { height: 30, alignItems: 'center', justifyContent: 'center' },
  handle: { width: 34, height: 4, borderRadius: 2, backgroundColor: '#D4D4D8' },
  volumeLabel: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 6 },
  volumeRow: { height: 48, flexDirection: 'row', alignItems: 'center', paddingRight: 12 },
  volumeTouch: { flex: 1, height: 44, justifyContent: 'center' },
  volumeTrack: { height: 5, borderRadius: 3, backgroundColor: '#D4D4D8', justifyContent: 'center' },
  volumeFill: { height: 5, borderRadius: 3, backgroundColor: '#007AFF' },
  volumeThumb: { position: 'absolute', width: 24, height: 24, marginLeft: -12, borderRadius: 12, backgroundColor: '#FFFFFF', elevation: 2 },
  action: { marginTop: 12, minHeight: 52, borderRadius: 10, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  end: { marginTop: 14, minHeight: 48, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6 },
  endLabel: { color: PAPER, fontFamily: APP_FONT_FAMILY, fontSize: 15, fontWeight: '600' },
  toastLabel: { textAlign: 'center' },
  toast: { position: 'absolute', bottom: BAR_INSET, left: 12, right: 12, height: BAR_HEIGHT, alignItems: 'center', justifyContent: 'center',
    borderRadius: 16, backgroundColor: '#18181B', paddingHorizontal: 16, elevation: 5 },
  rail: { position: 'absolute', width: RAIL_WIDTH, alignItems: 'center', overflow: 'visible' },
  track: { position: 'absolute', width: RAIL_TRACK_WIDTH, borderRadius: RAIL_TRACK_WIDTH / 2, backgroundColor: TRACK,
    borderWidth: 1.5, borderColor: '#FFFFFF', overflow: 'hidden' },
  liveTrack: { overflow: 'hidden' },
  segments: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  segment: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  blockedStripe: { position: 'absolute', left: -1, width: RAIL_TRACK_WIDTH, height: 1,
    backgroundColor: '#FFFFFF', transform: [{ rotate: '-31deg' }] },
  marker: { position: 'absolute', top: -RAIL_MARKER_OUTSET, width: RAIL_MARKER_SIZE, height: RAIL_MARKER_SIZE, borderRadius: RAIL_MARKER_SIZE / 2, borderWidth: 2,
    backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  arrow: { width: 0, height: 0, transform: [{ scale: RAIL_ARROW_SCALE }], borderLeftWidth: 5.5, borderRightWidth: 5.5, borderBottomWidth: 8.6,
    borderLeftColor: 'transparent', borderRightColor: 'transparent' },
  arrowNotch: { position: 'absolute', top: 6.2, left: -5.5, width: 0, height: 0,
    borderLeftWidth: 5.5, borderRightWidth: 5.5, borderBottomWidth: 2.4,
    borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: '#FFFFFF' },
});
