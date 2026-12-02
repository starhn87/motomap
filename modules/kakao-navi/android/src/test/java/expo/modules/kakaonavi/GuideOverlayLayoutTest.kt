package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
import org.junit.Test

class GuideOverlayLayoutTest {
  @Test
  fun alternativeRouteSignMovesAboveTheLaneWhenItOverlaps() {
    assertEquals(0, laneNoticeShift(380f, 450f, 500, 576, 8, 100, 40))
    assertEquals(58, laneNoticeShift(480f, 550f, 500, 576, 8, 100, 40))
    assertEquals(0, laneNoticeShift(600f, 670f, 500, 576, 8, 100, 40))
  }

  @Test
  fun aShortWindowKeepsTheTurnNoticeClear() {
    assertEquals(518, laneNoticeShift(480f, 550f, 500, 576, 8, 440, 40))
  }
}
