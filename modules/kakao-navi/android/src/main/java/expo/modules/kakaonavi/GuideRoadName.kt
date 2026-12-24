package expo.modules.kakaonavi

import kotlin.math.hypot

/**
 * 하단에 보일 현재 도로명. SDK는 안내가 끝나면 도로명을 보내지 않으므로, 도착한 뒤에는 도착한 도로의 이름을
 * 그 자리에서 크게 벗어나지 않는 동안만 이어 쓴다. 좌표는 KATEC이라 차이가 곧 m다.
 */
internal class GuideRoadName {
  var name: String? = null
    private set
  private var arrivedAt: Pair<Double, Double>? = null

  fun update(next: String?, x: Double, y: Double, arrived: Boolean) {
    val road = next?.trim()?.takeIf { it.isNotEmpty() }
    if (!arrived || road != null) {
      name = road
      arrivedAt = null
      return
    }
    val anchor = arrivedAt ?: (x to y).also { arrivedAt = it }
    if (hypot(x - anchor.first, y - anchor.second) > HOLD_METERS) name = null
  }

  private companion object {
    const val HOLD_METERS = 100.0
  }
}
