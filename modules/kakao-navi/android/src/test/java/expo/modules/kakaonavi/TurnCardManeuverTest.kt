package expo.modules.kakaonavi

import com.kakaomobility.knsdk.KNRGCode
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

  @Test fun `경유지는 SDK가 붙인 번호나 이름과 관계없이 경유지라고 한다`() {
    assertEquals("경유지", turnCardManeuver(KNRGCode.KNRGCode_Via.value, directionNames = listOf("경유지1"), nodeName = "경유지 2"))
  }

  @Test fun `모호한 동작에는 SDK 방면명과 지점명을 우선 사용한다`() {
    assertEquals("성수대교 방면", turnCardManeuver(19, directionNames = listOf(" ", "-", " 성수대교 "), nodeName = "용비교"))
    assertEquals("성수대교 방면", turnCardManeuver(19, directionNames = listOf("성수대교 방면")))
    assertEquals("용비교", turnCardManeuver(-1, directionNames = listOf("-"), nodeName = " 용비교 "))
    assertEquals("안내대로", turnCardManeuver(-1, nodeName = "-"))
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

  @Test fun `지시가 없으면 도로명 없이 안내대로라고 하고 재탐색 중에는 그 상태를 알린다`() {
    assertEquals("안내대로", turnCardFallback(searching = false))
    assertEquals("경로 재탐색 중", turnCardFallback(searching = true))
  }

  @Test fun `재탐색 문구만 시스템 글씨가 커도 작은 카드에 들어갈 만큼 줄인다`() {
    assertEquals(29, maneuverMinimumTextSize("경로 재탐색 중", scaled = 58, unscaled = 29))
    for (text in listOf("안내대로", "우회전", "고가차도 진입")) {
      assertEquals(58, maneuverMinimumTextSize(text, scaled = 58, unscaled = 29))
    }
    // 기본 크기와 더 작은 글씨 설정에서는 그대로다.
    assertEquals(29, maneuverMinimumTextSize("경로 재탐색 중", scaled = 29, unscaled = 29))
    assertEquals(25, maneuverMinimumTextSize("경로 재탐색 중", scaled = 25, unscaled = 29))
  }

  private data class Spot(val code: Int, val remaining: Int, val name: String? = null)

  private fun upcoming(spots: List<Spot>, remaining: Int) =
    upcomingTurns(spots, remaining, Spot::remaining) { isTurnInstruction(it.code, null, it.name) }

  @Test fun `경로의 안내 지점에서 출발과 이름 없는 표지를 빼고 첫 회전과 다음 회전을 고른다`() {
    val spots = listOf(Spot(100, 1_000), Spot(-1, 990), Spot(2, 900), Spot(1, 700), Spot(101, 0))
    assertEquals(listOf(spots[2], spots[3]), upcoming(spots, 1_000))
    // 이미 지났거나 지금 지나는 회전은 고르지 않는다.
    assertEquals(listOf(spots[3], spots[4]), upcoming(spots, 900))
    assertEquals(listOf(spots[4]), upcoming(spots, 10))
    assertEquals(emptyList<Spot>(), upcoming(spots, 0))
  }

  @Test fun `회전이 없는 긴 직진에서는 도착지를 고른다`() {
    val spots = listOf(Spot(100, 9_000), Spot(101, 0))
    assertEquals(listOf(spots[1]), upcoming(spots, 9_000))
  }
}
