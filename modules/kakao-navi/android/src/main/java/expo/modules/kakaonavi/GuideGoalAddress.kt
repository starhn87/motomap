package expo.modules.kakaonavi

/** 곧 시작할 안내의 목적지 주소. 좌표가 같은 목적지에만 한 번 넘겨 이전 주소가 다른 곳에 붙지 않게 한다. */
internal class GuideGoalAddress {
  private var address: String? = null
  private var lng = Double.NaN
  private var lat = Double.NaN

  fun set(address: String?, lng: Double, lat: Double) {
    this.address = address?.trim()?.takeIf { it.isNotEmpty() }
    this.lng = lng
    this.lat = lat
  }

  fun take(lng: Double, lat: Double): String? {
    val matched = address.takeIf { lng == this.lng && lat == this.lat }
    address = null
    return matched
  }
}
