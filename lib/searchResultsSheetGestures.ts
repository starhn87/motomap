import { useCallback } from 'react';
import {
  ANIMATION_SOURCE,
  GESTURE_SOURCE,
  useBottomSheetInternal,
  useGestureEventsHandlersDefault,
  type GestureEventHandlerCallbackType,
} from '@gorhom/bottom-sheet';
import { useSharedValue } from 'react-native-reanimated';

export const SEARCH_RESULTS_MIDDLE_SNAP_INDEX = 1;
/**
 * 이만큼 옮기면 그 방향으로 한 단계 간다. 제스처가 잡히기 전 10~19pt는 전달되지 않아 손가락으로는 40pt(약 7mm) 안팎이다.
 * 손을 멈추며 놓으면 속도가 거의 없으므로 거리만으로도 넘을 수 있어야 한다.
 */
const SWIPE_DISTANCE = 20;
/** 이 속도로 튕기면 전달된 거리가 짧아도 한 단계 간다. 빠른 쓸기는 40pt를 옮겨도 0~10pt만 전달된다. */
const FLICK_SPEED = 400;
/** 가던 방향에서 이만큼 되돌아오면 취소로 본다. */
const RETURN_DISTANCE = 16;
/** 라이브러리가 놓는 속도로 도착점을 어림할 때 쓰는 값이다. */
const VELOCITY_REACH = 0.2;

function nearest(position: number, detents: readonly number[]) {
  'worklet';
  return detents.reduce((best, detent) => (Math.abs(detent - position) < Math.abs(best - position) ? detent : best));
}

/** 짧게 쓸어도 한 단계씩 움직인다. 길거나 빠르게 끌면 라이브러리와 같은 식으로 더 멀리 간다. */
export function useSearchResultsSheetGestures() {
  const handlers = useGestureEventsHandlersDefault();
  const { handleOnStart, handleOnChange, handleOnEnd } = handlers;
  const {
    animatedPosition, animatedDetentsState, animatedScrollableState, isInTemporaryPosition, animateToPosition,
  } = useBottomSheetInternal();
  const startPosition = useSharedValue(0);
  const highestReach = useSharedValue(0);
  const lowestReach = useSharedValue(0);
  const scrollsList = useSharedValue(false);

  const start: GestureEventHandlerCallbackType = useCallback((source, event) => {
    'worklet';
    handleOnStart(source, event);
    startPosition.value = animatedPosition.value;
    highestReach.value = 0;
    lowestReach.value = 0;
    scrollsList.value = false;
  }, [animatedPosition, handleOnStart, highestReach, lowestReach, scrollsList, startPosition]);

  /** 이번 동작이 다 펼친 채 목록을 스크롤한 것인지 본다. */
  const track = useCallback((source: GESTURE_SOURCE, translationY: number) => {
    'worklet';
    highestReach.value = Math.min(highestReach.value, translationY);
    lowestReach.value = Math.max(lowestReach.value, translationY);
    // 라이브러리는 목록 위치를 끌기 시작할 때만 갱신한다. 시작할 때 맨 위였다가 위로 민 경우는 움직인 방향으로 안다.
    return source === GESTURE_SOURCE.CONTENT
      && startPosition.value === animatedDetentsState.get().highestDetentPosition
      && (animatedScrollableState.get().contentOffsetY > 0 || highestReach.value <= -RETURN_DISTANCE);
  }, [animatedDetentsState, animatedScrollableState, highestReach, lowestReach, startPosition]);

  const change: GestureEventHandlerCallbackType = useCallback((source, event) => {
    'worklet';
    // 목록을 스크롤한 동작은 맨 위에 닿은 뒤에도 시트를 끌지 않는다.
    scrollsList.value = track(source, event.translationY);
    if (!scrollsList.value) handleOnChange(source, event);
  }, [handleOnChange, scrollsList, track]);

  const end: GestureEventHandlerCallbackType = useCallback((source, event) => {
    'worklet';
    const { detents } = animatedDetentsState.get();
    if (!detents?.length || isInTemporaryPosition.value) {
      handleOnEnd(source, event);
      return;
    }
    const { translationX, translationY, velocityX, velocityY } = event;
    if (track(source, translationY)) scrollsList.value = true;
    // 화면이 버벅이면 마지막 이동이 합쳐져 시트가 덜 따라온 채 놓인다. 그래서 시트 위치가 아니라 손가락이 옮긴 거리로 본다.
    const position = Math.min(Math.max(startPosition.value + translationY, detents[detents.length - 1]), detents[0]);
    const moved = position - startPosition.value;
    const origin = nearest(startPosition.value, detents);
    const settle = (destination: number) => {
      'worklet';
      if (destination !== animatedPosition.value) animateToPosition(destination, ANIMATION_SOURCE.GESTURE, velocityY / 2);
    };

    const short = Math.abs(moved) < SWIPE_DISTANCE;
    const flicked = Math.abs(velocityY) >= FLICK_SPEED;
    const sideways = Math.abs(translationX) > Math.abs(translationY) || (short && Math.abs(velocityX) > Math.abs(velocityY));
    if (scrollsList.value || (short && !flicked) || sideways) {
      settle(origin);
      return;
    }

    const projected = position + VELOCITY_REACH * velocityY;
    const returnedFromUp = (highestReach.value <= -RETURN_DISTANCE && translationY - highestReach.value >= RETURN_DISTANCE)
      || (moved < 0 && velocityY >= FLICK_SPEED);
    const returnedFromDown = (lowestReach.value >= RETURN_DISTANCE && lowestReach.value - translationY >= RETURN_DISTANCE)
      || (moved > 0 && velocityY <= -FLICK_SPEED);
    if (returnedFromUp || returnedFromDown) {
      // 되돌린 끌기는 놓은 곳에서 가까운 단계에 두되, 되돌린 속도로 처음 단계를 지나치지 않는다.
      let destination = projected;
      if (returnedFromUp) destination = Math.min(destination, origin);
      if (returnedFromDown) destination = Math.max(destination, origin);
      settle(nearest(destination, detents));
      return;
    }

    // 라이브러리처럼 놓는 속도까지 더한 곳에서 가까운 단계로 가되, 처음 단계에는 머물지 않는다.
    const direction = Math.sign(moved || velocityY);
    const further = detents.filter((detent) => (detent - origin) * direction > 0);
    settle(nearest(projected, further.length > 0 ? further : detents));
  }, [
    animateToPosition, animatedDetentsState, animatedPosition, handleOnEnd, highestReach, isInTemporaryPosition,
    lowestReach, scrollsList, startPosition, track,
  ]);

  return { ...handlers, handleOnStart: start, handleOnChange: change, handleOnEnd: end };
}
