package expo.modules.kakaonavi

import kotlin.math.ceil
import kotlin.math.roundToInt

// 자차 표식이 짧은 막대 가운데에 있어도 위아래에 색이 남도록 트랙을 늘린다.
internal fun trafficRailTrackInset(height: Float, density: Float): Float =
  ((height - 30f * density) / 2f).coerceIn(density, 11f * density)

internal fun trafficRailTopInset(rootPaddingTop: Int, statusTop: Int, landscape: Boolean, density: Float): Int {
  if (landscape) {
    // 상태 표시줄/컷아웃과 루트 패딩은 같은 원점에서 비교한다. 자차 원의 2dp 돌출도 확보한다.
    return maxOf(rootPaddingTop + ceil(2 * density).toInt(), statusTop + (4 * density).roundToInt())
  }
  val statusBelowPadding = (statusTop - rootPaddingTop).coerceAtLeast(0)
  return rootPaddingTop + maxOf((16 * density).roundToInt(), statusBelowPadding + (8 * density).roundToInt())
}

internal fun reservePortraitTrafficPicture(
  slot: GuideScreenBounds,
  previous: GuideScreenBounds?,
  current: GuideScreenBounds,
  density: Float,
): GuideScreenBounds {
  // 같은 화면의 더 넓은 그림 영역을 유지하되 그 아래에 막대가 들어갈 때만 적용한다.
  val minimum = (32 * density).roundToInt() + (8 * density).roundToInt()
  return previous?.takeIf { it.bottom > current.bottom && it.bottom <= slot.bottom - minimum } ?: current
}

internal fun trafficRailHeight(
  slot: GuideScreenBounds,
  controls: List<GuideScreenBounds>,
  reservedPicture: GuideScreenBounds?,
  density: Float,
): Int {
  val clearance = (8 * density).roundToInt()
  fun topBelow(top: Float, obstacle: GuideScreenBounds): Float =
    if (obstacle.right > slot.left && obstacle.left < slot.right && obstacle.top < slot.bottom) {
      maxOf(top, obstacle.bottom + clearance)
    } else top

  val normalTop = controls.fold(slot.top, ::topBelow)
  val top = reservedPicture?.let { topBelow(normalTop, it) } ?: normalTop
  val height = (slot.bottom - top).toInt()
  // 그림 아래에 진행 표식과 짧은 트랙이 들어가면 막대를 남긴다.
  val threshold = ((if (top > normalTop) 32 else 80) * density).roundToInt()
  return if (height >= threshold) height else 0
}
