import GuideLaneStrip from './GuideLaneStrip';
import type { GuideLanes } from '@/lib/guide-lanes';
import GuideSummaryMetrics from './GuideSummaryMetrics';
import GuideLookupShortcuts from './GuideLookupShortcuts';
import GuideZoomControls, { type GuideZoomAction } from './GuideZoomControls';
import type { GuideShortcut } from '@/lib/guideSession';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useGuidePlaceLabel } from './useGuidePlaceLabel';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo, Animated, Easing, Image, PanResponder, Pressable, ScrollView, StyleSheet, Text, View, useColorScheme,
  type GestureResponderEvent,
} from 'react-native';

type Props = { token: string; menu: boolean };
type Action = 'menu' | 'refresh' | 'recenter' | 'routeEdit' | 'end' | 'volume' | 'lookupOverlay' | GuideShortcut | GuideZoomAction;
type GuideState = {
  goalName?: string;
  goalAddress?: string;
  currentLocationName?: string;
  remainingTime?: number;
  remainingDistance?: number;
  status?: string;
  showRecenter?: boolean | 0 | 1;
  showZoom?: boolean | 0 | 1;
  nextTurnNight?: boolean | 0 | 1;
  canRouteEdit?: boolean;
  busy?: boolean;
  refreshing?: boolean | 0 | 1;
  arrived?: boolean | 0 | 1;
  shortcutsHidden?: boolean | 0 | 1;
  volume?: number;
  lane?: GuideLanes;
};
type Snapshot = Props & { state: GuideState; expanded: boolean | 0 | 1; bottomInset: number; landscape?: boolean | 0 | 1;
  dockLandscapeFooter?: boolean | 0 | 1; lookupLeftInset?: number; lookupRightInset?: number; lookupBottomInset?: number };
type PanelEvent = Snapshot | (Props & { toast: string });
type GuideBridge = {
  bridgeVersion?: number;
  connectIOSGuidePanel(token: string, menu: boolean): Promise<Snapshot | null>;
  iosGuidePanelRendered(token: string, menu: boolean): Promise<void>;
  iosGuidePanelAction(token: string, action: Action | 'laneSurface' | 'shortcutsSurface', value: number | null): Promise<void>;
  addListener(event: 'onIOSGuidePanel', listener: (payload: PanelEvent) => void): { remove(): void };
};
const bridge = requireOptionalNativeModule<GuideBridge>('KakaoNavi');
const compactLanes = bridge?.bridgeVersion === 74;
const legacyLanePanel = (bridge?.bridgeVersion ?? 74) < 76;
const supportsShortcuts = (bridge?.bridgeVersion ?? 0) >= 89;
const supportsCompactLandscape = (bridge?.bridgeVersion ?? 0) >= 93;
const dockedShortcuts = (bridge?.bridgeVersion ?? 0) >= 94;
const supportsBrowseZoom = (bridge?.bridgeVersion ?? 0) >= 101;
const supportsInlineLookup = (bridge?.bridgeVersion ?? 0) >= 102;
const lookupOpenValue = (bridge?.bridgeVersion ?? 0) >= 105 ? 3 : (bridge?.bridgeVersion ?? 0) >= 103 ? 2 : 1;

const DOCKED_BAR_HEIGHT = 48;

const LIGHT = { ink: '#18181B', bar: '#FAFAFA', sheet: '#FFFFFF', floating: '#FFFFFFCC', line: '#E4E4E7',
  muted: '#71717A', volume: '#1268FA', track: '#E4E4E7', action: '#18181B', onAction: '#FFFFFF', toast: '#18181B' };
const DARK = { ink: '#FAFAFA', bar: '#18181B', sheet: '#0A0A0A', floating: '#0A0A0ACC', line: '#27272A',
  muted: '#A1A1AA', volume: '#3984FF', track: '#3F3F46', action: '#FAFAFA', onAction: '#0A0A0A', toast: '#0A0A0A' };

type GlyphName = 'refresh' | 'menu' | 'goal' | 'position';
const barIcons = {
  refresh: require('@/assets/navigation/guide-refresh.png'),
  menu: require('@/assets/navigation/guide-menu.png'),
};

