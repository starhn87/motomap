package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class GuideLaneRecommendationTest {
  @Test fun `방향을 해석하지 못하는 안내에서 SDK의 일반 차선 추천을 사용한다`() {
    assertTrue(laneRecommendationMatches(0, 8, 4, 1, 0, true))
    assertTrue(laneRecommendationMatches(0, 16, 5, 0, 0, false))
    assertFalse(laneRecommendationMatches(0, 8, 4, 1, 1, true))
    assertTrue(laneRecommendationMatches(0, 8, 4, 0, 1, true))
  }

  @Test fun `확정된 방향과 충돌하는 추천 또는 강조는 허용하지 않는다`() {
    assertTrue(laneRecommendationMatches(6, 32, 4, 1, 0, true))
    assertFalse(laneRecommendationMatches(6, 8, 4, 1, 0, true))
    assertFalse(laneRecommendationMatches(6, 32, 4, 0, 0, false))
    assertTrue(laneRecommendationMatches(6, 32, 6, 0, 0, false))
  }

  @Test fun `앞 교차로의 차로는 이번 회전과 방향이 달라도 SDK 추천을 쓰고 버스 추천은 숨긴다`() {
    // 우회전하기 전 교차로의 직진 차로.
    assertFalse(laneRecommendationMatches(laneHighlight(2), 8, 4, 1, 0, true))
    assertTrue(laneRecommendationMatches(0, 8, 4, 1, 0, true))
    assertTrue(laneRecommendationMatches(0, 8, 4, 0, 0, false))
    assertFalse(laneRecommendationMatches(0, 8, 4, 1, 1, true))
    assertFalse(laneRecommendationMatches(laneHighlight(0), 8, 4, 1, 1, true))
  }

  @Test fun `회전 코드를 차로 화살표 방향으로 바꾸고 모르는 코드는 비교하지 않는다`() {
    assertEquals(listOf(4, 2, 6, 1, 3, 5), listOf(0, 1, 2, 3, 5, 6).map(::laneHighlight))
    assertEquals(0, laneHighlight(15))
  }
}
