import { haversine } from './distance';

type Position = { coords: { latitude: number; longitude: number; accuracy?: number | null } };
type Heading = { trueHeading: number; magHeading: number; accuracy?: number };
type Subscription = { remove(): void };

// 휴대폰의 위치 서비스가 답하지 않으면 권한과 위치 켜짐 확인이 끝나지 않는다. 그때까지 기다리는 시간.
export const LOCATION_ANSWER_LIMIT_MS = 8_000;

/** 위치 서비스가 제때 답하지 않음. 권한 거부가 아니다. answered는 늦은 답이 오면 끝난다. */
export class LocationAnswerTimeout extends Error {
  constructor(readonly answered: Promise<unknown>) {
    super('위치 서비스가 답하지 않음');
  }
}

/** 권한이나 위치 켜짐을 확인할 때만 쓴다. 권한창을 띄우는 요청은 사람이 답할 때까지 기다려야 하므로 감싸지 않는다. */
export function withLocationAnswerLimit<T>(answer: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new LocationAnswerTimeout(answer.then(() => {}, () => {}))), LOCATION_ANSWER_LIMIT_MS);
    answer.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

// 이미 결정된 Android 권한을 다시 요청하면 Activity가 잠깐 비활성화될 수 있다.
export async function getOrRequestLocationPermission<T extends { status: string }>(
  read: () => Promise<T>,
  request: () => Promise<T>,
): Promise<T> {
  const permission = await withLocationAnswerLimit(read());
  return permission.status === 'undetermined' ? request() : permission;
}

// 지도 노출, 앱 활성, 길안내 소유권이 모두 맞을 때만 지도 센서를 사용한다.
export function shouldTrackUserLocation(enabled: boolean, appState: string | null, guiding: boolean): boolean {
  return enabled && appState === 'active' && !guiding;
}

export interface UserLocationSource {
  /** 권한을 확인하고 이용 기록을 남긴다. 실패하면 간격을 두고 다시 부른다. */
  requestPermission(): Promise<{ status: string }>;
  current(): Promise<Position>;
  watchPosition(callback: (position: Position) => void, onError: () => void): Promise<Subscription>;
  /** 갱신이 조용할 때 위치를 한 번 확인한다 */
  check(): Promise<Position>;
  /** 다시 시도해도 되는 기록 실패인지. 서버 한도에 걸렸으면 되풀이하지 않는다. */
  canRetry?(error: unknown): boolean;
  watchHeading(callback: (heading: Heading) => void): Promise<Subscription>;
}

function readHeading(sample: Heading): number | null {
  if (sample.accuracy === 0) return null;
  const angle = Number.isFinite(sample.trueHeading) && sample.trueHeading >= 0
    ? sample.trueHeading : sample.magHeading;
  return Number.isFinite(angle) && angle >= 0 ? angle % 360 : null;
}

const headingDelta = (from: number, to: number) => (to - from + 540) % 360 - 180;

// 북쪽을 최단 방향으로 지나고, 큰 회전은 연속 두 샘플이 맞을 때부터 표시한다.
export function smoothMapHeading(previous: number | null, sample: Heading, preceding?: Heading): number | null {
  const angle = readHeading(sample);
  if (angle === null) return previous;
  if (previous === null) return angle;
  const delta = headingDelta(previous, angle);
  if (Math.abs(delta) < 4) return previous;
  if (Math.abs(delta) > 55) {
    const last = preceding ? readHeading(preceding) : null;
    if (last === null || Math.abs(headingDelta(last, angle)) > 25) return previous;
  }
  const weight = Math.min(0.55, 0.20 + Math.abs(delta) / 180);
  return (previous + delta * weight + 360) % 360;
}

export function markerHeadingMotion(from: number, to: number) {
  const delta = headingDelta(from, to);
  if (delta === 0) return null;
  return (progress: number) => (from + delta * progress + 360) % 360;
}

// 오래된 캐시에서 최신 위치로 크게 바뀌면 중간 좌표를 그리지 않는다.
export const MARKER_GLIDE_LIMIT_M = 100;

export function markerPositionMotion(from: Position['coords'], to: Position['coords']) {
  const distance = haversine(from, to);
  if (!(distance > 0 && distance <= MARKER_GLIDE_LIMIT_M)) return null;
  return (progress: number) => ({
    latitude: from.latitude + (to.latitude - from.latitude) * progress,
    longitude: (from.longitude + headingDelta(from.longitude, to.longitude) * progress + 540) % 360 - 180,
  });
}

/** starting: 준비 중, live: 구독 중, stalled: 끊겨서 다시 시도를 기다리거나 그만둠 */
export type TrackingStatus = 'starting' | 'live' | 'stalled';

