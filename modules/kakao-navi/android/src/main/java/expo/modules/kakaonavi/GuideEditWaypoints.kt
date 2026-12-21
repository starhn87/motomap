package expo.modules.kakaonavi

import com.kakaomobility.knsdk.common.util.IntPoint
import kotlin.math.hypot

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
