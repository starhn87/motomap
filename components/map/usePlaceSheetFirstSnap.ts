import { useLayoutEffect, useState } from 'react';
import type { SharedValue } from 'react-native-reanimated';

export function usePlaceSheetFirstSnap(
  selectionKey: string | null,
  initialIndex: number,
  animatedIndex: SharedValue<number>,
) {
  const [settledKey, setSettledKey] = useState<string | null>(null);
  useLayoutEffect(() => {
    // 열린 시트에서 같은 스냅으로 장소를 바꾸면 onChange가 다시 오지 않는다.
    const index = animatedIndex.get();
    if (selectionKey === null && index === -1) {
      setSettledKey(null);
    } else if (selectionKey !== null && index === initialIndex) {
      setSettledKey(selectionKey);
    }
  }, [selectionKey, initialIndex, animatedIndex]);

  return {
    // 닫히는 동안에는 마지막 상세 본문을 유지한다.
    contentReady: settledKey !== null && (selectionKey === null || selectionKey === settledKey),
    onSnap(index: number) {
      if (index >= 0 && selectionKey !== null) setSettledKey(selectionKey);
      else if (index === -1 && selectionKey === null) setSettledKey(null);
    },
  };
}
