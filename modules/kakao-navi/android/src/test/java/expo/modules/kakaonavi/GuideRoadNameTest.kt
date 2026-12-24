package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class GuideRoadNameTest {
  @Test fun `도착한 뒤 SDK가 도로명을 비워도 근처에서는 도착한 도로명을 이어 쓴다`() {
    val road = GuideRoadName()
    road.update(" 봉은사로 ", 0.0, 0.0, arrived = false)
    road.update(null, 130.0, 0.0, arrived = true)
    road.update("", 200.0, 0.0, arrived = true)
    assertEquals("봉은사로", road.name)
    road.update(null, 240.0, 0.0, arrived = true)
    assertNull(road.name)
    road.update(null, 130.0, 0.0, arrived = true)
    assertNull(road.name)
  }

  @Test fun `안내 중에 이름 없는 도로로 들어가면 이전 도로명을 지운다`() {
    val road = GuideRoadName()
    road.update("봉은사로", 0.0, 0.0, arrived = false)
    road.update(null, 1.0, 0.0, arrived = false)
    assertNull(road.name)
    road.update(null, 1.0, 0.0, arrived = true)
    assertNull(road.name)
  }

  @Test fun `도착 뒤에는 과속 단속의 제한속도만 남기고 주차 단속은 뺀다`() {
    assertTrue(MotoGuideArrivalSigns.isSpeedLimit("KNSafetyCode_SignalAndSpeedViolationCamera", 50))
    assertTrue(MotoGuideArrivalSigns.isSpeedLimit("KNSafetyCode_SpeedViolationSectionInCamera", 80))
    assertFalse(MotoGuideArrivalSigns.isSpeedLimit("KNSafetyCode_ParkingViolationCamera", 60))
    assertFalse(MotoGuideArrivalSigns.isSpeedLimit("KNSafetyCode_SpeedViolationCamera", 0))
  }
}
