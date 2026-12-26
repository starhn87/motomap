package expo.modules.kakaonavi

import com.kakaomobility.knsdk.common.util.IntPoint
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
    assertEquals(listOf(GuidePoiOption.GOAL, GuidePoiOption.VIA), guidePoiOptions(canAddVia = true, remainingVias = 2))
    assertEquals(listOf(GuidePoiOption.GOAL), guidePoiOptions(canAddVia = true, remainingVias = 3))
    assertEquals(listOf(GuidePoiOption.GOAL), guidePoiOptions(canAddVia = false, remainingVias = 0))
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
    assertTrue(answer.close(1))
    assertFalse(answer.close(0))
    assertTrue(sent.isEmpty())
    answer.finish()
    answer.cancel()
    assertEquals(listOf(1), sent)
  }

  @Test
  fun `닫히기 전에 안내가 끝나면 고른 값이 있어도 취소로 답한다`() {
    val sent = mutableListOf<Int>()
    GuidePoiAnswer(sent::add).apply { close(0); cancel(); finish() }
    GuidePoiAnswer(sent::add).cancel()
    assertEquals(listOf(GUIDE_POI_CANCELLED, GUIDE_POI_CANCELLED), sent)
  }

  @Test
  fun `누른 핀은 남은 경유지에서만 찾는다`() {
    val remaining = listOf(IntPoint(1000, 2000), IntPoint(3000, 4000))
    assertEquals(1, guideViaIndex(3002, 4001, remaining))
    assertEquals(-1, guideViaIndex(500, 500, remaining))
    assertEquals(-1, guideViaIndex(1000, 2000, emptyList()))
  }

  @Test
  fun `이름을 모르는 경유지는 남은 순서로 부른다`() {
    assertEquals("경유지 1", guideViaName("경유지 2", 0))
    assertEquals("경유지 2", guideViaName("", 1))
    assertEquals("경유지 1", guideViaName(null, 0))
    assertEquals("성심당 본점", guideViaName(" 성심당 본점 ", 0))
    assertEquals("경유지 3호점", guideViaName("경유지 3호점", 0))
  }
}
