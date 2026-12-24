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

  /** SDK의 Trip처럼 지난 경유지를 vias에서 passed로 옮긴다. */
  private class Trip(vias: List<IntPoint>) {
    val vias = vias.toMutableList()
    val passed = mutableListOf<IntPoint>()
    fun pass() { passed += vias.removeAt(0) }
  }

  private val stops = listOf(IntPoint(100, 100), IntPoint(500, 200), IntPoint(800, 500))

  @Test
  fun passedStopsAreNotSubtractedTwice() {
    for (count in 2..3) {
      val trip = Trip(stops.take(count))
      for (done in 0..count) {
        val now = guideVias(emptyList(), trip.vias, trip.passed)
        assertEquals("${count}개 중 ${done}개 통과", stops.subList(done, count), now.remaining)
        assertEquals("${count}개 중 ${done}개 통과", stops.take(done), now.passed)
        if (done < count) trip.pass()
      }
    }
    assertEquals(GuideVias<IntPoint>(emptyList(), emptyList()), guideVias<IntPoint>(emptyList(), null, null))
  }

  @Test
  fun editingAfterEachPassKeepsTheLaterStops() {
    for (count in 2..3) for (done in 1 until count) {
      val trip = Trip(stops.take(count))
      repeat(done) { trip.pass() }
      val opened = guideVias(emptyList(), trip.vias, trip.passed)
      // 목적지 변경: 남은 경유지를 그대로 다시 고른다.
      val chosen = opened.remaining
      assertEquals(chosen.indices.toList(), guideEditViaIndices(chosen, opened.remaining, opened.passed, trip.passed))
      // 주유소 '경유지로': 앞에 새 지점을 더해도 남은 경유지가 뒤에 남는다.
      val fuel = listOf(IntPoint(300, 900)) + opened.remaining
      assertEquals(fuel.indices.toList(), guideEditViaIndices(fuel, opened.remaining, opened.passed, trip.passed))
      // 새 경로를 기다리는 동안 다음 경유지를 지나면 그것만 뺀다.
      trip.pass()
      assertEquals(chosen.indices.drop(1), guideEditViaIndices(chosen, opened.remaining, opened.passed, trip.passed))
    }
  }

  @Test
  fun stopsPassedBeforeAnEditStayPassedInTheNextTrip() {
    val first = Trip(stops)
    first.pass()
    val opened = guideVias(emptyList(), first.vias, first.passed)
    val second = Trip(opened.remaining)
    assertEquals(opened, guideVias(opened.passed, second.vias, second.passed))
    second.pass()
    assertEquals(GuideVias(stops.drop(2), stops.take(2)), guideVias(opened.passed, second.vias, second.passed))
  }
}
