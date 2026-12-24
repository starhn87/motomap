package expo.modules.kakaonavi

import com.kakaomobility.knsdk.common.util.IntPoint
import kotlin.math.hypot

internal data class GuideVias<T>(val remaining: List<T>, val passed: List<T>)

/**
 * 안내 중 남은 경유지와 지난 경유지. SDK는 경유지를 지나면 vias에서 빼 passedVias로 옮기므로 vias가 이미 남은
 * 목록이다. 지난 수만큼 한 번 더 빼면 다음 경유지가 사라진다. [earlier]는 이 Trip 전에 지난 경유지다.
 * 미리보기가 들고 있는 동안에도 SDK 목록은 바뀌므로 복사해서 준다.
 */
internal fun <T> guideVias(earlier: List<T>, tripVias: List<T>?, tripPassed: List<T>?): GuideVias<T> =
  GuideVias(tripVias.orEmpty().toList(), earlier + tripPassed.orEmpty())

internal fun guideEditViaIndices(
  selected: List<IntPoint>,
  previewRemaining: List<IntPoint>,
  previewPassed: List<IntPoint>,
  currentPassed: List<IntPoint>,
): List<Int> {
  fun IntPoint.isNear(other: IntPoint) =
    hypot(x.toDouble() - other.x, y.toDouble() - other.y) < 5.0

  val previous = previewPassed.toMutableList()
  val newlyPassed = currentPassed.filter { point ->
    val index = previous.indexOfFirst { it.isNear(point) }
    if (index >= 0) previous.removeAt(index)
    index < 0
  }.toMutableList()
  return selected.indices.filter { index ->
    val point = selected[index]
    if (previewRemaining.none { it.isNear(point) }) return@filter true
    val passed = newlyPassed.indexOfFirst { it.isNear(point) }
    if (passed >= 0) newlyPassed.removeAt(passed)
    passed < 0
  }
}
