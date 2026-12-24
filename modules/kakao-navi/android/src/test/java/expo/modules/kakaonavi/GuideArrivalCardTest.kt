package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class GuideArrivalCardTest {
  private val card = GuideArrivalCard()

  private val record = GuideDriveRecord()

  private fun content(name: String? = "카페", editing: Boolean = false, address: String? = null) =
    card.content(name, address, record, editing)

  @Test
  fun `안내 중에는 카드가 없다`() = assertNull(content())

  @Test
  fun `종료 콜백을 받으면 위치 조건 없이 바로 뜬다`() {
    card.guidanceEnded(arrived = true)
    assertEquals(GuideArrivalContent("카페", null, null, null, null, canRetry = true), content())
  }

  @Test
  fun `종료 콜백이 아니면 도착이라고 쓰지 않는다`() {
    card.guidanceEnded(arrived = false)
    assertEquals("목적지까지 다시 안내할 수 있어요", content()?.message)
  }

  @Test
  fun `늦은 종료 콜백은 문구만 바꾸고 닫은 카드를 다시 열지 않는다`() {
    card.guidanceEnded(arrived = false)
    card.confirmArrival()
    assertNull(content()!!.message)
    card.dismiss()
    card.confirmArrival()
    assertNull(content())
  }

  @Test
  fun `이름이 없으면 목적지로 표시한다`() {
    card.guidanceEnded(arrived = true)
    assertEquals("목적지", content(null)?.title)
    assertEquals("목적지", content("  ")?.title)
  }

  @Test
  fun `찾는 동안에는 다시 안내를 막고 실패하면 이유를 보이고 푼다`() {
    card.guidanceEnded(arrived = true)
    card.searching()
    assertEquals("경로를 찾고 있어요", content()?.message)
    assertFalse(content()!!.canRetry)
    card.searchFailed()
    assertEquals("경로를 찾지 못했어요", content()?.message)
    assertTrue(content()!!.canRetry)
    card.locationMissing()
    assertEquals("현재 위치를 확인하지 못했어요", content()?.message)
    assertTrue(content()!!.canRetry)
  }

  @Test
  fun `닫으면 같은 도착에서 다시 뜨지 않는다`() {
    card.guidanceEnded(arrived = true)
    card.dismiss()
    assertNull(content())
    card.searching()
    card.searchFailed()
    assertNull(content())
  }

  @Test
  fun `안내가 다시 시작되면 닫히고 다음 도착에서 새로 뜬다`() {
    card.guidanceEnded(arrived = true)
    card.searching()
    card.guidanceStarted()
    assertNull(content())
    card.guidanceEnded(arrived = true)
    assertNull(content()!!.message)
  }

  @Test
  fun `편집 중에는 숨기고 편집을 취소하면 처음 상태로 돌아온다`() {
    card.guidanceEnded(arrived = true)
    card.searching()
    assertNull(content(editing = true))
    card.searchCancelled()
    assertNull(content()!!.message)
    assertTrue(content()!!.canRetry)
  }

  @Test
  fun `주소와 주행 기록은 있을 때만 보인다`() {
    card.guidanceEnded(arrived = true)
    assertNull(content(address = " ")!!.address)
    assertNull(content()!!.distance)
    assertNull(content()!!.time)
    record.add(420, 95)
    val shown = content(address = "서울시 강남구")!!
    assertEquals("서울시 강남구", shown.address)
    assertEquals("420m", shown.distance)
    assertEquals("2분", shown.time)
  }

  @Test
  fun `이름과 같은 주소는 두 번 쓰지 않는다`() {
    card.guidanceEnded(arrived = true)
    assertNull(content("테헤란로 152", address = " 테헤란로 152 ")!!.address)
  }

  @Test
  fun `경로를 바꾼 뒤에도 달린 거리와 시간을 이어서 더한다`() {
    record.add(8_000, 1_800)
    record.add(4_340, 1_860)
    assertEquals("12.3km", record.distance)
    assertEquals("1시간 1분", record.time)
    record.add(0, 3_540)
    assertEquals("2시간", record.time)
  }

  @Test
  fun `아주 짧게 달렸어도 기록이 있으면 1분으로 쓴다`() {
    record.add(0, 5)
    assertEquals("0m", record.distance)
    assertEquals("1분", record.time)
  }

  @Test
  fun `카드를 닫은 도착에서만 자동 복귀를 멈춘다`() {
    card.guidanceEnded(arrived = true)
    assertFalse(card.dismissed)
    card.dismiss()
    assertTrue(card.dismissed)
    card.guidanceStarted()
    assertFalse(card.dismissed)
    card.guidanceEnded(arrived = true)
    assertFalse(card.dismissed)
  }
}
