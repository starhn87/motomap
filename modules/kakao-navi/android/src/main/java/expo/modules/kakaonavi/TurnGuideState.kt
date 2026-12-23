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

  val searching get() = phase == Phase.SEARCHING

  fun outOfRoute() {
    phase = Phase.SEARCHING
    returnSteps = 0
    returnDistance = 0
  }

  /** 탐색은 끝났지만 경로는 그대로다. 이탈했다면 돌아왔는지는 아직 모른다. */
  fun searchEnded() {
    if (phase == Phase.SEARCHING) phase = Phase.RETURN_UNCONFIRMED
  }

  fun routeSettled() {
    phase = Phase.ON_ROUTE
  }

  /** SDK는 이탈 중에 기존 경로의 지시를 보내지 않으므로, 활성 경로의 지시는 경로 위라는 뜻이다. */
  fun guideReceived(route: Any, now: Long) {
    routeSettled()
    guideRoute = route
    guideAt = now
  }

  /**
   * SDK는 이탈 중에도 마지막으로 맞은 지점을 유효한 위치로 되풀이한다. 그래서 움직이는데 남은 거리가
   * 그대로면 확인으로 치지 않는다. 터널의 추정 위치는 GPS가 무효여도 앞으로 나아가면 확인으로 친다.
   */
  fun positionUpdated(route: Any, remaining: Int, valid: Boolean, moving: Boolean, sampledAt: Long, now: Long) {
    val step = if (route === this.route) this.remaining - remaining else null
    if (step == null) {
      confirmedAt = null
      returnSteps = 0
      returnDistance = 0
    }
    val newSample = step == null || sampledAt != this.sampledAt
    this.route = route
    this.remaining = remaining
    this.sampledAt = sampledAt
    if (phase != Phase.ON_ROUTE && valid && newSample && step != null) confirmReturn(step)
    val confirmed = if (valid) newSample && (!moving || step != 0) else step != null && step > 0
    if (confirmed) confirmedAt = now
  }

  private fun confirmReturn(step: Int) {
    if (step < 0) {
      returnSteps = 0
      returnDistance = 0
    } else if (step > 0) {
      returnSteps++
      returnDistance += step
      if (returnSteps >= RETURN_STEPS && returnDistance >= RETURN_DISTANCE_M) routeSettled()
    }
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
  }
}
