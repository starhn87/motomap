package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class GuideOverlayLayoutTest {
  private val map = GuideBounds(0, 0, 400, 680)
  private val sign = GuideBounds(8, 130, 94, 250)
  private val lane = GuideBounds(120, 530, 310, 594)

  @Test
  fun overlappingNoticeMovesToLeftBelowRoadSigns() {
    val notice = GuideBounds(75, 210, 180, 270)
    assertEquals(GuideOffset(-67, 48), placeAlternativeRouteNotice(notice, map, listOf(sign), listOf(lane), 8))
  }

  @Test
  fun shiftingLeftClearsLanesWithoutMovingTheNoticeTowardsTheSigns() {
    val notice = GuideBounds(170, 505, 275, 565)
    assertEquals(GuideOffset(-162, 0), placeAlternativeRouteNotice(notice, map, listOf(sign),
      listOf(lane.copy(left = 128)), 8))
    assertEquals(GuideOffset(-162, 97), placeAlternativeRouteNotice(notice, map, listOf(sign),
      listOf(lane), 8))
  }

  @Test
  fun wideLanesUseTheSpaceAboveThemButStillBelowTheSigns() {
    val notice = GuideBounds(170, 560, 275, 620)
    val wideLane = GuideBounds(0, 530, 400, 594)
    val shortMap = map.copy(bottom = 650)
    assertEquals(GuideOffset(-162, -302), placeAlternativeRouteNotice(notice, shortMap,
      listOf(sign), listOf(wideLane), 8))
  }

  @Test
  fun fullWindowAndShortWindowRespectTheFooterAndSafetyInformation() {
    val notice = GuideBounds(135, 410, 240, 470)
    assertEquals(GuideOffset(0, 0), placeAlternativeRouteNotice(notice, map, listOf(sign), listOf(lane), 8))
    assertNull(placeAlternativeRouteNotice(GuideBounds(75, 210, 180, 270), map.copy(bottom = 300),
      listOf(sign), listOf(lane), 8))
  }
}
