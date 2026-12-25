package expo.modules.kakaonavi

import kotlin.math.abs
import kotlin.math.hypot

private const val SAME_ROUTE_TOLERANCE_M = 2
private const val ROUTE_START_TOLERANCE_M = 100

/** 경로의 안내 지점. 좌표는 KATEC이고 [remaining]은 목적지까지 남은 m다. */
internal data class RoutePoint(val code: Int, val x: Double, val y: Double, val remaining: Int)

/**
 * [to]가 [from]의 남은 길인지. 남은 안내 지점의 종류·좌표·거리가 모두 같아야 한다. 새 객체가 짧으면 [position]
 * (from에서 목적지까지 남은 m) 근처에서 시작하고, 빠진 안내 지점은 모두 그 시작점보다 뒤에 있어야 한다.
 */
internal fun continuesRoute(
  from: List<RoutePoint>, to: List<RoutePoint>, fromLength: Int, toLength: Int, position: Int?,
): Boolean {
  // 출발점은 새 객체가 시작하는 자리라 비교하지 않는다.
  val before = from.filter { it.code != 100 }
  val after = to.filter { it.code != 100 }
  if (after.isEmpty() || before.size < after.size) return false
  if (abs(fromLength - toLength) > SAME_ROUTE_TOLERANCE_M &&
    (toLength > fromLength || position == null || abs(position - toLength) > ROUTE_START_TOLERANCE_M)) return false
  return before.dropLast(after.size).all { it.remaining >= toLength } &&
    before.takeLast(after.size).zip(after).all { (x, y) ->
      x.code == y.code && abs(x.remaining - y.remaining) <= SAME_ROUTE_TOLERANCE_M &&
        hypot(x.x - y.x, x.y - y.y) <= SAME_ROUTE_TOLERANCE_M
    }
}

/**
 * 회전 지시를 보여줘도 되는지 판단한다. 경로는 객체 동일성으로 비교하고 거리는 목적지까지 남은 m다.
 * SDK가 이탈을 알리기 전에는 위치가 늦거나 멈춰도 마지막으로 확인한 자리에서 잰 회전을 유지한다.
 */
internal class TurnGuideState {
  private enum class Phase { ON_ROUTE, SEARCHING, RETURN_UNCONFIRMED }

  private var phase = Phase.ON_ROUTE
  private var route: Any? = null
  private var remaining = 0
  // 마지막으로 확인한 자리. 회전까지의 거리는 여기서 잰다.
  private var confirmedRemaining = 0
  private var sampledAt: Long? = null
  private var returnSteps = 0
  private var returnDistance = 0
  private var guideRoute: Any? = null
  private var guideRemaining: Int? = null
  private var heldFrom: Any? = null
  private var heldTo: Any? = null
  private var heldSame = false
  private var heldAt = 0L
  private var gpsLost = false
  // 경로가 시작된 지점. 첫 위치를 받기 전에는 진행 거리를 여기서만 안다.
  private var startRoute: Any? = null
  private var startRemaining = 0
  // 이탈하기 직전에 보여주던 회전.
  private var leftAt = 0L
  private var leftRoute: Any? = null
  private var leftRemaining: Int? = null

  val searching get() = phase == Phase.SEARCHING

  /** 이탈 뒤 탐색이 끝났지만 경로로 돌아왔는지 모른다. */
  val offRoute get() = phase == Phase.RETURN_UNCONFIRMED

  /** [route]와 [turnRemaining]은 이탈 직전에 보여주던 회전이다. 이탈이 이어져도 유지 시간을 다시 세지 않는다. */
  fun outOfRoute(route: Any?, turnRemaining: Int, now: Long) {
    if (phase == Phase.ON_ROUTE) {
      val shown = route != null && distance(route, turnRemaining, now) != null
      leftRemaining = if (shown) knownRemaining(route!!) else null
      leftRoute = route
      leftAt = now
    }
    phase = Phase.SEARCHING
    resetReturn()
  }

  /** 탐색은 끝났지만 경로는 그대로다. 이탈했다면 돌아왔는지는 아직 모른다. */
  fun searchEnded() {
    if (phase == Phase.SEARCHING) phase = Phase.RETURN_UNCONFIRMED
  }

