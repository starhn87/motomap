package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class GuideEndGateTest {
  private val gate = GuideEndGate().apply { guideStarted(hasRoute = true) }

  private fun ended(
    endCallback: Boolean = true, onRouteGuide: Boolean = true, hasRoute: Boolean = false,
    applyingEdit: Boolean = false, holding: Boolean = false,
  ) = gate.arrived(endCallback, onRouteGuide, hasRoute, applyingEdit, holding)

  @Test fun `종료 콜백 때 상태가 아직 안내 중이어도 경로가 비었으면 도착이다`() {
    assertTrue(ended())
    assertTrue(ended(onRouteGuide = false))
  }

  @Test fun `화면 상태 변경만으로는 경로가 비어도 안내 중이면 도착이 아니다`() {
    assertFalse(ended(endCallback = false))
    assertTrue(ended(endCallback = false, onRouteGuide = false))
  }

  @Test fun `종료 콜백이 여러 번 와도 도착 처리는 한 번만 시작한다`() {
    var holding = false
    val starts = (1..3).count { ended(onRouteGuide = it < 3, holding = holding).also { start -> if (start) holding = true } }
    assertEquals(1, starts)
    assertFalse(ended(endCallback = false, onRouteGuide = false, holding = true))
  }

  @Test fun `재탐색 중이거나 새 경로가 시작된 뒤 늦게 온 종료는 무시한다`() {
    // 재탐색은 끝날 때까지 기존 경로를 비우지 않는다.
    assertFalse(ended(hasRoute = true))
    gate.tripStarting()
    gate.guideStarted(hasRoute = true)
    assertFalse(ended(hasRoute = true))
  }

  @Test fun `편집한 경로를 적용하는 동안과 실패해 이전 경로를 다시 시작하는 동안의 종료는 무시한다`() {
    gate.tripStarting()
    assertFalse(ended(applyingEdit = true))
    // 실패하면 편집 상태가 먼저 풀리고 이전 Trip을 다시 시작한다.
    assertFalse(ended())
    gate.tripStarting()
    assertFalse(ended())
    // 다시 시작하는 것까지 실패해도 도착할 경로가 없다.
    assertFalse(ended())
  }

  @Test fun `복귀 경로를 시작하는 동안의 종료는 무시한다`() {
    gate.tripStarting()
    assertFalse(ended(holding = true))
    assertFalse(ended())
  }

  @Test fun `새 경로가 시작된 뒤의 실제 도착은 다시 처리한다`() {
    gate.tripStarting()
    gate.guideStarted(hasRoute = false)
    assertFalse(ended())
    gate.guideStarted(hasRoute = true)
    assertTrue(ended())
  }
}
