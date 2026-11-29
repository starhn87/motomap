import { NaverMapMarkerOverlay, type NaverMapMarkerOverlayProps } from '@mj-studio/react-native-naver-map';
import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

const FADE_MS = 180;
const STEPS = 6;
const fades = new Set<(time: number) => void>();
let frame: number | undefined;

function tick(time: number) {
  for (const fade of fades) fade(time);
  frame = fades.size ? requestAnimationFrame(tick) : undefined;
}

export default function FadingMapMarker({
  alpha = 1, fadeIn = true, ...props
}: NaverMapMarkerOverlayProps & { fadeIn?: boolean }) {
  const reduced = useReducedMotion();
  const finished = useRef(!fadeIn || reduced);
  const [step, setStep] = useState(finished.current ? STEPS : 0);

  useEffect(() => {
    if (finished.current || !fadeIn || reduced) {
      finished.current = true;
      setStep(STEPS);
      return;
    }
    let start: number | undefined;
    let previous = 0;
    const fade = (time: number) => {
      start ??= time;
      const next = Math.min(STEPS, Math.floor((time - start) / (FADE_MS / STEPS)));
      if (next !== previous) {
        previous = next;
        setStep(next);
      }
      if (next === STEPS) {
        finished.current = true;
        fades.delete(fade);
      }
    };
    fades.add(fade);
    frame ??= requestAnimationFrame(tick);
    return () => { fades.delete(fade); };
  }, [fadeIn, reduced]);

  // 지도가 그리는 정적 아이콘과 캡션의 불투명도만 변경한다.
  const opacity = fadeIn && !reduced ? 1 - 0.80 * (1 - step / STEPS) ** 2 : 1;
  return <NaverMapMarkerOverlay {...props} alpha={alpha * opacity} />;
}
