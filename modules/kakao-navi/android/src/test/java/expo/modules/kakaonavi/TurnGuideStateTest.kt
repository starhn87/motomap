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
    advance: Int = 12, valid: Boolean = true, on: Any = route, offset: Double? = 5.0,
  ) {
    now += 1_000
    remaining -= advance
    state.positionUpdated(on, remaining, valid, offset, now)
  }

  private fun shown(turn: Int = 1_500, on: Any = route) = state.distance(on, turn, now) != null
  /** [end]는 차로 끝점에서 목적지까지 남은 m. */
  private fun lane(end: Int = 1_500, turn: Int = 1_500, on: Any = route) = state.showsLane(on, end, turn, now)
  /** 이탈 콜백. 화면이 하듯 직전에 보여주던 회전을 함께 넘긴다. */
  private fun leave(turn: Int = 1_500, on: Any = route) = state.outOfRoute(on, turn, now)
  /** 회전이 없을 때 카드에 쓸 탐색 상태. null이면 경로에서 아는 지점과 거리를 쓴다. */
  private fun fallback() = turnCardStatus(state.searching, state.offRoute)

  private fun leaveRoute() {
    state.guideReceived(route, remaining)
    repeat(3) { position() }
    assertTrue(shown())
    leave()
    now += 3_001
    assertFalse(shown())
    assertEquals("경로 재탐색 중", fallback())
  }

  @Test fun `GPS가 정상인 채 멈춰 콜백이 없으면 회전과 거리를 유지한다`() {
    position()
    position(advance = 0)
    val meters = state.distance(route, 1_500, now)
    for (wait in listOf(5_000L, 10_001L, 600_000L)) {
      now += wait
      assertEquals(meters, state.distance(route, 1_500, now))
      assertEquals(null, state.expiresIn(now))
    }
  }

  @Test fun `이탈을 알리기 전에는 위치가 나아가지 않아도 회전을 유지하고 이탈 뒤에는 시간이 지나도 되살리지 않는다`() {
    position()
    repeat(30) { position(advance = 0); assertEquals(remaining - 1_500, distance()) }
    leaveRoute()
    state.searchEnded()
    repeat(3) { now += 5_000; assertFalse(shown()) }
  }

  @Test fun `이탈 뒤 경로가 유지되면 경로 이탈을 알리고 복귀를 확인하면 회전을 되살린다`() {
    leaveRoute()
    state.searchEnded()
    assertEquals("경로 이탈", fallback())
    assertFalse(shown())
    repeat(3) { position() }
    assertTrue(shown())
    assertEquals(null, fallback())
  }

  @Test fun `재탐색이 실패하고 아직 이탈 중이면 이전 회전 없이 경로 이탈이라고 알린다`() {
    leaveRoute()
    state.searchEnded()
    // SDK는 이탈 중에도 마지막으로 맞은 지점을 유효한 위치로 보낸다.
    repeat(30) {
      position(advance = 0)
      assertFalse(shown())
      assertEquals("경로 이탈", fallback())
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
    state.guideReceived(route, remaining)
    assertFalse(shown())
    assertEquals("경로 재탐색 중", fallback())
    state.searchEnded()
    state.guideReceived(route, remaining)
    assertFalse(shown())
    assertEquals("경로 이탈", fallback())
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

  @Test fun `같은 경로의 새 객체에서는 첫 위치까지 지시와 거리를 유지한다`() {
    state.guideReceived(route, remaining)
    position()
    val renewed = Any()
    var compared = 0
    fun held() = state.holds(route, renewed, now) { compared++; true } && shown()
    assertTrue(held())
    now += 60_000
    assertTrue(held())
    assertEquals(1, compared)
    assertEquals(remaining - 1_500, distance(on = renewed))
    position(on = renewed)
    assertFalse(state.holds(route, renewed, now) { true })
    assertEquals(remaining - 1_500, distance(on = renewed))
  }

  @Test fun `다른 경로이거나 이탈 중이면 이전 객체의 지시를 넘겨받지 않는다`() {
    state.guideReceived(route, remaining)
    position()
    assertFalse(state.holds(route, Any(), now) { false })
    leave()
    now += 3_001
    assertFalse(state.holds(route, Any(), now) { true })
    state.searchEnded()
    assertFalse(state.holds(route, Any(), now) { true })
  }

  @Test fun `SDK의 경로가 콜백보다 먼저 바뀌면 최대 0,5초만 이전 회전을 두어 카드가 깜박이지 않는다`() {
    position()
    val next = Any()
    assertFalse(state.swapping(route, next, now))
    assertFalse(state.holds(route, next, now) { false })
    assertTrue(state.swapping(route, next, now))
    assertFalse(state.swapping(route, Any(), now))
    assertEquals(501L, state.expiresIn(now))
    assertEquals(remaining - 1_500, distance())
    now += 500
    assertFalse(state.holds(route, next, now) { false })
    assertTrue(state.swapping(route, next, now))
    now++
    assertFalse(state.swapping(route, next, now))
    assertEquals(null, state.expiresIn(now))

    // 새 경로의 위치가 오거나 이탈하면 0.5초 안에도 두지 않는다.
    val other = Any()
    assertFalse(state.holds(route, other, now) { false })
    assertTrue(state.swapping(route, other, now))
    position(on = other)
    assertFalse(state.swapping(route, other, now))
  }

  @Test fun `유지하는 동안에도 지난 회전은 보여주지 않는다`() {
    position()
    assertTrue(state.holds(route, Any(), now) { true })
    assertFalse(shown(turn = remaining + 1))
  }

  @Test fun `이탈하지 않았으면 회전을 내릴 시각이 없다`() {
    assertEquals(null, state.expiresIn(now))
    position()
    repeat(9) { position(advance = 0); assertEquals(null, state.expiresIn(now)) }
    assertTrue(state.holds(route, Any(), now) { true })
    assertEquals(null, state.expiresIn(now))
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
    state.guideReceived(next, remaining)
    assertTrue(shown(on = next))
    now += 60_000
    assertTrue(shown(on = next))
  }

  @Test fun `이탈하지 않은 교통 확인 결과는 회전을 바꾸지 않는다`() {
    state.guideReceived(route, remaining)
    position()
    state.searchEnded()
    assertTrue(shown())
  }

  @Test fun `위치 콜백이 10초 넘게 없어도 마지막 위치에서 잰 거리를 두고 다시 들어오면 갱신한다`() {
    state.guideReceived(route, remaining)
    position()
    val last = distance()
    now += 10_001
    assertEquals(last, distance())
    assertEquals(null, fallback())
    position()
    assertEquals(last!! - 12, distance())
  }

  @Test fun `같은 위치가 반복되거나 매칭이 무효가 되어도 마지막 거리를 둔다`() {
    position()
    val last = distance()
    val sampledAt = now
    repeat(11) {
      now += 1_000
      state.positionUpdated(route, remaining, valid = true, offset = 5.0, sampledAt = sampledAt)
    }
    assertEquals(last, distance())
    repeat(11) { position(advance = 0, valid = false) }
    assertEquals(last, distance())
    // 매칭이 무효인 추정이 뒤로 가도 거리를 늘리지 않는다.
    position(advance = -40, valid = false)
    assertEquals(last, distance())
  }

  @Test fun `신호 대기와 터널에서는 회전을 유지한다`() {
    position()
    repeat(60) { position(advance = 0) }
    assertTrue(shown())
    repeat(30) { position(advance = 8, valid = false) }
    assertTrue(shown(turn = 1_000))
  }

  @Test fun `지난 회전은 최신 위치에서도 보여주지 않는다`() {
    position()
    state.guideReceived(route, remaining)
    assertTrue(shown(turn = remaining))
    assertFalse(shown(turn = remaining + 1))
  }

  private fun distance(turn: Int = 1_500, on: Any = route) = state.distance(on, turn, now = now)

  /** GPS가 끊긴 뒤의 콜백. SDK가 추정 위치를 옮기지 않으면 [advance]는 0이다. */
  private fun lostPosition(advance: Int = 0, on: Any = route) = position(advance, valid = false, offset = null, on = on)

  private fun loseGps() {
    state.guideReceived(route, remaining)
    repeat(3) { position() }
    repeat(3) { lostPosition() }
    now += 10_000
  }

  @Test fun `GPS가 끊겨도 마지막 위치에서 잰 거리와 차로를 그대로 둔다`() {
    state.guideReceived(route, remaining)
    repeat(3) { position() }
    val confirmed = now
    repeat(3) { lostPosition() }
    val last = remaining - 1_500
    assertEquals(last, distance())
    for (after in listOf(10_000L, 10_001L, 600_000L)) {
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

  @Test fun `GPS가 유효한데 매칭되지 않거나 나아가지 않은 채 끊겨도 이미 지난 회전은 되살리지 않는다`() {
    position()
    val passed = remaining + 1
    repeat(11) { position(advance = 0, valid = false); assertEquals(null, distance(turn = passed)) }
    lostPosition()
    now += 60_000
    assertEquals(null, distance(turn = passed))
    assertEquals(remaining - 1_500, distance())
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

  @Test fun `유효한 위치를 한 번도 못 받은 경로도 SDK가 준 위치로 거리를 잰다`() {
    repeat(3) { lostPosition() }
    now += 10_000
    assertEquals(remaining - 1_500, distance())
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

  @Test fun `GPS가 경로에서 먼 곳으로 돌아오면 첫 위치로 거리를 바꾸지 않는다`() {
    loseGps()
    val last = distance()
    position(advance = 5, offset = 50.1)
    assertEquals(last, distance())
    position(advance = 5)
    assertEquals(last!! - 10, distance())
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
    assertEquals(remaining, state.progress(renewed))
    state.guideReceived(renewed, remaining)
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
    state.guideReceived(route, remaining)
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
    state.routeStarted(next, 900)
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
    state.routeStarted(Any(), 900)
    lostPosition(on = Any())
    assertEquals(null, distance())
  }

  @Test fun `이탈할 때 이미 지난 회전은 유지하지 않는다`() {
    position()
    leave(turn = remaining + 1)
    assertEquals(null, distance())
    state.routeSettled()
    position()
    leave(turn = remaining)
    assertTrue(shown(turn = remaining))
    assertEquals(null, distance(turn = remaining + 1))
  }

  @Test fun `새 경로는 첫 위치 전에도 시작 지점부터 첫 회전과 거리를 보여준다`() {
    state.routeStarted(route, 2_000)
    assertEquals(2_000, state.progress(route))
    assertEquals(500, distance())
    // 시작 지점보다 뒤에 있는 회전과 다른 경로의 회전은 쓰지 않는다.
    assertEquals(null, distance(turn = 2_001))
    assertEquals(null, distance(on = Any()))
    assertEquals(null, state.progress(Any()))
    position()
    assertEquals(remaining - 1_500, distance())
    assertEquals(remaining, state.progress(route))
  }

  @Test fun `출발 뒤 멈춰서 위치가 10초 넘게 없어도 출발점부터 잰 거리를 둔다`() {
    now += 60_000
    state.routeStarted(route, 2_000)
    assertEquals(null, state.expiresIn(now))
    now += 10_000
    assertEquals(500, distance())
    now++
    assertEquals(500, distance())
    now += 600_000
    assertEquals(500, distance())
    // 화면을 다시 만들어도 같은 회전을 경로에서 고를 수 있다.
    assertEquals(2_000, state.progress(route))
    lostPosition()
    assertEquals(500, distance())
    assertEquals(2_000, state.progress(route))
    position()
    assertEquals(remaining - 1_500, distance())
    assertTrue(shown())
  }

  @Test fun `진행 위치를 모르거나 이탈했으면 경로에서 회전을 고르지 않는다`() {
    assertEquals(null, state.progress(route))
    position()
    assertEquals(remaining, state.progress(route))
    now += 60_000
    assertEquals(remaining, state.progress(route))
    position()
    leave()
    assertEquals(null, state.progress(route))
    state.searchEnded()
    assertEquals(null, state.progress(route))
  }

  @Test fun `끊긴 동안 같은 경로의 객체가 거듭 바뀌어도 거리와 차로를 이어받는다`() {
    state.guideReceived(route, remaining)
    position()
    loseGps()
    val last = remaining - 1_500
    var from = route
    repeat(3) {
      val to = Any()
      assertTrue(state.holds(from, to, now) { true })
      state.guideReceived(to, remaining)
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
    state.routeStarted(route, 2_000)
    now += 60_000
    var from = route
    repeat(3) {
      val to = Any()
      assertTrue(state.holds(from, to, now) { true })
      assertEquals(500, distance(on = from))
      assertEquals(500, distance(on = to))
      assertEquals(2_000, state.progress(to))
      now += 60_000
      from = to
    }
    position(on = from)
    assertEquals(remaining - 1_500, distance(on = from))
    assertTrue(shown(on = from))
    assertEquals(null, distance(on = route))
  }

  @Test fun `새 경로의 지시가 첫 위치보다 먼저 오면 함께 온 위치로 재고 모르면 회전도 보여주지 않는다`() {
    state.guideReceived(route, null)
    assertEquals(null, distance())
    assertFalse(shown())
    state.guideReceived(route, 1_800)
    assertEquals(300, distance())
    assertTrue(shown())
    assertEquals(null, distance(turn = 1_801))
    now += 60_000
    assertEquals(300, distance())
    // 다른 경로에서 위치를 받으면 이전 지시와 함께 온 위치는 버린다.
    position(on = Any())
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
    position(advance = 0)
    repeat(24) { now += 5_000; assertTrue(lane(end = 1_800)) }
    lostPosition()
    now += 60_000
    assertTrue(lane(end = 1_800))
    lostPosition(advance = remaining - 1_800)
    assertFalse(lane(end = 1_800))
    assertTrue(lane())
  }

  @Test fun `위치가 멈춰 회전을 유지하면 차로도 함께 유지한다`() {
    position()
    now += 60_000
    assertTrue(shown() && lane())
  }

  @Test fun `경로가 그대로면 객체가 바뀌어도 차로를 유지하고 다른 경로나 이탈이면 바로 내린다`() {
    position()
    val renewed = Any()
    assertTrue(state.holds(route, renewed, now) { true })
    assertTrue(lane())
    state.guideReceived(renewed, remaining)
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

  @Test fun `어떤 순서로 바뀌어도 앞에 남은 회전이나 경로 상태 중 하나는 있고 차로는 회전 없이 보이지 않는다`() {
    val random = java.util.Random(7)
    repeat(300) {
      val state = TurnGuideState()
      var now = 1_000L
      var route = Any()
      var previous = route
      var remaining = 5_000
      state.routeStarted(route, remaining)
      // 지금 경로에서의 자리를 아는지. 위치·경로 시작으로 알고, 같은 경로의 새 객체가 이어받는다.
      var known = true
      repeat(80) {
        now += listOf(100L, 1_000L, 4_000L, 11_000L)[random.nextInt(4)]
        when (random.nextInt(9)) {
          0, 1, 2 -> {
            remaining -= random.nextInt(30); known = true
            state.positionUpdated(route, remaining, true, 5.0, now)
          }
          3, 4 -> {
            if (random.nextInt(4) == 0) remaining -= 10
            known = true
            state.positionUpdated(route, remaining, false, null, now)
          }
          5 -> state.guideReceived(route, remaining)
          6 -> {
            previous = route; route = Any()
            val same = random.nextBoolean()
            known = state.holds(previous, route, now) { same } && known
          }
          7 -> state.outOfRoute(route, remaining - 100, now)
          else -> {
            state.searchEnded()
            if (random.nextBoolean()) { state.routeStarted(route, remaining); known = true }
          }
        }
        val status = turnCardStatus(state.searching, state.offRoute)
        // 회전도 상태도 없는 순간에는 경로의 값이 있어 문구나 거리만 남지 않는다.
        assertTrue(status != null || routeDestination(state.progress(route), 9_000, emptyList(), emptyList(), null) != null)
        if (known) assertTrue(status != null || state.distance(route, remaining - 900, now) == 900)
        for (on in listOf(route, previous)) for (ahead in listOf(-1, 0, 100, 900)) {
          val meters = state.distance(on, remaining - ahead, now)
          if (meters != null) assertTrue(meters >= 0)
          for (before in listOf(-1, 0, 50)) if (state.showsLane(on, remaining - ahead + before, remaining - ahead, now)) {
            assertTrue(meters != null && before in 0 until meters)
          }
        }
      }
    }
  }
}
