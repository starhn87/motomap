import type { RefObject } from 'react';
import type { View } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

/** 미리보기 지도를 화면에 보이던 그대로 그림 파일로 남긴다. 실패하면 null */
export async function capturePreviewMap(map: RefObject<View | null>): Promise<string | null> {
  try {
    return await captureRef(map, { format: 'jpg', quality: 0.9, result: 'tmpfile' });
  } catch {
    return null;
  }
}

export const releasePreviewMapShot = (uri: string) => releaseCapture(uri);
