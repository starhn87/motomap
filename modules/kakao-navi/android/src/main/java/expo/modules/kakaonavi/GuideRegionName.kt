package expo.modules.kakaonavi

import kotlin.math.hypot

/**
 * 도로명이 없을 때 하단에 보일 지역명(“서초구 서초3동”). 조회는 KNSDK가 하고 여기서는 iOS와 같은 조건만 본다.
 * 좌표는 KATEC이라 차이가 곧 m다. 시각은 부팅 뒤 경과 ms다.
 */
internal class GuideRegionName {
  private class Point(val x: Double, val y: Double, val at: Long) {
    fun isNear(x: Double, y: Double) = hypot(x - this.x, y - this.y) <= RANGE_METERS
  }

  private var name: String? = null
  private var found: Point? = null
  private var request: Point? = null
  private var requestId = 0
  private var waiting = false

  fun current(x: Double, y: Double, now: Long): String? =
    name?.takeIf { found?.let { now - it.at < VALID_MS && it.isNear(x, y) } == true }

  /** 지금 조회해야 하면 요청 번호를, 아니면 null을 준다. 실패해도 10초 안에는 다시 묻지 않는다. */
  fun begin(x: Double, y: Double, now: Long): Int? {
    if (current(x, y, now) != null || request?.let { now - it.at < INTERVAL_MS } == true) return null
    request = Point(x, y, now)
    waiting = true
    return ++requestId
  }

  /** 늦은 응답과 요청한 자리에서 벗어난 뒤의 응답은 버린다. */
  fun finish(id: Int, city: String?, dong: String?, x: Double, y: Double, now: Long) {
    val asked = request ?: return
    if (!waiting || id != requestId) return
    waiting = false
    val district = dong?.trim().orEmpty()
    if (district.isEmpty() || now - asked.at >= TIMEOUT_MS || !asked.isNear(x, y)) return
    name = "${city?.trim().orEmpty()} $district".trim()
    found = Point(asked.x, asked.y, now)
  }

  private companion object {
    const val RANGE_METERS = 150.0
    const val VALID_MS = 120_000L
    const val INTERVAL_MS = 10_000L
    const val TIMEOUT_MS = 8_000L
  }
}
