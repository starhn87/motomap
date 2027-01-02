import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type BottomSheet from '@gorhom/bottom-sheet';
import type { SharedValue } from 'react-native-reanimated';

export function usePlaceSheetExit<T>(
  selectedPlace: T | null,
  selectionKey: string | null,
  animatedIndex: SharedValue<number>,
  onClose: () => void,
  replacing: boolean,
  onDeselect?: () => void,
) {
  const sheet = useRef<BottomSheet>(null);
  const [lastPlace, setLastPlace] = useState<T | null>(null);
  const closeRequestedFor = useRef<string | null>(null);
  const latest = useRef({ selectionKey, onClose, replacing });

  useLayoutEffect(() => {
    latest.current = { selectionKey, onClose, replacing };
  }, [selectionKey, onClose, replacing]);

  useLayoutEffect(() => {
    closeRequestedFor.current = null;
  }, [selectionKey]);

  useLayoutEffect(() => {
    if (selectedPlace !== null || replacing || animatedIndex.get() === -1) {
      setLastPlace(selectedPlace);
    }
  }, [selectedPlace, replacing, animatedIndex]);

  function requestClose() {
    if (selectionKey === null) return;
    // 선택을 먼저 풀면 시트는 선택이 없어진 것을 보고 내려간다. 다 내려갈 때까지 기다리면 핀이 시트보다 늦게 풀린다.
    if (onDeselect) {
      onDeselect();
      return;
    }
    closeRequestedFor.current = selectionKey;
    sheet.current?.close();
  }

  const finishClose = useCallback(() => {
    const { selectionKey, onClose } = latest.current;
    const requested = closeRequestedFor.current;
    closeRequestedFor.current = null;
    if (selectionKey === null) {
      setLastPlace(null);
    } else if (requested === selectionKey) {
      onClose();
    }
  }, []);

  function closeIfDeselected(index: number) {
    if (index >= 0 && latest.current.selectionKey === null) {
      sheet.current?.close(latest.current.replacing ? { duration: 0 } : undefined);
    }
  }

  // 지도 선택은 즉시 해제하되, 내려가는 시트는 닫힐 때까지 내용을 그린다.
  return {
    sheet,
    place: selectedPlace ?? (replacing ? null : lastPlace),
    requestClose,
    finishClose,
    closeIfDeselected,
  };
}
