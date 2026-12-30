package expo.modules.kakaonavi

import android.view.View
import com.kakaomobility.knsdk.guidance.knguidance.routeguide.objects.KNRoadEvent
import com.kakaomobility.knsdk.ui.component.KNComponentYugoView
import com.kakaomobility.knsdk.R as NaviResources

/** SDK가 삼각 표지 그림을 가진 종류: 사고(0, 2), 공사(1), 통제(3), 날씨(5). */
internal fun hasRoadSign(code: Int): Boolean = code in 0..3 || code == 5

/** 표지를 왼쪽 아래부터 [rows]개까지 위로 쌓고, 넘치면 오른쪽 줄로 넘긴다. [rows]가 1이면 가로로 한 줄이다. */
internal fun roadSignFrames(count: Int, left: Float, bottom: Float, size: Int, gap: Int, rows: Int): List<GuideScreenBounds> =
  List(count) { index ->
    val start = left + index / rows * (size + gap)
    val low = bottom - index % rows * (size + gap)
    GuideScreenBounds(start, low - size, start + size, low)
  }

/** [top]과 [bottom] 사이에 쌓을 수 있는 표지 수. 적어도 하나는 놓는다. */
internal fun roadSignRows(top: Float, bottom: Float, size: Int, gap: Int): Int =
  ((bottom - top + gap) / (size + gap)).toInt().coerceAtLeast(1)

/** 한 번 비켜난 표지는 안내 지점이 바뀔 때까지 그 자리에 둔다. 차로가 바뀔 때마다 오르내리면 깜빡이는 것처럼 보인다. */
internal class RoadSignLift {
  private var guide: Any? = null
  private var lifted = false

  fun next(guide: Any?, blocked: Boolean): Boolean {
    // 경로를 새로 받는 동안 안내가 잠깐 비어도 지점이 바뀐 것으로 치지 않는다.
    lifted = blocked || (lifted && (guide == null || guide == this.guide))
    if (guide != null) this.guide = guide
    return lifted
  }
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

  /** 보이는 표지의 수와 크기로 [frames]가 정한 화면 좌표에 놓고, 그 자리를 돌려준다. */
  fun place(frames: (count: Int, size: Int) -> List<GuideScreenBounds>): List<GuideScreenBounds> {
    val shown = signs.filter { it.visibility == View.VISIBLE && it.width > 0 && it.height > 0 }
    if (shown.isEmpty()) return emptyList()
    return frames(shown.size, shown.first().height).also { it.zip(shown, ::move) }
  }

  private fun move(frame: GuideScreenBounds, sign: View) {
    (sign.parent as View).getLocationOnScreen(location)
    val x = frame.left - location[0] - sign.left
    val y = frame.top - location[1] - sign.top
    if (sign.translationX != x) sign.translationX = x
    if (sign.translationY != y) sign.translationY = y
  }

  fun hide() = signs.forEach { if (it.visibility == View.VISIBLE) it.visibility = View.GONE }

  /** [ahead]는 활성 경로에 같은 지점이 남아 있고 아직 지나지 않았는지다. */
  fun sync(ahead: (KNRoadEvent) -> Boolean) {
    // SDK에 그림이 없는 종류는 흰 빈칸으로 나오므로 보이지 않는다.
    yugo?.let { it.roadEvent = hold.next(it.roadEvent, ahead)?.takeIf { event -> hasRoadSign(event.code) } }
  }
}
