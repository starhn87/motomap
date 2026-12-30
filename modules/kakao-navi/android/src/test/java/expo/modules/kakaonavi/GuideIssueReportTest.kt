package expo.modules.kakaonavi

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** SDK 화면은 JVM 테스트에서 만들 수 없어 처리기를 비우는 자리를 소스로 확인한다. */
class GuideIssueReportTest {
  private val source = File("src/main/java/expo/modules/kakaonavi/KakaoGuideActivity.kt").readText()

  @Test fun `차로와 단속 표지를 눌러도 오류제보를 보내지 않게 처리기를 비운다`() {
    val body = source.substringAfter("private fun ignoreIssueReports(", "").substringBefore("\n  }\n")
    for (id in listOf("component_lane", "component_sign_first", "component_sign_second")) assertTrue(id, body.contains(id))
    assertEquals(2, body.split("?.delegate = null").size - 1)
  }

  @Test fun `SDK가 화면에 붙을 때마다 다시 거는 처리기를 그 뒤에 비운다`() {
    val attached = source.substringAfter("override fun onViewAttachedToWindow(v: View) {", "").substringBefore("\n      }\n")
    assertTrue(attached.contains("ignoreIssueReports(naviView)"))
    val now = source.substringAfter("if (naviView.isAttachedToWindow) {", "").substringBefore("\n    }\n")
    assertTrue(now.contains("ignoreIssueReports(naviView)"))
  }
}
