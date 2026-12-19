package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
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
  fun predictsTheSdkPictureSizeBeforeItsContainerIsLaidOut() {
    assertEquals(224, junctionPictureSize(320, 224, 270, 136))
    assertEquals(257, junctionPictureSize(393, 224, 270, 136))
    assertEquals(270, junctionPictureSize(600, 224, 270, 136))
    assertEquals(591, junctionPictureSize(945, 588, 709, 354))
  }

  @Test
  fun movesLandscapePictureOnlyWhenItFitsBetweenTheGuideControls() {
    val picture = GuideScreenBounds(576f, 20f, 800f, 244f)
    val rail = GuideScreenBounds(764f, 16f, 788f, 288f)
    val speed = GuideScreenBounds(704.5f, 20f, 756f, 100f)
    val turn = GuideScreenBounds(12f, 20f, 224f, 160f)
    val placed = junctionPicturePlacement(picture, rail, null, listOf(turn, speed), 12f, 8f)
    assertEquals(GuideScreenBounds(472f, 20f, 696f, 244f), placed)
    assertEquals(picture, junctionPicturePlacement(picture, rail, null, listOf(turn, speed), 480f, 8f))
  }

  @Test
  fun pictureDoesNotMoveOntoBottomControlsInAShortWindow() {
    val picture = GuideScreenBounds(136f, 116f, 360f, 340f)
    assertEquals(0f, pictureOffsetBelowFuel(picture, fuel.copy(pictureBottomLimit = 351f), 8f), 0f)
    assertEquals(20f, pictureOffsetBelowFuel(picture, fuel.copy(pictureBottomLimit = 360f), 8f), 0f)
  }
}
