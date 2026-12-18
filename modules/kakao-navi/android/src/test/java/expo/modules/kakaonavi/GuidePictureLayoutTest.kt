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
  fun pictureDoesNotMoveOntoBottomControlsInAShortWindow() {
    val picture = GuideScreenBounds(136f, 116f, 360f, 340f)
    assertEquals(0f, pictureOffsetBelowFuel(picture, fuel.copy(pictureBottomLimit = 351f), 8f), 0f)
    assertEquals(20f, pictureOffsetBelowFuel(picture, fuel.copy(pictureBottomLimit = 360f), 8f), 0f)
  }
}
