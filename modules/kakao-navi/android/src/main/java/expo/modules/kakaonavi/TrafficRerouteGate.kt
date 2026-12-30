package expo.modules.kakaonavi

import kotlin.math.max
import kotlin.math.roundToInt

private const val TURN_HOLD_M = 500
private const val TURN_HOLD_S = 30
/** 확인을 시작해 새 경로가 올 때까지의 여유. 조회와 경로 요청 두 번이 걸린다. */
private const val RESPONSE_S = 10

/** 다음 회전까지 이 거리(m) 안이면 교통 때문에 경로를 바꾸지 않는다. [speed]는 km/h다. */
internal fun trafficHoldMeters(speed: Int): Int {
  val perSecond = speed.coerceAtLeast(0) / 3.6
  return (max(TURN_HOLD_M.toDouble(), perSecond * TURN_HOLD_S) + perSecond * RESPONSE_S).roundToInt()
}

/**
 * SDK는 교통을 주기적으로 확인하고, 갈림길 바로 앞에서도 경로를 바꾼다. 첫 확인은 5분 뒤이고 그다음은 서버가 정한다(실측 15분).
 * 앱은 그 주기를 알 수 없고 껐다 켜면 5분이 처음부터 시작된다. 그래서 회전에 다가갈 때마다 끄지 않고, 마지막 확인에서
 * 5분이 지난 뒤에만 회전까지의 거리를 본다.
 */
internal class TrafficRerouteGate(private val intervalMs: Long = 300_000) {
  // SDK가 다음에 확인할 수 있는 가장 이른 때. 확인하는 중이면 null이다.
  private var dueAt: Long? = null
  private var enabled = true

  /** 안내를 시작했거나 경로 확인이 끝났다. SDK의 확인을 다시 켜야 하면 true다. 켜져 있으면 SDK가 정한 주기를 그대로 둔다. */
  fun settled(now: Long): Boolean {
    val resume = !enabled
    enabled = true
    dueAt = now + intervalMs
    return resume
  }

  /** 이유와 관계없이 경로를 확인하기 시작했다. 결과가 올 때까지 설정을 바꾸지 않는다. */
  fun checking() {
    dueAt = null
  }

  /** 거리를 봐야 하는 때까지 남은 ms. 확인하는 중이면 null이다. */
  fun watchIn(now: Long): Long? = dueAt?.let { (it - LEAD_MS - now).coerceAtLeast(0) }

  /** SDK 설정을 바꿔야 하면 새 값을, 그대로면 null을 준다. [turnMeters]를 모르면 확인하지 않는다. */
  fun update(now: Long, turnMeters: Int?, speed: Int): Boolean? {
    if (watchIn(now) != 0L) return null
    val allowed = turnMeters != null && turnMeters > trafficHoldMeters(speed)
    if (allowed == enabled) return null
    if (allowed) settled(now) else enabled = false
    return allowed
  }

  companion object {
    /** 위치가 1초마다 오고 설정은 SDK 스레드에서 바뀌므로 조금 먼저 본다. */
    private const val LEAD_MS = 5_000L
  }
}