function Glyph({ name, color, size }: { name: GlyphName; color: string; size: number }) {
  if (name === 'refresh' || name === 'menu') {
    return <Image source={barIcons[name]} style={{ width: size, height: size, tintColor: color }} />;
  }
  return <Ionicons name={name === 'goal' ? 'location-outline' : 'navigate'} size={size} color={color} />;
}

// 회전 카드는 그대로 두고 아이콘만 돌린다. 확인이 금방 끝나도 누른 것이 보이게 한 바퀴는 마저 돈다.
function RefreshGlyph({ spinning, color }: { spinning: boolean; color: string }) {
  const [turn] = useState(() => new Animated.Value(0));
  const wanted = useRef(false);
  const running = useRef(false);
  useEffect(() => {
    wanted.current = spinning;
    if (!spinning || running.current) return;
    function rotate() {
      turn.setValue(0);
      Animated.timing(turn, { toValue: 1, duration: 800, easing: Easing.linear, useNativeDriver: true }).start(({ finished }) => {
        if (finished && wanted.current) rotate();
        else running.current = false;
      });
    }
    running.current = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (reduced) running.current = false;
      else rotate();
    });
  }, [spinning, turn]);
  useEffect(() => () => { wanted.current = false; turn.stopAnimation(); }, [turn]);
  return <Animated.View style={{ transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
    <Glyph name="refresh" size={23} color={color} />
  </Animated.View>;
}

function Control({ label, onPress, disabled, expanded, children }: {
  label: string; onPress: () => void; disabled?: boolean; expanded?: boolean; children: ReactNode;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled, expanded }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.control, pressed && styles.pressed, disabled && styles.dimmed]}>
    {children}
  </Pressable>;
}

