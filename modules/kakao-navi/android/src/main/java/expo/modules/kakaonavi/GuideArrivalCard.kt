package expo.modules.kakaonavi

import kotlin.math.roundToInt

/** [distance]와 [time]은 기록이 있을 때만, [message]는 도착 말고 알릴 것이 있을 때만 채운다. */
internal data class GuideArrivalContent(
  val title: String, val address: String?, val distance: String?, val time: String?, val message: String?, val canRetry: Boolean,
)

/** 안내 한 번에서 실제로 달린 거리와 시간. SDK는 Trip마다 따로 기록하므로 경로를 편집하거나 복귀하면 이어서 더한다. */
internal class GuideDriveRecord {
  private var meters = 0
  private var seconds = 0
  private val recorded get() = meters > 0 || seconds > 0

  fun add(meters: Int, seconds: Int) {
    this.meters += meters.coerceAtLeast(0)
    this.seconds += seconds.coerceAtLeast(0)
  }

  val distance get() = when {
    !recorded -> null
    meters < 1_000 -> "${meters}m"
    else -> "${(meters / 100.0).roundToInt() / 10.0}km"
  }

  val time: String? get() {
    if (!recorded) return null
    val minutes = (seconds / 60.0).roundToInt().coerceAtLeast(1)
    return listOfNotNull((minutes / 60).takeIf { it > 0 }?.let { "${it}시간" },
      (minutes % 60).takeIf { it > 0 }?.let { "${it}분" }).joinToString(" ")
  }
}

/** 안내가 끝난 목적지에 띄우는 카드의 상태. 화면을 다시 만들어도 이어지도록 뷰와 따로 둔다. */
internal class GuideArrivalCard {
  private enum class Request { IDLE, SEARCHING, NO_LOCATION, FAILED }

  private var open = false
  private var arrived = false
  private var request = Request.IDLE

  /** 사용자가 이번 도착의 카드를 닫았는지. 닫았으면 도착 핀도 지우고 자동으로 복귀하지 않는다. */
  var dismissed = false
    private set

  /** [arrived]는 SDK의 종료 콜백으로 끝났을 때만 참이다. 다른 이유로 끝났으면 도착이라고 쓰지 않는다. */
  fun guidanceEnded(arrived: Boolean) {
    open = true
    dismissed = false
    this.arrived = arrived
    request = Request.IDLE
  }

  /** 이미 띄운 카드의 문구만 바꾸고, 닫은 카드를 다시 열지 않는다. */
  fun confirmArrival() {
    arrived = true
  }

  fun guidanceStarted() {
    open = false
    dismissed = false
    request = Request.IDLE
  }

  /** 사용자가 닫으면 다음 안내가 끝날 때까지 다시 띄우지 않는다. */
  fun dismiss() {
    dismissed = open
    open = false
  }

  fun searching() {
    request = Request.SEARCHING
  }

  fun searchCancelled() {
    request = Request.IDLE
  }

  fun searchFailed() {
    request = Request.FAILED
  }

  fun locationMissing() {
    request = Request.NO_LOCATION
  }

  /** [editing]은 경로 편집 화면을 열었거나 편집한 경로를 준비하는 동안이다. */
  fun content(goalName: String?, address: String?, record: GuideDriveRecord, editing: Boolean): GuideArrivalContent? {
    if (!open || editing) return null
    val title = goalName?.trim()?.takeIf { it.isNotEmpty() } ?: "목적지"
    return GuideArrivalContent(
      title = title,
      // 주소로 고른 목적지는 이름이 곧 주소라 같은 줄을 두 번 쓰지 않는다.
      address = address?.trim()?.takeIf { it.isNotEmpty() && it != title },
      distance = record.distance,
      time = record.time,
      message = when (request) {
        Request.IDLE -> if (arrived) null else "목적지까지 다시 안내할 수 있어요"
        Request.SEARCHING -> "경로를 찾고 있어요"
        Request.NO_LOCATION -> "현재 위치를 확인하지 못했어요"
        Request.FAILED -> "경로를 찾지 못했어요"
      },
      canRetry = request != Request.SEARCHING,
    )
  }
}
