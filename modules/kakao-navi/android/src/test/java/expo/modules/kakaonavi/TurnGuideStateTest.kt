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

  private fun shown(turn: Int = 1_500, on: Any = route) = state.distance(on, turn, now) != null
  /** [end]는 차로 끝점에서 목적지까지 남은 m. */
  private fun lane(end: Int = 1_500, turn: Int = 1_500, on: Any = route) = state.showsLane(on, end, turn, now)
  /** 이탈 콜백. 화면이 하듯 직전에 보여주던 회전을 함께 넘긴다. */
  private fun leave(turn: Int = 1_500, on: Any = route) = state.outOfRoute(on, turn, now)
  private fun fallback() = turnCardFallback(state.searching)

  private fun leaveRoute() {
    state.guideReceived(route, remaining, now)
    repeat(3) { position() }
    assertTrue(shown())
    leave()
    now += 3_001
    assertFalse(shown())
    assertEquals("경로 재탐색 중", fallback())
  }

  @Test fun `GPS가 정상인 채 멈춰 콜백이 없으면 회전과 거리를 유지한다`() {
    position()
    position(advance = 0, moving = false)
    val meters = state.distance(route, 1_500, now)
    repeat(24) {
      now += 5_000
      state.stayedStill(now)
      assertTrue(shown())
      assertEquals(meters, state.distance(route, 1_500, now))
    }
    // 그 자리에 있다는 확인이 없으면 전처럼 내린다.
    now += 10_001
    assertFalse(shown())
  }

  @Test fun `정지 중이라도 벗어나는 중이었거나 이탈했으면 회전을 유지하지 않는다`() {
    position()
    // 달리는데 남은 거리가 그대로면 경로를 벗어나는 중일 수 있다.
    position(advance = 0)
    repeat(3) { now += 5_000; state.stayedStill(now) }
    assertFalse(shown())
    leaveRoute()
    state.searchEnded()
    repeat(3) { now += 5_000; state.stayedStill(now); assertFalse(shown()) }
  }

  @Test fun `정지 유지는 끊긴 GPS를 확인으로 바꾸지 않고 끊긴 뒤에도 회전을 잇는다`() {
    position()
    position(advance = 0, moving = false)
    repeat(4) { now += 5_000; state.stayedStill(now) }
    position(advance = 0, valid = false, moving = false, offset = null)
    now += 10_001
    state.stayedStill(now)
    assertTrue(shown())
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
    state.guideReceived(route, remaining, now)
    assertFalse(shown())
    assertEquals("경로 재탐색 중", fallback())
    state.searchEnded()
    state.guideReceived(route, remaining, now)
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
    state.guideReceived(route, remaining, now)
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
    state.guideReceived(route, remaining, now)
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
    state.guideReceived(next, remaining, now)
    assertTrue(shown(on = next))
    now += TurnGuideState.MAX_AGE_MS + 1
    assertFalse(shown(on = next))
  }

  @Test fun `이탈하지 않은 교통 확인 결과는 회전을 바꾸지 않는다`() {
    state.guideReceived(route, remaining, now)
    position()
    state.searchEnded()
    assertTrue(shown())
  }

  @Test fun `위치가 끊기면 10초 뒤 회전을 내리고 다시 들어오면 되살린다`() {
    state.guideReceived(route, remaining, now)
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
    state.guideReceived(route, remaining, now)
    assertTrue(shown(turn = remaining))
    assertFalse(shown(turn = remaining + 1))
  }

  private fun distance(turn: Int = 1_500, on: Any = route) = state.distance(on, turn, now = now)

  /** GPS가 끊긴 뒤의 콜백. SDK가 추정 위치를 옮기지 않으면 [advance]는 0이다. */
  private fun lostPosition(advance: Int = 0, on: Any = route) = position(advance, valid = false, offset = null, on = on)

  private fun loseGps() {
    state.guideReceived(route, remaining, now)
    repeat(3) { position() }
    repeat(3) { lostPosition() }
    now += TurnGuideState.MAX_AGE_MS
  }

  @Test fun `GPS가 끊겨도 마지막 위치에서 잰 거리와 차로를 그대로 둔다`() {
    state.guideReceived(route, remaining, now)
    repeat(3) { position() }
    val confirmed = now
    repeat(3) { lostPosition() }
    val last = remaining - 1_500
    assertEquals(last, distance())
    for (after in listOf(TurnGuideState.MAX_AGE_MS, TurnGuideState.MAX_AGE_MS + 1, 600_000L)) {
      now = confirmed + after
      assertEquals(last, distance())
      assertTrue(lane())
    }
  }

  @Test fun `추정 위치가 나아가면 거리도 줄고 멈추면 멈춘 자리의 거리를 둔다`() {
    position()
    repeat(40) { lostPosition(advance = 10); assertEquals(remaining - 1_000, distance(turn = 1_000)) }
    repeat(11) { lostPosition(); assertEquals(remaining - 1_000, distance(turn = 1_000)) }
  }

  @Test fun `끊긴 동안 추정 위치가 회전을 지나면 바로 내린다`() {
    position()
    lostPosition(advance = 100)
    assertEquals(null, distance(turn = remaining + 1))
    loseGps()
    assertEquals(null, distance(turn = remaining + 1))
  }

  @Test fun `GPS가 유효한데 매칭되지 않거나 나아가지 않으면 10초 뒤 회전을 내린다`() {
    position()
    repeat(11) { position(advance = 0) }
    assertEquals(null, distance())
    position()
    repeat(11) { position(advance = 0, valid = false) }
    assertEquals(null, distance())
    // 이미 경로를 벗어났을 수 있는 상태에서 끊겨도 남기지 않는다.
    position()
    repeat(5) { position(advance = 0) }
    lostPosition()
    now += TurnGuideState.MAX_AGE_MS
    assertEquals(null, distance())
  }

  @Test fun `유효한 채로 콜백이 멈추면 10초 뒤 회전을 내린다`() {
    repeat(3) { position() }
    now += TurnGuideState.MAX_AGE_MS + 1
    assertEquals(null, distance())
  }

  @Test fun `끊긴 동안 다른 경로로 바뀌면 바로 내리고 이탈하면 3초 뒤 내린다`() {
    loseGps()
    assertEquals(remaining - 1_500, distance())
    lostPosition(on = Any())
    assertEquals(null, distance())
    leave()
    assertEquals(null, distance())

    position()
    loseGps()
    leave()
    assertEquals(remaining - 1_500, distance())
    // 회전은 잠깐 남겨도 차로는 이탈하면 바로 내린다.
    assertFalse(lane())
    now += 3_001
    assertEquals(null, distance())
    state.searchEnded()
    lostPosition()
    assertEquals(null, distance())
    // 돌아온 뒤에는 기존 복귀 규칙을 따른다.
    repeat(2) { position(); assertEquals(null, distance()) }
    position()
    assertTrue(shown())
  }

  @Test fun `한 번도 확인되지 않은 경로에서는 끊겨도 회전을 남기지 않는다`() {
    repeat(3) { lostPosition() }
    now += TurnGuideState.MAX_AGE_MS
    assertEquals(null, distance())
  }

  @Test fun `GPS가 돌아오면 첫 유효한 위치에서 실제 거리로 바꾸고 지난 회전은 내린다`() {
    loseGps()
    val lost = distance(turn = 1_000)!!
    position(advance = 200)
    assertEquals(lost - 200, distance(turn = 1_000))
    assertTrue(shown(turn = 1_000))
    assertEquals(0, distance(turn = remaining))
    assertEquals(null, distance(turn = remaining + 1))
    // 달리는 중에 추정이 멈춘 자리로 돌아와도 경로 위면 바로 확인한다.
    loseGps()
    position(advance = 0)
    assertTrue(shown(turn = 100))
  }

  @Test fun `GPS가 경로에서 먼 곳으로 돌아오면 첫 위치로 거리를 되살리지 않는다`() {
    loseGps()
    position(advance = 5, offset = 50.1)
    assertEquals(null, distance())
  }

  @Test fun `끊긴 동안 같은 경로의 새 객체로 바뀌면 다음 위치까지 회전을 유지한다`() {
    loseGps()
    val renewed = Any()
    fun held() = state.holds(route, renewed, now) { true }
    assertTrue(held())
    now += 60_000
    assertTrue(held())
    assertEquals(null, state.expiresIn(now))
    val last = remaining - 1_500
    assertEquals(last, distance())
    // 새 객체의 위치가 오기 전에도 마지막 거리를 이어받고, 지시와 멈춘 위치가 와도 차로와 함께 유지한다.
    assertEquals(last, distance(on = renewed))
    assertEquals(remaining, state.progress(renewed, now))
    state.guideReceived(renewed, remaining, now)
    assertEquals(last, distance(on = renewed))
    assertTrue(lane(on = renewed))
    lostPosition(on = renewed)
    assertEquals(last, distance(on = renewed))
    assertTrue(lane(on = renewed))
    position(on = renewed)
    assertEquals(remaining - 1_500, distance(on = renewed))
    assertTrue(shown(on = renewed))
  }

  @Test fun `이탈한 뒤 3초 동안만 이전 회전을 유지하고 새 경로가 오면 바로 바꾼다`() {
    state.guideReceived(route, remaining, now)
    repeat(3) { position() }
    leave()
    val left = now
    assertTrue(state.searching)
    assertTrue(shown())
    assertEquals(3_001L, state.expiresIn(now))
    // SDK의 경로가 교체 콜백보다 먼저 바뀌어도 이전 회전을 둔다.
    assertTrue(state.holds(route, Any(), now) { false })
    repeat(3) { position(advance = 0) }
    assertEquals(left + 3_000, now)
    assertTrue(shown())
    now++
    assertEquals(null, distance())
    assertEquals("경로 재탐색 중", fallback())

    val next = Any()
    assertFalse(state.holds(route, next, now) { true })
    state.routeStarted(next, 900, now)
    assertFalse(state.searching)
    assertFalse(state.holds(route, next, now) { false })
    assertTrue(shown(turn = 800, on = next))
  }

  @Test fun `이탈이 이어져도 유지 시간을 늘리지 않고 새 경로가 오면 3초 안에도 이전 회전을 내린다`() {
    position()
    leave()
    now += 2_000
    leave()
    now += 1_001
    assertEquals(null, distance())

    repeat(4) { position() }
    leave()
    assertTrue(shown())
    state.routeStarted(Any(), 900, now)
    lostPosition(on = Any())
    assertEquals(null, distance())
  }

  @Test fun `이탈할 때 보이지 않던 회전이나 지난 회전은 유지하지 않는다`() {
    position()
    now += TurnGuideState.MAX_AGE_MS + 1
    leave()
    assertEquals(null, distance())
    state.routeSettled()
    position()
    leave(turn = remaining)
    assertTrue(shown(turn = remaining))
    assertEquals(null, distance(turn = remaining + 1))
  }

  @Test fun `새 경로는 첫 위치 전에도 시작 지점부터 첫 회전과 거리를 보여준다`() {
    state.routeStarted(route, 2_000, now)
    assertEquals(2_000, state.progress(route, now))
    assertEquals(500, distance())
    // 시작 지점보다 뒤에 있는 회전과 다른 경로의 회전은 쓰지 않는다.
    assertEquals(null, distance(turn = 2_001))
    assertEquals(null, distance(on = Any()))
    assertEquals(null, state.progress(Any(), now))
    position()
    assertEquals(remaining - 1_500, distance())
    assertEquals(remaining, state.progress(route, now))
  }

  @Test fun `출발 뒤 멈춰서 위치가 10초 넘게 없어도 출발점부터 잰 거리를 둔다`() {
    now += 60_000
    state.routeStarted(route, 2_000, now)
    assertEquals(TurnGuideState.MAX_AGE_MS + 1, state.expiresIn(now))
    now += TurnGuideState.MAX_AGE_MS
    assertEquals(500, distance())
    now++
    assertEquals(500, distance())
    now += 600_000
    assertEquals(500, distance())
    // 화면을 다시 만들어도 같은 회전을 경로에서 고를 수 있다.
    assertEquals(2_000, state.progress(route, now))
    lostPosition()
    assertEquals(500, distance())
    assertEquals(2_000, state.progress(route, now))
    position()
    assertEquals(remaining - 1_500, distance())
    assertTrue(shown())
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

  @Test fun `끊긴 동안 같은 경로의 객체가 거듭 바뀌어도 거리와 차로를 이어받는다`() {
    state.guideReceived(route, remaining, now)
    position()
    loseGps()
    val last = remaining - 1_500
    var from = route
    repeat(3) {
      val to = Any()
      assertTrue(state.holds(from, to, now) { true })
      state.guideReceived(to, remaining, now)
      assertEquals(last, distance(on = to))
      assertTrue(lane(on = to))
      now += 60_000
      from = to
    }
    // 다른 경로는 이어받지 않는다.
    val other = Any()
    assertFalse(state.holds(from, other, now) { false })
    assertEquals(null, distance(on = other))
  }

  @Test fun `첫 위치 전에 같은 경로의 객체가 거듭 바뀌어도 출발점부터 잰 거리를 둔다`() {
    state.routeStarted(route, 2_000, now)
    now += 60_000
    var from = route
    repeat(3) {
      val to = Any()
      assertTrue(state.holds(from, to, now) { true })
      assertEquals(500, distance(on = from))
      assertEquals(500, distance(on = to))
      assertEquals(2_000, state.progress(to, now))
      now += 60_000
      from = to
    }
    position(on = from)
    assertEquals(remaining - 1_500, distance(on = from))
    assertTrue(shown(on = from))
    assertEquals(null, distance(on = route))
  }

  @Test fun `새 경로의 지시가 첫 위치보다 먼저 오면 함께 온 위치로 재고 모르면 회전도 보여주지 않는다`() {
    state.guideReceived(route, null, now)
    assertEquals(null, distance())
    assertFalse(shown())
    state.guideReceived(route, 1_800, now)
    assertEquals(300, distance())
    assertTrue(shown())
    assertEquals(null, distance(turn = 1_801))
    now += TurnGuideState.MAX_AGE_MS + 1
    assertEquals(null, distance())
  }

  @Test fun `회전보다 앞이고 아직 지나지 않은 차로만 보여준다`() {
    position() // 1,988m 남음
    assertTrue(lane())
    assertTrue(lane(end = 1_800))
    assertTrue(lane(end = remaining - 1))
    assertFalse(lane(end = remaining))
    assertFalse(lane(end = remaining + 100))
    assertFalse(lane(end = 1_499))
    assertFalse(lane(end = 0, turn = -1))
  }

  @Test fun `신호 대기와 GPS 끊김에는 차로를 유지하고 지난 차로는 내린다`() {
    position()
    position(advance = 0, moving = false)
    repeat(24) { now += 5_000; state.stayedStill(now); assertTrue(lane(end = 1_800)) }
    lostPosition()
    now += 60_000
    assertTrue(lane(end = 1_800))
    lostPosition(advance = remaining - 1_800)
    assertFalse(lane(end = 1_800))
    assertTrue(lane())
  }

  @Test fun `위치 확인이 끊겨 회전을 내리면 차로도 함께 내린다`() {
    position()
    now += TurnGuideState.MAX_AGE_MS
    assertTrue(shown() && lane())
    now++
    assertFalse(shown() || lane())
  }

  @Test fun `경로가 그대로면 객체가 바뀌어도 차로를 유지하고 다른 경로나 이탈이면 바로 내린다`() {
    position()
    val renewed = Any()
    assertTrue(state.holds(route, renewed, now) { true })
    assertTrue(lane())
    state.guideReceived(renewed, remaining, now)
    assertTrue(lane(on = renewed))
    position(on = renewed)
    assertTrue(lane(on = renewed))

    val other = Any()
    assertFalse(state.holds(renewed, other, now) { false })
    assertFalse(lane(on = other))
    leave(on = renewed)
    assertTrue(shown(on = renewed))
    assertFalse(lane(on = renewed))
  }

  private val points = listOf(
    RoutePoint(100, 0.0, 0.0, 2_000), RoutePoint(1, 500.0, 0.0, 1_500),
    RoutePoint(2, 500.0, 500.0, 1_000), RoutePoint(101, 1_500.0, 500.0, 0),
  )

  @Test fun `지금 위치에서 시작하는 새 객체도 남은 길이 같으면 같은 경로다`() {
    assertTrue(continuesRoute(points, points, 2_000, 2_000, null))
    val shorter = listOf(RoutePoint(100, 300.0, 0.0, 1_700)) + points.drop(1)
    assertTrue(continuesRoute(points, shorter, 2_000, 1_700, 1_720))
    // 이미 지난 회전은 새 객체에 없다.
    val passed = listOf(RoutePoint(100, 500.0, 300.0, 1_200)) + points.drop(2)
    assertTrue(continuesRoute(points, passed, 2_000, 1_200, 1_210))
  }

  @Test fun `남은 길이 다르거나 시작점을 확인할 수 없으면 다른 경로다`() {
    val shorter = listOf(RoutePoint(100, 300.0, 0.0, 1_700)) + points.drop(1)
    assertFalse(continuesRoute(points, shorter, 2_000, 1_700, null))
    // 다음 회전까지 돌아가는 길로 바뀌었다.
    assertFalse(continuesRoute(points, shorter, 2_000, 1_700, 1_550))
    assertFalse(continuesRoute(shorter, points, 1_700, 2_000, 1_700))
    // 앞에 남은 회전이 사라졌거나 종류·자리·남은 거리가 다르다.
    assertFalse(continuesRoute(points, points.take(1) + points.drop(2), 2_000, 2_000, null))
    assertFalse(continuesRoute(points, points.map { if (it.code == 2) it.copy(code = 1) else it }, 2_000, 2_000, null))
    assertFalse(continuesRoute(points, points.map { if (it.code == 2) it.copy(x = 510.0) else it }, 2_000, 2_000, null))
    assertFalse(continuesRoute(points, points.map { if (it.code == 2) it.copy(remaining = 990) else it }, 2_000, 2_000, null))
    assertFalse(continuesRoute(points, emptyList(), 2_000, 2_000, null))
  }

  @Test fun `어떤 순서로 바뀌어도 GPS가 살아 있으면 최근에 확인된 회전만 보여주고 차로는 회전 없이 보이지 않는다`() {
    val random = java.util.Random(7)
    repeat(300) {
      val state = TurnGuideState()
      var now = 1_000L
      var route = Any()
      var previous = route
      var remaining = 5_000
      // 회전을 되살릴 수 있는 사건: 유효한 위치나 전진한 추정, GPS가 살아 있을 때의 지시, 경로 시작.
      var evidenceAt = -100_000L
      var lost = false
      // GPS가 끊긴 동안의 지시는 위치를 한 번도 받지 않은 경로에서만 새 확인이다.
      var positioned = false
      // 마지막 위치를 받은 경로. 안내가 다시 시작돼도 같은 경로면 그 자리는 남는다.
      var seenOn: Any? = null
      if (random.nextBoolean()) { state.routeStarted(route, remaining, now); evidenceAt = now }
      repeat(80) {
        now += listOf(100L, 1_000L, 4_000L, 11_000L)[random.nextInt(4)]
        when (random.nextInt(10)) {
          0, 1, 2 -> {
            val step = random.nextInt(30)
            remaining -= step; lost = false; evidenceAt = now; positioned = true; seenOn = route
            state.positionUpdated(route, remaining, true, step > 0, 5.0, now, now)
          }
          3, 4 -> {
            val step = if (random.nextInt(4) == 0) 10 else 0
            remaining -= step; lost = true; positioned = true; seenOn = route
            if (step > 0) evidenceAt = now
            state.positionUpdated(route, remaining, false, true, null, now, now)
          }
          5 -> { if (!lost || !positioned) evidenceAt = now; state.guideReceived(route, remaining, now) }
          6 -> {
            previous = route; route = Any()
            // 이탈 중에는 같은 경로인지 확인하지 않는다.
            if (!state.holds(previous, route, now) { true }) positioned = false
            else if (seenOn === previous) seenOn = route
          }
          7 -> state.outOfRoute(route, remaining - 100, now)
          8 -> {
            // 새 경로의 위치가 아직 없으면 이전 경로의 마지막 자리만 확인된다.
            state.stayedStill(now)
            if (!lost && seenOn === route) evidenceAt = now
          }
          else -> {
            state.searchEnded()
            if (random.nextBoolean()) { state.routeStarted(route, remaining, now); evidenceAt = now; positioned = false }
          }
        }
        for (on in listOf(route, previous)) for (ahead in listOf(-1, 0, 100, 900)) {
          val meters = state.distance(on, remaining - ahead, now)
          if (meters != null) {
            assertTrue(meters >= 0)
            // 이탈 직전에 확인된 회전은 3초 더 유지한다. 위치를 한 번도 못 받은 경로는 출발점부터 잰다.
            if (on === route && !lost && seenOn === route) assertTrue(now - evidenceAt <= TurnGuideState.MAX_AGE_MS + 3_000)
          }
          for (before in listOf(-1, 0, 50)) if (state.showsLane(on, remaining - ahead + before, remaining - ahead, now)) {
            assertTrue(meters != null && before in 0 until meters)
          }
        }
      }
    }
  }
}
