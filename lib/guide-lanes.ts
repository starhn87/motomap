// KNSDK의 turnType 하위 6비트와 highlightType 1~6은 같은 순서다.
const LANE_DIRECTIONS = [
  { label: '유턴', icon: 'arrow-u-left-top' },
  { label: '좌회전', icon: 'arrow-left-top' },
  { label: '왼쪽 분기', icon: 'arrow-top-left' },
  { label: '직진', icon: 'arrow-up-bold' },
  { label: '오른쪽 분기', icon: 'arrow-top-right' },
  { label: '우회전', icon: 'arrow-right-top' },
] as const;

export type GuideLane = {
  turnType: number;
  highlightType: number;
  suggest: number;
  busType: number;
};

export type GuideLanes = {
  distance: number;
  turnCode: number;
  lanes: GuideLane[];
};

const turnDirections: Readonly<Partial<Record<number, number>>> = {
  0: 3, // 직진
  1: 1, // 좌회전
  2: 5, // 우회전
  3: 0, // 유턴
  5: 2, // 왼쪽 분기
  6: 4, // 오른쪽 분기
};

export function guideLaneDirections(lane: GuideLane, turnCode: number) {
  const allowed = LANE_DIRECTIONS.filter((_, index) => (lane.turnType & (1 << index)) !== 0);
  const direction = turnDirections[turnCode];
  // 회전 코드, 허용 방향, 진행 표시가 일치하는 일반 차로에서만 진행 화살표를 강조한다.
  const compatible = lane.busType === 0 &&
    direction !== undefined && lane.highlightType === direction + 1 &&
    (lane.turnType & (1 << direction)) !== 0
    ? LANE_DIRECTIONS[direction]
    : undefined;
  return { allowed, compatible, recommended: compatible !== undefined && lane.suggest === 1 };
}
