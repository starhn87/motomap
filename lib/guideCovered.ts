import { AppState } from 'react-native';

/** 안내 화면이 앞으로 나온 뒤 첫 화면을 그리고 전환을 마칠 때까지의 여유 */
export const GUIDE_DRAWN_MS = 1000;
/** 신호가 오지 않아도 진행하는 최대 시간 */
const GUIDE_COVER_LIMIT_MS = 5000;

/**
 * Android 길안내는 따로 떠 있는 화면이다. 그 화면이 앱을 덮을 때까지 기다린다(NAV-209).
 * 안내 화면으로 넘어가면 앱 상태가 뒤로 갔다가(background) 안내 화면이 앞에 나오면서 다시 active가 된다.
 * 안내 화면을 부르기 전에 호출한다.
 */
export function waitForGuideCover(): Promise<void> {
  return new Promise((resolve) => {
    let left = false;
    let drawn: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      subscription.remove();
      clearTimeout(limit);
      clearTimeout(drawn);
      resolve();
    };
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') left = true;
      else if (left && !drawn) drawn = setTimeout(finish, GUIDE_DRAWN_MS);
    });
    const limit = setTimeout(finish, GUIDE_COVER_LIMIT_MS);
  });
}
