package expo.modules.kakaonavi

import kotlin.math.roundToInt

// 자차 표식이 짧은 막대 가운데에 있어도 위아래에 색이 남도록 트랙을 늘린다.
internal fun trafficRailTrackInset(height: Float, density: Float): Float =
  ((height - 30f * density) / 2f).coerceIn(density, 11f * density)

internal fun trafficRailTopInset(statusHeight: Int, landscape: Boolean, density: Float): Int {
  // 가로에서도 루트 패딩 아래에 남아 있는 상태 표시줄을 피한다.
  val belowStatus = statusHeight + (8 * density).roundToInt()
  return if (landscape) belowStatus else maxOf((16 * density).roundToInt(), belowStatus)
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
