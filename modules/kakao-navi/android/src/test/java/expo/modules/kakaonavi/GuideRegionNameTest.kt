package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class GuideRegionNameTest {
  private val region = GuideRegionName()

  @Test fun `시군구와 동을 합치고 150m와 120초 안에서만 쓴다`() {
    val id = region.begin(0.0, 0.0, 1_000)!!
    region.finish(id, " 서초구 ", " 서초3동 ", 10.0, 0.0, 2_000)
    assertEquals("서초구 서초3동", region.current(150.0, 0.0, 121_999))
    assertNull(region.current(151.0, 0.0, 3_000))
    assertNull(region.current(0.0, 0.0, 122_000))
    assertNull(region.begin(0.0, 0.0, 60_000))
    assertNotNull(region.begin(151.0, 0.0, 60_000))
  }

  @Test fun `동을 모르면 쓰지 않고 시군구를 모르면 동만 쓴다`() {
    region.finish(region.begin(0.0, 0.0, 0)!!, "서초구", " ", 0.0, 0.0, 100)
    assertNull(region.current(0.0, 0.0, 100))
    region.finish(region.begin(0.0, 0.0, 10_000)!!, null, "서초3동", 0.0, 0.0, 10_100)
    assertEquals("서초3동", region.current(0.0, 0.0, 10_100))
  }

  @Test fun `조회에 실패해도 10초가 지나야 다시 묻는다`() {
    region.finish(region.begin(0.0, 0.0, 0)!!, null, null, 0.0, 0.0, 100)
    assertNull(region.begin(500.0, 0.0, 9_999))
    assertNotNull(region.begin(500.0, 0.0, 10_000))
  }

  @Test fun `늦은 응답과 이전 요청의 응답과 멀어진 뒤의 응답은 버린다`() {
    val late = region.begin(0.0, 0.0, 0)!!
    region.finish(late, "서초구", "서초3동", 0.0, 0.0, 8_000)
    assertNull(region.current(0.0, 0.0, 8_000))
    val old = region.begin(0.0, 0.0, 10_000)!!
    val next = region.begin(0.0, 0.0, 20_000)!!
    region.finish(old, "서초구", "서초3동", 0.0, 0.0, 20_100)
    assertNull(region.current(0.0, 0.0, 20_100))
    region.finish(next, "서초구", "서초3동", 151.0, 0.0, 20_200)
    assertNull(region.current(0.0, 0.0, 20_200))
  }
}
