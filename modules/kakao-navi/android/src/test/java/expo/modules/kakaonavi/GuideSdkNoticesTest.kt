package expo.modules.kakaonavi

import com.kakaomobility.knsdk.ui.component.KNComponentInfoType
import org.junit.Assert.assertEquals
import org.junit.Test

class GuideSdkNoticesTest {
  @Test
  fun everySdkStatusCanShowOnceAndGpsMayShowAgainAfterRecovery() {
    val notices = MotoGuideSdkNotices()
    val shown = mutableListOf<String>()
    val kinds = KNComponentInfoType.values().filter { it != KNComponentInfoType.None }
    for (type in kinds) {
      repeat(2) {
        notices.capture(type, type.name)
        notices.showPending(shown::add)
      }
    }
    assertEquals(kinds.map { it.name }, shown)

    notices.capture(KNComponentInfoType.GPSFail, "위치 수신 대기")
    notices.showPending(shown::add)
    notices.reset()
    notices.capture(KNComponentInfoType.GPSFail, "위치 수신 대기")
    notices.showPending(shown::add)
    assertEquals(listOf("위치 수신 대기", "위치 수신 대기"), shown.takeLast(2))
  }

  @Test
  fun newestStatusWaitsForTheExistingToast() {
    val notices = MotoGuideSdkNotices()
    val shown = mutableListOf<String>()
    notices.capture(KNComponentInfoType.DynamicDetecting, "실시간 교통 상황을 확인 중입니다.")
    notices.showPending { false }
    notices.capture(KNComponentInfoType.DynamicSameRoute, "기존 경로로\n계속 안내합니다.")
    notices.showPending { false }
    notices.showPending(shown::add)
    notices.showPending(shown::add)
    assertEquals(listOf("기존 경로로 계속 안내합니다."), shown)
  }
}
