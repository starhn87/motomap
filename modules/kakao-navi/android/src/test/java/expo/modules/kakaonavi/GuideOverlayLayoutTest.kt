package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class GuideOverlayLayoutTest {
  private val map = GuideBounds(0, 0, 400, 680)
  private val sign = GuideBounds(8, 130, 94, 250)
  private val lane = GuideBounds(120, 530, 310, 594)

  @Test
  fun projectedMarkerUsesItsBottomEdgeAndMovesDownWithPositiveOffset() {
    val mapBounds = GuideBounds(0, 24, 1080, 2295)
    val signBounds = GuideBounds(24, 764, 282, 1022)
    val original = alternativeRouteNoticeBounds(mapBounds, 154f, 870f, GuideOffset(0, 0), 435, 93)
    assertEquals(GuideBounds(-63, 801, 372, 894), original)
    val offset = placeAlternativeRouteNotice(original, mapBounds, listOf(signBounds), emptyList(), 24)
    assertEquals(GuideOffset(87, 245), offset)
    assertEquals(GuideBounds(24, 1046, 459, 1139),
      alternativeRouteNoticeBounds(mapBounds, 154f, 870f, checkNotNull(offset), 435, 93))
  }

  @Test
  fun overlappingNoticeMovesToLeftBelowRoadSigns() {
    val notice = GuideBounds(75, 210, 180, 270)
    assertEquals(GuideOffset(-67, 48), placeAlternativeRouteNotice(notice, map, listOf(sign), listOf(lane), 8))
  }

  @Test
  fun noticeFitsUnderVisibleTurnContentsAndAboveLanes() {
    val map = GuideBounds(0, 24, 1080, 2067)
    val sign = GuideBounds(24, 764, 282, 1022)
    val notice = GuideBounds(-63, 801, 372, 894)
    val arrow = GuideBounds(432, 940, 672, 1180)
    val distance = GuideBounds(327, 1186, 777, 1318)
    val lanes = listOf(GuideBounds(291, 1863, 462, 1941), GuideBounds(384, 1941, 696, 2055))
    assertNull(placeAlternativeRouteNotice(notice, map, listOf(sign),
      lanes + GuideBounds(327, 940, 777, 1726), 24))
    assertEquals(GuideOffset(87, 541),
      placeAlternativeRouteNotice(notice, map, listOf(sign), lanes + listOf(arrow, distance), 24))
  }

  @Test
  fun warningSignPlacesAnUnobstructedNoticeAtTheFirstSafePositionBelowIt() {
    val notice = GuideBounds(200, 410, 305, 470)
    assertEquals(GuideOffset(0, 0), placeAlternativeRouteNotice(notice, map, listOf(sign), listOf(lane), 8))
    assertEquals(GuideOffset(-192, -152),
      placeAlternativeRouteNotice(notice, map, listOf(sign), listOf(lane), 8, alignBelowSigns = true))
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
