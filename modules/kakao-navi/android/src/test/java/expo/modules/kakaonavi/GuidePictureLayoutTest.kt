package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class GuidePictureLayoutTest {
  private val fuel = GuideFuelButtonBounds(GuideScreenBounds(300f, 80f, 348f, 128f), 460f)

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
  fun movesLandscapePictureOnlyWhenItFitsBetweenTheGuideControls() {
    val picture = GuideScreenBounds(576f, 20f, 800f, 244f)
    val rail = GuideScreenBounds(764f, 8f, 788f, 288f)
    val area = GuideScreenBounds(12f, 0f, 800f, 364f)
    val speed = GuideScreenBounds(704.5f, 20f, 756f, 100f)
    val turn = GuideScreenBounds(12f, 20f, 224f, 160f)
    val controls = listOf(turn, speed)
    val placed = landscapeJunctionPicture(picture, area, rail, controls, controls, 8f)
    assertEquals(GuideScreenBounds(472f, 20f, 696f, 244f), placed.frame)
    assertEquals(null, placed.railObstruction)
    val narrow = landscapeJunctionPicture(picture, area.copy(left = 510f), rail, controls, controls, 8f)
    assertEquals(picture, narrow.frame)
    assertEquals(picture, narrow.railObstruction)
  }

  @Test
  fun placesTheWholePictureToTheRightOfTheVehicleAndBelowTheSpeedMeter() {
    val picture = GuideScreenBounds(650f, 10f, 900f, 260f)
    val rail = GuideScreenBounds(864f, 8f, 888f, 360f)
    val area = GuideScreenBounds(0f, 0f, 900f, 432f)
    val meter = GuideScreenBounds(770f, 28f, 856f, 76f)
    val vehicle = GuideScreenBounds(405f, 150f, 535f, 290f)
    val controls = listOf(meter, vehicle)
    val placed = landscapeJunctionPicture(picture, area, rail, controls, controls, 8f)
    assertEquals(GuideScreenBounds(606f, 84f, 856f, 334f), placed.frame)
    assertEquals(null, placed.railObstruction)
  }

  @Test
  fun hiddenSignsDoNotPushThePictureLeftOrResizeTheReservedRail() {
    val picture = GuideScreenBounds(650f, 10f, 900f, 260f)
    val rail = GuideScreenBounds(864f, 8f, 888f, 360f)
    val area = GuideScreenBounds(0f, 0f, 900f, 432f)
    val meter = GuideScreenBounds(770f, 28f, 856f, 76f)
    val vehicle = GuideScreenBounds(405f, 150f, 535f, 290f)
    val turn = GuideScreenBounds(0f, 20f, 224f, 155f)
    val signs = GuideScreenBounds(676f, 84f, 856f, 181f)
    val visible = listOf(meter, vehicle, turn)
    val possible = visible + signs
    val absent = landscapeJunctionPicture(picture, area, rail, possible, visible, 8f)
    val present = landscapeJunctionPicture(picture, area, rail, possible, possible, 8f)
    assertEquals(GuideScreenBounds(606f, 84f, 856f, 334f), absent.frame)
    assertEquals(picture, absent.railObstruction)
    assertEquals(absent.railObstruction, present.railObstruction)
  }

  @Test
  fun narrowLandscapeUsesTheLargerSpaceAboveTheVehicle() {
    val sdk = GuideScreenBounds(443f, 0f, 667f, 224f)
    val area = GuideScreenBounds(0f, 0f, 667f, 375f)
    val rail = GuideScreenBounds(631f, 8f, 655f, 303f)
    val vehicle = GuideScreenBounds(305f, 170f, 363f, 228f)
    val plan = sizedLandscapeJunction(sdk, area, rail, 443f, listOf(vehicle), 8f, 62)!!
    assertEquals(GuideScreenBounds(273f, 0f, 435f, 162f), plan.frame)
    assertEquals(162, plan.artworkSize)
    assertNull(plan.railObstruction)
  }

  @Test
  fun wideLandscapeUsesOriginalSizeAndKeepsTheRailFullyAvailable() {
    val sdk = GuideScreenBounds(873f, 0f, 1143f, 270f)
    val area = GuideScreenBounds(0f, 0f, 1143f, 411f)
    val rail = GuideScreenBounds(1107f, 8f, 1131f, 339f)
    val vehicle = GuideScreenBounds(542f, 203f, 600f, 261f)
    val plan = sizedLandscapeJunction(sdk, area, rail, 919f, listOf(vehicle), 8f, 62)!!
    assertEquals(GuideScreenBounds(641f, 0f, 911f, 270f), plan.frame)
    assertNull(plan.artworkSize)
    assertNull(plan.railObstruction)
    assertEquals(331, trafficRailHeight(rail, emptyList(), plan.railObstruction, 1f))
  }

  @Test
  fun landscapeDoesNotFitAControlSmallerThanTheSdkCloseTarget() {
    val sdk = GuideScreenBounds(176f, 0f, 400f, 224f)
    val area = GuideScreenBounds(0f, 0f, 400f, 250f)
    val rail = GuideScreenBounds(364f, 8f, 388f, 178f)
    val vehicle = GuideScreenBounds(171f, 49f, 229f, 108f)
    val turn = GuideScreenBounds(0f, 0f, 224f, 150f)
    assertNull(sizedLandscapeJunction(sdk, area, rail, 176f, listOf(vehicle, turn), 8f, 62))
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
}
