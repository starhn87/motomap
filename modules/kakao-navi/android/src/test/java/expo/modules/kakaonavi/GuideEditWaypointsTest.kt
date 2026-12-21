package expo.modules.kakaonavi

import com.kakaomobility.knsdk.common.util.IntPoint
import org.junit.Assert.assertEquals
import org.junit.Test

class GuideEditWaypointsTest {
  @Test
  fun passingAnOldViaDuringRouteCalculationKeepsNewAndLaterStops() {
    val approaching = IntPoint(100, 100)
    val added = IntPoint(500, 200)
    val later = IntPoint(800, 500)
    val selected = listOf(added, approaching, later)
    val preview = listOf(approaching, later)
    assertEquals(listOf(0, 1, 2), guideEditViaIndices(selected, preview, emptyList(), emptyList()))
    assertEquals(listOf(0, 2), guideEditViaIndices(selected, preview, emptyList(), listOf(IntPoint(102, 101))))
  }

  @Test
  fun repeatedViaIsOnlyRemovedOnceAndPriorHistoryDoesNotRemoveNewStops() {
    val loop = IntPoint(100, 100)
    val added = IntPoint(500, 100)
    val previous = IntPoint(800, 100)
    val selected = listOf(loop, added, loop)
    val preview = listOf(loop, loop)
    val history = listOf(previous, loop)
    val now = listOf(previous, added, loop, loop)
    assertEquals(listOf(1, 2), guideEditViaIndices(selected, preview, history, now))
  }
}
