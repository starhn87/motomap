// 360dp 갤럭시의 글자가 iPhone 16의 393pt 화면과 같은 비율로 보이게 한다.
const IPHONE_REFERENCE_WIDTH = 393;
const MIN_ANDROID_TEXT_SCALE = 0.9;
const MIN_ADAPTED_FONT_SIZE = 12;
// 같은 폭의 화면에서 Android가 올림한 글자 크기를 iOS에 가깝게 보정한다.
const ANDROID_FONT_CALIBRATION = 0.98;

// iPhone에서 지도 위 검색창과 필터는 자리가 정해져 있어 일반 설정의 가장 큰 글자(1.353배)를 넘는 확대만 여기서 멈춘다.
export const HOME_MAP_FONT_SCALE_LIMIT = 1.5;

export function getAndroidTypographyScale(width: number): number {
  if (!(width > 0)) return 1;
  const widthScale = Math.min(1, width / IPHONE_REFERENCE_WIDTH);
  return Math.max(MIN_ANDROID_TEXT_SCALE, widthScale * ANDROID_FONT_CALIBRATION);
}

export function fitTextToAndroidWidth(
  fontSize: number | undefined,
  lineHeight: number | undefined,
  scale: number,
) {
  if (scale === 1 || fontSize === undefined || fontSize <= 0) return undefined;
  const size = fontSize <= MIN_ADAPTED_FONT_SIZE
    ? fontSize * ANDROID_FONT_CALIBRATION
    : Math.max(MIN_ADAPTED_FONT_SIZE, fontSize * scale);
  return lineHeight === undefined
    ? { fontSize: size }
    : { fontSize: size, lineHeight: lineHeight * (size / fontSize) };
}
