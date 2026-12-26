package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class GuidePoiTest {
  @Test
  fun `나뉘어 온 장소 이름을 한 줄로 잇는다`() {
    assertEquals(GuidePoiTap("성심당 본점", 316000, 545000), guidePoiTap(arrayOf("성심당", "본점"), 316000.4f, 544999.6f))
  }

  @Test
  fun `이름 없는 주유소 아이콘은 빈 이름으로 넘긴다`() {
    assertEquals("", guidePoiTap(emptyArray(), 1f, 2f)?.name)
    assertEquals("", guidePoiTap(null, 1f, 2f)?.name)
    assertEquals("", guidePoiTap(arrayOf(null, " "), 1f, 2f)?.name)
  }

  @Test
  fun `위치를 알 수 없는 장소는 무시한다`() {
    assertNull(guidePoiTap(arrayOf("카페"), Float.NaN, 1f))
    assertNull(guidePoiTap(arrayOf("카페"), 1f, Float.POSITIVE_INFINITY))
    assertNull(guidePoiTap(arrayOf("카페"), 3e9f, 1f))
  }

  @Test
  fun `경유지가 세 곳이거나 코스 안내면 목적지만 고를 수 있다`() {
    assertEquals(listOf(GUIDE_POI_GOAL, GUIDE_POI_VIA), guidePoiChoices(canAddVia = true, remainingVias = 2))
    assertEquals(listOf(GUIDE_POI_GOAL), guidePoiChoices(canAddVia = true, remainingVias = 3))
    assertEquals(listOf(GUIDE_POI_GOAL), guidePoiChoices(canAddVia = false, remainingVias = 0))
  }

  @Test
  fun `빈 글은 바꾸지 않고 긴 이름은 자른다`() {
    assertNull(guidePoiText(null))
    assertNull(guidePoiText(" "))
    assertEquals(200, guidePoiText("가".repeat(300))?.length)
  }

  @Test
  fun `고른 답은 닫는 움직임이 끝난 뒤 한 번만 보낸다`() {
    val sent = mutableListOf<Int>()
    val answer = GuidePoiAnswer(sent::add)
    assertTrue(answer.close(GUIDE_POI_VIA))
    assertFalse(answer.close(GUIDE_POI_GOAL))
    assertTrue(sent.isEmpty())
    answer.finish()
    answer.cancel()
    assertEquals(listOf(GUIDE_POI_VIA), sent)
  }

  @Test
  fun `닫히기 전에 안내가 끝나면 고른 값이 있어도 취소로 답한다`() {
    val sent = mutableListOf<Int>()
    GuidePoiAnswer(sent::add).apply { close(GUIDE_POI_GOAL); cancel(); finish() }
    GuidePoiAnswer(sent::add).cancel()
    assertEquals(listOf(GUIDE_POI_CANCELLED, GUIDE_POI_CANCELLED), sent)
  }
}
