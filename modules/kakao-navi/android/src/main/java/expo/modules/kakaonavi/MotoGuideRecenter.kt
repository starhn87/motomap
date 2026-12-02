package expo.modules.kakaonavi

import com.kakaomobility.knsdk.map.knmaprenderer.objects.KNMapCameraUpdate
import com.kakaomobility.knsdk.map.knmapview.idl.KNMapViewApi

internal object MotoGuideRecenter {
  private val pendingMap = ThreadLocal<KNMapViewApi>()
  private val creatingRecenter = ThreadLocal<Boolean>()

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
      creatingRecenter.set(true)
      try {
        map.animateCamera(update, 680L, replaceMotion, touch)
      } finally {
        creatingRecenter.remove()
      }
    } else {
      map.moveCamera(update, replaceMotion, touch)
    }
  }

  @JvmStatic
  fun easedFrameCount(frameCount: Int): Int = if (creatingRecenter.get() == true) frameCount else 0

  @JvmStatic
  fun frameScale(frameCount: Int, remainingFrames: Int): Float {
    if (frameCount <= 1) return 1f
    val before = (frameCount - remainingFrames - 1).toDouble() / frameCount
    val after = (frameCount - remainingFrames).toDouble() / frameCount
    fun smoothStep(progress: Double) = progress * progress * (3 - 2 * progress)
    return ((smoothStep(after) - smoothStep(before)) * frameCount).toFloat()
  }
}
