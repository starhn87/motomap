import { useEffect, useRef, useState } from 'react';
import { Keyboard } from 'react-native';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';

import { toast } from '@/lib/toast';

// 음성 검색 — 장갑을 낀 채로 타이핑하기 어려운 상황을 위한 입력 수단.
// 지도 탭의 검색바와 검색 화면이 함께 쓴다.
//
// 인식 이벤트는 화면이 아니라 모듈 단위로 오는데, /search 를 push 해도 지도 탭은
// 그 아래 살아 있다 → 가드가 없으면 한 번의 인식에 두 화면이 같이 반응한다.
// 내가 시작한 세션일 때만 처리한다.
export function useVoiceSearch(onResult: (text: string, isFinal: boolean) => void, onIssue?: (message: string) => void) {
  const [listening, setListening] = useState(false);
  const mine = useRef(false);
  const requestGeneration = useRef(0);
  const reportIssue = (message: string) => {
    if (onIssue) onIssue(message);
    else toast.error(message);
  };

  useSpeechRecognitionEvent('start', () => {
    if (mine.current) setListening(true);
  });
  useSpeechRecognitionEvent('end', () => {
    if (!mine.current) return;
    mine.current = false;
    setListening(false);
  });
  useSpeechRecognitionEvent('result', (e) => {
    if (!mine.current) return;
    const transcript = e.results[0]?.transcript ?? '';
    if (transcript) onResult(transcript, e.isFinal);
  });
  useSpeechRecognitionEvent('error', (e) => {
    if (!mine.current) return;
    mine.current = false;
    setListening(false);
    if (e.error === 'aborted') return;
    if (e.error === 'no-speech') {
      onIssue?.('음성을 듣지 못했어요. 마이크를 눌러 다시 시도해 주세요.');
      return;
    }
    if (e.error === 'not-allowed') {
      reportIssue('마이크·음성 인식 권한이 필요해요.');
      return;
    }
    // 인식기 자체가 없는 환경(시뮬레이터 등)과 일시적 실패를 구분한다
    if (e.error === 'service-not-allowed' || e.error === 'audio-capture') {
      reportIssue('이 기기에서는 음성 검색을 쓸 수 없어요.');
      return;
    }
    reportIssue('음성을 알아듣지 못했어요. 다시 시도해 주세요.');
  });

  // 화면을 벗어날 때 마이크를 놓지 않으면 녹음이 남는다 — 남의 세션은 건드리지 않는다
  useEffect(() => {
    return () => {
      requestGeneration.current += 1;
      if (mine.current) ExpoSpeechRecognitionModule.abort();
    };
  }, []);

  const toggle = async () => {
    if (listening) {
      ExpoSpeechRecognitionModule.stop();
      return;
    }
    const generation = ++requestGeneration.current;
    const { granted } = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (generation !== requestGeneration.current) return;
    if (!granted) {
      reportIssue('설정에서 마이크·음성 인식 권한을 켜주세요.');
      return;
    }
    mine.current = true;
    // 말하는 동안 키보드가 화면을 덮고 있을 이유가 없다
    Keyboard.dismiss();
    // 치던 검색어는 비우고 시작한다 — 말한 내용으로 갈아끼우는 동작이라
    // 첫 중간 결과가 올 때까지 옛 글자가 남아 있으면 어색하다. 인식된 게
    // 아직 없다는 뜻이므로 결과 콜백을 빈 문자열로 부른다(중간 결과 취급).
    onResult('', false);
    // interimResults 로 말하는 중에도 인식 상태가 보인다
    ExpoSpeechRecognitionModule.start({ lang: 'ko-KR', interimResults: true, continuous: false });
  };

  const stop = () => {
    requestGeneration.current += 1;
    if (!mine.current) return;
    mine.current = false;
    ExpoSpeechRecognitionModule.abort();
    setListening(false);
  };

  return { listening, toggle, stop };
}
