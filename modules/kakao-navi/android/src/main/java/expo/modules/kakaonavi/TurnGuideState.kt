package expo.modules.kakaonavi

/** 회전 지시를 보여줘도 되는지 판단한다. 경로는 객체 동일성으로 비교하고 거리는 목적지까지 남은 m다. */
internal class TurnGuideState {
  private enum class Phase { ON_ROUTE, SEARCHING, RETURN_UNCONFIRMED }

  private var phase = Phase.ON_ROUTE
  private var route: Any? = null
  private var remaining = 0
  private var sampledAt: Long? = null
  private var confirmedAt: Long? = null
  private var returnSteps = 0
  private var returnDistance = 0
  private var roadRoute: Any? = null
  private var road: String? = null
  private var guideRoute: Any? = null
  private var guideAt = 0L
  private var heldFrom: Any? = null
  private var heldTo: Any? = null
  private var heldAt = 0L
  private var heldSame = false

  val searching get() = phase == Phase.SEARCHING

  fun outOfRoute() {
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

  /** 지시는 경로에 맞춘 위치로 정해진다. 나란한 도로에서도 올 수 있어 이탈 뒤 복귀의 근거로 쓰지 않는다. */
  fun guideReceived(route: Any, now: Long) {
    guideRoute = route
    guideAt = now
  }

  /**
   * SDK는 이탈 중에도 마지막으로 맞은 지점을 유효한 위치로 되풀이한다. 그래서 움직이는데 남은 거리가
   * 그대로면 확인으로 치지 않는다. 터널의 추정 위치는 GPS가 무효여도 앞으로 나아가면 확인으로 친다.
   * [offset]은 보정 전 GPS와 경로 위 지점 사이의 거리(m)이고, GPS가 무효면 null이다.
   */
  fun positionUpdated(
    route: Any, remaining: Int, valid: Boolean, moving: Boolean, offset: Double?, sampledAt: Long, now: Long,
  ) {
    val step = if (route === this.route) this.remaining - remaining else null
    if (step == null) {
      confirmedAt = null
      resetReturn()
    }
    val newSample = step == null || sampledAt != this.sampledAt
    this.route = route
    this.remaining = remaining
    this.sampledAt = sampledAt
    if (phase != Phase.ON_ROUTE && step != null) {
      // 벗어난 채 나란한 도로를 달려도 경로 위 지점은 앞으로 나아간다. 실제 위치도 경로 가까이에 있어야 한다.
      if (!valid || offset == null || !(offset <= RETURN_OFFSET_M)) resetReturn()
      else if (newSample) confirmReturn(step)
    }
    val confirmed = if (valid) newSample && (!moving || step != 0) else step != null && step > 0
    if (confirmed) confirmedAt = now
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
   * SDK는 경로를 유지하면서도 새 경로 객체를 준다. 같은 경로로 확인되면 새 객체의 첫 위치를 받을 때까지,
   * 길어도 [HOLD_MS] 동안만 이전 객체의 지시를 유지한다.
   */
  fun holds(from: Any, to: Any, now: Long, same: () -> Boolean): Boolean {
    if (phase != Phase.ON_ROUTE || route === to) return false
    if (heldFrom !== from || heldTo !== to) {
      heldFrom = from
      heldTo = to
      heldAt = now
      heldSame = same()
    }
    return heldSame && now - heldAt <= HOLD_MS
  }

  /** 새 확인이 없을 때 표시한 회전을 다시 판단할 때까지 남은 ms. 이미 지났으면 null이다. */
  fun expiresIn(now: Long): Long? {
    val confirmed = maxOf(guideAt, confirmedAt ?: 0L) + MAX_AGE_MS
    val held = if (heldSame && route !== heldTo) heldAt + HOLD_MS else null
    return listOfNotNull(confirmed, held).filter { it >= now }.minOrNull()?.let { it - now + 1 }
  }

  /** 활성 경로 위로 맞춘 위치의 도로명만 기억한다. */
  fun roadUpdated(route: Any, name: String?) {
    roadRoute = route
    road = name
  }

  fun isCurrent(route: Any, turnRemaining: Int, departure: Boolean, now: Long): Boolean {
    if (phase != Phase.ON_ROUTE) return false
    val guideFresh = guideRoute === route && now - guideAt <= MAX_AGE_MS
    // 첫 위치를 받기 전에는 출발 지시만 시간제한 없이 유지한다.
    if (this.route !== route) return departure || guideFresh
    // SDK는 위치마다 다음 지시를 먼저 알린 뒤 위치를 알린다. 위치가 회전을 지났다면 옛 지시다.
    if (turnRemaining > remaining) return false
    return guideFresh || positionFresh(now)
  }

  /** 이탈 중이거나 위치가 멈췄거나 경로가 바뀌었으면 기억한 도로명은 예전 도로의 것이다. */
  fun roadName(activeRoute: Any?, now: Long): String? =
    road.takeIf { activeRoute != null && roadRoute === activeRoute && phase == Phase.ON_ROUTE && positionFresh(now) }

  private fun positionFresh(now: Long) = confirmedAt?.let { now - it <= MAX_AGE_MS } == true

  companion object {
    const val MAX_AGE_MS = 10_000L
    private const val RETURN_STEPS = 3
    private const val RETURN_DISTANCE_M = 10
    private const val RETURN_OFFSET_M = 50.0
    private const val HOLD_MS = 3_000L
  }
}
