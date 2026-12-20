package expo.modules.kakaonavi

import android.animation.ValueAnimator
import com.kakaomobility.knsdk.map.knmaprenderer.objects.KNMapCameraUpdate
import com.kakaomobility.knsdk.map.knmapview.KNMapView
import com.kakaomobility.knsdk.map.knmapview.idl.KNMapViewApi
import java.lang.ref.WeakReference

internal object MotoGuideZoom {
  private var pendingMap: WeakReference<KNMapViewApi>? = null

  @JvmStatic
  fun moveCamera(map: KNMapViewApi, update: KNMapCameraUpdate, withVehicle: Boolean, touch: Boolean) {
    if (ValueAnimator.areAnimatorsEnabled()) {
      pendingMap = WeakReference(map)
      // 빠르게 다시 눌러도 이전 줌을 기다리지 않고 SDK가 계산한 새 배율로 이동한다.
      map.animateCamera(update, 230L, withVehicle, touch)
    } else {
      pendingMap = null
      map.moveCamera(update, withVehicle, touch)
    }
  }

  fun stopBeforeNewMotion(map: KNMapView): Float? {
    if (map !== pendingMap?.get()) return null
    pendingMap = null
    val zoom = map.zoom.takeIf { it.isFinite() && it > 0f } ?: return null
    // 현재 배율로 즉시 이동하면 SDK가 예약한 줌 프레임을 취소한다.
    map.moveCamera(KNMapCameraUpdate.zoomTo(zoom), false, false)
    return zoom
  }
}
