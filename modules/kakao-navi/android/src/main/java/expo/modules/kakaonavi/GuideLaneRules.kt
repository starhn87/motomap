package expo.modules.kakaonavi

/** 갈림길을 막 지났을 때 이보다 먼 차로는 가까워질 때까지 숨긴다. */
private const val FAR_LANE_M = 300

/** 길이 갈라지는 안내 지점: 갈림길, 고가·지하차도·터널의 진입과 옆길, 왼쪽·오른쪽 직진. 회전과 로터리는 아니다. */
internal fun isForkCode(code: Int): Boolean =
  code == 5 || code == 6 || code in 14..17 || code in 64..69 || code == 82 || code == 83 || code in 87..94

/**
 * 갈림길을 지나는 순간 새로 온 먼 차로를 가까워질 때까지 숨긴다. 갈림길 입구에서 다음 교차로의 차로로 바뀌면 옆길로 가라는
 * 뜻으로 읽힌다. 그 차로 하나에만 적용하고, 차로는 경로 객체가 바뀌어도 같은 값이 되는 좌표로 구분한다.
 */
internal class FarLaneAfterFork {
  private var held: Any? = null
  private var waiting = false

  /** [lane]은 갈림길을 지나며 함께 온 차로다. 아직 지난 갈림길의 차로면([passed]) 바로 다음에 오는 차로에 적용한다. */
  fun forkPassed(lane: Any?, passed: Boolean) {
    waiting = lane != null && passed
    held = lane.takeUnless { passed }
  }

  fun clear() {
    held = null
    waiting = false
  }

  /** 한 번 보인 차로는 거리가 다시 늘어도 숨기지 않는다. */
  fun shows(lane: Any, meters: Int): Boolean {
    if (waiting) {
      waiting = false
      held = lane
    }
    if (lane != held) return true
    if (meters > FAR_LANE_M) return false
    held = null
    return true
  }
}

/**
 * SDK 추천이 한 칸도 없는 차로에서 추천색으로 그릴 칸. 갈 칸이 하나로 정해질 때만 그 칸이다. 여러 칸이면 어느 쪽으로 가도 되므로
 * SDK의 흰색을 그대로 둔다(NAV-229). 이륜차가 못 가는 버스 전용 칸은 세지 않는다.
 */
internal fun recommendedLanes(highlights: List<Int>, suggestions: List<Int>, busTypes: List<Int>): List<Int> =
  if (suggestions.any { it > 0 }) emptyList()
  else highlights.indices.filter { highlights[it] > 0 && busTypes[it] == 0 }.takeIf { it.size == 1 }.orEmpty()

/** 차로 거리 글자. 회전 카드와 다른 앞 교차로의 차로면([ahead]) 알리고, [room]px에 [minimum]으로도 안 들어가면 거리만 쓴다. */
internal fun laneDistanceLabel(
  distance: String, ahead: Boolean, room: Int, maximum: Int, minimum: Int, measure: (String, Int) -> Float,
): ManeuverFit {
  val plain = ManeuverFit(distance, maximum)
  if (!ahead || distance.isBlank()) return plain
  return fitManeuver(listOf("앞 교차로 " + distance.replace(" ", "")), room, maximum, minimum, measure) ?: plain
}
