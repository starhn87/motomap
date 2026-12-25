import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { confirmLaunchWarnings, getLaunchCheck, MODAL_CLOSE_MS, type LaunchWarning } from '@/lib/navigation';

/**
 * 미리보기 위에서 이어 가는 출발 전 날씨·위험 확인(NAV-209).
 * 화면이 다 나타나고(shown) 위에 검색 창이 없을 때(modalOpen) 묻는다. 확인이 끝나기 전에는 checked가 거짓이라 안내를 시작하지 않는다.
 */
export function useLaunchCheck(token: unknown, shown: boolean, modalOpen: boolean, onCancel: () => void) {
  const [check] = useState(() => getLaunchCheck(token));
  const [warnings, setWarnings] = useState<LaunchWarning[] | null>(null);
  const [checked, setChecked] = useState(!check);
  const [settleWhenShown, setSettleWhenShown] = useState(false);
  const cancel = useRef(onCancel);
  cancel.current = onCancel;
  const asked = useRef(false);
  const hadModal = useRef(false);

  useEffect(() => {
    if (!check) return;
    let active = true;
    void check.warnings.then((found) => {
      if (!active) return;
      if (found.length) setWarnings(found);
      else {
        setChecked(true);
        // 끝났다고 알리면 덮고 있던 검색 창이 닫힌다. 조회가 화면보다 먼저 끝나도 Android는 화면이 나타난 뒤에 알린다.
        if (Platform.OS === 'android') setSettleWhenShown(true);
        else check.settle(true);
      }
    });
    // 묻기 전에 닫고 나가도 미리보기에는 들어왔던 것이다.
    return () => { active = false; check.settle(true); };
  }, [check]);

  useEffect(() => {
    if (settleWhenShown && shown) check?.settle(true);
  }, [settleWhenShown, shown, check]);

  useEffect(() => {
    if (modalOpen) hadModal.current = true;
    if (!shown || modalOpen || !check || !warnings || asked.current) return;
    const timer = setTimeout(() => {
      asked.current = true;
      void confirmLaunchWarnings(warnings).then((go) => {
        check.settle(go);
        // 막 닫힌 확인 창 위로 다음 창이 뜨지 못하므로, 기다리던 안내 시작도 그 뒤에 잇는다.
        if (go) setTimeout(() => setChecked(true), MODAL_CLOSE_MS);
        else cancel.current();
      });
    }, hadModal.current ? MODAL_CLOSE_MS : 0);
    return () => clearTimeout(timer);
  }, [shown, modalOpen, check, warnings]);

  const ready = useCallback(() => check?.ready(), [check]);
  return { checked, ready };
}
