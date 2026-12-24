package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TurnGuideStateTest {
  private val route = Any()
  private val state = TurnGuideState()
  private var now = 1_000L
  private var remaining = 2_000

  /** 1초 뒤의 위치 콜백. */
  private fun position(
    advance: Int = 12, valid: Boolean = true, moving: Boolean = true, on: Any = route, offset: Double? = 5.0,
  ) {
    now += 1_000
    remaining -= advance
    state.positionUpdated(on, remaining, valid, moving, offset, now, now)
  }

  private fun shown(turn: Int = 1_500, on: Any = route) = state.isCurrent(on, turn, now = now)
  /** 이탈 콜백. 화면이 하듯 직전에 보여주던 회전을 함께 넘긴다. */
  private fun leave(turn: Int = 1_500, on: Any = route) = state.outOfRoute(on, display(turn, on), now)
  private fun fallback() = turnCardFallback(state.searching)

  private fun leaveRoute() {
    state.guideReceived(route, now)
    repeat(3) { position() }
    assertTrue(shown())
    leave()
    now += 3_001
    assertFalse(shown())
    assertEquals("경로 재탐색 중", fallback())
  }

  @Test fun `이탈 뒤 경로가 유지되면 재탐색 문구를 내리고 복귀를 확인하면 회전을 되살린다`() {
    leaveRoute()
    state.searchEnded()
    assertEquals("안내대로", fallback())
    assertFalse(shown())
    repeat(3) { position() }
    assertTrue(shown())
    assertEquals("안내대로", fallback())
  }

  @Test fun `재탐색이 실패하고 아직 이탈 중이면 재탐색 문구도 이전 회전도 보여주지 않는다`() {
    leaveRoute()
    state.searchEnded()
    // SDK는 이탈 중에도 마지막으로 맞은 지점을 유효한 위치로 보낸다.
    repeat(30) {
      position(advance = 0)
      assertFalse(shown())
      assertEquals("안내대로", fallback())
    }
    repeat(2) { position(); assertFalse(shown()) }
    position()
    assertTrue(shown())
  }

  @Test fun `탐색 결과보다 먼저 복귀해도 회전을 되살리고 늦은 실패 결과에 흔들리지 않는다`() {
    leaveRoute()
    repeat(3) { position() }
    assertTrue(shown())
    state.searchEnded()
    assertTrue(shown())
  }

  @Test fun `뒤로 가거나 거의 움직이지 않은 위치로는 복귀를 확인하지 않는다`() {
    leaveRoute()
    state.searchEnded()
    repeat(3) { position(); position(); position(advance = -5) }
    assertFalse(shown())
    repeat(3) { position(advance = 1) }
    assertFalse(shown())
  }

  @Test fun `무효한 위치로는 복귀를 확인하지 않는다`() {
    leaveRoute()
    state.searchEnded()
    repeat(5) { position(valid = false) }
    assertFalse(shown())
  }

  @Test fun `이탈 뒤 지시 콜백만으로는 복귀로 보지 않는다`() {
    leaveRoute()
    state.guideReceived(route, now)
    assertFalse(shown())
    assertEquals("경로 재탐색 중", fallback())
    state.searchEnded()
    state.guideReceived(route, now)
    assertFalse(shown())
    assertEquals("안내대로", fallback())
    repeat(3) { position() }
    assertTrue(shown())
  }

  @Test fun `실제 위치가 경로에서 멀거나 무효면 경로 위 지점이 나아가도 복귀로 보지 않는다`() {
    leaveRoute()
    state.searchEnded()
    for (offset in listOf(50.1, 300.0, Double.NaN, null)) {
      repeat(5) { position(offset = offset) }
      assertFalse("$offset", shown())
    }
    repeat(3) { position(offset = 50.0) }
    assertTrue(shown())
  }

  @Test fun `복귀 확인 중에 한 번이라도 멀어지면 처음부터 다시 센다`() {
    leaveRoute()
    state.searchEnded()
    repeat(2) { position() }
    position(offset = 80.0)
    repeat(2) { position() }
    assertFalse(shown())
    position()
    assertTrue(shown())
  }

  @Test fun `같은 경로의 새 객체에서는 첫 위치까지 최대 3초만 지시를 유지한다`() {
    state.guideReceived(route, now)
    position()
    val renewed = Any()
    var compared = 0
    fun held() = state.holds(route, renewed, now) { compared++; true } && shown()
    assertTrue(held())
    now += 3_000
    assertTrue(held())
    assertEquals(1, compared)
    now++
    assertFalse(held())

    val again = Any()
    assertTrue(state.holds(route, again, now) { true })
    position(on = again)
    assertFalse(state.holds(route, again, now) { true })
  }

  @Test fun `다른 경로이거나 이탈 중이면 이전 객체의 지시를 넘겨받지 않는다`() {
    state.guideReceived(route, now)
    position()
    assertFalse(state.holds(route, Any(), now) { false })
    leave()
    now += 3_001
    assertFalse(state.holds(route, Any(), now) { true })
    state.searchEnded()
    assertFalse(state.holds(route, Any(), now) { true })
  }

  @Test fun `유지하는 동안에도 지난 회전은 보여주지 않는다`() {
    position()
    assertTrue(state.holds(route, Any(), now) { true })
    assertFalse(shown(turn = remaining + 1))
  }

  @Test fun `확인되지 않은 위치는 회전을 내릴 시각을 미루지 않는다`() {
    position()
    val confirmed = now
    assertEquals(TurnGuideState.MAX_AGE_MS + 1, state.expiresIn(now))
    repeat(9) {
      position(advance = 0)
      assertEquals(confirmed + TurnGuideState.MAX_AGE_MS + 1 - now, state.expiresIn(now))
    }
    assertTrue(shown())
    now += state.expiresIn(now)!!
    assertFalse(shown())
    assertEquals(null, state.expiresIn(now))
  }

  @Test fun `유지 시간이 끝나는 시각에 회전을 다시 판단한다`() {
    position()
    assertTrue(state.holds(route, Any(), now) { true })
    assertEquals(3_001L, state.expiresIn(now))
  }

  @Test fun `실패 뒤 다시 이탈하면 재탐색을 알리고 복귀 확인을 처음부터 한다`() {
    leaveRoute()
    state.searchEnded()
    repeat(2) { position() }
    leave()
    assertEquals("경로 재탐색 중", fallback())
    position()
    assertFalse(shown())
  }

  @Test fun `새 경로가 확정되면 재탐색 문구를 내리고 새 지시를 받은 뒤 보여준다`() {
    leaveRoute()
    val next = Any()
    state.routeSettled()
    assertFalse(state.searching)
    assertFalse(shown(on = next))
    state.guideReceived(next, now)
    assertTrue(shown(on = next))
    now += TurnGuideState.MAX_AGE_MS + 1
    assertFalse(shown(on = next))
  }

  @Test fun `이탈하지 않은 교통 확인 결과는 회전을 바꾸지 않는다`() {
    state.guideReceived(route, now)
    position()
    state.searchEnded()
    assertTrue(shown())
  }

  @Test fun `위치가 끊기면 10초 뒤 회전을 내리고 다시 들어오면 되살린다`() {
    state.guideReceived(route, now)
    position()
    now += TurnGuideState.MAX_AGE_MS
    assertTrue(shown())
    now++
    assertFalse(shown())
    assertEquals("안내대로", fallback())
    position()
    assertTrue(shown())
  }

  @Test fun `같은 위치가 반복되거나 무효가 되면 확인 시간을 늘리지 않는다`() {
    position()
    val sampledAt = now
    repeat(11) {
      now += 1_000
      state.positionUpdated(route, remaining, valid = true, moving = false, offset = 5.0, sampledAt = sampledAt,
        now = now)
    }
    assertFalse(shown())
    position()
    assertTrue(shown())
    repeat(11) { position(advance = 0, valid = false) }
    assertFalse(shown())
  }

  @Test fun `이탈 콜백 없이 달리는데 경로 위 지점이 멈추면 회전을 내린다`() {
    position()
    repeat(11) { position(advance = 0) }
    assertFalse(shown())
  }

  @Test fun `신호 대기와 터널에서는 회전을 유지한다`() {
    position()
    repeat(60) { position(advance = 0, moving = false) }
    assertTrue(shown())
    repeat(30) { position(advance = 8, valid = false) }
    assertTrue(shown(turn = 1_000))
  }

  @Test fun `지난 회전은 최신 위치에서도 보여주지 않는다`() {
    position()
    state.guideReceived(route, now)
    assertTrue(shown(turn = remaining))
    assertFalse(shown(turn = remaining + 1))
  }

  private fun display(turn: Int = 1_500, on: Any = route) = state.display(on, turn, now = now)

  /** GPS가 끊긴 뒤의 콜백. SDK가 추정 위치를 옮기지 않으면 [advance]는 0이다. */
  private fun lostPosition(advance: Int = 0, on: Any = route) = position(advance, valid = false, offset = null, on = on)

  private fun loseGps() {
    state.guideReceived(route, now)
    repeat(3) { position() }
    repeat(3) { lostPosition() }
    now += TurnGuideState.MAX_AGE_MS
  }

  @Test fun `GPS가 끊기면 10초 뒤 거리만 숨기고 회전은 계속 둔다`() {
    state.guideReceived(route, now)
    repeat(3) { position() }
    val confirmed = now
    repeat(3) { lostPosition() }
    assertEquals(TurnDisplay.FULL, display())
    now = confirmed + TurnGuideState.MAX_AGE_MS
    assertEquals(TurnDisplay.FULL, display())
    now++
    assertEquals(TurnDisplay.WITHOUT_DISTANCE, display())
    // 차로는 거리까지 확인된 회전에만 쓴다.
    assertFalse(shown())
    now += 600_000
    assertEquals(TurnDisplay.WITHOUT_DISTANCE, display())
  }

  @Test fun `추정 위치가 나아가는 동안에는 거리를 계속 보여주고 멈추면 10초 뒤 숨긴다`() {
    position()
    repeat(40) { lostPosition(advance = 10); assertEquals(TurnDisplay.FULL, display(turn = 1_000)) }
    repeat(10) { lostPosition(); assertEquals(TurnDisplay.FULL, display(turn = 1_000)) }
    lostPosition()
    assertEquals(TurnDisplay.WITHOUT_DISTANCE, display(turn = 1_000))
  }

  @Test fun `끊긴 동안 추정 위치가 회전을 지나면 바로 내린다`() {
    position()
    lostPosition(advance = 100)
    assertEquals(TurnDisplay.NONE, display(turn = remaining + 1))
    loseGps()
    assertEquals(TurnDisplay.NONE, display(turn = remaining + 1))
  }

  @Test fun `GPS가 유효한데 매칭되지 않거나 나아가지 않으면 10초 뒤 회전을 내린다`() {
    position()
    repeat(11) { position(advance = 0) }
    assertEquals(TurnDisplay.NONE, display())
    position()
    repeat(11) { position(advance = 0, valid = false) }
    assertEquals(TurnDisplay.NONE, display())
    // 이미 경로를 벗어났을 수 있는 상태에서 끊겨도 남기지 않는다.
    position()
    repeat(5) { position(advance = 0) }
    lostPosition()
    now += TurnGuideState.MAX_AGE_MS
    assertEquals(TurnDisplay.NONE, display())
  }

  @Test fun `유효한 채로 콜백이 멈추면 10초 뒤 회전을 내린다`() {
    repeat(3) { position() }
    now += TurnGuideState.MAX_AGE_MS + 1
    assertEquals(TurnDisplay.NONE, display())
  }

  @Test fun `끊긴 동안 다른 경로로 바뀌면 바로 내리고 이탈하면 3초 뒤 내린다`() {
    loseGps()
    assertEquals(TurnDisplay.WITHOUT_DISTANCE, display())
    lostPosition(on = Any())
    assertEquals(TurnDisplay.NONE, display())
    leave()
    assertEquals(TurnDisplay.NONE, display())

    position()
    loseGps()
    leave()
    assertEquals(TurnDisplay.WITHOUT_DISTANCE, display())
    now += 3_001
    assertEquals(TurnDisplay.NONE, display())
    state.searchEnded()
    lostPosition()
    assertEquals(TurnDisplay.NONE, display())
    // 돌아온 뒤에는 기존 복귀 규칙을 따른다.
    repeat(2) { position(); assertEquals(TurnDisplay.NONE, display()) }
    position()
    assertEquals(TurnDisplay.FULL, display())
  }

  @Test fun `한 번도 확인되지 않은 경로에서는 끊겨도 회전을 남기지 않는다`() {
    repeat(3) { lostPosition() }
    now += TurnGuideState.MAX_AGE_MS
    assertEquals(TurnDisplay.NONE, display())
  }

  @Test fun `GPS가 돌아오면 첫 유효한 위치에서 거리를 되살리고 지난 회전은 내린다`() {
    loseGps()
    position(advance = 200)
    assertEquals(TurnDisplay.FULL, display(turn = remaining))
    assertEquals(TurnDisplay.NONE, display(turn = remaining + 1))
    // 달리는 중에 추정이 멈춘 자리로 돌아와도 경로 위면 바로 확인한다.
    loseGps()
    position(advance = 0)
    assertEquals(TurnDisplay.FULL, display(turn = 100))
  }

  @Test fun `GPS가 경로에서 먼 곳으로 돌아오면 첫 위치로 거리를 되살리지 않는다`() {
    loseGps()
    position(advance = 5, offset = 50.1)
    assertEquals(TurnDisplay.NONE, display())
  }

  @Test fun `끊긴 동안 같은 경로의 새 객체로 바뀌면 다음 위치까지 회전을 유지한다`() {
    loseGps()
    val renewed = Any()
    fun held() = state.holds(route, renewed, now) { true }
    assertTrue(held())
    now += 60_000
    assertTrue(held())
    assertEquals(null, state.expiresIn(now))
    assertEquals(TurnDisplay.WITHOUT_DISTANCE, display())
    // 새 객체의 지시와 멈춘 위치가 와도 거리를 되살리지 않는다.
    state.guideReceived(renewed, now)
    lostPosition(on = renewed)
    assertEquals(TurnDisplay.WITHOUT_DISTANCE, display(on = renewed))
    position(on = renewed)
    assertEquals(TurnDisplay.FULL, display(on = renewed))
  }

  @Test fun `이탈한 뒤 3초 동안만 이전 회전을 유지하고 새 경로가 오면 바로 바꾼다`() {
    state.guideReceived(route, now)
    repeat(3) { position() }
    leave()
    val left = now
    assertTrue(state.searching)
    assertEquals(TurnDisplay.FULL, display())
    assertEquals(3_001L, state.expiresIn(now))
    // SDK의 경로가 교체 콜백보다 먼저 바뀌어도 이전 회전을 둔다.
    assertTrue(state.holds(route, Any(), now) { false })
    repeat(3) { position(advance = 0) }
    assertEquals(left + 3_000, now)
    assertEquals(TurnDisplay.FULL, display())
    now++
    assertEquals(TurnDisplay.NONE, display())
    assertEquals("경로 재탐색 중", fallback())

    val next = Any()
    assertFalse(state.holds(route, next, now) { true })
    state.routeStarted(next, 900, now)
    assertFalse(state.searching)
    assertFalse(state.holds(route, next, now) { false })
    assertEquals(TurnDisplay.FULL, display(turn = 800, on = next))
  }

  @Test fun `이탈이 이어져도 유지 시간을 늘리지 않고 새 경로가 오면 3초 안에도 이전 회전을 내린다`() {
    position()
    leave()
    now += 2_000
    leave()
    now += 1_001
    assertEquals(TurnDisplay.NONE, display())

    repeat(4) { position() }
    leave()
    assertEquals(TurnDisplay.FULL, display())
    state.routeStarted(Any(), 900, now)
    lostPosition(on = Any())
    assertEquals(TurnDisplay.NONE, display())
  }

  @Test fun `이탈할 때 보이지 않던 회전이나 지난 회전은 유지하지 않는다`() {
    position()
    now += TurnGuideState.MAX_AGE_MS + 1
    leave()
    assertEquals(TurnDisplay.NONE, display())
    state.routeSettled()
    position()
    leave(turn = remaining)
    assertEquals(TurnDisplay.FULL, display(turn = remaining))
    assertEquals(TurnDisplay.NONE, display(turn = remaining + 1))
  }

  @Test fun `새 경로는 첫 위치 전에도 시작 지점부터 첫 회전과 거리를 보여준다`() {
    state.routeStarted(route, 2_000, now)
    assertEquals(2_000, state.progress(route, now))
    assertEquals(TurnDisplay.FULL, display())
    assertEquals(500, state.distanceFromStart(route, 1_500))
    // 시작 지점보다 뒤에 있는 회전과 다른 경로의 회전은 쓰지 않는다.
    assertEquals(TurnDisplay.NONE, display(turn = 2_001))
    assertEquals(TurnDisplay.NONE, display(on = Any()))
    assertEquals(null, state.progress(Any(), now))
    position()
    assertEquals(null, state.distanceFromStart(route, 1_500))
    assertEquals(remaining, state.progress(route, now))
  }

  @Test fun `새 경로의 첫 위치가 10초 넘게 없으면 거리만 숨긴다`() {
    now += 60_000
    state.routeStarted(route, 2_000, now)
    assertEquals(TurnGuideState.MAX_AGE_MS + 1, state.expiresIn(now))
    now += TurnGuideState.MAX_AGE_MS
    assertEquals(TurnDisplay.FULL, display())
    now++
    assertEquals(TurnDisplay.WITHOUT_DISTANCE, display())
    lostPosition()
    assertEquals(TurnDisplay.WITHOUT_DISTANCE, display())
    position()
    assertEquals(TurnDisplay.FULL, display())
  }

  @Test fun `진행 위치가 확인되지 않으면 경로에서 회전을 고르지 않는다`() {
    assertEquals(null, state.progress(route, now))
    position()
    assertEquals(remaining, state.progress(route, now))
    now += TurnGuideState.MAX_AGE_MS + 1
    assertEquals(null, state.progress(route, now))
    position()
    leave()
    assertEquals(null, state.progress(route, now))
    state.searchEnded()
    assertEquals(null, state.progress(route, now))
  }
}
