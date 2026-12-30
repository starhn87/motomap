package expo.modules.kakaonavi

import android.view.View
import com.kakaomobility.knsdk.guidance.knguidance.routeguide.objects.KNRoadEvent
import com.kakaomobility.knsdk.ui.component.KNComponentYugoView
import com.kakaomobility.knsdk.R as NaviResources

private const val ROAD_SIGN_GAP_DP = 8

/** SDK가 삼각 표지 그림을 가진 종류: 사고(0, 2), 공사(1), 통제(3), 날씨(5). */
internal fun hasRoadSign(code: Int): Boolean = code in 0..3 || code == 5

/** 보이는 표지를 오른쪽 아래부터 놓는다. 세로 화면은 위로 쌓고, 낮은 가로 화면([row])은 왼쪽으로 늘어놓는다. */
internal fun roadSignFrames(count: Int, right: Float, bottom: Float, size: Int, gap: Int, row: Boolean): List<GuideScreenBounds> =
  List(count) { index ->
    val step = index * (size + gap)
    val end = if (row) right - step else right
    val low = if (row) bottom else bottom - step
    GuideScreenBounds(end - size, low - size, end, low)
  }

/**
 * SDK는 경로를 새로 받거나 이탈을 확인하는 동안 돌발 정보가 빈 안내를 먼저 주고, 다음 위치에서 다시 채운다. 그
 * 사이에도 같은 지점이 앞에 있으면 표지를 유지하고, 지나거나 경로에서 빠지면 바로 내린다.
 */
internal class RoadEventHold<T : Any> {
  private var last: T? = null
  private var kept = false

  fun next(current: T?, ahead: (T) -> Boolean): T? {
    if (current != null && !(kept && current === last)) {
      last = current
      kept = false
      return current
    }
    kept = last?.let(ahead) == true
    if (!kept) last = null
    return last
  }
}

/**
 * 사고, 공사, 통제, 날씨를 알리는 SDK 삼각 표지와 C-ITS 사고, 긴급차량 표지.
 *
 * SDK는 셋을 같은 자리에 두고 앱이 숨긴 SDK 하단 바에 맞춘다. SDK는 위치를 받을 때마다 하단 바를 다시 켜므로 그
 * 프레임에만 표지가 위로 올라간다. 배치가 끝날 때마다 앱이 정한 자리로 옮겨 겹침과 깜빡임을 함께 막는다.
 */
internal class GuideRoadSigns(navi: View) {
  private val yugo = navi.findViewById<KNComponentYugoView>(NaviResources.id.component_yugo)
  private val signs = listOfNotNull(yugo, navi.findViewById<View>(NaviResources.id.component_accident),
    navi.findViewById<View>(NaviResources.id.component_emergency))
  private val location = IntArray(2)
  private val hold = RoadEventHold<KNRoadEvent>()

  /** 화면 좌표의 [right], [bottom]에 맞춰 놓고 차지한 자리를 돌려준다. */
  fun place(right: Float, bottom: Float, density: Float, row: Boolean): List<GuideScreenBounds> {
    val shown = signs.filter { it.visibility == View.VISIBLE && it.width > 0 && it.height > 0 }
    if (shown.isEmpty()) return emptyList()
    val frames = roadSignFrames(shown.size, right, bottom, shown.first().height, (ROAD_SIGN_GAP_DP * density).toInt(), row)
    shown.forEachIndexed { index, sign ->
      (sign.parent as View).getLocationOnScreen(location)
      val x = frames[index].left - location[0] - sign.left
      val y = frames[index].top - location[1] - sign.top
      if (sign.translationX != x) sign.translationX = x
      if (sign.translationY != y) sign.translationY = y
    }
    return frames
  }

  fun hide() = signs.forEach { if (it.visibility == View.VISIBLE) it.visibility = View.GONE }

  /** [ahead]는 활성 경로에 같은 지점이 남아 있고 아직 지나지 않았는지다. */
  fun sync(ahead: (KNRoadEvent) -> Boolean) {
    // SDK에 그림이 없는 종류는 흰 빈칸으로 나오므로 보이지 않는다.
    yugo?.let { it.roadEvent = hold.next(it.roadEvent, ahead)?.takeIf { event -> hasRoadSign(event.code) } }
  }
}