  fun routeSettled() {
    phase = Phase.ON_ROUTE
  }

  /** 새 안내나 새 경로가 목적지까지 [remaining]m 남은 지점에서 시작했다. */
  fun routeStarted(route: Any, remaining: Int) {
    routeSettled()
    startRoute = route
    startRemaining = remaining
  }

  /** 첫 위치 전에 같은 경로의 객체만 바뀌어도 시작 지점은 같다. */
  private fun startsAt(route: Any): Boolean {
    val start = startRoute ?: return false
    if (route === this.route || start === this.route) return false
    return route === start || (heldSame && route === heldTo && start === heldFrom)
  }

  /** 지금 알고 있는 진행 위치(목적지까지 남은 m). 이탈했거나 경로에서의 자리를 모르면 null이다. */
  fun progress(route: Any): Int? = if (phase == Phase.ON_ROUTE) knownRemaining(route) else null

  /** 거리를 잴 기준 위치(목적지까지 남은 m). 오래됐어도 마지막으로 아는 값이고, 앱이 이동을 추정해 줄이지 않는다. */
  private fun knownRemaining(route: Any): Int? = when {
    route === this.route -> confirmedRemaining
    startsAt(route) -> startRemaining
    isRenewed(route) -> confirmedRemaining
    phase != Phase.ON_ROUTE && route === leftRoute -> leftRemaining
    route === guideRoute -> guideRemaining
    else -> null
  }

  /**
   * 지시는 경로에 맞춘 위치로 정해진다. 나란한 도로에서도 올 수 있어 이탈 뒤 복귀의 근거로 쓰지 않는다.
   * [remaining]은 지시와 함께 SDK에 있던 위치다. 첫 위치 콜백보다 지시가 먼저 올 때 거리를 잰다.
   */
  fun guideReceived(route: Any, remaining: Int?) {
    guideRoute = route
    guideRemaining = remaining
  }

  /**
   * SDK는 이탈 중에도 마지막으로 맞은 지점을 유효한 위치로 되풀이한다. 그래서 이탈 뒤에는 앞으로 나아가야
   * 복귀로 친다. [offset]은 보정 전 GPS와 경로 위 지점 사이의 거리(m)이고, GPS가 무효면 null이다.
   */
  fun positionUpdated(route: Any, remaining: Int, valid: Boolean, offset: Double?, sampledAt: Long) {
    val step = if (route === this.route) this.remaining - remaining else null
    val lost = offset == null
    // 끊겼던 GPS가 경로에서 먼 곳으로 돌아온 첫 위치와, 추정 위치가 뒤로 간 것은 확인으로 치지 않는다.
    val returnedFar = gpsLost && offset != null && !(offset <= RETURN_OFFSET_M)
    val estimatedBack = !valid && step != null && step < 0
    val known = knownRemaining(route)
    if (step == null) {
      if (startsAt(route)) startRoute = route
      // 다른 경로로 옮겼다. 이전 지시와 함께 온 위치로는 더 이상 거리를 재지 않는다.
      if (guideRoute !== route) guideRoute = null
      resetReturn()
    }
    gpsLost = lost
    val newSample = step == null || sampledAt != this.sampledAt
    this.route = route
    this.remaining = remaining
    this.sampledAt = sampledAt
    confirmedRemaining = if (known != null && (returnedFar || estimatedBack)) known else remaining
    if (phase != Phase.ON_ROUTE && step != null) {
      // 벗어난 채 나란한 도로를 달려도 경로 위 지점은 앞으로 나아간다. 실제 위치도 경로 가까이에 있어야 한다.
      if (!valid || offset == null || !(offset <= RETURN_OFFSET_M)) resetReturn()
      else if (newSample) confirmReturn(step)
    }
  }

  private fun confirmReturn(step: Int) {
    if (step < 0) resetReturn()
    else if (step > 0) {
      returnSteps++
      returnDistance += step
      if (returnSteps >= RETURN_STEPS && returnDistance >= RETURN_DISTANCE_M) routeSettled()
    }
  }

