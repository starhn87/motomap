package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

class GuideRoadSignsTest {
  private class Event

  @Test
  fun keepsTheSignWhileTheSdkBrieflySendsAGuideWithoutIt() {
    val hold = RoadEventHold<Event>()
    val event = Event()
    assertSame(event, hold.next(event) { true })
    // 경로 갱신 직후의 빈 안내. 지점은 아직 앞에 있다.
    repeat(5) { assertSame(event, hold.next(null) { true }) }
    // 유지한 값이 화면에서 다시 읽혀도 SDK가 준 것으로 치지 않는다.
    assertSame(event, hold.next(event) { true })
    val renewed = Event()
    assertSame(renewed, hold.next(renewed) { false })
  }

  @Test
  fun removesTheSignAsSoonAsThePlaceIsPassedOrLeavesTheRoute() {
    val hold = RoadEventHold<Event>()
    val event = Event()
    hold.next(event) { true }
    assertNull(hold.next(null) { false })
    // 지난 표지는 다시 살아나지 않는다.
    assertNull(hold.next(null) { true })
    // 유지하던 표지도 다음 위치에서 지나면 내린다.
    hold.next(event) { true }
    hold.next(null) { true }
    assertNull(hold.next(event) { false })
  }

  @Test
  fun stacksSignsUpFromTheLeftEndOfTheBar() {
    val frames = roadSignFrames(3, 12f, 552f, 48, 8, rows = 3)
    assertEquals(GuideScreenBounds(12f, 504f, 60f, 552f), frames[0])
    frames.zipWithNext { lower, upper -> assertTrue(upper.bottom + 8f <= lower.top && upper.left == 12f) }
    // 가로에서는 검색·주유 버튼 옆에 한 줄로 놓는다.
    val row = roadSignFrames(3, 130f, 304f, 48, 8, rows = 1)
    assertTrue(row.all { it.bottom == 304f && it.top == 256f })
    row.zipWithNext { first, next -> assertTrue(first.right + 8f <= next.left) }
  }

  @Test
  fun startsAnotherColumnBelowTheSpeedSignOnSmallScreens() {
    val rows = roadSignRows(top = 370f, bottom = 480f, size = 48, gap = 8)
    assertEquals(2, rows)
    val frames = roadSignFrames(3, 12f, 480f, 48, 8, rows)
    assertTrue(frames.all { it.top >= 370f })
    assertEquals(GuideScreenBounds(68f, 432f, 116f, 480f), frames[2])
    assertEquals(1, roadSignRows(top = 470f, bottom = 480f, size = 48, gap = 8))
  }

  @Test
  fun staysLiftedUntilTheGuidePointChanges() {
    val lift = RoadSignLift()
    assertEquals(false, lift.next("좌회전", false))
    assertEquals(true, lift.next("좌회전", true))
    // 같은 지점에서 차로가 줄거나 잠깐 사라져도 내려오지 않는다.
    assertEquals(true, lift.next("좌회전", false))
    assertEquals(true, lift.next(null, false))
    assertEquals(true, lift.next("좌회전", false))
    assertEquals(false, lift.next("우회전", false))
    assertEquals(false, lift.next("우회전", false))
  }

  @Test
  fun movesTheDescriptionClearOfTheShortcutRailAndSigns() {
    // 360x640dp 세로 화면. SDK는 설명 창을 회전 카드 바로 아래 오른쪽 끝에 둔다.
    val sdk = GuideScreenBounds(136f, 104f, 360f, 304f)
    val fuel = GuideScreenBounds(300f, 90f, 348f, 138f)
    val rail = GuideScreenBounds(322f, 40f, 360f, 556f)
    val signs = roadSignFrames(2, 12f, 552f, 48, 8, rows = 2)
    val card = GuideScreenBounds(12f, 36f, 224f, 100f)
    val frame = landscapeJunctionPicture(sdk, GuideScreenBounds(0f, 40f, 360f, 556f), rail, signs + fuel + card, 8f,
      GuidePictureSize(224, 200))!!.frame
    assertEquals(224f, frame.right - frame.left)
    assertEquals(200f, frame.bottom - frame.top)
    for (other in signs + fuel + card + rail) {
      assertTrue(frame.right <= other.left || frame.left >= other.right || frame.bottom <= other.top || frame.top >= other.bottom)
    }
  }

  @Test
  fun keepsTheSignalClearOfTheFuelButtonAndRail() {
    val rail = GuideScreenBounds(322f, 40f, 360f, 556f)
    val slot = GuideScreenBounds(324f, 40f, 348f, 556f)
    val fuel = GuideScreenBounds(300f, 90f, 348f, 138f)
    val card = GuideScreenBounds(12f, 36f, 224f, 100f)
    val next = GuideScreenBounds(12f, 100f, 148f, 144f)
    val frame = topRightFrame(GuideScreenBounds(186f, 105f, 355f, 139f), rail, slot, listOf(fuel, card, next), 8f)
    assertEquals(169f, frame.right - frame.left)
    for (other in listOf(fuel, card, next, rail)) {
      assertTrue(frame.right <= other.left || frame.left >= other.right || frame.bottom <= other.top || frame.top >= other.bottom)
    }
  }

  @Test fun hidesTheKindsWithoutAPicture() {
    assertEquals(listOf(0, 1, 2, 3, 5), (-1..7).filter(::hasRoadSign))
  }
}
