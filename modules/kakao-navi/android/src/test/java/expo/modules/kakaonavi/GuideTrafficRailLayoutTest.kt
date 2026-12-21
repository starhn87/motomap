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
  fun reservesThePortraitPictureBeforeTheFirstDrawableAndOnResize() {
    val sdk = GuideScreenBounds(136f, 104f, 360f, 328f)
    val shifted = portraitJunctionPicture(sdk, GuideFuelButtonBounds(fuel, portrait.bottom), 8f)
    assertEquals(GuideScreenBounds(136f, 118f, 360f, 342f), shifted)
    val predicted = height(portrait, fuel, shifted)
    assertEquals(286, predicted)
    assertEquals(300, height(portrait, picture = sdk))
    assertEquals(366, height(portrait.copy(bottom = 716f), fuel, shifted))
  }

  @Test
  fun portraitRailKeepsDrivingHeightAsTheShortcutAndPictureMove() {
    val sdk = GuideScreenBounds(136f, 104f, 360f, 328f)
    val reservedPicture = portraitJunctionPicture(sdk, GuideFuelButtonBounds(fuel, portrait.bottom), 8f)
    val railHeight = height(portrait, fuel, reservedPicture)
    val area = GuideScreenBounds(0f, 16f, 360f, portrait.bottom)
    val rail = portrait.copy(top = portrait.bottom - railHeight, right = area.right)
    val fullTravel = fuel.union(fuel.offset(0f, 54f))
    assertEquals(286, railHeight)
    assertEquals(railHeight, height(portrait, fullTravel, reservedPicture))
    for (offset in listOf(0f, 27f, 54f)) {
      val button = fuel.offset(0f, offset)
      val preferred = portraitJunctionPicture(sdk, GuideFuelButtonBounds(button, portrait.bottom), 8f)
      val drawing = placePortraitJunctionBesideRail(preferred, area, rail, listOf(button), 8f, GuidePictureSize(64, 44))!!
      assertEquals(null, drawing.artworkSize)
      assertEquals(true, drawing.frame.right + 8f <= rail.left || drawing.frame.bottom + 8f <= rail.top)
      assertEquals(true, drawing.frame.right + 8f <= button.left || drawing.frame.top >= button.bottom + 8f)
      assertEquals(railHeight, height(portrait, button, reservedPicture))
    }
  }

  @Test
  fun keepsTheDrivingReservationInAShortViewportWhereThePictureCannotFollowTheShortcut() {
    val sdk = GuideScreenBounds(136f, 104f, 360f, 328f)
    val midTransition = fuel.offset(0f, 16f)
    val limit = 360f
    val drawing = portraitJunctionPicture(sdk, GuideFuelButtonBounds(midTransition, limit), 8f)
    val reservation = portraitJunctionPicture(sdk, GuideFuelButtonBounds(fuel, limit), 8f)
    val browsing = portraitJunctionPicture(sdk, GuideFuelButtonBounds(fuel.offset(0f, 54f), limit), 8f)
    assertEquals(358f, drawing.bottom, 0f)
    assertEquals(342f, reservation.bottom, 0f)
    assertEquals(sdk, browsing)
  }

  @Test
  fun keepsPortraitFrameWhenTheSdkPictureAnchorMovesWithTheTurnCard() {
    val picture = GuideScreenBounds(136f, 130f, 360f, 354f)
    val raised = picture.offset(0f, -19f)
    val reserved = reservePortraitTrafficPicture(portrait, picture, raised, 1f)
    assertEquals(picture, reserved)
    assertEquals(height(portrait, picture = picture), height(portrait, picture = reserved))
    assertEquals(raised, reservePortraitTrafficPicture(portrait.copy(bottom = 380f), picture, raised, 1f))
  }

  @Test
  fun portraitPictureUsesItsOriginalSizeWhenItMovesBesideTheReturningRail() {
    val screen = GuideScreenBounds(0f, 50f, 411f, 805f)
    val rail = GuideScreenBounds(373f, 450f, 411f, 805f)
    val fuel = GuideScreenBounds(351f, 182f, 399f, 230f)
    val picture = GuideScreenBounds(141f, 238f, 411f, 508f)
    val plan = placePortraitJunctionBesideRail(picture, screen, rail, listOf(fuel), 8f, GuidePictureSize(64, 44))!!

    assertEquals(GuideScreenBounds(95f, 238f, 365f, 508f), plan.frame)
    assertEquals(null, plan.artworkSize)
    val aboveRail = picture.offset(0f, -70f)
    assertEquals(aboveRail, placePortraitJunctionBesideRail(aboveRail, screen, rail, emptyList(), 8f, GuidePictureSize(64, 44))?.frame)
  }

  @Test
  fun portraitPictureShrinksOnlyWhenItsOriginalSizeCannotFitBesideTheRailAndButton() {
    val screen = GuideScreenBounds(0f, 80f, 260f, 360f)
    val rail = GuideScreenBounds(222f, 110f, 260f, 360f)
    val fuel = GuideScreenBounds(200f, 65f, 248f, 113f)
    val picture = GuideScreenBounds(0f, 115f, 260f, 375f)
    val plan = placePortraitJunctionBesideRail(picture, screen, rail, listOf(fuel), 8f, GuidePictureSize(64, 44))!!

    assertEquals(GuidePictureSize(214, 214), plan.artworkSize)
    assertEquals(GuideScreenBounds(0f, 121f, 214f, 335f), plan.frame)
  }

  @Test
  fun wideLandscapeFitsThePictureBesideOtherGuidanceAndKeepsTheWholeRail() {
    val rn = GuideScreenBounds(964f, 8f, 988f, 328f)
    val native = rn.copy(bottom = 316f)
    val sdk = GuideScreenBounds(776f, 8f, 1000f, 232f)
    val controls = listOf(
      GuideScreenBounds(0f, 0f, 224f, 400f),
      GuideScreenBounds(541f, 130f, 691f, 264f),
      GuideScreenBounds(776f, 0f, 1000f, 400f),
    )
    val area = GuideScreenBounds(0f, 8f, 1000f, 400f)
    val shifted = landscapeJunctionPicture(sdk, area, rn, controls, 8f, GuidePictureSize(62, 42))!!
    assertEquals(GuideScreenBounds(309f, 8f, 533f, 232f), shifted.frame)
    val speedSign = GuideScreenBounds(776f, 28f, 956f, 158f)
    assertEquals(320, height(rn, speedSign, shifted.railObstruction))
    assertEquals(308, height(native, speedSign, shifted.railObstruction))
  }

  @Test
  fun narrowLandscapeResizesThePictureToKeepBothRailVariantsStable() {
    val rn = GuideScreenBounds(584f, 8f, 608f, 288f)
    val native = rn.copy(bottom = 276f)
    val sdk = GuideScreenBounds(396f, 8f, 620f, 232f)
    val controls = listOf(
      GuideScreenBounds(0f, 0f, 224f, 360f),
      GuideScreenBounds(396f, 0f, 620f, 360f),
    )
    val area = GuideScreenBounds(0f, 8f, 620f, 360f)
    val picture = landscapeJunctionPicture(sdk, area, rn, controls, 8f, GuidePictureSize(62, 42))!!
    assertEquals(GuideScreenBounds(232f, 8f, 388f, 164f), picture.frame)
    assertEquals(GuidePictureSize(156, 156), picture.artworkSize)
    assertEquals(280, height(rn, picture = picture.railObstruction))
    assertEquals(268, height(native, picture = picture.railObstruction))
  }

  @Test
  fun usesTheSdkMinimumAndMaximumSquareOnDifferentScreenWidths() {
    assertEquals(224, junctionPictureSize(320, 224, 270, 136))
    assertEquals(257, junctionPictureSize(393, 224, 270, 136))
    assertEquals(270, junctionPictureSize(600, 224, 270, 136))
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
  fun landscapeRailStartsBelowTheStatusInsetWithoutAddingRootPaddingTwice() {
    val density = 1.5f
    val top = trafficRailTopInset(rootPaddingTop = 13, statusTop = 50, landscape = true, density)
    val slot = GuideScreenBounds(760f, top.toFloat(), 796f, 370f)
    val height = trafficRailHeight(slot, emptyList(), null, density)
    assertEquals(56, slot.bottom.toInt() - height)
    assertEquals(16, trafficRailTopInset(rootPaddingTop = 13, statusTop = 0, landscape = true, density))
    assertEquals(62, trafficRailTopInset(rootPaddingTop = 13, statusTop = 50, landscape = false, density))
    assertEquals(37, trafficRailTopInset(rootPaddingTop = 13, statusTop = 0, landscape = false, density))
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
