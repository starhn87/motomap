package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class GuideGoalAddressTest {
  private val goal = GuideGoalAddress()

  @Test
  fun `같은 좌표의 목적지에만 주소를 넘긴다`() {
    goal.set("서울시 강남구", 127.1, 37.5)
    assertEquals("서울시 강남구", goal.take(127.1, 37.5))
    goal.set("서울시 강남구", 127.1, 37.5)
    assertNull(goal.take(127.1, 37.6))
  }

  @Test
  fun `한 번 넘긴 주소와 맞지 않은 주소는 다음 안내에 남지 않는다`() {
    goal.set("서울시 강남구", 127.1, 37.5)
    goal.take(127.1, 37.5)
    assertNull(goal.take(127.1, 37.5))
    goal.set("서울시 강남구", 127.1, 37.5)
    goal.take(127.2, 37.5)
    assertNull(goal.take(127.1, 37.5))
  }

  @Test
  fun `주소가 없으면 이전 주소를 지운다`() {
    goal.set("서울시 강남구", 127.1, 37.5)
    goal.set(null, 127.1, 37.5)
    assertNull(goal.take(127.1, 37.5))
    goal.set("  ", 127.1, 37.5)
    assertNull(goal.take(127.1, 37.5))
  }
}
