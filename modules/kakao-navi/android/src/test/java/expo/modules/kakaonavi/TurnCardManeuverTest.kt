package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class TurnCardManeuverTest {
  @Test fun `SDK 코드에 맞는 현재 동작을 보여준다`() {
    assertEquals("직진", turnCardManeuver(0))
    assertEquals("좌회전", turnCardManeuver(1))
    assertEquals("우회전", turnCardManeuver(2))
    assertEquals("유턴", turnCardManeuver(3))
    assertEquals("오른쪽 갈림길", turnCardManeuver(6))
    assertEquals("출발", turnCardManeuver(100))
    assertNull(turnCardManeuver(-1))
  }

  @Test fun `직진 뒤 80미터 이내의 실제 우회전만 합친다`() {
    assertEquals("직진 후 우회전", turnCardManeuver(0, 2, 1))
    assertEquals("직진 후 우회전", turnCardManeuver(0, 2, 80))
    for (gap in listOf(-1, 0, 81)) assertEquals("직진", turnCardManeuver(0, 2, gap))
    assertEquals("직진", turnCardManeuver(0, 6, 40))
    assertEquals("좌회전", turnCardManeuver(1, 2, 40))
    assertEquals("직진", turnCardManeuver(0, null, 40))
  }
}
