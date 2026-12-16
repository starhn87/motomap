package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
import org.junit.Test

class TurnCardRoadNameTest {
  @Test
  fun displaysParentRoadForNumberedBranches() {
    assertEquals("서초대로", "서초대로74길".turnCardRoadName())
    assertEquals("강남대로", "강남대로55길 방면".turnCardRoadName())
    assertEquals("강남대로", "강남대로55길\u00a0방면".turnCardRoadName())
    assertEquals("강남대로", "강남대로방면".turnCardRoadName())
    assertEquals("경인로", "경인로 20가길".turnCardRoadName())
    assertEquals("공항대로", "공항대로61번길".turnCardRoadName())
  }

  @Test
  fun preservesIndependentRoadNamesAndDestinations() {
    assertEquals("율곡로", "율곡로".turnCardRoadName())
    assertEquals("북촌한옥길", "북촌한옥길 방면".turnCardRoadName())
    assertEquals("3·1운동길", "3·1운동길".turnCardRoadName())
    assertEquals("서울역", "서울역 방면".turnCardRoadName())
  }
}