function Volume({ value, tone, onChange }: { value: number; tone: typeof LIGHT; onChange: (value: number) => void }) {
  const width = useRef(0);
  const origin = useRef(0);
  const pending = useRef(value);
  const [draft, setDraft] = useState<number | null>(null);
  const shown = draft ?? value;
  const percent = Math.round(shown * 100);
  function update(event: GestureResponderEvent) {
    if (width.current <= 0) return;
    const next = Math.round(Math.max(0, Math.min(1, (event.nativeEvent.pageX - origin.current) / width.current)) * 100) / 100;
    if (next === pending.current) return;
    pending.current = next;
    setDraft(next);
    onChange(next);
  }
  return <>
    <View style={styles.volumeLabel}>
      <Text style={[styles.label, styles.volumeTitle, { color: tone.ink }]}>안내 음량</Text>
      <Text style={[styles.regular, { color: tone.muted }]}>{percent}%</Text>
    </View>
    <View style={styles.volumeRow}>
      <Control label={shown === 0 ? '안내 음량 100%로 켜기' : '안내 음소거'} onPress={() => onChange(shown === 0 ? 1 : 0)}>
        <Ionicons name={shown === 0 ? 'volume-mute-outline' : 'volume-medium-outline'} size={20} color={tone.muted} />
      </Control>
      <View accessible accessibilityRole="adjustable" accessibilityLabel="안내 음량"
        accessibilityValue={{ min: 0, max: 100, now: percent }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={event => onChange(Math.max(0, Math.min(1, shown + (event.nativeEvent.actionName === 'increment' ? 0.1 : -0.1))))}
        onLayout={event => { width.current = event.nativeEvent.layout.width; }}
        onStartShouldSetResponder={() => true}
        onResponderGrant={event => {
          origin.current = event.nativeEvent.pageX - event.nativeEvent.locationX;
          pending.current = value;
          update(event);
        }}
        onResponderMove={update} onResponderRelease={() => setDraft(null)} onResponderTerminate={() => setDraft(null)}
        style={styles.volumeTouch}>
        <View pointerEvents="none" style={[styles.volumeTrack, { backgroundColor: tone.track }]}>
          <View style={[styles.volumeFill, { backgroundColor: tone.volume, width: `${percent}%` }]} />
          <View style={[styles.volumeThumb, { left: `${percent}%` }]} />
        </View>
      </View>
    </View>
  </>;
}

export default function IOSGuidePanel({ token, menu }: Props) {
  const tone = useColorScheme() === 'dark' ? DARK : LIGHT;
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [toast, setToast] = useState('');
  const ready = useRef(false);

  useEffect(() => {
    if (!bridge) return;
    let active = true;
    let receivedState = false;
    let toastTimer: ReturnType<typeof setTimeout> | undefined;
    const subscription = bridge.addListener('onIOSGuidePanel', payload => {
      if (payload.token !== token || payload.menu !== menu) return;
      if ('toast' in payload) {
        clearTimeout(toastTimer);
        setToast(payload.toast);
        AccessibilityInfo.announceForAccessibility(payload.toast);
        toastTimer = setTimeout(() => setToast(''), 2200);
      } else {
        receivedState = true;
        setSnapshot(payload);
      }
    });
    void bridge.connectIOSGuidePanel(token, menu).then(payload => {
      if (active && !receivedState && payload) setSnapshot(payload);
    }).catch(() => {});
    return () => {
      active = false;
      clearTimeout(toastTimer);
      subscription.remove();
    };
  }, [token, menu]);

  const expanded = Boolean(snapshot?.expanded);
  const state = snapshot?.state;
  const bottomInset = snapshot?.bottomInset ?? 0;
  const lookupBottomInset = snapshot?.lookupBottomInset ?? 0;
  const landscape = Boolean(snapshot?.landscape);
  const compactLandscape = supportsCompactLandscape && landscape;
  const wideFooter = dockedShortcuts && landscape;
  const dockFooter = wideFooter && Boolean(snapshot?.dockLandscapeFooter);
  const shortcutBottom = dockFooter ? DOCKED_BAR_HEIGHT + 8 : 64;
  const browsing = !menu && Boolean(state?.showRecenter);
  const nextTurnNight = Boolean(state?.nextTurnNight ?? (tone === DARK));
  const arrived = Boolean(state?.arrived);
  const { place, destination, label } = useGuidePlaceLabel(state?.goalName, state?.currentLocationName,
    !!state && !menu && !expanded && !arrived && state.status === undefined, arrived, state?.goalAddress);

  const act = (action: Action, value: number | null = null) => {
    return bridge?.iosGuidePanelAction(token, action, value).catch(() => {});
  };
  const [drag] = useState(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dy) > 12 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onPanResponderRelease: (_, gesture) => {
      if (menu ? gesture.dy > 28 : gesture.dy < -28) act('menu');
    },
  }));

  if (!snapshot || !state) return null;
  const time = state.remainingTime;
  const meters = state.remainingDistance;
  const showMetrics = time !== undefined && meters !== undefined && Number.isFinite(time) && Number.isFinite(meters) && time >= 0 && meters >= 0;
  const editDisabled = !state.canRouteEdit || state.busy;

  return <View pointerEvents={menu ? 'auto' : 'box-none'} style={styles.root} onLayout={event => {
    if (ready.current || event.nativeEvent.layout.width <= 0 || event.nativeEvent.layout.height <= 0) return;
    ready.current = true;
    if (!bridge) return;
    void (async () => {
      const version = bridge.bridgeVersion ?? 0;
      if (!menu && supportsShortcuts) await bridge.iosGuidePanelAction(token, 'shortcutsSurface',
        version >= 113 ? 6 : version >= 106 ? 5 : version >= 101 ? 4 : version >= 100 ? 3 : version >= 99 ? 2 : version >= 98 ? 1 : null);
      await bridge.iosGuidePanelRendered(token, menu);
      if (!menu && legacyLanePanel) await bridge.iosGuidePanelAction(token, 'laneSurface', null);
    })().catch(() => {});
  }}>
    {menu ? <View style={[styles.sheet, { backgroundColor: tone.sheet, borderColor: tone.line, paddingBottom: bottomInset + 14 }]}>
      <View {...drag.panHandlers} style={styles.handleTarget}><View style={styles.handle} /></View>
      <ScrollView style={styles.sheetBody} bounces={false}>
        <Volume tone={tone} value={state.volume ?? 1} onChange={value => act('volume', value)} />
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: editDisabled }} disabled={editDisabled}
          onPress={() => act('routeEdit')} style={({ pressed }) => [styles.action, { borderColor: tone.line }, pressed && styles.pressed, editDisabled && styles.dimmed]}>
          <Glyph name="goal" size={20} color={tone.ink} /><Text style={[styles.label, { color: tone.ink }]}>목적지 변경</Text>
        </Pressable>
      </ScrollView>
      <Pressable accessibilityRole="button" onPress={() => act('end')}
        style={({ pressed }) => [styles.end, { backgroundColor: tone.action }, pressed && styles.pressed]}>
        <Ionicons name="navigate-outline" size={18} color={tone.onAction} /><Text style={[styles.label, { color: tone.onAction }]}>길안내 종료</Text>
      </Pressable>
    </View> : <GuideLookupShortcuts edgeInset={dockedShortcuts ? 0 : 28} horizontal={landscape} dark={tone === DARK}
      docked={dockedShortcuts} browsing={browsing} landscapeBottom={shortcutBottom}
      lookupLeftInset={snapshot.lookupLeftInset} lookupRightInset={snapshot.lookupRightInset} lookupBottomInset={lookupBottomInset}
      nextTurnNight={nextTurnNight} hidden={!supportsShortcuts || !state.canRouteEdit || Boolean(state.shortcutsHidden)} arrived={arrived} menuOpen={expanded}
      setInlineLookup={supportsInlineLookup ? open => act('lookupOverlay', open ? lookupOpenValue : 0) : undefined}
      disabled={!!state.busy || !!state.status} onPress={act}>
      {supportsBrowseZoom && <GuideZoomControls visible={Boolean(state.showZoom) && !expanded}
        night={nextTurnNight} right={0} bottom={(wideFooter ? shortcutBottom : 76) + bottomInset}
        lookupRightInset={snapshot.lookupRightInset} onPress={act} />}
      {legacyLanePanel && !expanded && !browsing && state.lane && <GuideLaneStrip value={state.lane}
        bottom={compactLanes ? 76 : 88} dark={tone === DARK} compact={compactLanes} />}
      {browsing && <Pressable accessibilityRole="button" accessibilityLabel="현재 위치로"
        onAccessibilityTap={() => act('recenter')} onPress={() => act('recenter')}
        style={({ pressed }) => [styles.recenter, wideFooter && styles.wideRecenter, dockFooter && { bottom: DOCKED_BAR_HEIGHT + 10 },
          { backgroundColor: tone.floating, borderColor: tone.line }, pressed && styles.pressed]}>
        <Glyph name="position" size={20} color={tone.ink} />
        <Text numberOfLines={1} maxFontSizeMultiplier={1.15} adjustsFontSizeToFit style={[styles.label, { color: tone.ink }]}>현재 위치로</Text>
      </Pressable>}
      <View style={[styles.bar, wideFooter ? styles.wideBar : compactLandscape && styles.compactBar,
        { backgroundColor: tone.bar, borderColor: tone.line, paddingBottom: bottomInset },
        dockFooter && styles.dockedBar,
        dockFooter && { bottom: -lookupBottomInset, height: DOCKED_BAR_HEIGHT + lookupBottomInset, paddingBottom: lookupBottomInset }]} testID="ios-guide-bar">
        {arrived ? <Pressable accessibilityRole="button" testID="guide-end" hitSlop={8} onPress={() => act('end')}
          style={({ pressed }) => [styles.barEnd, wideFooter && styles.wideBarEnd, { backgroundColor: tone.action }, pressed && styles.pressed]}>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.15} adjustsFontSizeToFit style={[styles.label, styles.endLabel, { color: tone.onAction }]}>안내 종료</Text>
        </Pressable> : <Control label="현재 경로 새로고침" onPress={() => act('refresh')} disabled={state.busy}>
          <RefreshGlyph spinning={!!state.refreshing} color={tone.ink} />
        </Control>}
        <View style={[styles.summary, wideFooter && styles.wideSummary]} {...drag.panHandlers}>
          <View style={[styles.inline, destination && styles.destinationRow, wideFooter && styles.wideColumn]}>
            <Glyph name={destination ? 'goal' : 'position'} size={21} color={tone.ink} />
            <Text numberOfLines={1} maxFontSizeMultiplier={1.15} accessibilityLabel={label}
              style={[styles.place, { color: tone.ink }]}>{place}</Text>
          </View>
          {!arrived && <View style={[styles.metrics, wideFooter && styles.wideColumn]}>
            {showMetrics ? <GuideSummaryMetrics seconds={time} meters={meters} color={tone.ink} /> : <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={[styles.label, { color: tone.ink }]}>{state.status ?? '안내 준비 중'}</Text>}
          </View>}
        </View>
        <Control label="길안내 메뉴 열기" expanded={expanded} onPress={() => act('menu')}>
          <Glyph name="menu" size={32} color={tone.ink} />
        </Control>
      </View>
    </GuideLookupShortcuts>}
    {!!toast && <View pointerEvents="none" testID="ios-guide-toast" style={[styles.toast,
      !menu && (wideFooter ? styles.wideToast : compactLandscape && styles.compactBar),
      { backgroundColor: tone.toast, left: snapshot.lookupLeftInset ?? 0,
        right: (!menu && compactLandscape && !wideFooter ? 32 : 0) + (snapshot.lookupRightInset ?? 0), bottom: lookupBottomInset },
      // 가로 문구가 바보다 높으면 검색·주유 버튼을 덮는다. 바와 같은 자리와 높이를 쓴다.
      !menu && dockFooter && styles.dockedBar,
      !menu && dockFooter && { bottom: 0, height: DOCKED_BAR_HEIGHT + lookupBottomInset, paddingBottom: lookupBottomInset }]}>
      <Text numberOfLines={2} maxFontSizeMultiplier={1.3} style={[styles.label, styles.toastText]}>{toast}</Text>
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  regular: { fontFamily: 'Pretendard-Regular', fontSize: 12 },
  label: { fontFamily: 'Pretendard-SemiBold', fontSize: 15, flexShrink: 1 },
  endLabel: { fontSize: 17 },
  control: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  barEnd: { width: 88, height: 52, marginLeft: 4, marginRight: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  wideBarEnd: { height: 40 },
  dimmed: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
  bar: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 68, borderRadius: 16, borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 },
  compactBar: { right: 32, maxWidth: 328 },
  wideBar: { height: 56 },
  dockedBar: { borderTopLeftRadius: 12, borderTopRightRadius: 12, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, borderWidth: 0 },
  summary: { flex: 1, minWidth: 0, justifyContent: 'center' },
  wideSummary: { flexDirection: 'row-reverse', alignItems: 'center', gap: 16 },
  inline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  // 핀 그림은 좌우가 비어 있어 다른 아이콘보다 글자에 붙인다.
  destinationRow: { gap: 2 },
  wideColumn: { flex: 1, minWidth: 0, justifyContent: 'center' },
  place: { fontFamily: 'Pretendard-SemiBold', fontSize: 16, lineHeight: 23, flexShrink: 1 },
  metrics: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 6 },
  recenter: { position: 'absolute', left: '50%', marginLeft: -66, bottom: 78, width: 132, height: 44, borderRadius: 22, borderWidth: 1, gap: 6,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  wideRecenter: { bottom: 66 },
  sheet: { flex: 1, borderWidth: 1, borderBottomWidth: 0, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingHorizontal: 20 },
  sheetBody: { flex: 1 },
  handleTarget: { height: 30, alignItems: 'center', paddingTop: 8 },
  handle: { width: 32, height: 4, borderRadius: 2, backgroundColor: '#D4D4D8' },
  volumeLabel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 2 },
  volumeTitle: { fontSize: 13 },
  // 100%에서 손잡이가 스크롤 영역 끝에 잘리지 않게 반지름만큼 남긴다.
  volumeRow: { height: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingRight: 12 },
  volumeTouch: { flex: 1, height: 44, justifyContent: 'center' },
  volumeTrack: { height: 5, borderRadius: 3, justifyContent: 'center' },
  volumeFill: { height: 5, borderRadius: 3 },
  volumeThumb: { position: 'absolute', width: 24, height: 24, marginLeft: -12, borderRadius: 12,
    borderWidth: 1, borderColor: '#E4E4E7', backgroundColor: '#FFFFFF', shadowOpacity: 0.15, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  action: { marginTop: 12, minHeight: 52, borderRadius: 10, borderWidth: 1, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: 8 },
  end: { marginTop: 14, minHeight: 48, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  toast: { position: 'absolute', left: 0, right: 0, bottom: 0, minHeight: 68, alignItems: 'center',
    justifyContent: 'center', borderRadius: 16, paddingHorizontal: 16 },
  wideToast: { height: 56, minHeight: 0 },
  toastText: { color: '#FAFAFA', textAlign: 'center' },
});
