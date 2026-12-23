package expo.modules.kakaonavi

/**
 * SDK의 종료를 도착으로 볼지 판단한다. SDK는 도착하면 경로를 비우고 종료를 알린 뒤에야 안내 상태를 바꾼다.
 * 그래서 종료 콜백에서는 상태가 아직 안내 중이어도 경로가 비었으면 도착이다.
 */
internal class GuideEndGate {
  private var starting = false

  /**
   * 새 Trip을 넘기면 SDK는 시작을 알릴 때까지 안내 중이면서 경로가 비어 있다. 이때 온 종료는 이전 경로의 것이다.
   * 시작에 실패해도 도착할 경로가 없으므로 다음 시작까지 유지한다.
   */
  fun tripStarting() {
    starting = true
  }

  fun guideStarted(hasRoute: Boolean) {
    if (hasRoute) starting = false
  }

  /** [applyingEdit]은 편집한 경로를 SDK에 넘긴 뒤, [holding]은 이미 도착 처리를 시작한 뒤다. */
  fun arrived(
    endCallback: Boolean, onRouteGuide: Boolean, hasRoute: Boolean, applyingEdit: Boolean, holding: Boolean,
  ): Boolean {
    if (holding || applyingEdit) return false
    return !onRouteGuide || (endCallback && !hasRoute && !starting)
  }
}
