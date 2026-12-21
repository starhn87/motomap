package expo.modules.kakaonavi

import com.kakaomobility.knsdk.KNTrafficState
import org.junit.Assert.assertEquals
import org.junit.Test

class MotoTrafficRailTest {
  @Test
  fun missingTrafficSampleAfterResumeKeepsOnlyTheSameRoutesKnownProfile() {
    val unknown = KNTrafficState.KNTrafficState_Unknown
    val normal = KNTrafficState.KNTrafficState_Blue
    val jam = KNTrafficState.KNTrafficState_Red
    val verified = TrafficRailProfile(listOf(normal, jam), .9f)
    val missing = TrafficRailProfile(listOf(unknown, unknown), .8f)
    val updated = TrafficRailProfile(listOf(unknown, jam), .7f)

    assertEquals(verified, selectTrafficProfile(verified, missing, sameRoute = true))
    assertEquals(updated, selectTrafficProfile(verified, updated, sameRoute = true))
    assertEquals(missing, selectTrafficProfile(verified, missing, sameRoute = false))
    assertEquals(missing, selectTrafficProfile(null, missing, sameRoute = true))
  }

  @Test
  fun routeProgressRejectsRegressionsAndIsolatedJumps() {
    val progress = TrafficRailProgress()
    assertEquals(true, progress.accept(900, 1000, 1000))
    assertEquals(false, progress.accept(998, 1000, 2000))
    assertEquals(false, progress.accept(300, 1000, 2000))
    assertEquals(.9f, progress.fraction, 0.00001f)
    assertEquals(false, progress.accept(880, 1000, 900))
    assertEquals(true, progress.accept(880, 1000, 2000))
    assertEquals(.88f, progress.fraction, 0.00001f)
    assertEquals(true, progress.accept(1995, 2000, 3000, newRoute = true))
    assertEquals(.9975f, progress.fraction, 0.00001f)
  }

  @Test
  fun readsTheGpsColorsWithinTheVehicleImage() {
    assertEquals(true, vehicleGpsDisplay(148, 170) { x, y ->
      assertEquals(74, x)
      assertEquals(60, y)
      0xFE22C45E.toInt()
    })
    assertEquals(false, vehicleGpsDisplay(111, 128) { _, _ -> 0xFEA0A0A9.toInt() })
  }

  @Test
  fun anUnrecognizedVehiclePixelDefersToTheSdkGpsSignal() {
    assertEquals(null, vehicleGpsDisplay(1, 1) { _, _ -> 0x0022C55E })
    assertEquals(null, vehicleGpsDisplay(1, 1) { _, _ -> 0xFFFFFFFF.toInt() })
  }

  @Test
  fun returningRailKeepsPreviousGpsColorOnlyWhenBothSdkSignalsAreMissing() {
    assertEquals(true, trafficVehicleGps(null, false, previousGps = true, returning = true))
    assertEquals(false, trafficVehicleGps(null, false, previousGps = true, returning = false))
    assertEquals(false, trafficVehicleGps(false, true, previousGps = true, returning = true))
    assertEquals(false, trafficVehicleGps(null, false, previousGps = false, returning = true))
    assertEquals(true, trafficVehicleGps(null, true, previousGps = false, returning = true))
  }

  @Test
  fun progressIsScaledToEntireRoute() {
    assertEquals(1f, remainingTrafficFraction(4000, 4000, true), 0f)
    assertEquals(0.75f, remainingTrafficFraction(3000, 4000, true), 0f)
    assertEquals(0.5f, remainingTrafficFraction(2000, 4000, true), 0f)
    assertEquals(0f, remainingTrafficFraction(0, 4000, true), 0f)
  }

  @Test
  fun unavailablePositionStartsAtBottomAndDistancesAreClamped() {
    assertEquals(1f, remainingTrafficFraction(2000, 4000, false), 0f)
    assertEquals(1f, remainingTrafficFraction(2000, 0, true), 0f)
    assertEquals(1f, remainingTrafficFraction(4003, 4000, true), 0f)
    assertEquals(0f, remainingTrafficFraction(-3, 4000, true), 0f)
  }
}
