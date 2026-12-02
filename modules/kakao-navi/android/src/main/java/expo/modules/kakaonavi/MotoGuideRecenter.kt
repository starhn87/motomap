package expo.modules.kakaonavi

import com.kakaomobility.knsdk.map.knmaprenderer.objects.KNMapCameraUpdate
import com.kakaomobility.knsdk.map.knmapview.idl.KNMapViewApi

internal object MotoGuideRecenter {
  private val pendingMap = ThreadLocal<KNMapViewApi>()

  fun animate(map: KNMapViewApi, restoreTracking: () -> Unit) {
    pendingMap.set(map)
    try {
      restoreTracking()
    } finally {
      pendingMap.remove()
    }
  }

  @JvmStatic
  fun moveCamera(map: KNMapViewApi, update: KNMapCameraUpdate, replaceMotion: Boolean, touch: Boolean) {
    if (map === pendingMap.get()) {
      pendingMap.remove()
      // SDK가 추적 위치와 줌·방향을 계산한 이동 명령을 그대로 사용한다.
      map.animateCamera(update, 550L, replaceMotion, touch)
    } else {
      map.moveCamera(update, replaceMotion, touch)
    }
  }
}
