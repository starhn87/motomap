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
    assertOrder(body("fun attach(screen: KakaoGuideActivity)"), "view = naviView\n", "currentTurnGuide = null",
      "maneuverTitle = null", "naviView.initWithGuidance(", "restoreTurnGuide()")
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

  @Test fun `위치의 도로명을 알아도 대기 문구에는 넣지 않는다`() {
    val waiting = body("private fun turnFallbackText(")
    assertTrue(waiting.contains("return turnCardFallback(searching)"))
    assertTrue(!waiting.contains("roadName"))
  }
}
