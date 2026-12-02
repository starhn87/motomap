package expo.modules.kakaonavi

import com.kakaomobility.knsdk.map.knmaprenderer.objects.KNMapCameraUpdate
import com.kakaomobility.knsdk.map.knmapview.idl.KNMapViewApi
import java.lang.reflect.Proxy
import org.junit.Assert.assertEquals
import org.junit.Test

class MotoGuideRecenterTest {
  private fun map(calls: MutableList<List<Any>>): KNMapViewApi =
    Proxy.newProxyInstance(
      KNMapViewApi::class.java.classLoader, arrayOf(KNMapViewApi::class.java),
    ) { _, method, args ->
      calls.add(listOf(method.name, *args))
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
      listOf("moveCamera", update, false, false),
      listOf("animateCamera", update, 550L, true, false),
      listOf("moveCamera", update, false, true),
    ), calls)
  }

  @Test
  fun unavailableRecenterCannotAnimateTheNextCameraCommand() {
    val calls = mutableListOf<List<Any>>()
    val map = map(calls)
    val update = KNMapCameraUpdate()
    MotoGuideRecenter.animate(map) {}
    MotoGuideRecenter.moveCamera(map, update, true, false)
    assertEquals(listOf(listOf("moveCamera", update, true, false)), calls)
  }
}
