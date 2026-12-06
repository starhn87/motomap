// 360dp 갤럭시의 글자가 iPhone 16의 393pt 화면과 같은 비율로 보이게 한다.
const IPHONE_REFERENCE_WIDTH = 393;
const MIN_ANDROID_TEXT_SCALE = 0.9;
const MIN_ADAPTED_FONT_SIZE = 12;

export function getAndroidTypographyScale(width: number): number {
  if (!(width > 0)) return 1;
  return Math.max(MIN_ANDROID_TEXT_SCALE, Math.min(1, width / IPHONE_REFERENCE_WIDTH));
}

export function fitTextToAndroidWidth(
  fontSize: number | undefined,
  lineHeight: number | undefined,
  scale: number,
) {
  if (scale === 1 || fontSize === undefined || fontSize <= MIN_ADAPTED_FONT_SIZE) return undefined;
  const size = Math.max(MIN_ADAPTED_FONT_SIZE, fontSize * scale);
  return lineHeight === undefined
    ? { fontSize: size }
    : { fontSize: size, lineHeight: lineHeight * (size / fontSize) };
}
