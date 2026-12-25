import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type BottomSheet from '@gorhom/bottom-sheet';
import type { SharedValue } from 'react-native-reanimated';

type SheetRef = RefObject<BottomSheet | null>;
type SheetKind = 'registered' | 'general';
type Position = { sheet: SheetRef; index: number };
export type PlaceSheetHandoff = {
  position: RefObject<Position | null>;
  /** 방금 보던 장소로 돌아올 때 켜 두면 첫 열림을 움직임 없이 보인다. */
  instant: RefObject<boolean>;
  hasSelectedPlace: boolean;
  presented: SheetKind | null;
  setPresented: (kind: SheetKind | null) => void;
};

const IMMEDIATE = { duration: 0 };

export function usePlaceSheetHandoff(hasSelectedPlace: boolean, openInstantly?: RefObject<boolean>): PlaceSheetHandoff {
  const position = useRef<Position | null>(null);
  const animated = useRef(false);
  const instant = openInstantly ?? animated;
  const [presented, setPresented] = useState<SheetKind | null>(null);
  useLayoutEffect(() => {
    if (!hasSelectedPlace) {
      position.current = null;
      setPresented(null);
    }
  }, [hasSelectedPlace]);
  return useMemo(() => ({ position, instant, hasSelectedPlace, presented, setPresented }), [hasSelectedPlace, presented, instant]);
}

export function usePlaceSheetPosition({
  selectionKey, initialIndex, reviewKey, replacing, holding, ready = true, handoff, kind, sheet, scrollRef, animatedIndex,
}: {
  selectionKey: string | null;
  initialIndex: number;
  reviewKey?: string;
  replacing: boolean;
  holding: boolean;
  ready?: boolean;
  handoff: PlaceSheetHandoff;
  kind: SheetKind;
  sheet: SheetRef;
  scrollRef: RefObject<{ scrollTo(options: { y: number; animated: boolean }): void } | null>;
  animatedIndex: SharedValue<number>;
}) {
  const { position, instant, setPresented } = handoff;
  const closeImmediately = selectionKey === null && replacing;
  useLayoutEffect(() => {
    if (!ready) return;
    if (selectionKey === null) {
      // 새 시트의 스냅이 완료되는 프레임까지 이전 배경이 남아 있어야 한다.
      if (!holding) sheet.current?.close(closeImmediately ? IMMEDIATE : undefined);
      return;
    }

    scrollRef.current?.scrollTo({ y: 0, animated: false });
    const previous = position.current;
    const openInstantly = instant.current;
    instant.current = false;
    const index = reviewKey ? initialIndex : previous?.index ?? initialIndex;
    const request = { sheet, index };
    position.current = request;

    if (previous) {
      sheet.current?.snapToIndex(index, IMMEDIATE);
      if (animatedIndex.get() === index) setPresented(kind);
      return;
    }
    // 첫 열림은 핸들과 컨테이너의 레이아웃이 적용된 뒤 시작한다.
    const frame = requestAnimationFrame(() => {
      if (position.current === request) sheet.current?.snapToIndex(index, openInstantly ? IMMEDIATE : undefined);
    });
    return () => cancelAnimationFrame(frame);
  }, [selectionKey, initialIndex, reviewKey, closeImmediately, holding, ready, position, instant, setPresented, kind, sheet, scrollRef, animatedIndex]);

  return (index: number) => {
    if (selectionKey !== null && index >= 0 && position.current?.sheet === sheet) {
      position.current.index = index;
      setPresented(kind);
    }
  };
}
