package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class GuidePictureLayoutTest {
  private val fuel = GuideFuelButtonBounds(GuideScreenBounds(300f, 80f, 348f, 128f), 460f)

  @Test
  fun visibleSpeedNumberLeavesRoomBelowItForTheOriginalJunctionPicture() {
    val sdk = GuideScreenBounds(476f, 0f, 700f, 224f)
    val area = GuideScreenBounds(0f, 20f, 700f, 350f)
    val rail = GuideScreenBounds(676f, 20f, 688f, 350f)
    val controls = listOf(
      GuideScreenBounds(585f, 20f, 652f, 64f),
      GuideScreenBounds(313f, 160f, 373f, 220f),
      GuideScreenBounds(12f, 20f, 224f, 125f),
      GuideScreenBounds(260f, 240f, 428f, 292f),
    )
    val plan = landscapeJunctionPicture(sdk, area, rail, controls, 8f, GuidePictureSize(62, 42))!!
    assertEquals(GuideScreenBounds(444f, 72f, 668f, 296f), plan.frame)
    assertNull(plan.artworkSize)
    assertNull(plan.railObstruction)
    val sign = GuideScreenBounds(470f, 100f, 661f, 260f)
    val withSign = landscapeJunctionPicture(sdk, area, rail, controls + sign, 8f, GuidePictureSize(62, 42))!!
    assertTrue(withSign.artworkSize!!.width < 224)
    assertTrue(withSign.frame.right <= sign.left - 8f || withSign.frame.bottom <= sign.top - 8f ||
      withSign.frame.left >= sign.right + 8f || withSign.frame.top >= sign.bottom + 8f)
    assertEquals(trafficRailHeight(rail, emptyList(), plan.railObstruction, 1f),
      trafficRailHeight(rail, emptyList(), withSign.railObstruction, 1f))
  }

  @Test
  fun overlappingPictureMovesDownToEightDpBelowTheButton() {
    val picture = GuideScreenBounds(136f, 116f, 360f, 340f)
    assertEquals(20f, pictureOffsetBelowFuel(picture, fuel, 8f), 0f)
  }

  @Test
  fun missingOrNonOverlappingPictureStaysInItsSdkPosition() {
    val beside = GuideScreenBounds(100f, 116f, 300f, 340f)
    val below = GuideScreenBounds(136f, 128f, 360f, 352f)
    assertEquals(0f, pictureOffsetBelowFuel(beside, fuel, 8f), 0f)
    assertEquals(0f, pictureOffsetBelowFuel(below, fuel, 8f), 0f)
    assertEquals(0f, pictureOffsetBelowFuel(null, fuel, 8f), 0f)
    assertEquals(0f, pictureOffsetBelowFuel(beside, null, 8f), 0f)
  }

  @Test
  fun portraitJunctionKeepsClearanceWhenThePictureStartsJustBelowFuel() {
    val almostClear = GuideScreenBounds(136f, 131f, 360f, 355f)
    assertEquals(GuideScreenBounds(136f, 136f, 360f, 360f), portraitJunctionPicture(almostClear, fuel, 8f))
    assertEquals(almostClear, portraitJunctionPicture(almostClear, fuel.copy(pictureBottomLimit = 358f), 8f))
  }

  @Test
  fun predictsTheSdkPictureSizeBeforeItsContainerIsLaidOut() {
    assertEquals(224, junctionPictureSize(320, 224, 270, 136))
    assertEquals(257, junctionPictureSize(393, 224, 270, 136))
    assertEquals(270, junctionPictureSize(600, 224, 270, 136))
    assertEquals(591, junctionPictureSize(945, 588, 709, 354))
  }

  @Test
  fun searchesEverySideOfActualObstaclesBeforeShrinkingTheOriginal() {
    val sdk = GuideScreenBounds(650f, 10f, 900f, 260f)
    val rail = GuideScreenBounds(864f, 8f, 888f, 360f)
    val area = GuideScreenBounds(0f, 0f, 900f, 432f)
    val meter = GuideScreenBounds(770f, 28f, 856f, 76f)
    val vehicle = GuideScreenBounds(405f, 150f, 535f, 290f)
    val plan = landscapeJunctionPicture(sdk, area, rail, listOf(meter, vehicle), 8f, GuidePictureSize(62, 42))!!
    assertEquals(GuideScreenBounds(606f, 84f, 856f, 334f), plan.frame)
    assertNull(plan.artworkSize)
  }

  @Test
  fun shrinksToTheLargestSafeRectangleWithTheOriginalAspectRatio() {
    val sdk = GuideScreenBounds(170f, 10f, 410f, 170f)
    val area = GuideScreenBounds(0f, 0f, 410f, 360f)
    val rail = GuideScreenBounds(384f, 8f, 408f, 320f)
    val controls = listOf(GuideScreenBounds(0f, 0f, 100f, 320f), GuideScreenBounds(297f, 0f, 384f, 320f))
    val plan = landscapeJunctionPicture(sdk, area, rail, controls, 8f, GuidePictureSize(62, 42))!!
    assertEquals(GuideScreenBounds(108f, 10f, 289f, 131f), plan.frame)
    assertEquals(GuidePictureSize(181, 121), plan.artworkSize)
    assertNull(plan.railObstruction)
  }

  @Test
  fun canUseEmptySpaceBelowTheRailAndAboveTheFooter() {
    val sdk = GuideScreenBounds(280f, 10f, 400f, 130f)
    val area = GuideScreenBounds(0f, 0f, 400f, 390f)
    val rail = GuideScreenBounds(340f, 8f, 364f, 210f)
    val occupiedAbove = GuideScreenBounds(0f, 0f, 400f, 230f)
    val plan = landscapeJunctionPicture(sdk, area, rail, listOf(occupiedAbove), 8f, GuidePictureSize(62, 42))!!
    assertEquals(GuideScreenBounds(280f, 238f, 400f, 358f), plan.frame)
    assertNull(plan.artworkSize)
  }

  @Test
  fun doesNotCoverAnObstacleOrShrinkBelowTheCloseTargetWhenNoSpaceIsSafe() {
    val sdk = GuideScreenBounds(176f, 0f, 400f, 224f)
    val area = GuideScreenBounds(266f, 0f, 400f, 230f)
    val rail = GuideScreenBounds(364f, 8f, 388f, 178f)
    val controls = listOf(GuideScreenBounds(290f, 0f, 364f, 178f))
    assertNull(landscapeJunctionPicture(sdk, area, rail, controls, 8f, GuidePictureSize(62, 42)))
  }

  @Test
  fun pictureDoesNotMoveOntoBottomControlsInAShortWindow() {
    val picture = GuideScreenBounds(136f, 116f, 360f, 340f)
    assertEquals(0f, pictureOffsetBelowFuel(picture, fuel.copy(pictureBottomLimit = 351f), 8f), 0f)
    assertEquals(20f, pictureOffsetBelowFuel(picture, fuel.copy(pictureBottomLimit = 360f), 8f), 0f)
  }

  @Test
  fun alignsTheLaneArrowsToTheProjectedVehicleInsteadOfTheDistanceLabel() {
    val code = GuideScreenBounds(343f, 262f, 463f, 300f)
    val withDistance = code.union(GuideScreenBounds(316f, 236f, 373f, 260f))
    assertEquals(-43f, landscapeLaneOffset(code, withDistance, 360f, 130f, 735f), 0f)
    assertEquals(37f, landscapeLaneOffset(code, withDistance, 440f, 130f, 735f), 0f)
  }

  @Test
  fun wideLaneKeepsItsWholeArtworkInsideTheAvailableWidth() {
    val code = GuideScreenBounds(102f, 262f, 520f, 300f)
    assertEquals(32f, landscapeLaneOffset(code, code, 330f, 134f, 600f), 0f)
    assertEquals(80f, landscapeLaneOffset(code, code, 460f, 134f, 600f), 0f)
  }

  @Test
  fun maneuverUsesTheNextCardRowLeftOfTheVehicleAndClearOfTheLane() {
    val arrowAndDistance = GuideScreenBounds(410f, 142f, 540f, 262f)
    val viewport = GuideScreenBounds(40f, 28f, 750f, 342f)
    val vehicle = GuideScreenBounds(398f, 149f, 458f, 209f)
    val current = GuideScreenBounds(40f, 36f, 252f, 123f)
    val next = GuideScreenBounds(40f, 123f, 180f, 167f)
    val lane = GuideScreenBounds(336f, 233f, 523f, 297f)
    val expected = GuideScreenBounds(260f, 85f, 390f, 205f)
    assertEquals(expected, landscapeManeuverPlan(arrowAndDistance, viewport, vehicle, next.centerY, lane,
      listOf(current, next), 8f)?.frame)
    assertEquals(expected, landscapeManeuverPlan(arrowAndDistance, viewport, vehicle, current.bottom + 22f, lane,
      listOf(current), 8f)?.frame)
  }

  @Test
  fun maneuverScalesUniformlyWhenTheCutoutRestrictsTheNextCardRow() {
    val artwork = GuideScreenBounds(0f, 0f, 296f, 359f)
    val viewport = GuideScreenBounds(36f, 114f, 1668f, 747f)
    val vehicle = GuideScreenBounds(957f, 390f, 1131f, 564f)
    val current = GuideScreenBounds(36f, 126f, 672f, 386f)
    val next = GuideScreenBounds(36f, 386f, 456f, 518f)
    val lane = GuideScreenBounds(795f, 543f, 1228f, 735f)
    val shortcuts = GuideScreenBounds(36f, 603f, 366f, 747f)
    val controls = listOf(current, next, shortcuts)
    val plan = landscapeManeuverPlan(artwork, viewport, vehicle, next.centerY, lane, controls, 24f)!!
    assertEquals(.86f, plan.scale, 0f)
    assertEquals(GuideScreenBounds(516f, 410f, 771f, 719f), plan.frame)
    assertNull(landscapeManeuverPlan(artwork, viewport.copy(left = 750f), vehicle, next.centerY, lane, controls, 24f))
  }

  @Test
  fun turnCardEdgeKeepsItsRoundedCornerAwayFromTheSearchButton() {
    val button = GuideScreenBounds(352f, 100f, 400f, 148f)
    // 아랫변이 버튼 가운데보다 낮으면 곧은 옆변끼리 띄운다.
    assertEquals(348f, cardEdgeBesideShortcut(button, 160f, 14f, 4f), .01f)
    // 모서리가 버튼을 비스듬히 지나는 동안은 두 원 사이가 정확히 4dp다.
    val edge = cardEdgeBesideShortcut(button, 112f, 14f, 4f)
    assertEquals(4f, kotlin.math.hypot(376f - (edge - 14f), 124f - 98f) - 24f - 14f, .01f)
    assertTrue(edge > 348f)
    // 버튼이 충분히 내려가면 제한하지 않는다.
    assertEquals(Float.POSITIVE_INFINITY, cardEdgeBesideShortcut(button, 90f, 14f, 4f), 0f)
  }
}
