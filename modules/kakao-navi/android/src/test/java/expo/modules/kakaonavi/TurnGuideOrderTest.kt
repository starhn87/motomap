package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** SDK 화면은 JVM 테스트에서 만들 수 없어, 어긋나면 카드가 비는 호출 순서만 소스로 확인한다. */
class TurnGuideOrderTest {
  private val source = File("src/main/java/expo/modules/kakaonavi/KakaoGuideActivity.kt").readText()

  private fun body(signature: String) = source.substringAfter(signature, "").substringBefore("\n  }\n")

  private fun assertOrder(body: String, vararg calls: String) {
    val positions = calls.map { call ->
      assertEquals("$call 는 한 번만 나와야 한다", 2, body.split(call).size)
      body.indexOf(call)
    }
    assertTrue("순서: ${calls.toList()}", positions == positions.sorted())
  }

  @Test fun `새 화면은 보관한 지시를 비우고 SDK 화면을 채운 뒤 지시를 다시 넣는다`() {
    val attach = body("fun attach(screen: KakaoGuideActivity)")
    assertOrder(attach, "view = naviView\n", "naviView.initWithGuidance(", "restoreTurnGuide()")
    val connect = "naviView.initWithGuidance("
    // 연결하는 도중 앱이 맞춘 지시도 SDK가 자기 지시로 덮으므로 연결한 뒤에 한 번 더 비운다.
    for (part in listOf(attach.substringBefore(connect), attach.substringAfter(connect).substringBefore("restoreTurnGuide()"))) {
      assertOrder(part, "currentTurnGuide = null", "maneuverTitle = null")
    }
  }

  @Test fun `첫 갱신 전에 시작 상태를 켜고 시작 알림은 한 번만 보낸다`() {
    assertOrder(body("override fun guidanceGuideStarted("), "val first = !started", "    started = true",
      "updatePanel()", "if (first) {", "handler.removeCallbacks(timeout)", "\"onGuideStarted\"", "opening?.resolve()")
  }

  @Test fun `차로는 회전 카드와 같은 지시에서 가져온다`() {
    assertOrder(body("private fun canShowLane("), "val guide = verifiedTurnGuide()", "val lane = guide.lane",
      "if (!turnState.showsLane(route, laneEnd, turnEnd,", "if (atTurn) laneHighlight(turn.rgCode.value) else 0")
  }

  @Test fun `경로를 확인하는 동안에는 지시를 비우지 않고 실제로 다른 경로일 때만 비운다`() {
    for (callback in listOf("CheckingRouteChange", "RouteUnchanged", "OutOfRoute", "DidUpdateRoutes")) {
      val body = body("override fun guidance$callback(")
      assertTrue(callback, body.isNotEmpty() && !body.contains("currentTurnGuide = null"))
    }
    assertTrue(body("private fun replaceTrafficRoute(").contains("if (!holdsTurn(previous, next)) currentTurnGuide = null"))
  }

  @Test fun `회전이 없으면 상태, 경로의 지점 순으로 쓰고 안내할 경로가 없으면 카드를 숨긴다`() {
    val status = body("private fun turnCardContent(")
    val label = body("private fun updateManeuverLabel(")
    assertOrder(status, "if (title != null && turnMeters != null) return", "if (!started) return null",
      "turnCardStatus(turnState.searching || pendingEdit != null, turnState.offRoute)", "if (!isOnRoute()) return null",
      "routeDestination(turnState.progress(route), route.totalDist,")
    // 경로에서 읽는 값은 모두 교체가 반영된 활성 경로의 것이다.
    assertTrue(status.contains("val route = guidance?.let(::activeRoute) ?: return null") && !status.contains("lastRouteSummary"))
    assertTrue(source.contains("private fun isOnRoute(): Boolean = arrival == null &&"))
    assertTrue(!status.contains("roadName"))
    assertOrder(label, "val card = turnCardContent(turnMeters)", "if (card == null) turnCardOpacity.apply(",
      "card != null && fitManeuverLabel(")
  }

  @Test fun `거리를 잴 수 있는 회전만 카드에 쓰고 SDK가 비운 거리도 앱이 다시 쓴다`() {
    assertTrue(body("private fun updateDirectionBanner(")
      .contains("updateManeuverLabel(content, meters)"))
    assertTrue(body("private fun updateManeuverLabel(").contains("meters != null && updateTurnDistance(content, meters)"))
    assertOrder(body("private fun updateTurnDistance("), "MotoGuideTurns.distance(meters)", "distance.text = value",
      "label.text = unit")
  }

  @Test fun `제품 코드에는 모호한 대기 문구가 없다`() {
    val files = File("src/main").walk().filter { it.isFile && it.extension in listOf("kt", "xml") }.toList()
    assertTrue(files.isNotEmpty())
    assertEquals(emptyList<String>(), files.filter { file -> listOf("안내대로", "경로 확인 중").any { it in file.readText() } }.map { it.name })
  }
}