  private fun resetReturn() {
    returnSteps = 0
    returnDistance = 0
  }

  /**
   * SDK는 경로를 유지하면서도 새 경로 객체를 준다. 같은 경로로 확인되면 새 객체의 첫 위치를 받을 때까지
   * 이전 객체의 지시를 유지한다.
   */
  fun holds(from: Any, to: Any, now: Long, same: () -> Boolean): Boolean {
    if (route === to) return false
    // 이탈 뒤 SDK의 경로가 먼저 바뀌어도 교체 콜백까지는 이전 회전을 둔다.
    if (phase != Phase.ON_ROUTE) return from === leftRoute && justLeft(now)
    if (heldFrom !== from || heldTo !== to) {
      val renewedFrom = isRenewed(from)
      val matches = same()
      // 위치가 오기 전에 객체가 거듭 바뀌면 중간 객체가 마지막 위치를 이어받는다.
      if (matches && startsAt(from)) startRoute = from
      if (matches && renewedFrom) route = from
      heldFrom = from
      heldTo = to
      heldSame = matches
      heldAt = now
    }
    return heldSame
  }

  /**
   * SDK의 경로가 교체 콜백보다 먼저 다른 경로로 바뀐 짧은 순간인지. 이때 카드를 숨기면 깜박이므로 콜백이 새 회전을
   * 줄 때까지 이전 화면을 둔다. [holds]가 false인 뒤에 묻는다.
   */
  fun swapping(from: Any, to: Any, now: Long): Boolean = heldFrom === from && heldTo === to && swappingUntil(now) != null

  private fun swappingUntil(now: Long): Long? =
    (heldAt + SWAP_MS).takeIf { phase == Phase.ON_ROUTE && heldTo != null && !heldSame && route !== heldTo && now <= it }

  private fun isRenewed(route: Any) = heldSame && route === heldTo && this.route === heldFrom

  /** 이탈하거나 경로가 바뀌기 직전의 회전을 내릴 때까지 남은 ms. 내릴 것이 없으면 null이다. */
  fun expiresIn(now: Long): Long? =
    if (phase != Phase.ON_ROUTE && justLeft(now)) leftAt + HOLD_MS - now + 1 else swappingUntil(now)?.let { it - now + 1 }

  private fun justLeft(now: Long) = leftRemaining != null && now - leftAt <= HOLD_MS

  /**
   * 회전까지 남은 m. 보여주면 안 되거나 거리를 잴 수 없는 회전은 null이라, 거리 없이 회전만 보일 수 없다.
   * 위치가 멈추면 마지막 위치에서, 위치를 한 번도 못 받았으면 출발점에서 잰 값을 그대로 둔다.
   */
  fun distance(route: Any, turnRemaining: Int, now: Long): Int? {
    if (phase != Phase.ON_ROUTE && !(route === leftRoute && justLeft(now))) return null
    // SDK는 위치마다 다음 지시를 먼저 알린 뒤 위치를 알린다. 위치가 회전을 지났다면 옛 지시다.
    return knownRemaining(route)?.let { it - turnRemaining }?.takeIf { it >= 0 }
  }

  /**
   * 회전과 함께 차로를 보여줄지. 인자는 차로 끝점과 회전에서 목적지까지 남은 m다. 회전보다 앞이거나 같은 곳의
   * 차로만, 마지막으로 아는 위치가 그 끝점을 지나지 않은 동안 보여준다. 이탈하면 회전과 달리 바로 내린다.
   */
  fun showsLane(route: Any, laneRemaining: Int, turnRemaining: Int, now: Long): Boolean {
    if (phase != Phase.ON_ROUTE || turnRemaining < 0 || laneRemaining < turnRemaining) return false
    if (distance(route, turnRemaining, now) == null) return false
    return knownRemaining(route)?.let { it > laneRemaining } == true
  }

  companion object {
    private const val RETURN_STEPS = 3
    private const val RETURN_DISTANCE_M = 10
    private const val RETURN_OFFSET_M = 50.0
    private const val HOLD_MS = 3_000L
    private const val SWAP_MS = 500L
  }
}
