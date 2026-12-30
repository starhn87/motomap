package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class TrafficRerouteGateTest {
  private val source = File("src/main/java/expo/modules/kakaonavi/KakaoGuideActivity.kt").readText()

  private fun body(signature: String) = source.substringAfter(signature, "").substringBefore("\n  }\n")

  @Test fun `500m와 30초 거리 중 큰 값에 응답 10초를 더한다`() {
    assertEquals(500, trafficHoldMeters(0))
    assertEquals(500, trafficHoldMeters(-1))
    assertEquals(639, trafficHoldMeters(50))
    assertEquals(667, trafficHoldMeters(60))
    assertEquals(1_111, trafficHoldMeters(100))
  }

  @Test fun `확인할 때가 아니면 회전이 가까워도 끄지 않는다`() {
    val gate = TrafficRerouteGate().apply { settled(0) }
    assertEquals(null, gate.update(294_999, 30, 50))
    assertEquals(false, gate.update(295_000, 30, 50))
  }

  @Test fun `확인할 때 회전이 멀면 그대로 두고 가까우면 막는다`() {
    val gate = TrafficRerouteGate().apply { settled(0) }
    assertEquals(null, gate.update(296_000, 640, 50))
    // SDK가 위치를 믿지 못해 확인을 미루는 동안에도 계속 본다.
    assertEquals(false, gate.update(320_000, 639, 50))
    assertEquals(null, gate.update(321_000, 100, 50))
  }

  @Test fun `회전까지의 거리를 모르면 막는다`() {
    assertEquals(false, TrafficRerouteGate().apply { settled(0) }.update(300_000, null, 0))
  }

  @Test fun `회전을 지나 다음 회전이 멀면 다시 켜고 5분을 새로 잰다`() {
    val gate = TrafficRerouteGate().apply { settled(0) }
    gate.update(296_000, 300, 50)
    assertEquals(null, gate.update(310_000, 224, 50))
    assertEquals(true, gate.update(330_000, 1_160, 50))
    assertEquals(295_000L, gate.watchIn(330_000))
    assertEquals(null, gate.update(600_000, 30, 50))
    assertEquals(false, gate.update(625_000, 30, 50))
  }

  @Test fun `경로를 확인하는 동안에는 바꾸지 않고 결과가 오면 켠 채로 다시 잰다`() {
    val gate = TrafficRerouteGate().apply { settled(0) }
    gate.update(296_000, 30, 50)
    gate.checking()
    assertEquals(null, gate.watchIn(297_000))
    assertEquals(null, gate.update(297_000, 5_000, 50))
    // 막아 둔 채 새로고침이나 이탈로 경로를 받았으므로 SDK의 확인을 다시 켜야 한다.
    assertTrue(gate.settled(300_000))
    assertEquals(null, gate.update(595_000, 5_000, 50))
    assertEquals(false, gate.update(596_000, 30, 50))
  }

  @Test fun `막지 않았으면 서버가 정한 주기를 덮어쓰지 않는다`() {
    val gate = TrafficRerouteGate()
    assertEquals(false, gate.settled(0))
    gate.checking()
    assertEquals(false, gate.settled(300_000))
    // 서버가 15분 뒤로 미뤘어도 5분 뒤부터는 언제 확인할지 모르므로 거리를 본다.
    assertEquals(null, gate.update(594_000, 30, 50))
    assertEquals(false, gate.update(595_000, 30, 50))
  }

  @Test fun `다시 켤 때도 위치 없이 볼 다음 때를 같은 시각으로 예약한다`() {
    val watch = body("private fun watchTrafficCheck(")
    val order = listOf("val now = ", "trafficGate.update(now,", "engine.useAutoReroute = resumed", "if (resumed) scheduleTrafficWatch(now)")
      .map(watch::indexOf)
    assertTrue(order.toString(), order.all { it >= 0 } && order == order.sorted())
    assertTrue(body("private fun settleTrafficCheck(").contains("scheduleTrafficWatch(now)"))
    assertTrue(body("private fun scheduleTrafficWatch(").contains("trafficGate.watchIn(now)?.let { handler.postDelayed(watchTraffic, it) }"))
  }

  @Test fun `경로 확인이 끝나는 모든 콜백에서 다시 켠다`() {
    for (callback in listOf("GuideStarted", "RouteUnchanged", "RouteChanged")) {
      assertTrue(callback, body("override fun guidance$callback(").contains("settleTrafficCheck(guidance"))
    }
    for (callback in listOf("CheckingRouteChange", "OutOfRoute")) {
      assertTrue(callback, body("override fun guidance$callback(").contains("trafficGate.checking()"))
    }
    // SDK는 실패하면 교통 확인을 멈춘다. 다시 켜면 통신이 끊긴 동안 실패 문구가 5분마다 나온다.
    assertTrue(!body("override fun guidanceRouteUnchangedWithError(").contains("settleTrafficCheck("))
    assertTrue(body("override fun guidanceDidUpdateLocation(").contains("watchTrafficCheck()"))
    assertTrue(body("override fun guidanceGuideStarted(").contains("settleTrafficCheck(guidance, restart = true)"))
    // 새로고침, 이탈, 편집은 이 설정과 관계없이 바로 요청한다.
    assertEquals(2, source.split("trafficGate.update(").size)
  }
}