// 연속 실패의 재시도 간격. 다 쓰면 60초마다 하고, 합쳐 30번이면 멈춘다. 위치를 받으면 처음부터 센다.
const RETRY_DELAYS_MS = [3_000, 6_000, 12_000, 30_000];
const RETRY_INTERVAL_MS = 60_000;
const RETRY_LIMIT = 30;
// iOS는 오래 서 있으면 알림 없이 갱신을 멈출 수 있다. 정지 중의 침묵과 구별하려고 위치를 한 번만 확인하고,
// 실제로 움직였을 때만 구독을 새로 만든다.
const QUIET_CHECK_MS = 30_000;
const QUIET_MOVED_M = 10;

// 화면 종료와 비동기 native 구독 생성의 경합을 한 수명 안에서 처리한다.
export function startUserLocationTracking(
  source: UserLocationSource,
  onPosition: (position: Position['coords']) => void,
  onHeading: (heading: number) => void,
  onUnavailable: (error: unknown) => void,
  trackHeading = true,
  onStatus: (status: TrackingStatus) => void = () => {},
): () => void {
  let stopped = false;
  let retries = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let quietTimer: ReturnType<typeof setTimeout> | undefined;
  let watchId = 0;
  let shown: Position['coords'] | null = null;
  let positionSub: Subscription | null = null;
  let headingSub: Subscription | null = null;
  let shownHeading: number | null = null;
  let precedingHeading: Heading | undefined;
  let reported = false;
  const report = (error: unknown) => {
    if (stopped || reported) return;
    reported = true;
    onUnavailable(error);
  };

  const updatePosition = (position: Position) => {
    if (stopped) return;
    shown = position.coords;
    onPosition({ latitude: position.coords.latitude, longitude: position.coords.longitude });
  };

  const retryLater = (run: () => Promise<void>) => {
    if (stopped) return;
    onStatus('stalled');
    if (retries >= RETRY_LIMIT) return;
    retryTimer = setTimeout(() => { retryTimer = undefined; void run(); }, RETRY_DELAYS_MS[retries] ?? RETRY_INTERVAL_MS);
    retries += 1;
  };

  // 같은 이용 기록 안에서 위치 구독만 새로 만든다.
  const watch = async () => {
    const id = ++watchId;
    clearTimeout(quietTimer);
    positionSub?.remove();
    positionSub = null;
    const lost = () => {
      if (stopped || id !== watchId) return;
      watchId += 1;
      clearTimeout(quietTimer);
      positionSub?.remove();
      positionSub = null;
      retryLater(watch);
    };
    const checkWhenQuiet = () => {
      clearTimeout(quietTimer);
      quietTimer = setTimeout(async () => {
        const position = await source.check().catch(() => null);
        if (stopped || id !== watchId) return;
        if (position && (!shown || haversine(shown, position.coords) > Math.max(QUIET_MOVED_M, position.coords.accuracy ?? 0))) {
          updatePosition(position);
          void watch();
        } else checkWhenQuiet();
      }, QUIET_CHECK_MS);
    };
    try {
      const subscription = await source.watchPosition((position) => {
        if (stopped || id !== watchId) return;
        retries = 0;
        updatePosition(position);
        checkWhenQuiet();
      }, lost);
      if (stopped || id !== watchId) {
        subscription.remove();
        return;
      }
      positionSub = subscription;
      onStatus('live');
      checkWhenQuiet();
    } catch {
      lost();
    }
  };

  const start = async () => {
    try {
      let status: string;
      try {
        ({ status } = await source.requestPermission());
      } catch (error) {
        report(error);
        if (source.canRetry?.(error) ?? true) {
          retryLater(start);
          const waiting = retryTimer;
          // 늦게라도 답이 오면 남은 간격을 기다리지 않고 바로 잇는다.
          if (error instanceof LocationAnswerTimeout) void error.answered.then(() => {
            if (stopped || retryTimer !== waiting) return;
            clearTimeout(waiting);
            retryTimer = undefined;
            void start();
          });
        } else if (!stopped) onStatus('stalled');
        return;
      }
      if (stopped || status !== 'granted') return;

      // 기기 위치를 막 켠 직후에는 첫 조회가 실패할 수 있다. 알리되 구독은 이어 가서
      // 나중에 잡힌 위치를 받는다(NAV-201).
      try {
        updatePosition(await source.current());
      } catch (error) {
        report(error);
      }
      if (stopped) return;

      await watch();
      // 경로 미리보기는 최신 위치만 필요하고 방향 센서는 사용하지 않는다.
      if (stopped || !trackHeading) return;

      const heading = await source.watchHeading((value) => {
        if (stopped) return;
        const next = smoothMapHeading(shownHeading, value, precedingHeading);
        precedingHeading = value;
        if (next !== null && next !== shownHeading) {
          shownHeading = next;
          onHeading(next);
        }
      });
      if (stopped) {
        heading.remove();
        return;
      }
      headingSub = heading;
    } catch (error) {
      report(error);
    }
  };
  onStatus('starting');
  void start();

  return () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(retryTimer);
    clearTimeout(quietTimer);
    positionSub?.remove();
    headingSub?.remove();
    positionSub = null;
    headingSub = null;
  };
}
