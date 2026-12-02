package expo.modules.kakaonavi

import com.kakaomobility.knsdk.map.knmaprenderer.objects.KNMapCameraUpdate
import com.kakaomobility.knsdk.map.knmapview.idl.KNMapViewApi
import java.lang.reflect.Proxy
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class MotoGuideRecenterTest {
  private fun map(calls: MutableList<List<Any>>): KNMapViewApi =
    Proxy.newProxyInstance(
      KNMapViewApi::class.java.classLoader, arrayOf(KNMapViewApi::class.java),
    ) { _, method, args ->
      calls.add(listOf(method.name, *args, MotoGuideRecenter.easedFrameCount(20)))
      null
    } as KNMapViewApi

  @Test
  fun recenterAnimatesOnlyItsOriginalSdkCameraCommand() {
    val calls = mutableListOf<List<Any>>()
    val map = map(calls)
    val otherMap = map(calls)
    val update = KNMapCameraUpdate()
    MotoGuideRecenter.animate(map) {
      MotoGuideRecenter.moveCamera(otherMap, update, false, false)
      MotoGuideRecenter.moveCamera(map, update, true, false)
      MotoGuideRecenter.moveCamera(map, update, false, true)
    }
    assertEquals(listOf(
      listOf("moveCamera", update, false, false, 0),
      listOf("animateCamera", update, 680L, true, false, 20),
      listOf("moveCamera", update, false, true, 0),
    ), calls)
  }

  @Test
  fun unavailableRecenterCannotAnimateTheNextCameraCommand() {
    val calls = mutableListOf<List<Any>>()
    val map = map(calls)
    val update = KNMapCameraUpdate()
    MotoGuideRecenter.animate(map) {}
    MotoGuideRecenter.moveCamera(map, update, true, false)
    assertEquals(listOf(listOf("moveCamera", update, true, false, 0)), calls)
  }

  @Test
  fun easedCameraStartsAndStopsGraduallyAndCoversTheOriginalDistance() {
    val frameCount = 20
    val scales = (frameCount - 1 downTo 0).map { MotoGuideRecenter.frameScale(frameCount, it) }
    assertTrue(scales.first() < scales[1] && scales[1] < scales[frameCount / 2])
    assertTrue(scales.last() < scales[frameCount - 2])
    assertEquals(frameCount.toFloat(), scales.sum(), 0.0001f)
    assertEquals(1f, MotoGuideRecenter.frameScale(0, 10))
  }
}
