package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
import org.junit.Test

class GuideTrafficRailLayoutTest {
  // 안전 영역 높이 720dp, 세로 안내 바 위 84dp가 막대 하단이다.
  private val portrait = GuideScreenBounds(324f, 16f, 348f, 636f)
  private val fuel = GuideScreenBounds(300f, 62f, 348f, 110f)

  private fun height(slot: GuideScreenBounds, button: GuideScreenBounds? = null, picture: GuideScreenBounds? = null) =
    trafficRailHeight(slot, listOfNotNull(button), picture, 1f)

  @Test
  fun fillsPortraitSpaceBelowTheFuelShortcutAndPreservesTheBottom() {
    assertEquals(518, height(portrait, fuel))
    assertEquals(488, height(portrait, fuel.copy(top = 92f, bottom = 140f)))
    assertEquals(620, height(portrait))
  }

  @Test
  fun usingTheMovedPictureBoundsShortensAndThenRestoresTheRail() {
    val picture = GuideScreenBounds(136f, 118f, 360f, 342f)
    assertEquals(286, height(portrait, fuel, picture))
    assertEquals(518, height(portrait, fuel))
  }

  @Test
  fun anAdjacentPictureOrControlDoesNotReduceTheRail() {
    val picture = GuideScreenBounds(100f, 118f, 324f, 342f)
    val speed = GuideScreenBounds(252f, 20f, 316f, 76f)
    assertEquals(620, height(portrait, speed, picture))
  }

  @Test
  fun landscapeNativeAndReactShareTheTopAtTheirExistingBottomAnchors() {
    val react = GuideScreenBounds(764f, 16f, 788f, 288f)
    val native = react.copy(bottom = 276f)
    val speed = GuideScreenBounds(688f, 34f, 756f, 90f)
    assertEquals(272, height(react, speed))
    assertEquals(260, height(native, speed))
    val picture = GuideScreenBounds(576f, 16f, 800f, 239f)
    assertEquals(41, height(react, picture = picture))
    assertEquals(0, height(native, picture = picture))
    assertEquals(41, height(native.copy(bottom = 288f), picture = picture))
    assertEquals(32, height(native, picture = picture.copy(bottom = 236f)))
    assertEquals(0, height(react, picture = picture.copy(bottom = 249f)))
    assertEquals(272, height(react))
  }

  @Test
  fun ordinaryShortWindowsRetainTheVisibilityThreshold() {
    val small = GuideScreenBounds(324f, 16f, 348f, 95f)
    assertEquals(0, height(small))
    assertEquals(80, height(small.copy(bottom = 96f)))
  }

  @Test
  fun compactTrackExtendsBeyondItsCenteredMarkerAtDeviceDensity() {
    assertEquals(2.5f, trafficRailTrackInset(80f, 2.5f), 0f)
    assertEquals(13.75f, trafficRailTrackInset(102.5f, 2.5f), 0f)
    assertEquals(27.5f, trafficRailTrackInset(130f, 2.5f), 0f)
    assertEquals(27.5f, trafficRailTrackInset(200f, 2.5f), 0f)
  }
}
