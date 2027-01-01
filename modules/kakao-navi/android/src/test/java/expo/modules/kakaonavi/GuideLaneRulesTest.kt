package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class GuideLaneRulesTest {
  private val source = File("src/main/java/expo/modules/kakaonavi/KakaoGuideActivity.kt").readText()

  private fun body(signature: String) = source.substringAfter(signature, "").substringBefore("\n  }\n")

  @Test fun `길이 갈라지는 지점만 갈림길로 본다`() {
    val forks = listOf(5, 6) + (14..17) + (64..69) + listOf(82, 83) + (87..94)
    assertEquals(forks, (0..1_100).filter(::isForkCode))
  }

  @Test fun `갈림길을 지나며 온 먼 차로는 300m 안에서 보이고 다시 숨기지 않는다`() {
    val rule = FarLaneAfterFork().apply { forkPassed("재정관리단앞", passed = false) }
    assertFalse(rule.shows("재정관리단앞", 672))
    assertFalse(rule.shows("재정관리단앞", 301))
    assertTrue(rule.shows("재정관리단앞", 300))
    assertTrue(rule.shows("재정관리단앞", 310))
  }

  @Test fun `가까운 차로와 그다음 교차로의 차로는 숨기지 않는다`() {
    val near = FarLaneAfterFork().apply { forkPassed("녹사평역", passed = false) }
    assertTrue(near.shows("녹사평역", 216))
    val far = FarLaneAfterFork().apply { forkPassed("첫째", passed = false) }
    assertFalse(far.shows("첫째", 600))
    assertTrue(far.shows("둘째", 900))
  }

  @Test fun `갈림길을 지나지 않았거나 차로가 없었거나 경로가 바뀌면 전처럼 보인다`() {
    assertTrue(FarLaneAfterFork().shows("직진 교차로", 900))
    assertTrue(FarLaneAfterFork().apply { forkPassed(null, passed = false) }.shows("뒤늦은 차로", 990))
    val rerouted = FarLaneAfterFork().apply { forkPassed("이전", passed = false); clear() }
    assertTrue(rerouted.shows("이전", 600))
  }

  @Test fun `지난 갈림길의 차로가 남아 있으면 바로 다음 차로에 적용한다`() {
    val rule = FarLaneAfterFork().apply { forkPassed("갈림길", passed = true) }
    assertFalse(rule.shows("다음", 672))
    assertTrue(rule.shows("다음", 299))
    assertTrue(rule.shows("그다음", 800))
  }

  @Test fun `추천이 없으면 갈 칸이 하나일 때만 추천색으로 바꾸고 버스 칸은 세지 않는다`() {
    assertEquals(listOf(1), recommendedLanes(listOf(0, 4, 0, 0, 0), List(5) { 0 }, List(5) { 0 }))
    assertEquals(emptyList<Int>(), recommendedLanes(listOf(4, 4, 0, 0, 0), List(5) { 0 }, List(5) { 0 }))
    assertEquals(emptyList<Int>(), recommendedLanes(listOf(4, 4, 4), listOf(0, 0, 1), List(3) { 0 }))
    assertEquals(listOf(1), recommendedLanes(listOf(4, 4), listOf(0, 0), listOf(1, 0)))
    assertEquals(emptyList<Int>(), recommendedLanes(listOf(0, 0), listOf(0, 0), listOf(0, 0)))
  }

  @Test fun `앞 교차로의 차로만 이름을 붙이고 자리가 모자라면 줄이다가 거리만 쓴다`() {
    val measure = { text: String, size: Int -> text.length * size.toFloat() }
    val name = "앞 교차로 290m"
    assertEquals(ManeuverFit("290 m", 19), laneDistanceLabel("290 m", false, 1_000, 19, 14, measure))
    assertEquals(ManeuverFit(name, 19), laneDistanceLabel("290 m", true, 1_000, 19, 14, measure))
    assertEquals(ManeuverFit(name, 15), laneDistanceLabel("290 m", true, name.length * 15 + 1, 19, 14, measure))
    assertEquals(ManeuverFit("290 m", 19), laneDistanceLabel("290 m", true, name.length * 14, 19, 14, measure))
    assertEquals(ManeuverFit("", 19), laneDistanceLabel("", true, 1_000, 19, 14, measure))
  }

  @Test fun `차로를 보일지는 색을 바꾸기 전의 SDK 값으로 정한다`() {
    val show = body("private fun canShowLane(")
    assertTrue(show.contains("val hasSuggestion = lane !in paintedLanes && lanes.any { it.suggest > 0 }"))
    val order = listOf("laneRecommendationMatches(", "farLane.shows(", "paintLane(lane)").map(show::indexOf)
    assertTrue(order.all { it >= 0 } && order == order.sorted())
  }
}
