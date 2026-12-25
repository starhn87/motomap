package expo.modules.kakaonavi

import com.kakaomobility.knsdk.KNRGCode
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

private const val DENSITY = 3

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
    assertEquals("회전교차로", turnCardManeuver(81))
  }

  @Test fun `경유지는 SDK가 붙인 번호나 이름과 관계없이 경유지라고 한다`() {
    assertEquals("경유지", turnCardManeuver(KNRGCode.KNRGCode_Via.value, directionNames = listOf("경유지1"), nodeName = "경유지 2"))
  }

  @Test fun `모호한 동작에는 SDK 방면명과 지점명을 우선 사용한다`() {
    assertEquals("성수대교 방면", turnCardManeuver(19, directionNames = listOf(" ", "-", " 성수대교 "), nodeName = "용비교"))
    assertEquals("성수대교 방면", turnCardManeuver(19, directionNames = listOf("성수대교 방면")))
    assertEquals("용비교", turnCardManeuver(-1, directionNames = listOf("-"), nodeName = " 용비교 "))
    assertEquals("용비교", turnCardManeuver(7, nodeName = "용비교"))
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

  @Test fun `방면명과 지점명이 없으면 동작 이름을 쓰고 동작도 모르면 문구가 없다`() {
    assertEquals("고속도로 출구", turnCardManeuver(7, nodeName = "-"))
    assertEquals("우측 입구", turnCardManeuver(12))
    assertEquals("1시 방향", turnCardManeuver(18))
    assertEquals("12시 방향", turnCardManeuver(29))
    assertEquals("좌측 진입", turnCardManeuver(48))
    assertEquals("톨게이트", turnCardManeuver(84))
    for (code in listOf(-1, 906)) {
      assertEquals(null, turnCardManeuver(code, directionNames = listOf(" ", "-"), nodeName = "-"))
      assertFalse(isTurnInstruction(code, listOf("-"), ""))
      assertTrue(isTurnInstruction(code, null, "용비교"))
    }
  }

  @Test fun `회전이 없으면 재탐색, 이탈 순으로 알리고 둘 다 아니면 상태 문구를 쓰지 않는다`() {
    assertEquals("경로 재탐색 중", turnCardStatus(searching = true, offRoute = false))
    assertEquals("경로 재탐색 중", turnCardStatus(searching = true, offRoute = true))
    assertEquals("경로 이탈", turnCardStatus(searching = false, offRoute = true))
    assertEquals(null, turnCardStatus(searching = false, offRoute = false))
  }

  @Test fun `회전 정보가 없으면 다음 경유지나 목적지의 이름과 그곳까지 남은 거리를 쓴다`() {
    val vias = listOf(6_000, 2_000)
    val names = listOf("성심당", "한밭수목원")
    assertEquals(RouteDestination("성심당", "경유지", 2_000, via = true), routeDestination(8_000, 9_000, vias, names, "대전역"))
    // SDK가 지난 경유지를 아직 목록에 두어도 앞에 남은 경유지의 이름을 쓴다.
    for (left in listOf(names, names.drop(1))) {
      assertEquals(RouteDestination("한밭수목원", "경유지", 3_000, via = true), routeDestination(5_000, 9_000, vias, left, "대전역"))
    }
    assertEquals(RouteDestination("대전역", "목적지", 1_500), routeDestination(1_500, 9_000, vias, emptyList(), " 대전역 "))
    assertEquals(RouteDestination("대전역", "목적지", 0), routeDestination(0, 9_000, emptyList(), emptyList(), "대전역"))
  }

  @Test fun `이름을 모르면 경유지나 목적지라고 쓴다`() {
    for (name in listOf(null, "", " ", "-")) {
      assertEquals("목적지", routeDestination(1_500, 9_000, emptyList(), emptyList(), name)?.name)
      assertEquals("경유지", routeDestination(1_500, 9_000, listOf(500), listOf(name), "대전역")?.name)
    }
    assertEquals("경유지", routeDestination(1_500, 9_000, listOf(500), emptyList(), "대전역")?.name)
  }

  @Test fun `경로에서의 자리를 모르면 경로 전체 거리를 쓰고 그것도 모르면 카드를 숨긴다`() {
    assertEquals(RouteDestination("전체 경로", "전체 경로", 9_000), routeDestination(null, 9_000, listOf(500), listOf("성심당"), "대전역"))
    assertEquals(null, routeDestination(null, 0, emptyList(), emptyList(), "대전역"))
  }

  @Test fun `새 경로에는 이전 경로에서 잰 거리를 쓰지 않는다`() {
    val state = TurnGuideState()
    val old = Any()
    val new = Any()
    state.routeStarted(old, 9_000)
    state.positionUpdated(old, 5_000, true, 5.0, 1_000)
    assertEquals(5_000, routeDestination(state.progress(old), 9_000, emptyList(), emptyList(), "대전역")?.meters)
    assertEquals(12_000, routeDestination(state.progress(new), 12_000, emptyList(), emptyList(), "대전역")?.meters)
  }

  // Noto Sans KR처럼 한글은 글자 크기의 0.92배, 띄어쓰기는 0.25배, 나머지는 0.6배 폭으로 잰다.
  private fun em(text: String) = text.sumOf { if (it in '가'..'힣') .92 else if (it == ' ') .25 else .6 }.toFloat()

  /** 주행 카드는 화면 크기·방향과 관계없이 212dp 이상이라 문구 폭이 106dp 이상이다. 이보다 좁은 카드는 없다. */
  private fun fit(text: String, scale: Float, size: Int = 17, short: String = text): ManeuverFit {
    val width = 106 * DENSITY
    val maximum = (size * scale * DENSITY).toInt()
    val minimum = minOf(maximum, MANEUVER_MINIMUM_DP * DENSITY)
    val fit = fitManeuverOrShort(text, short, width, maximum, minimum) { line, pixels -> em(line) * pixels }
    assertTrue("$text → ${fit.text}", fit.text.length > 1 && '\n' !in fit.text && '…' !in fit.text)
    assertTrue("$text → ${fit.text} (${fit.size})", em(fit.text) * fit.size <= width && fit.size in minimum..maximum)
    return fit
  }

  @Test fun `앱이 정한 모든 회전 문구와 상태는 가장 좁은 카드와 가장 큰 글자에서도 바뀌지 않고 한 줄에 들어간다`() {
    val texts = ((0..1_000).mapNotNull { turnCardManeuver(it) } + turnCardManeuver(0, 2, 40)!! +
      turnCardStatus(searching = true, offRoute = false)!! + turnCardStatus(searching = false, offRoute = true)!! +
      routeDestination(null, 1_000, emptyList(), emptyList(), null)!!.name + shortManeuver(-1)).toSet()
    assertTrue(texts.containsAll(listOf("도시고속 입구", "직진 후 우회전", "목적지", "경유지", "경로 이탈", "경로 재탐색 중",
      "전체 경로", "다음 지점")))
    for (text in texts) for (scale in listOf(.85f, 1f, 1.3f, 2f)) for (size in listOf(17, 23)) {
      assertEquals("$text $scale", text, fit(text, scale, size).text)
    }
  }

  @Test fun `들어가는 문구는 줄이지 않고 원래 크기로 쓴다`() {
    for (text in listOf("직진 후 우회전", "우회전", "목적지", "경유지", "경로 이탈", "성수대교 방면")) assertEquals(ManeuverFit(text, 17 * DENSITY), fit(text, 1f))
  }

  @Test fun `긴 SDK 이름은 괄호, 두 번째 이름, 방면, 뒤쪽 낱말 순으로 빼며 처음 들어가는 것을 쓴다`() {
    assertEquals(listOf("판교(분당구), 성남 시청 방면", "판교, 성남 시청 방면", "판교 방면", "판교"), maneuverTexts("판교(분당구), 성남 시청 방면"))
    assertEquals("국립과학관 방면", fit("국립과학관(대전 유성구) 방면", 1f).text)
    assertEquals("엑스포공원 방면", fit("엑스포공원, 대덕연구단지 방면", 1f).text)
    assertEquals("국립중앙과학관", fit("국립중앙과학관 방면", 1f).text)
    assertEquals("대전시립미술관", fit("대전시립미술관 이응노미술관 한밭수목원 방면", 2f).text)
    // 가운뎃점이 숫자 사이에 있으면 이름의 일부다.
    assertEquals(listOf("4·19사거리 방면", "4·19사거리"), maneuverTexts("4·19사거리 방면"))
    // 한 글자만 남으면 뜻이 통하지 않는다.
    assertEquals(listOf("구 대전광역시유성구청 방면", "구 대전광역시유성구청"), maneuverTexts("구 대전광역시유성구청 방면"))
  }

  @Test fun `어떤 이름도 한 줄에 들어가지 않으면 짧은 동작을 쓰고 전체 이름은 낭독에 남긴다`() {
    val name = "대전광역시유성구청소년수련관앞삼거리 방면"
    val shorts = mapOf(7 to "고속도로 출구", 9 to "우측 출구", 19 to "2시 방향", 2 to "우회전", -1 to "다음 지점", 906 to "다음 지점")
    for ((code, short) in shorts) {
      assertEquals(short, shortManeuver(code))
      for (scale in listOf(1f, 2f)) assertEquals(short, fit(name, scale, short = shortManeuver(code)).text)
    }
    // 이름이 들어가면 이름을 먼저 쓴다.
    assertEquals("성수대교 방면", fit("성수대교 방면", 1f, short = "2시 방향").text)
    val source = java.io.File("src/main/java/expo/modules/kakaonavi/KakaoGuideActivity.kt").readText()
    val label = source.substringAfter("private fun fitManeuverLabel").substringBefore("private fun maneuverTextWidth")
    assertTrue(label.contains("text.takeIf { it != shown }") &&
      label.contains("label.contentDescription = description"))
  }

  @Test fun `아주 좁은 자리에서도 문구가 비지 않는다`() {
    for (width in listOf(1, 20, 60)) {
      val fit = fitManeuverOrShort("대전광역시유성구청 방면", "우측 출구", width, 51, 42) { line, pixels -> em(line) * pixels }
      assertEquals("우측 출구", fit.text)
      assertTrue(width == 1 || em(fit.text) * fit.size <= width)
    }
  }

  @Test fun `회전 카드 문구는 한 줄이고 말줄임을 쓰지 않는다`() {
    val source = java.io.File("src/main/java/expo/modules/kakaonavi/KakaoGuideActivity.kt").readText()
    val label = source.substringAfter("private fun updateManeuverLabel").substringBefore("private fun updateTurnDistance")
    assertTrue(label.contains("label.maxLines = 1") && label.contains("label.ellipsize = null") && !label.contains("TruncateAt"))
  }

  @Test fun `앱이 채우는 거리는 SDK 회전 카드와 같은 반올림과 단위를 쓴다`() {
    fun text(meters: Int) = MotoGuideTurns.distance(meters).let { it.first + it.second }
    assertEquals("0m", text(0))
    assertEquals("320m", text(320))
    assertEquals("1.2km", text(1_200))
    assertEquals("12km", text(12_500))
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
    // 목적지는 지나칠 수 없어 0m에서도 남는다.
    assertEquals(listOf(spots[4]), upcoming(spots, 0))
  }

  @Test fun `이름 없는 지점은 건너뛰고 그다음 쓸 수 있는 회전을 고른다`() {
    val spots = listOf(Spot(2, 900), Spot(-1, 800), Spot(906, 700), Spot(-1, 600, "용비교"), Spot(101, 0))
    assertEquals(listOf(spots[0], spots[3]), upcoming(spots, 1_000))
    assertEquals(listOf(spots[3], spots[4]), upcoming(spots, 850))
  }

  @Test fun `마지막 회전 뒤에는 다음 경유지나 목적지를 그 이름으로 보여준다`() {
    val via = KNRGCode.KNRGCode_Via.value
    val spots = listOf(Spot(2, 9_000), Spot(via, 4_000), Spot(101, 0))
    assertEquals("경유지", turnCardManeuver(upcoming(spots, 8_000).first().code))
    assertEquals("목적지", turnCardManeuver(upcoming(spots, 3_000).first().code))
  }

  @Test fun `회전이 없는 긴 직진에서는 목적지를 고른다`() {
    val spots = listOf(Spot(100, 9_000), Spot(101, 0))
    assertEquals(listOf(spots[1]), upcoming(spots, 9_000))
  }

  @Test fun `카드는 문구가 들어갈 만큼만 넓어지고 최대 폭을 넘지 않는다`() {
    // 212dp 카드의 문구 자리는 106dp이고 나머지는 오른쪽 여백 16dp를 포함해 106dp다.
    assertEquals(212, turnCardWidth(40f, inset = 106, minimum = 212, maximum = 312))
    assertEquals(212, turnCardWidth(105f, inset = 106, minimum = 212, maximum = 312))
    assertEquals(228, turnCardWidth(120.4f, inset = 106, minimum = 212, maximum = 312))
    assertEquals(257, turnCardWidth(150f, inset = 106, minimum = 212, maximum = 312))
    assertEquals(312, turnCardWidth(300f, inset = 106, minimum = 212, maximum = 312))
    // 화면이 좁아 최대 폭이 최소 폭보다 작으면 최소 폭을 지킨다.
    assertEquals(212, turnCardWidth(300f, inset = 106, minimum = 212, maximum = 200))
  }

  @Test fun `카드의 최대 폭은 오른쪽 버튼과 속도 표지 앞에서 끝난다`() {
    // 세로: 왼쪽 여백 12dp + 카드 + 간격 8dp + 버튼 48dp + 여백 12dp.
    assertEquals(312, turnCardMaximum(392, landscape = false) { it })
    assertEquals(280, turnCardMaximum(360, landscape = false) { it })
    // 가로: 왼쪽 여백 12dp + 카드 + 간격 8dp + 표지 두 개와 간격 180dp + 경로 막대 44dp.
    assertEquals(396, turnCardMaximum(640, landscape = true) { it })
    assertTrue(turnCardMaximum(320, landscape = false) { it } >= 212)
  }

  @Test fun `정한 폭에서 다시 맞춰도 같은 문구와 크기가 나온다`() {
    val measure = { line: String, size: Int -> line.length * size * .92f }
    for (name in listOf("우회전", "직진 후 우회전", "서울외곽순환고속도로", "강남대로 양재역 방면", "가나다라마바사아자차카타파")) {
      val wide = fitManeuverOrShort(name, "우회전", 144, 17, 14, measure)
      val width = turnCardWidth(measure(wide.text, wide.size), inset = 100, minimum = 212, maximum = 244)
      assertEquals(wide, fitManeuverOrShort(name, "우회전", width - 100, 17, 14, measure))
    }
  }

  /** 전환 시각의 카드 폭. 화면에서 쓰는 AccelerateDecelerateInterpolator와 같은 식이다. */
  private fun shownWidth(from: Int, to: Int, time: Float) =
    from + (to - from) * (kotlin.math.cos((time + 1) * Math.PI) / 2 + .5)

  @Test fun `폭이 바뀌는 동안 이전 문구와 새 문구는 겹치지 않고 카드 밖으로 나가지 않는다`() {
    for (resumed in listOf(false, true)) for ((from, to) in listOf(212 to 224, 212 to 251, 251 to 212, 212 to 470, 470 to 212, 312 to 280)) {
      // 카드에는 언제나 오른쪽 여백 16dp가 있다.
      val oldEnd = from - 16f
      val newEnd = to - 16f
      val fade = turnLabelFade(from, to, oldEnd, newEnd, resumed)
      assertTrue(fade.outEnd <= fade.inStart)
      assertTrue(fade.outEnd >= .05f && fade.inStart <= .9f)
      assertTrue(shownWidth(from, to, fade.outEnd) >= oldEnd - .01)
      assertTrue(shownWidth(from, to, fade.inStart) >= newEnd - .01)
    }
  }

  @Test fun `여백이 넉넉하면 절반에서 문구를 바꾸고 도중에 바뀌면 이전 문구를 더 빨리 지운다`() {
    assertEquals(TurnLabelFade(.5f, .5f), turnLabelFade(251, 212, 130f, 120f, resumed = false))
    assertEquals(TurnLabelFade(.3f, .5f), turnLabelFade(251, 212, 130f, 120f, resumed = true))
  }

  @Test fun `지울 문구가 없으면 새 문구를 들어가는 대로 보인다`() {
    assertEquals(0f, turnLabelFade(281, 212, null, 150f, resumed = false).inStart)
    assertTrue(turnLabelFade(212, 281, null, 265f, resumed = false).inStart > .5f)
  }

  @Test fun `문구가 바뀌던 중에 지도를 끌면 보이던 진하기에서 이어진다`() {
    assertEquals(.26f, resumedLabelAlpha(.26f, time = 0f, shownAt = 0f), .001f)
    assertEquals(1f, resumedLabelAlpha(.26f, time = 1f, shownAt = 0f), .001f)
    assertEquals(0f, resumedLabelAlpha(0f, time = TURN_LABEL_RESUME_FADE, shownAt = TURN_LABEL_RESUME_FADE), .001f)
    assertEquals(1f, resumedLabelAlpha(0f, time = 1f, shownAt = TURN_LABEL_RESUME_FADE), .001f)
  }
}
