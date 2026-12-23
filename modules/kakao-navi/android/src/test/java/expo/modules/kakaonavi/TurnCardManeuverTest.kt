package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
import org.junit.Test

class TurnCardManeuverTest {
  @Test fun `SDK 코드에 맞는 현재 동작을 보여준다`() {
    assertEquals("직진", turnCardManeuver(0))
    assertEquals("좌회전", turnCardManeuver(1))
    assertEquals("우회전", turnCardManeuver(2))
    assertEquals("유턴", turnCardManeuver(3))
    assertEquals("오른쪽 갈림길", turnCardManeuver(6))
    assertEquals("출발", turnCardManeuver(100))
    assertEquals("고가차도 진입", turnCardManeuver(14))
    assertEquals("지하차도 옆길", turnCardManeuver(17))
    assertEquals("터널 진입", turnCardManeuver(64))
    assertEquals("터널 옆길", turnCardManeuver(67))
    assertEquals("고가차도 옆길", turnCardManeuver(90))
    assertEquals("지하차도 진입", turnCardManeuver(91))
    assertEquals("로터리 통과", turnCardManeuver(41))
    assertEquals("회전교차로 통과", turnCardManeuver(81))
  }

  @Test fun `모호한 동작에는 SDK 방면명과 지점명을 우선 사용한다`() {
    assertEquals("성수대교 방면", turnCardManeuver(19, directionNames = listOf(" ", "-", " 성수대교 "), nodeName = "용비교"))
    assertEquals("성수대교 방면", turnCardManeuver(19, directionNames = listOf("성수대교 방면")))
    assertEquals("용비교", turnCardManeuver(-1, directionNames = listOf("-"), nodeName = " 용비교 "))
    assertEquals("경로 따라 진행", turnCardManeuver(-1, nodeName = "-"))
    assertEquals("지하차도 진입", turnCardManeuver(15, directionNames = listOf("황산지하차도")))
  }

  @Test fun `직진 뒤 80미터 이내의 실제 우회전만 합친다`() {
    assertEquals("직진 후 우회전", turnCardManeuver(0, 2, 1))
    assertEquals("직진 후 우회전", turnCardManeuver(0, 2, 80))
    for (gap in listOf(-1, 0, 81)) assertEquals("직진", turnCardManeuver(0, 2, gap))
    assertEquals("직진", turnCardManeuver(0, 6, 40))
    assertEquals("좌회전", turnCardManeuver(1, 2, 40))
    assertEquals("직진", turnCardManeuver(0, null, 40))
  }

  @Test fun `지시가 없으면 도로명을 따라가고 도로명도 없으면 경로만 안내한다`() {
    assertEquals("테헤란로 따라 진행", turnCardFallback(searching = false, roadName = " 테헤란로 "))
    for (road in listOf(null, "", " ", "-")) assertEquals("경로 따라 진행", turnCardFallback(false, road))
  }

  @Test fun `재탐색이나 이탈 중에는 도로명보다 재탐색 상태를 먼저 알린다`() {
    for (road in listOf(null, "테헤란로")) assertEquals("경로 재탐색 중", turnCardFallback(true, road))
  }
}
